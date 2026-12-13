// =============================================================================
//  Step-4 SELL DATA – replaces sheet columns AE…BK of FMS-31 CRR.
//
//  Sheet                                   → here
//  ORDER SHEET SO / OPEN ORDER / CUT-REEL /  → sales_rows (kind so | open | cutreel | cancel),
//  CANCEL S0 tabs pasted from ERP              uploaded from Excel/CSV on the Sales Data page
//  AF  SO qty (consignee, 7-day window)    → enquiry_sales.so_qty
//  AG  SO amt, else open order, else cut-reel → enquiry_sales.amount (same waterfall)
//  AE  SALE DONE / NOT SALE                → enquiry_sales.remark  (C7/D7 rule fixed)
//  BK  cancel against the SO numbers       → enquiry_sales.cancel_amount
//  Window: start = enquiry date (ERF S1 → "Only S1 date" when filled), end = start + windowDays.
// =============================================================================
import config from '../project.config.js';
import { all, get, run, batch, now, setting, parse, fmt, httpError } from './db.js';

export const KINDS = {
  so: 'Sales orders (ORDER SHEET SO)',
  open: 'Open orders (OPEN ORDER)',
  cutreel: 'Cut-reel sales (CUT-REEL)',
  cancel: 'SO cancellations (CANCEL S0)',
};

/** Consignee names are typed by hand in several places – match on letters and digits only. */
export const keyOf = (s) => String(s || '').toUpperCase().replace(/\bM\/S\.?\s*/g, '').replace(/[^A-Z0-9]/g, '');

const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
};
/** Accepts YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, Excel serial numbers. */
export function toYmd(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) return fmt(new Date(Date.UTC(1899, 11, 30) + v * 864e5)).slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
const addDays = (ymd, n) => { const d = parse(ymd); d.setUTCDate(d.getUTCDate() + n); return fmt(d).slice(0, 10); };

/**
 * Save uploaded rows. rows: [{ doc_no, doc_date, dealer, consignee, qty, amount, inward_qty, dispatch_qty, item, extra }]
 * mode 'append' skips rows already loaded; 'replace' first removes every row of that kind (open orders are a snapshot).
 */
export async function saveSalesRows(kind, rows, { mode = 'append', batchName = null } = {}) {
  if (!KINDS[kind]) throw httpError(400, 'Unknown sales data type');
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'No rows to upload');
  if (mode === 'replace') await run('DELETE FROM sales_rows WHERE kind=?', kind);
  const t = now();
  const list = [];
  const errors = [];
  const seen = new Map();
  rows.forEach((r, i) => {
    const doc_date = toYmd(r.doc_date);
    if (!doc_date) { errors.push({ row: i + 1, error: 'date missing / not a date' }); return; }
    if (kind !== 'cancel' && !r.consignee) { errors.push({ row: i + 1, error: 'consignee missing' }); return; }
    if (kind === 'cancel' && !r.doc_no) { errors.push({ row: i + 1, error: 'SO number missing' }); return; }
    const ck = keyOf(r.consignee);
    let rk = r.row_key || [doc_date, String(r.doc_no ?? '').trim(), ck, num(r.qty) ?? '', num(r.amount) ?? '', r.item || ''].join('|');
    // identical lines inside one file are kept as separate rows
    const n = (seen.get(rk) || 0) + 1; seen.set(rk, n);
    if (n > 1) rk += `#${n}`;
    list.push([`INSERT INTO sales_rows(kind, doc_no, doc_date, dealer, consignee, consignee_key, qty, amount, inward_qty, dispatch_qty, item, extra, row_key, batch, created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(kind, row_key) DO NOTHING`,
    kind, r.doc_no != null ? String(r.doc_no).trim() : null, doc_date, r.dealer || null, r.consignee || null, ck, num(r.qty), num(r.amount),
    num(r.inward_qty), num(r.dispatch_qty), r.item || null, r.extra ? JSON.stringify(r.extra) : null, rk, batchName, t]);
  });
  const before = (await get('SELECT COUNT(*) n FROM sales_rows WHERE kind=?', kind)).n;
  await batch(list);
  const after = (await get('SELECT COUNT(*) n FROM sales_rows WHERE kind=?', kind)).n;
  return { received: rows.length, added: after - before, skipped: list.length - (after - before), errors: errors.slice(0, 50), error_count: errors.length };
}

export async function salesSettings() {
  return {
    windowDays: Number(await setting('sales_window_days', config.sales?.windowDays ?? 7)),
    windowStart: (await setting('sales_window_start', config.sales?.windowStart ?? 'enquiry')),
  };
}

function weekMonday(ymd) {
  const d = parse(ymd);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return fmt(d).slice(0, 10);
}

/** Pure calculation for one enquiry – used by recompute and the tests. */
export function calcEnquiry(f, idx, cancelBySo, opt) {
  const enq = toYmd(f.enquiry_date);
  if (!enq) return null;
  let start = f.erf === 'S1' && f.only_s1_date ? toYmd(f.only_s1_date) || enq : enq;
  if (opt.windowStart === 'week') start = weekMonday(start);
  const end = addDays(start, opt.windowDays); // exclusive
  const ck = keyOf(f.consignee);
  const pick = (kind) => (idx[kind]?.get(ck) || []).filter((r) => r.doc_date >= start && r.doc_date < end);
  const so = pick('so'); const open = pick('open'); const cut = pick('cutreel');
  const sum = (l, k) => l.reduce((s, r) => s + (r[k] || 0), 0);
  const so_amount = sum(so, 'amount'); const open_amount = sum(open, 'amount'); const cutreel_amount = sum(cut, 'amount');
  const soNos = [...new Set(so.map((r) => r.doc_no).filter(Boolean))];
  const cancel_amount = soNos.reduce((s, n) => s + (cancelBySo.get(n) || 0), 0);
  let amount = 0; let source = null;
  if (so_amount > 0) { amount = so_amount; source = 'SO'; } else if (open_amount > 0) { amount = open_amount; source = 'OPEN ORDER'; } else if (cutreel_amount > 0) { amount = cutreel_amount; source = 'CUT-REEL'; }
  let remark = amount > 0 ? 'SALE DONE' : 'NOT SALE';
  // C7/D7 enquiries: the sale is confirmed by hand (sheet column BO)
  if (f.source === 'C7/D7' && f.c7d7_sales) { remark = f.c7d7_sales === 'YES' ? 'SALE DONE' : 'NOT SALE'; if (f.c7d7_sales === 'YES' && !source) source = 'C7/D7'; }
  const dates = [...so, ...open, ...cut].map((r) => r.doc_date).sort();
  return {
    window_from: start, window_to: addDays(end, -1),
    so_qty: sum(so, 'qty'), so_amount, so_numbers: soNos.join(', ') || null, so_date: dates[0] || null,
    open_amount, open_inward: sum(open, 'inward_qty'), open_dispatch: sum(open, 'dispatch_qty'),
    cutreel_amount, cancel_amount, amount, net_amount: so_amount + cutreel_amount - cancel_amount, remark, source,
  };
}

/** Recalculate Step-4 for every enquiry (or the given record ids). */
export async function recomputeSales(ids = null) {
  const opt = await salesSettings();
  const recs = ids
    ? await all(`SELECT id, fields FROM records WHERE process='crr' AND id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
    : await all(`SELECT id, fields FROM records WHERE process='crr'`);
  if (!recs.length) return { updated: 0 };
  const keys = ids ? [...new Set(recs.map((r) => keyOf(JSON.parse(r.fields || '{}').consignee)))] : null;
  const rows = keys
    ? await all(`SELECT kind, doc_no, doc_date, consignee_key, qty, amount, inward_qty, dispatch_qty FROM sales_rows WHERE kind<>'cancel' AND consignee_key IN (SELECT value FROM json_each(?))`, JSON.stringify(keys))
    : await all(`SELECT kind, doc_no, doc_date, consignee_key, qty, amount, inward_qty, dispatch_qty FROM sales_rows WHERE kind<>'cancel'`);
  const idx = {};
  for (const r of rows) {
    const m = (idx[r.kind] ||= new Map());
    if (!m.has(r.consignee_key)) m.set(r.consignee_key, []);
    m.get(r.consignee_key).push(r);
  }
  const cancelBySo = new Map();
  for (const c of await all(`SELECT doc_no, SUM(amount) a FROM sales_rows WHERE kind='cancel' GROUP BY doc_no`)) cancelBySo.set(c.doc_no, c.a || 0);
  const t = now();
  const list = [];
  for (const r of recs) {
    const x = calcEnquiry(JSON.parse(r.fields || '{}'), idx, cancelBySo, opt);
    if (!x) continue;
    list.push([`INSERT INTO enquiry_sales(record_id, window_from, window_to, so_qty, so_amount, so_numbers, so_date, open_amount, open_inward, open_dispatch, cutreel_amount, cancel_amount, amount, net_amount, remark, source, computed_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(record_id) DO UPDATE SET window_from=excluded.window_from, window_to=excluded.window_to, so_qty=excluded.so_qty,
      so_amount=excluded.so_amount, so_numbers=excluded.so_numbers, so_date=excluded.so_date, open_amount=excluded.open_amount, open_inward=excluded.open_inward,
      open_dispatch=excluded.open_dispatch, cutreel_amount=excluded.cutreel_amount, cancel_amount=excluded.cancel_amount, amount=excluded.amount,
      net_amount=excluded.net_amount, remark=excluded.remark, source=excluded.source, computed_at=excluded.computed_at`,
    r.id, x.window_from, x.window_to, x.so_qty, x.so_amount, x.so_numbers, x.so_date, x.open_amount, x.open_inward, x.open_dispatch,
    x.cutreel_amount, x.cancel_amount, x.amount, x.net_amount, x.remark, x.source, t]);
  }
  await batch(list);
  return { updated: list.length };
}

// ---------------------------------------------------------------------------
// Derived columns of the sheet (AL…AX) – calculated on read, never typed
// ---------------------------------------------------------------------------
/** Financial-year week: weeks run Monday→Sunday, week 1 is the week that holds 1 April. */
export function fyInfo(ymd) {
  const d = toYmd(ymd);
  if (!d) return {};
  const y = Number(d.slice(0, 4)); const m = Number(d.slice(5, 7));
  const fy = m >= 4 ? y : y - 1;
  const w1 = weekMonday(`${fy}-04-01`);
  const week = Math.floor((Date.parse(weekMonday(d)) - Date.parse(w1)) / (7 * 864e5)) + 1;
  const ws = weekMonday(d);
  return {
    fy: `${String(fy).slice(2)}-${String(fy + 1).slice(2)}`,
    fy_week: `WEEK-${String(week).padStart(2, '0')}`,
    week_range: `${ws} – ${addDays(ws, 6)}`,
    fy_month: ((m + 8) % 12) + 1, // April = 1
    month: d.slice(0, 7),
  };
}

/** Sheet AR / AS / AX / AP: who handled the lead and how it is counted. */
export function derive(f) {
  const lead = f.lead_assigned_to || '';
  const scot = f.scot_type_3 || f.scot_type || '';
  return {
    crr_type: f.erf === 'S1' || f.erf === 'S2' ? 'S' : 'M',
    sales_person: ['S1', 'S2', 'OSR1', 'OSR2'].includes(lead) ? lead : f.erf && !String(f.erf).startsWith('SC') ? f.erf : lead ? 'SC' : '',
    assigned_to_other: lead && !['CHANDANI', ''].includes(lead) ? 'YES' : 'NO',
    sc_s1: lead === 'S1' || f.erf === 'S1' ? 'S1' : 'SC',
    scot_final: scot,
    ...fyInfo(f.enquiry_date),
  };
}
