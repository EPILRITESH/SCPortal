// =============================================================================
//  H1 · SC (CRR-SCOT) HELPER SHEET -1 → 'SCOT Sheet'. One consignee = one row (the consignee list = 'consignee data').
//  Every column A … AF is worked out from the one copy of each table; only the daily calling status (date columns)
//  and Remarks (AB) are typed – in scot_calls / scot_notes.
// =============================================================================
import { all, run, now } from './db.js';
import { K, monthText, addDays } from './sheet.js';
import { rules, openOrderSheet } from './helpers.js';

const J = (s) => JSON.parse(s || '{}');
const n = (v) => { const x = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const edate = (s, m) => { const d = new Date(`${s}T00:00:00Z`); const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + m); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); };
const proper = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1).toLowerCase() : '');
const lacs = (v) => (v ? `${(v / 1e5).toFixed(2)} Lacs` : '-');
export const CALL_STATUS = ['Calling', 'PF', 'NP', 'NO', 'ORD', 'PR', 'PI', 'PD', 'PQC'];

async function byKind(kind, cols = 'consignee_key, cols') { return all(`SELECT ${cols} FROM sales_rows WHERE kind=?`, kind); }
const mapBy = (rows, f) => { const m = new Map(); for (const r of rows) { const k = r.consignee_key; if (k && !m.has(k)) m.set(k, f(r)); } return m; };

/** working days (no Sunday, no holiday) of a month 'YYYY-MM' → the date columns of the sheet */
async function monthDates(month) {
  const hol = new Set((await all('SELECT date FROM holidays')).map((h) => h.date));
  const out = []; let d = `${month}-01`;
  while (d.slice(0, 7) === month) { if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0 && !hol.has(d)) out.push(d); d = addDays(d, 1); }
  return out;
}

export async function scotSheet({ month } = {}) {
  const R = await rules();
  const today = now().slice(0, 10);
  month = /^\d{4}-\d{2}$/.test(month || '') ? month : today.slice(0, 7);
  const S1 = monthText(edate(today, -1)); // S1 = previous month (MMM.YY)
  const prevMonth = edate(today, -1).slice(0, 7);

  const list = (await byKind('consignee', 'id, consignee_key, cols')).map((x) => ({ id: x.id, k: x.consignee_key, ...J(x.cols) }));
  const dc = new Set((await byKind('dc')).map((x) => x.consignee_key)); const sdc = new Set((await byKind('superdc')).map((x) => x.consignee_key));
  const dealers = new Map((await all('SELECT name, contact_no, contact_person FROM dealers')).map((d) => [K(d.name), d]));

  // ORDER SHEET SO (FMS-31 + older SOs)
  const avgFrom = edate(today, -(+R.avg_months || 6)); const actFrom = addDays(today, -(+R.active_days || 90));
  const so = await all(`SELECT consignee_key k, doc_date d, qty FROM sales_rows WHERE kind IN ('so','sohist') AND doc_date IS NOT NULL`);
  const soBy = new Map(); for (const r of so) { if (!soBy.has(r.k)) soBy.set(r.k, []); soBy.get(r.k).push(r); }
  // Client Nature (booking): BF / GSM / shade, last order date
  const bfFrom = addDays(today, -(+R.bfgsm_days || 180));
  const book = await all(`SELECT consignee_key k, doc_date d, json_extract(cols,'$.F') bf, json_extract(cols,'$.G') gsm, json_extract(cols,'$.I') color FROM sales_rows WHERE kind='booking' AND doc_date>=? AND doc_date<=? ORDER BY doc_date, id`, bfFrom, today);
  const uniq = new Map(); const addU = (k, f, v) => { if (v == null || v === '') return; const key = `${k}|${f}`; if (!uniq.has(key)) uniq.set(key, []); const a = uniq.get(key); const s = String(v).trim(); if (!a.includes(s)) a.push(s); };
  for (const b of book) { addU(b.k, 'bf', b.bf); addU(b.k, 'gsm', b.gsm); addU(b.k, 'color', b.color); }
  const lastBook = new Map((await all(`SELECT consignee_key k, MAX(doc_date) d FROM sales_rows WHERE kind='booking' GROUP BY 1`)).map((x) => [x.k, x.d]));
  // Dispatch
  const disp = new Map((await all(`SELECT consignee_key k, MAX(doc_date) last, SUM(CASE WHEN substr(doc_date,1,7)=? THEN qty ELSE 0 END) prev FROM sales_rows WHERE kind='dispatch' GROUP BY 1`, prevMonth)).map((x) => [x.k, x]));
  // pending: FMS-3 OTD, open order (H4), capacity, credit / payment, QC, export, red client
  const otd = new Map(); for (const r of await byKind('otd', 'consignee_key, qty')) otd.set(r.consignee_key, (otd.get(r.consignee_key) || 0) + n(r.qty));
  const open = new Map(); for (const r of await openOrderSheet()) open.set(K(r.E), (open.get(K(r.E)) || 0) + r.N);
  const cap = mapBy(await byKind('capacity', 'consignee_key, qty'), (r) => n(r.qty));
  const credit = mapBy(await byKind('credit'), (r) => J(r.cols));
  const pay = new Map(); for (const r of await byKind('payment', 'consignee_key, amount')) pay.set(r.consignee_key, (pay.get(r.consignee_key) || 0) + n(r.amount));
  const qc = new Map(); for (const r of await all(`SELECT consignee_key, cols FROM sales_rows WHERE kind='qc' ORDER BY doc_date, id`)) qc.set(r.consignee_key, J(r.cols).C);
  const exp = new Map(); for (const r of await byKind('exporttrack')) { const c = J(r.cols); const e = exp.get(r.consignee_key) || { eta: '', rec: 0, delay: 0 }; if (c.H && c.H > e.eta) e.eta = c.H; e.rec += n(c.I); e.delay = Math.max(e.delay, n(c.J)); exp.set(r.consignee_key, e); }
  const red = new Set((await byKind('redclient')).map((x) => x.consignee_key));
  // typed: calls + remarks
  const dates = await monthDates(month);
  const calls = await all(`SELECT consignee_key, date, status, remark FROM scot_calls WHERE date>=? AND date<=?`, `${month}-01`, `${month}-31`);
  const callBy = new Map(); for (const c of calls) callBy.set(`${c.consignee_key}|${c.date}`, c.status || '');
  const lastRemark = new Map((await all(`SELECT c.consignee_key k, c.remark FROM scot_calls c JOIN (SELECT consignee_key, MAX(date) d FROM scot_calls WHERE remark IS NOT NULL AND remark<>'' GROUP BY 1) m ON m.consignee_key=c.consignee_key AND m.d=c.date`)).map((x) => [x.k, x.remark]));
  const notes = new Map((await all('SELECT consignee_key, remarks FROM scot_notes')).map((x) => [x.consignee_key, x.remarks]));

  const rows = list.map((c) => {
    const k = c.k; const s = soBy.get(k) || []; const dl = dealers.get(K(c.B));
    const I = Math.round(s.filter((r) => r.d >= avgFrom && r.d <= today).reduce((a, r) => a + n(r.qty), 0) / (+R.avg_months || 6));
    const M = otd.get(k) || 0;
    const Q = lastBook.get(k) || s.reduce((a, r) => (r.d > a ? r.d : a), ''); // Client Nature (booking); SO date until booking is loaded
    const d = disp.get(k);
    const freqDates = new Set(s.filter((r) => r.d >= actFrom && r.d <= today).map((r) => r.d));
    const dom = new Map(); for (const r of s) { const x = +r.d.slice(8, 10); dom.set(x, (dom.get(x) || 0) + 1); }
    const cr = credit.get(k); const ex = exp.get(k); const type = proper(c.C);
    const row = {
      id: c.id, k, E: c.H || (sdc.has(k) ? 'SUPER DC' : dc.has(k) ? 'DC' : ''), C: c.B || '', D: c.A, F: type,
      G: dl?.contact_no || '', H: dl?.contact_person || '', I,
      J: (uniq.get(`${k}|bf`) || []).join(', '), K: (uniq.get(`${k}|gsm`) || []).join(', '), L: (uniq.get(`${k}|color`) || []).join(', '),
      M, N: I ? M / I : 0, O: open.get(k) || 0, P: c.J !== '' && c.J != null ? c.J : cap.get(k) ?? '', Q, R: d?.last || '', S: d?.prev || 0,
      T: Math.round((freqDates.size / (+R.active_days || 90)) * 7), U: Q ? s.filter((r) => r.d <= Q).reduce((a, r) => a + n(r.qty), 0) : 0,
      V: '-', W: ex?.eta || '-', X: cr?.B ?? '-', Y: lacs(pay.get(k) ?? cr?.C), Z: qc.get(k) || '', AA: lastRemark.get(k) || '', AB: notes.get(k) || '',
      AC: [...dom.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 3).map((x) => x[0]).join(', '),
      AD: type === 'Export' && ex ? ex.rec : '', AE: type === 'Export' && ex ? ex.delay : '', AF: cr?.E ?? '-',
      MI: red.has(k) ? 'RED CLIENT' : s.length ? 'REGULAR' : '-',
    };
    for (const dt of dates) row[dt] = callBy.get(`${k}|${dt}`) || '';
    return row;
  });
  return { month, dates, S1, rows, statuses: CALL_STATUS, today };
}

export async function setCall({ consignee_key, date, status, remark }, by) {
  if (!consignee_key || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw Object.assign(new Error('Consignee and date are required'), { status: 400 });
  if (!status && !remark) { await run('DELETE FROM scot_calls WHERE consignee_key=? AND date=?', consignee_key, date); return; }
  await run(`INSERT INTO scot_calls(consignee_key, date, status, remark, updated_at, updated_by) VALUES(?,?,?,?,?,?)
    ON CONFLICT(consignee_key, date) DO UPDATE SET status=excluded.status, remark=COALESCE(excluded.remark, scot_calls.remark), updated_at=excluded.updated_at, updated_by=excluded.updated_by`,
  consignee_key, date, status || null, remark ?? null, now(), by || null);
}
export async function setNote(consignee_key, remarks, by) {
  await run(`INSERT INTO scot_notes(consignee_key, remarks, updated_at, updated_by) VALUES(?,?,?,?)
    ON CONFLICT(consignee_key) DO UPDATE SET remarks=excluded.remarks, updated_at=excluded.updated_at, updated_by=excluded.updated_by`, consignee_key, remarks || null, now(), by || null);
}

/**
 * Old SCOT Sheet (CSV / Excel of the tab) → calling history + Remarks.
 * table: rows of cells; the header row is the one holding 'CONSIGNEE NAME'; date headers are dd/mm/yyyy.
 */
export async function importScot(table, by) {
  const { ymd } = await import('./sheet.js');
  const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  const h = table.findIndex((r) => r.some((c) => norm(c) === 'CONSIGNEENAME'));
  if (h < 0) throw Object.assign(new Error('No CONSIGNEE NAME header found'), { status: 400 });
  const head = table[h];
  const ci = head.findIndex((c) => norm(c) === 'CONSIGNEENAME');
  const ri = head.findIndex((c) => String(c ?? '').trim() === 'Remarks');
  const dates = head.map((c, i) => [i, /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(String(c ?? '').trim()) || /^\d{4}-\d{2}-\d{2}/.test(String(c ?? '')) ? ymd(c) : null]).filter((x) => x[1]);
  const { batch: runBatch } = await import('./db.js');
  const t = now(); const list = []; let notes = 0;
  for (const r of table.slice(h + 1)) {
    const k = K(r[ci]); if (!k) continue;
    for (const [i, d] of dates) {
      const v = String(r[i] ?? '').trim(); if (!v) continue;
      list.push([`INSERT INTO scot_calls(consignee_key, date, status, updated_at, updated_by) VALUES(?,?,?,?,?) ON CONFLICT(consignee_key, date) DO UPDATE SET status=excluded.status`, k, d, v, t, by || 'Old SCOT sheet']);
    }
    const rem = ri >= 0 ? String(r[ri] ?? '').trim() : '';
    if (rem) { notes++; list.push([`INSERT INTO scot_notes(consignee_key, remarks, updated_at, updated_by) VALUES(?,?,?,?) ON CONFLICT(consignee_key) DO UPDATE SET remarks=excluded.remarks`, k, rem, t, by || 'Old SCOT sheet']); }
  }
  for (let i = 0; i < list.length; i += 2000) await runBatch(list.slice(i, i + 2000));
  return { calls: list.length - notes, notes, dates: dates.length };
}
