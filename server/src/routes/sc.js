// FMS-31 CRR routes: the sheet tabs (FMS grid, ECS form list, Data log, sales tabs, CLIENT DETAILS),
// inline editing of the manual columns, bulk upload, bottleneck reports.
import { Router } from 'express';
import config from '../../project.config.js';
import { all, get, run, batch, now, setting, setSetting, httpError } from '../db.js';
import { requireAuth, requireRole } from '../auth.js';
import { KINDS, saveSalesRows, addSalesRow, updateSalesRow, listSalesRows, recomputeSales } from '../sales.js';
import { FMS_COLUMNS, FMS_EDIT, SALES_TABS, stepColumns, sheetTotals, K } from '../sheet.js';
import { fastImport } from '../importer.js';
import { H4_KINDS, rebuildOpenOrder, openOrderSheet, openOrderReports, setOpenManual, autoCrrNbd, soReports, openOrderFrom, rules, RULE_DEFAULTS } from '../helpers.js';
import { crossSell } from '../phase2.js';
import { scotSheet, setCall, setNote, importScot } from '../scot.js';
import { parties, callList, saveCall, updateCall, listCalls, erpUpload, uploadLog, summary, UPLOAD_TYPES, CALL_OPTIONS } from '../crr.js';
import { partyAnalysis, orderDispatchReport, weeklyPivots, shadeSummary } from '../h3.js';
import { stepsOf, updateRecord, syncScot, parseRecord } from '../fms.js';

const r = Router();
r.use(requireAuth);
const canEdit = requireRole('sc');

r.get('/fms/meta', (req, res) => res.json({ columns: FMS_COLUMNS, edit: FMS_EDIT, sales: SALES_TABS }));

// ---------------------------------------------------------------------------
// FMS - 31 CRR tab: every column A … BO, sheet row numbers kept
// ---------------------------------------------------------------------------
async function totals() {
  const order = await all(`SELECT r.id, json_extract(es.cols,'$.AU') AU, json_extract(es.cols,'$.AM') AM, json_extract(es.cols,'$.AN') AN, json_extract(es.cols,'$.FYW') FYW
    FROM records r LEFT JOIN enquiry_sales es ON es.record_id=r.id WHERE r.process='crr' ORDER BY r.created_at, r.id`);
  const w = new Map((await all(`SELECT json_extract(cols,'$.M') k, SUM(amount) a FROM sales_rows WHERE kind='so' GROUP BY 1`)).map((x) => [String(x.k || '').toUpperCase(), x.a]));
  const m = new Map((await all(`SELECT json_extract(cols,'$.L') k, SUM(amount) a FROM sales_rows WHERE kind='so' GROUP BY 1`)).map((x) => [x.k, x.a]));
  sheetTotals(order, { get: (k) => w.get(String(k || '').toUpperCase()) }, m);
  return new Map(order.map((x, i) => [x.id, { row: i + 9, AV: x.AV, AY: x.AY, AZ: x.AZ }]));
}

function cellsOf(rec, insts, es, tot, dream, today) {
  const f = rec.fields;
  const st = stepColumns(insts, today);
  const sc = es ? JSON.parse(es.cols || '{}') : {};
  const ab = st.FU > 0 ? f.next_followup_date || '' : '';
  return {
    id: rec.id, row: tot?.row, code: rec.code, status: rec.status, stage: rec.stage, ids: st.ids, pending: st.pending,
    A: rec.created_at, B: f.enquiry_date, C: rec.code, D: f.dealer, E: f.consignee, F: f.requirement, G: f.category, H: f.location, I: f.type,
    J: f.quality, K: f.erf, L: f.lhb, M: f.source,
    N: st.N, O: st.O, P: st.P, Q: st.Q, R: f.scot_type || '', S: f.runs || '', T: f.lead_assigned_to || '',
    U: st.U, V: st.V, W: st.W, X: st.X, Y: st.Y, Z: st.Z, AA: st.AA, AB: ab, FU: st.FU, AC: ab ? 'PF' : (f.scot_type_3 || ''), AD: st.AD,
    ...sc, AK: f.comment || '', AQ: dream.has(K(f.consignee)) ? 'YES' : '', AV: tot?.AV ?? '', AY: tot?.AY ?? '', AZ: tot?.AZ ?? '',
    BA: f.only_s1_date || '', BL: f.last_order_date || '', BN: f.pi_followup_date || '', BO: f.c7d7_sales || '',
  };
}

async function fmsRows(where, params, { limit, offset, order = 'DESC' }) {
  const recs = (await all(`SELECT * FROM records WHERE ${where} ORDER BY created_at ${order === 'ASC' ? 'ASC' : 'DESC'}, id ${order === 'ASC' ? 'ASC' : 'DESC'} LIMIT ? OFFSET ?`, ...params, limit, offset)).map(parseRecord);
  if (!recs.length) return [];
  const ids = JSON.stringify(recs.map((x) => x.id));
  const insts = await all('SELECT * FROM step_instances WHERE record_id IN (SELECT value FROM json_each(?))', ids);
  const es = Object.fromEntries((await all('SELECT record_id, cols FROM enquiry_sales WHERE record_id IN (SELECT value FROM json_each(?))', ids)).map((x) => [x.record_id, x]));
  const tot = await totals();
  const dream = new Set((await all(`SELECT name FROM masters WHERE type='dream_client' AND active=1`)).map((x) => K(x.name)));
  const by = {};
  for (const i of insts) (by[i.record_id] ||= []).push(i);
  const today = now();
  return recs.map((x) => cellsOf(x, by[x.id], es[x.id], tot.get(x.id), dream, today));
}

r.get('/fms/crr', async (req, res) => {
  const { status = 'all', q, month, from, to, page = 1, size = 100, order = 'DESC', step } = req.query;
  const where = [`process='crr'`]; const p = [];
  if (status === 'open') where.push(`status='Open'`);
  if (status === 'closed') where.push(`status<>'Open'`);
  if (month) { where.push(`substr(json_extract(fields,'$.enquiry_date'),1,7)=?`); p.push(month); }
  if (from) { where.push(`json_extract(fields,'$.enquiry_date')>=?`); p.push(from); }
  if (to) { where.push(`json_extract(fields,'$.enquiry_date')<=?`); p.push(to); }
  if (q) { where.push(`(code LIKE ? OR fields LIKE ?)`); p.push(`%${q}%`, `%${q}%`); }
  if (step) { where.push(`id IN (SELECT record_id FROM step_instances WHERE step_code=? AND state='pending')`); p.push(step); }
  const total = (await get(`SELECT COUNT(*) n FROM records WHERE ${where.join(' AND ')}`, ...p)).n;
  const n = size === 'all' ? 10000 : Math.min(+size || 100, 1000);
  res.json({ total, page: +page, size: n, rows: await fmsRows(where.join(' AND '), p, { limit: n, offset: (Math.max(1, +page) - 1) * n, order }) });
});

r.get('/fms/crr/:id', async (req, res) => {
  const row = (await fmsRows(`id=? AND process='crr'`, [Number(req.params.id)], { limit: 1, offset: 0 }))[0];
  if (!row) throw httpError(404, 'Enquiry not found');
  row.followups = await all('SELECT fu.*, u.name AS user_name FROM step_followups fu LEFT JOIN users u ON u.id=fu.user_id WHERE record_id=? ORDER BY followup_no', row.id);
  res.json(row);
});

/** Typing in a manual column of the sheet (SCOT TYPE, Runs, LEAD ASSIGNED TO, AK, BA, BL, BN, BO). */
r.put('/fms/crr/:id/cell', canEdit, async (req, res) => {
  const { col, value } = req.body || {};
  const key = FMS_EDIT[col];
  if (!key) throw httpError(400, 'This column is calculated – it cannot be typed');
  const id = Number(req.params.id);
  await updateRecord('crr', id, { [key]: value ?? '' }, req.user);
  if (key === 'scot_type') await syncScot(id, req.user);
  await recomputeSales([id]);
  res.json((await fmsRows('id=?', [id], { limit: 1, offset: 0 }))[0]);
});

// ---------------------------------------------------------------------------
// Sales tabs: ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0
// ---------------------------------------------------------------------------
r.get('/fms/sales/:kind', async (req, res) => {
  const { q, month, page = 1, size = 500 } = req.query;
  const n = Math.min(+size || 500, 5000);
  res.json(await listSalesRows(req.params.kind, { q, month, limit: n, offset: (Math.max(1, +page) - 1) * n }));
});
/** after rows of a tab change: helper sheets first (OPEN ORDER from H4, CRR/NBD of new SOs), then Step-4 */
async function afterWrite(kind) {
  if (H4_KINDS.includes(kind)) await rebuildOpenOrder();
  if (kind === 'so' || kind === 'sohist') await autoCrrNbd();
  if (kind === 'booking') await refillPacking();
  if (!['so', 'open', 'cutreel', 'cancel', ...H4_KINDS].includes(kind)) return { updated: 0 }; // only these feed Step-4
  return recomputeSales();
}
/** packing data C / D (party / consignee) come from the booking of the order no (K) */
async function refillPacking() {
  const b = new Map(); for (const x of await all(`SELECT doc_no, dealer, consignee FROM sales_rows WHERE kind='booking'`)) if (!b.has(K(x.doc_no))) b.set(K(x.doc_no), x);
  const upd = [];
  for (const x of await all(`SELECT id, cols FROM sales_rows WHERE kind='packing' AND (dealer IS NULL OR dealer='')`)) {
    const c = JSON.parse(x.cols || '{}'); const m = b.get(K(c.K)); if (!m) continue;
    c.C = m.dealer; c.D = m.consignee; c.S = `${c.Q}-${m.dealer}-${m.consignee}`;
    upd.push(['UPDATE sales_rows SET dealer=?, consignee=?, consignee_key=?, cols=? WHERE id=?', m.dealer, m.consignee, K(m.consignee), JSON.stringify(c), x.id]);
  }
  await batch(upd);
}
r.post('/fms/sales/:kind', canEdit, async (req, res) => {
  const row = await addSalesRow(req.params.kind, req.body || {});
  await afterWrite(req.params.kind);
  res.json(row);
});
r.post('/fms/sales/:kind/bulk', canEdit, async (req, res) => {
  const { rows, mode, file } = req.body || {};
  const out = await saveSalesRows(req.params.kind, rows, { mode, batchName: file || `Upload ${now()}` });
  out.recomputed = (await afterWrite(req.params.kind)).updated;
  res.json(out);
});
r.put('/fms/sales/:kind/:id', canEdit, async (req, res) => {
  const row = await updateSalesRow(req.params.kind, Number(req.params.id), req.body || {});
  await afterWrite(req.params.kind);
  res.json(row);
});
r.delete('/fms/sales/:kind/:id', requireRole(), async (req, res) => {
  await run('DELETE FROM sales_rows WHERE id=? AND kind=?', Number(req.params.id), req.params.kind);
  await afterWrite(req.params.kind);
  res.json({ ok: true });
});
r.post('/fms/recompute', canEdit, async (req, res) => res.json(await recomputeSales()));
r.get('/fms/sales-summary', async (req, res) => res.json({
  kinds: (await all('SELECT kind, COUNT(*) n, MAX(doc_date) last FROM sales_rows GROUP BY kind')).map((x) => ({ ...x, title: KINDS[x.kind] })),
  remark: await all('SELECT remark, COUNT(*) n, SUM(amount) amount FROM enquiry_sales GROUP BY remark'),
}));

// ---------------------------------------------------------------------------
// CLIENT DETAILS (dealers) – also feeds the DEALER NAME list of the form
// ---------------------------------------------------------------------------
const DEALER_COLS = ['name', 'type', 'location', 'contact_no', 'email', 'contact_person', 'market', 'dream', 'active'];
r.get('/dealers', async (req, res) => res.json(await all('SELECT * FROM dealers ORDER BY name')));
r.post('/dealers', canEdit, async (req, res) => {
  const list = Array.isArray(req.body?.rows) ? req.body.rows : [req.body || {}];
  const stmts = [];
  for (const d of list) {
    const name = String(d.name || '').trim().toUpperCase();
    if (!name) continue;
    const v = DEALER_COLS.map((k) => (k === 'name' ? name : k === 'dream' ? (d.dream ? 1 : 0) : k === 'active' ? (d.active === 0 || d.active === false ? 0 : 1) : d[k] != null && d[k] !== '' ? String(d[k]).trim() : null));
    // a later row without details does not wipe details already saved
    stmts.push([`INSERT INTO dealers(${DEALER_COLS.join(',')}, created_at) VALUES(${DEALER_COLS.map(() => '?').join(',')},?)
      ON CONFLICT(name) DO UPDATE SET ${DEALER_COLS.filter((k) => !['name', 'dream', 'active'].includes(k)).map((k) => `${k}=COALESCE(excluded.${k}, ${k})`).join(',')}, active=excluded.active`, ...v, now()]);
    stmts.push(['INSERT INTO masters(type, name, active) VALUES(?,?,?) ON CONFLICT(type, name) DO UPDATE SET active=excluded.active', 'dealer', name, v[8]]);
  }
  if (!stmts.length) throw httpError(400, 'Dealer name is required');
  await batch(stmts);
  res.json({ saved: stmts.length / 2 });
});
r.put('/dealers/:id', canEdit, async (req, res) => {
  const d = await get('SELECT * FROM dealers WHERE id=?', req.params.id);
  if (!d) throw httpError(404, 'Dealer not found');
  const b = req.body || {};
  for (const k of DEALER_COLS.filter((x) => x !== 'name' && x in b)) await run(`UPDATE dealers SET ${k}=? WHERE id=?`, k === 'dream' || k === 'active' ? (b[k] ? 1 : 0) : b[k] || null, d.id);
  if ('active' in b) await run(`UPDATE masters SET active=? WHERE type='dealer' AND name=?`, b.active ? 1 : 0, d.name);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Sheet migration
// ---------------------------------------------------------------------------
r.post('/import-crr', requireRole(), async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'Send rows: [...]');
  if (rows.length > 1000) throw httpError(400, 'Send at most 1000 rows per call');
  res.json(await fastImport('crr', rows));
});
/** Remove every enquiry, step and sales row before a fresh import of the sheet (admin only). */
r.post('/import-crr/reset', requireRole(), async (req, res) => {
  if (req.body?.confirm !== 'DELETE ALL CRR DATA') throw httpError(400, 'Confirmation text missing');
  for (const sql of [`DELETE FROM step_instances WHERE record_id IN (SELECT id FROM records WHERE process='crr')`, 'DELETE FROM step_followups', 'DELETE FROM enquiry_sales',
    `DELETE FROM activity WHERE record_id IN (SELECT id FROM records WHERE process='crr')`, `DELETE FROM records WHERE process='crr'`, 'DELETE FROM sales_rows']) await run(sql);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// BOTTLENECK tab (old BOTTLENECK sheets + Looker pages)
// ---------------------------------------------------------------------------
async function targets() {
  const s = await setting('targets');
  return { ...config.targets, ...(s ? JSON.parse(s) : {}) };
}
r.get('/fms/targets', async (req, res) => res.json(await targets()));
r.put('/fms/targets', requireRole(), async (req, res) => { await setSetting('targets', JSON.stringify({ ...(await targets()), ...(req.body || {}) })); res.json({ ok: true }); });

r.get('/reports/crr', async (req, res) => {
  const today = now().slice(0, 10);
  const fy = Number(today.slice(5, 7)) >= 4 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1;
  const from = req.query.from || `${fy}-04-01`;
  const to = req.query.to || `${fy + 1}-03-31`;
  const recs = await all(`SELECT r.id, r.status, r.fields, es.amount, es.remark, es.cols FROM records r LEFT JOIN enquiry_sales es ON es.record_id=r.id
    WHERE r.process='crr' AND json_extract(r.fields,'$.enquiry_date') BETWEEN ? AND ?`, from, to);
  const insts = await all(`SELECT si.record_id, si.step_code, si.state, si.follow_ups FROM step_instances si JOIN records r ON r.id=si.record_id
    WHERE r.process='crr' AND json_extract(r.fields,'$.enquiry_date') BETWEEN ? AND ?`, from, to);
  const by = {};
  for (const i of insts) (by[i.record_id] ||= {})[i.step_code] = i;
  const months = {}; const scot = {}; const persons = {}; const dealers = {}; const sources = {}; const weekly = {};
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  for (const x of recs) {
    const f = JSON.parse(x.fields || '{}'); const c = JSON.parse(x.cols || '{}'); const s = by[x.id] || {};
    const month = String(f.enquiry_date).slice(0, 7);
    const m = (months[month] ||= { month, enquiries: 0, meetings: 0, assigned: 0, negotiations: 0, sales: 0, amount: 0, followups: 0 });
    const sale = x.remark === 'SALE DONE';
    m.enquiries++; if (s.M1?.state === 'done') m.meetings++; if (s.L2?.state === 'done') m.assigned++; if (s.N3?.state === 'done') m.negotiations++;
    m.followups += s.N3?.follow_ups || 0; if (sale) { m.sales++; m.amount += x.amount || 0; }
    const k = f.scot_type || '(blank)';
    (scot[k] ||= { scot: k, n: 0, sales: 0 }).n++; if (sale) scot[k].sales++;
    const p = c.AR || f.lead_assigned_to || '(blank)';
    const pp = (persons[p] ||= { person: p, leads: 0, negotiated: 0, sales: 0, amount: 0, pending: 0 });
    pp.leads++; if (s.N3?.state === 'done') pp.negotiated++; if (s.N3?.state === 'pending') pp.pending++; if (sale) { pp.sales++; pp.amount += x.amount || 0; }
    const dd = (dealers[f.dealer || '-'] ||= { dealer: f.dealer || '-', enquiries: 0, sales: 0, amount: 0 });
    dd.enquiries++; if (sale) { dd.sales++; dd.amount += x.amount || 0; }
    (sources[f.source || '-'] ||= { source: f.source || '-', n: 0, sales: 0 }).n++; if (sale) sources[f.source || '-'].sales++;
    const w = (weekly[c.AM || '-'] ||= { week: c.AM || '-', range: c.AL || '', enquiries: 0, sales: 0, amount: 0 });
    w.enquiries++; if (sale) { w.sales++; w.amount += x.amount || 0; }
  }
  const total = recs.length;
  res.json({
    from, to, targets: await targets(),
    totals: { enquiries: total, sales: recs.filter((x) => x.remark === 'SALE DONE').length, amount: recs.reduce((s, x) => s + (x.remark === 'SALE DONE' ? x.amount || 0 : 0), 0),
      open: recs.filter((x) => x.status === 'Open').length, np_pct: pct(recs.filter((x) => JSON.parse(x.fields).scot_type === 'NP').length, total) },
    months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
    scot: Object.values(scot).sort((a, b) => b.n - a.n).map((s) => ({ ...s, pct: pct(s.n, total) })),
    persons: Object.values(persons).sort((a, b) => b.leads - a.leads),
    dealers: Object.values(dealers).sort((a, b) => b.amount - a.amount || b.enquiries - a.enquiries).slice(0, 50),
    sources: Object.values(sources).sort((a, b) => b.n - a.n),
    weeks: Object.values(weekly).sort((a, b) => b.week.localeCompare(a.week)),
  });
});

// ---------------------------------------------------------------------------
// SC - CRR DECK (the old Looker Studio report): raw rows, the browser builds every page from them
// ---------------------------------------------------------------------------
const DECK_C7 = { 'Dec.25': 0, 'Jan.26': 69, 'Feb.26': 25, 'Mar.26': 21, 'Apr.26': 28, 'May.26': 17, 'Jun.26': 32, 'Jul.26': 20, 'Aug.26': 23, 'Sep.26': 20, 'Oct.26': 59, 'Nov.26': 91, 'Dec.26': 18 };
async function deckSettings() {
  const t = await setting('deck_targets'); const c = await setting('deck_c7');
  return { targets: t ? JSON.parse(t) : {}, c7: c ? JSON.parse(c) : DECK_C7 };
}
const d10 = (v) => (v ? String(v).slice(0, 10) : '');
// ---------------------------------------------------------------------------
// Helper sheets: H4 OPEN ORDER and H5 ORDER SO (helpers.js)
// ---------------------------------------------------------------------------
r.get('/helpers/open-order', async (req, res) => res.json({ rows: await openOrderSheet(), from: await openOrderFrom() }));
r.put('/helpers/open-order/manual', canEdit, async (req, res) => {
  // one order { uid, reco, direct_cancel } or many { items: [...] } (first import from the old sheet)
  const items = Array.isArray(req.body?.items) ? req.body.items : [req.body || {}];
  if (items.some((x) => !x.uid)) throw httpError(400, 'UID missing');
  for (const x of items) await setOpenManual(x.uid, x, req.user?.name);
  await rebuildOpenOrder(); await recomputeSales();
  res.json({ ok: true });
});
r.get('/helpers/open-order/reports', async (req, res) => res.json(await openOrderReports()));
r.get('/settings/rules', async (req, res) => res.json({ rules: await rules(), defaults: RULE_DEFAULTS }));
r.put('/settings/rules', requireRole(), async (req, res) => {
  const b = req.body || {}; const out = {};
  for (const [k, d] of Object.entries(RULE_DEFAULTS)) if (k in b && b[k] !== '' && b[k] != null) out[k] = typeof d === 'number' ? Number(b[k]) : String(b[k]);
  await setSetting('rules', JSON.stringify(out));
  await run(`DELETE FROM settings WHERE key='open_order_from'`);
  await autoCrrNbd(); await rebuildOpenOrder(); await recomputeSales();
  res.json({ ok: true, rules: await rules() });
});
r.get('/helpers/crosssell', async (req, res) => {
  // default START / STOP DATE = the previous full month (potential is per month)
  const t = new Date(`${now().slice(0, 7)}-01T00:00:00Z`); const last = new Date(t - 864e5); const first = `${last.toISOString().slice(0, 7)}-01`;
  res.json(await crossSell({ from: req.query.from || first, to: req.query.to || last.toISOString().slice(0, 10), dealer: req.query.dealer || '' }));
});
r.get('/helpers/scot', async (req, res) => res.json(await scotSheet({ month: req.query.month })));
r.put('/helpers/scot/call', canEdit, async (req, res) => { await setCall(req.body || {}, req.user?.name); res.json({ ok: true }); });
r.post('/helpers/scot/import', requireRole(), async (req, res) => res.json(await importScot(req.body?.table || [], req.user?.name)));
r.put('/helpers/scot/note', canEdit, async (req, res) => { await setNote(req.body?.consignee_key, req.body?.remarks, req.user?.name); res.json({ ok: true }); });
r.get('/helpers/h3/party', async (req, res) => res.json(await partyAnalysis({ dealer: req.query.dealer || 'ALL', consignee: req.query.consignee || 'ALL' })));
r.get('/helpers/h3/order-dispatch', async (req, res) => res.json(await orderDispatchReport()));
r.get('/helpers/h3/weekly', async (req, res) => res.json(await weeklyPivots({ fy: req.query.fy })));
r.get('/helpers/h3/shade', async (req, res) => res.json(await shadeSummary({ shade: req.query.shade || 'GOLDEN YELLOW' })));
r.get('/helpers/so/reports', async (req, res) => res.json(await soReports()));

// ---- CRR WebApp (blueprint T1 – T7)
r.get('/crr/parties', async (req, res) => res.json(await parties()));
r.get('/crr/call-list', async (req, res) => res.json(await callList({ mode: req.query.mode })));
r.get('/crr/calls', async (req, res) => res.json({ rows: await listCalls(req.query), options: CALL_OPTIONS }));
r.post('/crr/calls', canEdit, async (req, res) => res.json(await saveCall(req.body || {}, req.user)));
r.put('/crr/calls/:id', canEdit, async (req, res) => res.json(await updateCall(Number(req.params.id), req.body || {}, req.user)));
r.delete('/crr/calls/:id', requireRole(), async (req, res) => { await run('DELETE FROM calls WHERE id=?', Number(req.params.id)); res.json({ ok: true }); });
r.get('/crr/summary', async (req, res) => res.json(await summary(req.query)));
r.get('/crr/upload', async (req, res) => res.json({ types: UPLOAD_TYPES, log: await uploadLog() }));
r.post('/crr/upload', canEdit, async (req, res) => {
  const out = await erpUpload(req.body || {});
  if (out.added) out.recomputed = (await afterWrite(req.body.kind)).updated;
  res.json(out);
});

r.get('/deck/data', async (req, res) => {
  const rows = await fmsRows(`process='crr'`, [], { limit: 100000, offset: 0, order: 'ASC' });
  const e = rows.map((x) => ({
    c: x.C, d: d10(x.B), dl: x.D || '', cn: x.E || '', erf: x.K || '', src: x.M || '', ty: x.I || '', m: d10(x.O), l: d10(x.V), n: d10(x.Z), s4: d10(x.BG),
    scot: x.R || '', crr: x.AP || '', sp: x.AR || '', ao: x.AS || '', sd: x.AE === 'SALE DONE' ? 1 : 0, ok: x.AV === 'OK' ? 1 : 0,
    ag: +x.AG || 0, bj: +x.BJ || 0, bh: +x.BH || 0, bi: +x.BI || 0, bk: +x.BK || 0, np: d10(x.N), yp: d10(x.Y), ab: d10(x.AB), st: x.status,
  }));
  const sales = async (kind, cols) => (await all('SELECT cols FROM sales_rows WHERE kind=? ORDER BY doc_date, id', kind))
    .map((x) => { const o = JSON.parse(x.cols || '{}'); return cols.map((k) => (k === 'A' ? d10(o.A) : o[k] ?? '')); });
  res.json({
    e,
    so: await sales('so', ['A', 'C', 'F', 'K', 'P', 'Q']),
    open: await sales('open', ['A', 'B', 'D', 'E', 'F', 'G', 'H', 'J', 'K', 'N', 'O']),
    cut: await sales('cutreel', ['A', 'J']),
    cancel: await sales('cancel', ['A', 'F']),
    today: now().slice(0, 10),
    ...(await deckSettings()),
  });
});
r.get('/deck/settings', async (req, res) => res.json(await deckSettings()));
r.put('/deck/settings', requireRole(), async (req, res) => {
  const { targets, c7 } = req.body || {};
  if (targets) await setSetting('deck_targets', JSON.stringify(targets));
  if (c7) await setSetting('deck_c7', JSON.stringify(c7));
  res.json(await deckSettings());
});

export default r;
