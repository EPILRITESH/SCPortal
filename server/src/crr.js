// =============================================================================
//  CRR WebApp blueprint (T1 – T7): party master, today's call list, call entry, ERP upload, summary cards.
//  Everything reads the same tables as the FMS-31 and helper sheets – no second copy of any data.
//    T2 party master   = 'consignee data' rows (sales_rows kind 'consignee', columns A … K)
//    T3 call list      = SCOT sheet row + pending order qty + latest call
//    T4 call entry     = table calls (also writes the SCOT calling cell of that day)
//    T1 ERP upload     = fill blank lines, pivot lines per order no, date window, skip order nos already loaded
//    T7 summary        = enquiries, pending follow-ups, delayed steps, sale done %, sales, calls
// =============================================================================
import { all, get, run, now, httpError } from './db.js';
import config from '../project.config.js';
import { K, addDays, ymd, SALES_TABS } from './sheet.js';
import { rules } from './helpers.js';
import { scotSheet, setCall } from './scot.js';
import { saveSalesRows } from './sales.js';

const J = (s) => JSON.parse(s || '{}');
const n = (v) => { const x = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const today = () => now().slice(0, 10);

export const CALL_OPTIONS = {
  status: ['Connected', 'Busy', 'No answer', 'WhatsApp sent'],
  scot: ['PF', 'PR', 'NP', 'NO'],
  shade: ['Natural', 'Golden Yellow', 'Cadbury Brown'],
  qc: ['Wet material', 'Reel damage', 'Loading', 'Loose winding', 'Delamination', 'Weight'],
};

// ---------------------------------------------------------------------------- T2 · party master
/** consignee data rows + dealer contact + BF / GSM / shade from the order history (booking data) */
export async function parties() {
  const R = await rules();
  const from = addDays(today(), -(+R.bfgsm_days || 180));
  const book = await all(`SELECT consignee_key k, json_extract(cols,'$.F') bf, json_extract(cols,'$.G') gsm, json_extract(cols,'$.I') color FROM sales_rows WHERE kind='booking' AND doc_date>=?`, from);
  const hist = new Map(); const add = (k, f, v) => { if (v == null || v === '') return; const key = `${k}|${f}`; if (!hist.has(key)) hist.set(key, new Set()); hist.get(key).add(String(v).trim()); };
  for (const b of book) { add(b.k, 'bf', b.bf); add(b.k, 'gsm', b.gsm); add(b.k, 'shade', b.color); }
  const dl = new Map((await all('SELECT name, type, location, contact_no, contact_person FROM dealers')).map((d) => [K(d.name), d]));
  const dc = new Set((await all(`SELECT consignee_key k FROM sales_rows WHERE kind='dc'`)).map((x) => x.k));
  const sdc = new Set((await all(`SELECT consignee_key k FROM sales_rows WHERE kind='superdc'`)).map((x) => x.k));
  const rows = await all(`SELECT id, consignee_key k, cols FROM sales_rows WHERE kind='consignee' ORDER BY consignee`);
  return rows.map(({ id, k, cols }) => {
    const c = J(cols); const d = dl.get(K(c.B));
    const list = (f) => [...(hist.get(`${k}|${f}`) || [])].sort((a, b) => (+a || 0) - (+b || 0) || a.localeCompare(b));
    return {
      id, k, consignee: c.A || '', dealer: c.B || '', type: c.C || d?.type || '', phone: c.D || '', email: c.E || '', person: c.F || '', market: c.G || '',
      dc_client: c.H || (sdc.has(k) ? 'SUPER DC' : dc.has(k) ? 'DC' : ''), location: c.I || d?.location || '', capacity: c.J ?? '', call_time: c.K || '',
      dealer_phone: d?.contact_no || '', dealer_person: d?.contact_person || '',
      bf: list('bf'), gsm: list('gsm'), shade: list('shade'),
    };
  });
}

// ---------------------------------------------------------------------------- T3 · today's call list
export async function callList({ mode = 'today' } = {}) {
  const R = await rules(); const t = today(); const gap = +R.call_gap_days || 7;
  const [{ rows: scot }, party] = await Promise.all([scotSheet({}), parties()]);
  const pm = new Map(party.map((p) => [p.k, p]));
  // pending order qty = orders − dispatch, from the start of the order window (Settings → Rules: open orders from) up to today
  const from = R.open_order_from || '2026-04-01';
  const so = new Map((await all(`SELECT consignee_key k, SUM(qty) q FROM sales_rows WHERE kind IN ('so','sohist') AND doc_date>=? AND doc_date<=? GROUP BY 1`, from, t)).map((x) => [x.k, n(x.q)]));
  const ds = new Map((await all(`SELECT consignee_key k, SUM(qty) q FROM sales_rows WHERE kind='dispatch' AND doc_date>=? AND doc_date<=? GROUP BY 1`, from, t)).map((x) => [x.k, n(x.q)]));
  // last bill: date + qty of that date
  const lastBill = new Map((await all(`SELECT s.consignee_key k, s.doc_date d, SUM(s.qty) q FROM sales_rows s JOIN (SELECT consignee_key, MAX(doc_date) m FROM sales_rows WHERE kind='dispatch' GROUP BY 1) x
    ON x.consignee_key=s.consignee_key AND x.m=s.doc_date WHERE s.kind='dispatch' GROUP BY 1, 2`)).map((x) => [x.k, x]));
  // latest call per party
  const last = new Map((await all(`SELECT c.* FROM calls c JOIN (SELECT consignee_key, MAX(id) m FROM calls GROUP BY 1) x ON x.m=c.id`)).map((c) => [c.consignee_key, c]));
  const out = scot.map((s) => {
    const p = pm.get(s.k) || {}; const lc = last.get(s.k); const lb = lastBill.get(s.k);
    const pending = Math.max((so.get(s.k) || 0) - (ds.get(s.k) || 0), 0);
    const pct = s.I ? Math.round((pending / s.I) * 100) : null;
    const next = lc?.next_date || '';
    const calledToday = lc?.call_date === t;
    const active = s.MI === 'REGULAR' || s.MI === 'RED CLIENT' || s.I > 0;
    const why = next && next <= t ? 'Follow-up due' : !next && active && (!lc || lc.call_date <= addDays(t, -gap)) ? (lc ? `No call for ${gap}+ days` : 'Never called') : '';
    return {
      k: s.k, id: p.id, dealer: s.C, consignee: s.D, type: s.F, dc: s.E, mi: s.MI,
      contact: p.person || s.H || '', phone: p.phone || s.G || '', call_time: p.call_time || '', location: p.location || '',
      avg: s.I, pending, pct, red: pct != null && pct > (+R.pending_red_pct || 100), open: s.O,
      last_order: s.Q, last_dispatch: lb?.d || s.R || '', last_dispatch_qty: lb ? n(lb.q) : null, freq: s.T,
      outstanding: s.Y, credit: s.X, qc: lc?.qc_complaint || s.Z || '', remark: lc?.feedback || s.AA || '',
      last_call: lc ? { date: lc.call_date, status: lc.status, scot: lc.scot_code, by: lc.caller_name } : null,
      next, called_today: calledToday, why,
    };
  });
  const list = mode === 'all' ? out : mode === 'called' ? out.filter((r) => r.called_today) : out.filter((r) => r.why && !r.called_today);
  // follow-ups due first (oldest first), then the party whose last order is oldest
  list.sort((a, b) => (b.why === 'Follow-up due') - (a.why === 'Follow-up due') || (a.next || '9').localeCompare(b.next || '9') || (a.last_order || '0').localeCompare(b.last_order || '0'));
  return { today: t, mode, rows: list, counts: { today: out.filter((r) => r.why && !r.called_today).length, called: out.filter((r) => r.called_today).length, all: out.length }, rules: { gap, red: +R.pending_red_pct || 100, from }, options: CALL_OPTIONS };
}

// ---------------------------------------------------------------------------- T4 · call entry
function checkCall(b) {
  if (!b.consignee_key) throw httpError(400, 'Party is required');
  if (!CALL_OPTIONS.status.includes(b.status)) throw httpError(400, 'Call status is required');
  if (!String(b.feedback || '').trim()) throw httpError(400, 'Feedback is required');
  for (const [f, list] of [['scot_code', 'scot'], ['shade', 'shade'], ['qc_complaint', 'qc']]) if (b[f] && !CALL_OPTIONS[list].includes(b[f])) throw httpError(400, `Unknown ${f.replace('_', ' ')}`);
  if (!b.enquiry && !b.enquiry_id && !ymd(b.next_date)) throw httpError(400, 'Next follow-up date is required when there is no enquiry');
}
async function mirrorScot(c, by) {
  // the SCOT sheet calling cell of that day: SCOT code, else 'Calling'; remark = feedback
  await setCall({ consignee_key: c.consignee_key, date: c.call_date, status: c.scot_code || 'Calling', remark: c.feedback }, by);
}
export async function saveCall(b, user) {
  checkCall(b);
  const p = await get(`SELECT consignee, dealer FROM sales_rows WHERE kind='consignee' AND consignee_key=?`, b.consignee_key);
  const t = now(); const date = ymd(b.call_date) || t.slice(0, 10);
  const r = await run(`INSERT INTO calls(call_date, call_at, caller_id, caller_name, consignee_key, dealer, consignee, status, feedback, scot_code, shade, qc_complaint, next_date, updation, enquiry_id, created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, date, t, user?.id || null, user?.name || null, b.consignee_key, p?.dealer || b.dealer || null, p?.consignee || b.consignee || null,
  b.status, String(b.feedback).trim(), b.scot_code || null, b.shade || null, b.qc_complaint || null, ymd(b.next_date) || null, b.updation || null, b.enquiry_id || null, t);
  const c = await get('SELECT * FROM calls WHERE id=?', r.lastInsertRowid);
  await mirrorScot(c, user?.name);
  return c;
}
export async function updateCall(id, b, user) {
  const old = await get('SELECT * FROM calls WHERE id=?', id);
  if (!old) throw httpError(404, 'Call not found');
  const m = { ...old, ...Object.fromEntries(Object.entries(b).filter(([k]) => ['status', 'feedback', 'scot_code', 'shade', 'qc_complaint', 'next_date', 'updation', 'enquiry_id'].includes(k))) };
  checkCall({ ...m, enquiry: !!m.enquiry_id });
  await run(`UPDATE calls SET status=?, feedback=?, scot_code=?, shade=?, qc_complaint=?, next_date=?, updation=?, enquiry_id=?, updated_at=? WHERE id=?`,
    m.status, m.feedback, m.scot_code || null, m.shade || null, m.qc_complaint || null, ymd(m.next_date) || null, m.updation || null, m.enquiry_id || null, now(), id);
  const c = await get('SELECT * FROM calls WHERE id=?', id);
  await mirrorScot(c, user?.name);
  return c;
}
export async function listCalls({ from, to, caller, party } = {}) {
  const w = ['1=1']; const p = [];
  if (ymd(from)) { w.push('call_date>=?'); p.push(ymd(from)); }
  if (ymd(to)) { w.push('call_date<=?'); p.push(ymd(to)); }
  if (caller) { w.push('caller_name=?'); p.push(caller); }
  if (party) { w.push('consignee_key=?'); p.push(party); }
  return all(`SELECT c.*, r.code enquiry_code FROM calls c LEFT JOIN records r ON r.id=c.enquiry_id WHERE ${w.join(' AND ')} ORDER BY c.call_date DESC, c.id DESC LIMIT 5000`, ...p);
}

// ---------------------------------------------------------------------------- T1 · ERP upload
export const UPLOAD_TYPES = [
  { value: 'so', label: 'Order register (Datewise Order Register)', pivot: true },
  { value: 'open', label: 'Open order register' },
  { value: 'dispatch', label: 'Sales register (agent wise)' },
  { value: 'booking', label: 'Booking data (Client Nature)' },
  { value: 'inward', label: 'Inward qty (Open Order Register)' },
  { value: 'somade', label: 'SO made qty (Open Order Register)' },
  { value: 'cancelqty', label: 'Cancel qty (Open Order Register)' },
];
/**
 * rows: [{A,B,…}] as mapped by the upload screen. Steps:
 *  1. blank lines: the order no / date / party / consignee / PO cells are filled from the line above (ERP prints them once per order)
 *  2. pivot (order register): one row per order no, qty and amount added up
 *  3. only dates inside From – To
 *  4. order nos already in the portal are not loaded again (duplicates)
 */
export async function erpUpload({ kind, rows, from, to, fillDown = true, pivot, file, dryRun }) {
  const T = SALES_TABS[kind]; const type = UPLOAD_TYPES.find((x) => x.value === kind);
  if (!T || !type) throw httpError(400, 'Choose the report type');
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'No rows in the file');
  const f = ymd(from); const tt = ymd(to);
  if (!f || !tt || f > tt) throw httpError(400, 'From date and To date are required');
  const carry = [T.docNo, T.date, T.dealer, T.consignee, kind === 'so' ? 'I' : null].filter(Boolean);
  let filled = 0; const prev = {}; const clean = [];
  for (const raw of rows) {
    if (!Object.values(raw).some((v) => v != null && String(v).trim() !== '')) continue; // empty line
    const r = { ...raw };
    if (fillDown) for (const c of carry) { if (r[c] == null || String(r[c]).trim() === '') { if (prev[c] != null) { r[c] = prev[c]; filled++; } } else prev[c] = r[c]; }
    clean.push(r);
  }
  let list = clean;
  if ((pivot ?? type.pivot) && T.docNo && T.qty) {
    const by = new Map();
    for (const r of clean) {
      const key = String(r[T.docNo] ?? '').trim(); if (!key) continue;
      const o = by.get(key);
      if (!o) { by.set(key, { ...r, [T.qty]: n(r[T.qty]), ...(T.amount ? { [T.amount]: n(r[T.amount]) } : {}) }); continue; }
      o[T.qty] += n(r[T.qty]); if (T.amount) o[T.amount] += n(r[T.amount]);
    }
    list = [...by.values()];
  }
  let out = 0;
  if (T.date) list = list.filter((r) => { const d = ymd(r[T.date]); if (!d || d < f || d > tt) { out++; return false; } return true; });
  let dup = 0;
  if (T.docNo) {
    const have = new Set((await all(`SELECT DISTINCT doc_no FROM sales_rows WHERE kind=? AND doc_no IS NOT NULL`, kind)).map((x) => K(x.doc_no)));
    const seen = new Set();
    list = list.filter((r) => { const d = K(r[T.docNo]); if (d && (have.has(d) || seen.has(d))) { dup++; return false; } if (d) seen.add(d); return true; });
  }
  const check = { lines: rows.length, filled, rows: list.length, duplicate: dup, out_of_range: out };
  if (dryRun || !list.length) return { ...check, added: 0, errors: [], error_count: 0, dryRun: !!dryRun };
  const res = await saveSalesRows(kind, list, { mode: 'append', batchName: `${type.label} ${f} to ${tt}${file ? ` · ${file}` : ''}` });
  await run('INSERT INTO activity(record_id, action, detail, user_id, created_at) VALUES(NULL, ?, ?, NULL, ?)', 'erp_upload',
    JSON.stringify({ kind, type: type.label, from: f, to: tt, file: file || '', ...check, added: res.added, error_count: res.error_count }), now());
  return { ...check, ...res };
}
export async function uploadLog() {
  return (await all(`SELECT detail, created_at FROM activity WHERE action='erp_upload' ORDER BY id DESC LIMIT 30`)).map((x) => ({ at: x.created_at, ...J(x.detail) }));
}

// ---------------------------------------------------------------------------- T7 · summary cards
export async function summary({ from, to, person } = {}) {
  const t = today(); const f = ymd(from) || `${t.slice(0, 7)}-01`; const tt = ymd(to) || t;
  const steps = config.processes.find((p) => p.key === 'crr').steps.map((s) => ({ code: s.code, name: s.short || s.name }));
  const recs = (await all(`SELECT r.id, r.code, r.status, r.fields, e.remark, e.so_qty, e.amount FROM records r LEFT JOIN enquiry_sales e ON e.record_id=r.id WHERE r.process='crr'`))
    .map((r) => ({ ...r, f: J(r.fields) })).filter((r) => (!person || r.f.erf === person || r.f.lead_assigned_to === person));
  const inRange = recs.filter((r) => { const d = ymd(r.f.enquiry_date); return d && d >= f && d <= tt; });
  const sale = inRange.filter((r) => r.remark === 'SALE DONE');
  const ids = new Set(recs.map((r) => r.id)); const byId = new Map(recs.map((r) => [r.id, r]));
  const si = (await all(`SELECT id, record_id, step_code, planned_at, actual_at, state FROM step_instances WHERE state<>'cancelled'`)).filter((s) => ids.has(s.record_id));
  const endToday = `${t} 23:59:59`;
  const pending = si.filter((s) => s.state === 'pending' && s.planned_at && s.planned_at <= endToday)
    .map((s) => { const r = byId.get(s.record_id); return { id: r.id, code: r.code, step: s.step_code, planned: s.planned_at, dealer: r.f.dealer, consignee: r.f.consignee, erf: r.f.erf, late: s.planned_at < now() }; })
    .sort((a, b) => a.planned.localeCompare(b.planned));
  const delayed = steps.map((st) => {
    const mine = si.filter((s) => s.step_code === st.code);
    const lateDone = mine.filter((s) => s.state === 'done' && s.actual_at && s.planned_at && s.actual_at > s.planned_at && s.actual_at.slice(0, 10) >= f && s.actual_at.slice(0, 10) <= tt).length;
    const overdue = mine.filter((s) => s.state === 'pending' && s.planned_at && s.planned_at < now()).length;
    return { ...st, late_done: lateDone, overdue };
  });
  const calls = await all(`SELECT caller_name, COUNT(*) n, SUM(CASE WHEN status='Connected' THEN 1 ELSE 0 END) connected, SUM(CASE WHEN enquiry_id IS NOT NULL THEN 1 ELSE 0 END) enquiries
    FROM calls WHERE call_date>=? AND call_date<=? GROUP BY 1 ORDER BY 2 DESC`, f, tt);
  const callFollow = await all(`SELECT c.consignee, c.dealer, c.next_date, c.caller_name FROM calls c JOIN (SELECT consignee_key, MAX(id) m FROM calls GROUP BY 1) x ON x.m=c.id WHERE c.next_date IS NOT NULL AND c.next_date<=? ORDER BY c.next_date`, t);
  const group = (list, key) => { const m = new Map(); for (const r of list) { const k = key(r) || '—'; const o = m.get(k) || { name: k, qty: 0, amount: 0, n: 0 }; o.qty += n(r.so_qty); o.amount += n(r.amount); o.n++; m.set(k, o); } return [...m.values()].sort((a, b) => b.amount - a.amount); };
  const people = [...new Set(recs.map((r) => r.f.erf).filter(Boolean))].sort();
  return {
    from: f, to: tt, person: person || '', people,
    cards: {
      enquiries: inRange.length, pending_followups: pending.length + callFollow.length,
      delayed: delayed.reduce((a, d) => a + d.late_done + d.overdue, 0),
      sale_pct: inRange.length ? Math.round((sale.length / inRange.length) * 1000) / 10 : 0, sale_done: sale.length,
      sales_qty: sale.reduce((a, r) => a + n(r.so_qty), 0), sales_amount: sale.reduce((a, r) => a + n(r.amount), 0),
      calls: calls.reduce((a, c) => a + c.n, 0),
    },
    pending, call_followups: callFollow, delayed, calls,
    by_person: group(sale, (r) => r.f.erf), by_dealer: group(sale, (r) => r.f.dealer).slice(0, 10),
  };
}
