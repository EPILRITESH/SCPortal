// SC Portal routes: Step-4 sales data, dealers, follow-up history, CRR reports, settings (targets / sale window).
import { Router } from 'express';
import config from '../../project.config.js';
import { all, get, run, batch, now, setting, setSetting, httpError } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { KINDS, saveSalesRows, recomputeSales, salesSettings, keyOf, derive, fyInfo } from '../sales.js';
import { fastImport } from '../importer.js';
import { stepsOf } from '../fms.js';

const r = Router();
r.use(requireAuth);

// ---------------------------------------------------------------------------
// Sales data (Step-4)
// ---------------------------------------------------------------------------
r.get('/sales/summary', async (req, res) => {
  const counts = await all('SELECT kind, COUNT(*) n, MIN(doc_date) first, MAX(doc_date) last, SUM(amount) amount, MAX(created_at) uploaded FROM sales_rows GROUP BY kind');
  const remark = await all('SELECT remark, COUNT(*) n, SUM(amount) amount FROM enquiry_sales GROUP BY remark');
  res.json({ kinds: Object.entries(KINDS).map(([k, label]) => ({ kind: k, label, ...(counts.find((c) => c.kind === k) || { n: 0 }) })), remark, settings: await salesSettings() });
});

r.get('/sales/rows', async (req, res) => {
  const { kind = 'so', q, from, to, limit = 500 } = req.query;
  const where = ['kind=?']; const p = [kind];
  if (from) { where.push('doc_date>=?'); p.push(from); }
  if (to) { where.push('doc_date<=?'); p.push(to); }
  if (q) { where.push('(doc_no LIKE ? OR dealer LIKE ? OR consignee LIKE ?)'); p.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  res.json(await all(`SELECT * FROM sales_rows WHERE ${where.join(' AND ')} ORDER BY doc_date DESC, id DESC LIMIT ?`, ...p, Math.min(Number(limit) || 500, 5000)));
});

r.post('/sales/upload', requireRole('mis'), async (req, res) => {
  const { kind, rows, mode, file } = req.body || {};
  const out = await saveSalesRows(kind, rows, { mode, batchName: file || now() });
  out.recomputed = (await recomputeSales()).updated;
  res.json(out);
});

r.post('/sales/recompute', requireRole('mis'), async (req, res) => res.json(await recomputeSales()));

r.delete('/sales/rows', requireRole(), async (req, res) => {
  const { kind, batch: b } = req.query;
  if (!KINDS[kind]) throw httpError(400, 'Choose a data type');
  const x = b ? await run('DELETE FROM sales_rows WHERE kind=? AND batch=?', kind, b) : await run('DELETE FROM sales_rows WHERE kind=?', kind);
  await recomputeSales();
  res.json({ deleted: x.changes });
});

r.get('/sales/batches', async (req, res) => res.json(await all('SELECT kind, batch, COUNT(*) n, MIN(doc_date) first, MAX(doc_date) last, MAX(created_at) uploaded FROM sales_rows GROUP BY kind, batch ORDER BY uploaded DESC LIMIT 100')));

r.get('/sales/settings', async (req, res) => res.json({ ...(await salesSettings()), targets: await targets() }));
r.put('/sales/settings', requireRole(), async (req, res) => {
  const b = req.body || {};
  if (b.windowDays != null) { const n = Number(b.windowDays); if (!(n >= 1 && n <= 60)) throw httpError(400, 'Window: 1 to 60 days'); await setSetting('sales_window_days', n); }
  if (b.windowStart) { if (!['enquiry', 'week'].includes(b.windowStart)) throw httpError(400, 'Window start: enquiry or week'); await setSetting('sales_window_start', b.windowStart); }
  if (b.targets) await setSetting('targets', JSON.stringify({ ...(await targets()), ...b.targets }));
  if (b.windowDays != null || b.windowStart) await recomputeSales();
  res.json({ ok: true });
});
async function targets() {
  const s = await setting('targets');
  return { ...config.targets, ...(s ? JSON.parse(s) : {}) };
}

/** Step-4 card of one enquiry: calculated values + the sales lines that matched. */
r.get('/enquiry/:id/step4', async (req, res) => {
  const rec = await get(`SELECT id, fields FROM records WHERE id=? AND process='crr'`, req.params.id);
  if (!rec) throw httpError(404, 'Enquiry not found');
  const f = JSON.parse(rec.fields || '{}');
  let s = await get('SELECT * FROM enquiry_sales WHERE record_id=?', rec.id);
  if (!s) { await recomputeSales([rec.id]); s = await get('SELECT * FROM enquiry_sales WHERE record_id=?', rec.id); }
  const lines = s ? await all(`SELECT * FROM sales_rows WHERE kind<>'cancel' AND consignee_key=? AND doc_date BETWEEN ? AND ? ORDER BY doc_date`, keyOf(f.consignee), s.window_from, s.window_to) : [];
  const cancels = s?.so_numbers ? await all(`SELECT * FROM sales_rows WHERE kind='cancel' AND doc_no IN (SELECT value FROM json_each(?))`, JSON.stringify(s.so_numbers.split(', '))) : [];
  const followups = await all('SELECT fu.*, u.name AS user_name FROM step_followups fu LEFT JOIN users u ON u.id=fu.user_id WHERE record_id=? ORDER BY step_code, followup_no', rec.id);
  const dealer = f.dealer ? await get('SELECT * FROM dealers WHERE name=?', f.dealer) : null;
  res.json({ sales: s, lines, cancels, followups, derived: derive(f), dealer });
});

// ---------------------------------------------------------------------------
// Dealers (CLIENT DETAILS) – also feeds the "dealer" drop-down
// ---------------------------------------------------------------------------
const DEALER_COLS = ['name', 'type', 'location', 'contact_no', 'email', 'contact_person', 'market', 'dream', 'active'];
r.get('/dealers', async (req, res) => res.json(await all('SELECT * FROM dealers ORDER BY name')));
r.post('/dealers', requireRole('sc'), async (req, res) => {
  const list = Array.isArray(req.body?.rows) ? req.body.rows : [req.body || {}];
  const stmts = [];
  for (const d of list) {
    const name = String(d.name || '').trim().toUpperCase();
    if (!name) continue;
    const v = DEALER_COLS.map((k) => (k === 'name' ? name : k === 'dream' ? (d.dream ? 1 : 0) : k === 'active' ? (d.active === 0 || d.active === false ? 0 : 1) : d[k] != null && d[k] !== '' ? String(d[k]).trim() : null));
    stmts.push([`INSERT INTO dealers(${DEALER_COLS.join(',')}, created_at) VALUES(${DEALER_COLS.map(() => '?').join(',')},?)
      ON CONFLICT(name) DO UPDATE SET ${DEALER_COLS.filter((k) => k !== 'name').map((k) => `${k}=excluded.${k}`).join(',')}`, ...v, now()]);
    stmts.push(['INSERT INTO masters(type, name, active) VALUES(?,?,?) ON CONFLICT(type, name) DO UPDATE SET active=excluded.active', 'dealer', name, v[8]]);
  }
  if (!stmts.length) throw httpError(400, 'Dealer name is required');
  await batch(stmts);
  res.json({ saved: stmts.length / 2 });
});
r.put('/dealers/:id', requireRole('sc'), async (req, res) => {
  const d = await get('SELECT * FROM dealers WHERE id=?', req.params.id);
  if (!d) throw httpError(404, 'Dealer not found');
  const b = req.body || {};
  for (const k of DEALER_COLS.filter((x) => x !== 'name' && x in b)) await run(`UPDATE dealers SET ${k}=? WHERE id=?`, k === 'dream' || k === 'active' ? (b[k] ? 1 : 0) : b[k] || null, d.id);
  if ('active' in b) await run(`UPDATE masters SET active=? WHERE type='dealer' AND name=?`, b.active ? 1 : 0, d.name);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Sheet migration for CRR (bulk, keeps codes, steps and follow-up history)
// ---------------------------------------------------------------------------
r.post('/import-crr', requireRole(), async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'Send rows: [...]');
  if (rows.length > 1000) throw httpError(400, 'Send at most 1000 rows per call');
  res.json(await fastImport('crr', rows));
});

// ---------------------------------------------------------------------------
// CRR reports (old BOTTLENECK tabs + Looker pages)
// ---------------------------------------------------------------------------
r.get('/reports/crr', async (req, res) => {
  const today = now().slice(0, 10);
  const fy = Number(today.slice(5, 7)) >= 4 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1;
  const from = req.query.from || `${fy}-04-01`;
  const to = req.query.to || `${fy + 1}-03-31`;
  const recs = await all(`SELECT r.id, r.code, r.status, r.stage, r.fields, es.amount, es.net_amount, es.remark, es.so_qty, es.so_date
    FROM records r LEFT JOIN enquiry_sales es ON es.record_id=r.id
    WHERE r.process='crr' AND json_extract(r.fields,'$.enquiry_date') BETWEEN ? AND ?`, from, to);
  const insts = await all(`SELECT si.record_id, si.step_code, si.planned_at, si.actual_at, si.state, si.result, si.follow_ups FROM step_instances si
    JOIN records r ON r.id=si.record_id WHERE r.process='crr' AND json_extract(r.fields,'$.enquiry_date') BETWEEN ? AND ?`, from, to);
  const by = {};
  for (const i of insts) (by[i.record_id] ||= {})[i.step_code] = i;
  const tg = await targets();
  const months = {};
  const scot = {}; const persons = {}; const dealers = {}; const sources = {};
  const weekly = {};
  for (const x of recs) {
    const f = JSON.parse(x.fields || '{}');
    const d = derive(f);
    const s = by[x.id] || {};
    const m = (months[d.month] ||= { month: d.month, enquiries: 0, meetings: 0, assigned: 0, negotiations: 0, sales: 0, amount: 0, followups: 0 });
    m.enquiries++;
    if (s.M1?.state === 'done') m.meetings++;
    if (s.L2?.state === 'done') m.assigned++;
    if (s.N3?.state === 'done') m.negotiations++;
    m.followups += s.N3?.follow_ups || 0;
    const sale = x.remark === 'SALE DONE';
    if (sale) { m.sales++; m.amount += x.amount || 0; }
    const k = d.scot_final || '(not met)';
    (scot[k] ||= { scot: k, n: 0, sales: 0 }).n++;
    if (sale) scot[k].sales++;
    const p = f.lead_assigned_to || '(not assigned)';
    const pp = (persons[p] ||= { person: p, leads: 0, negotiated: 0, sales: 0, amount: 0, pending: 0 });
    pp.leads++; if (s.N3?.state === 'done') pp.negotiated++; if (s.N3?.state === 'pending') pp.pending++;
    if (sale) { pp.sales++; pp.amount += x.amount || 0; }
    const dl = f.dealer || '-';
    const dd = (dealers[dl] ||= { dealer: dl, enquiries: 0, sales: 0, amount: 0 });
    dd.enquiries++; if (sale) { dd.sales++; dd.amount += x.amount || 0; }
    const src = f.source || '-';
    (sources[src] ||= { source: src, n: 0, sales: 0 }).n++;
    if (sale) sources[src].sales++;
    const w = (weekly[d.fy_week] ||= { week: d.fy_week, range: d.week_range, enquiries: 0, sales: 0, amount: 0 });
    w.enquiries++; if (sale) { w.sales++; w.amount += x.amount || 0; }
  }
  const total = recs.length;
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  res.json({
    from, to, targets: tg,
    totals: {
      enquiries: total,
      sales: recs.filter((x) => x.remark === 'SALE DONE').length,
      amount: recs.reduce((s, x) => s + (x.remark === 'SALE DONE' ? x.amount || 0 : 0), 0),
      open: recs.filter((x) => x.status === 'Open').length,
      np_pct: pct(recs.filter((x) => (JSON.parse(x.fields).scot_type || '') === 'NP').length, total),
    },
    months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
    scot: Object.values(scot).sort((a, b) => b.n - a.n).map((s) => ({ ...s, pct: pct(s.n, total) })),
    persons: Object.values(persons).sort((a, b) => b.leads - a.leads),
    dealers: Object.values(dealers).sort((a, b) => b.amount - a.amount || b.enquiries - a.enquiries).slice(0, 50),
    sources: Object.values(sources).sort((a, b) => b.n - a.n),
    weeks: Object.values(weekly).sort((a, b) => b.week.localeCompare(a.week)),
  });
});

/** Rescue list: enquiries whose waiting step is overdue, oldest first (sheet: rescue sheets). */
r.get('/reports/crr/overdue', async (req, res) => {
  const steps = Object.fromEntries((await stepsOf('crr')).map((s) => [s.code, s]));
  const rows = await all(`SELECT si.id, si.step_code, si.planned_at, si.follow_ups, r.id record_id, r.code, r.title, r.fields FROM step_instances si
    JOIN records r ON r.id=si.record_id WHERE r.process='crr' AND si.state='pending' AND si.planned_at < ? ORDER BY si.planned_at LIMIT 1000`, now());
  res.json(rows.map((x) => {
    const f = JSON.parse(x.fields || '{}');
    return { ...x, fields: undefined, step: steps[x.step_code]?.name, dealer: f.dealer, consignee: f.consignee, lead: f.lead_assigned_to, scot: f.scot_type, enquiry_date: f.enquiry_date, ...fyInfo(f.enquiry_date) };
  }));
});

export default r;
