// =============================================================================
//  H3 · SC (CLIENT NATURE SHEET) HELPER SHEET -3 – reports over 'all booking data' (kind booking),
//  'packing data' (kind packing) and dispatch (kind dispatch, the one copy of the DISPATCH file).
// =============================================================================
import { all, now } from './db.js';
import { K, addDays, weekNoFyMon } from './sheet.js';
import { rules } from './helpers.js';

const X = (c) => `json_extract(cols,'$.${c}')`;
const days = (a, b) => (a && b ? Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 864e5) : '');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** PARTY ANALYSIS: dropdown dealer (B3) + consignee (B4), 'ALL' = everything */
export async function partyAnalysis({ dealer = 'ALL', consignee = 'ALL' }) {
  const today = now().slice(0, 10);
  const w = ["kind='booking'"]; const p = [];
  if (dealer && dealer !== 'ALL') { w.push('dealer=? COLLATE NOCASE'); p.push(dealer); }
  if (consignee && consignee !== 'ALL') { w.push('consignee_key=?'); p.push(K(consignee)); }
  const W = w.join(' AND ');
  const k = (await all(`SELECT COUNT(DISTINCT doc_no) orders, SUM(qty) qty, COUNT(DISTINCT consignee_key) cons, COUNT(DISTINCT ${X('J')}) grades, MIN(doc_date) first, MAX(doc_date) last FROM sales_rows WHERE ${W}`, ...p))[0];
  const kpi = { orders: k.orders || 0, qty: k.qty || 0, ton: (k.qty || 0) / 1000, avg: k.orders ? (k.qty || 0) / k.orders : 0, consignees: k.cons || 0, grades: k.grades || 0, first: k.first, last: k.last, since: days(k.last, today) };
  const bfgsm = await all(`SELECT ${X('F')} bf, ${X('G')} gsm, COUNT(*) orders, SUM(qty) qty FROM sales_rows WHERE ${W} GROUP BY 1,2 ORDER BY orders DESC, qty DESC`, ...p);
  for (const r of bfgsm) r.share = kpi.qty ? r.qty / kpi.qty : 0;
  const month = (await all(`SELECT substr(doc_date,1,7) m, COUNT(DISTINCT doc_no) orders, SUM(qty) qty FROM sales_rows WHERE ${W} GROUP BY 1 ORDER BY 1 DESC`, ...p))
    .map((r) => ({ ...r, label: r.m ? `${MON[+r.m.slice(5, 7) - 1]}-${r.m.slice(2, 4)}` : '' }));
  // consignee-wise: every consignee of the selected dealer (all consignees when ALL)
  const cw = ["kind='booking'"]; const cp = [];
  if (dealer && dealer !== 'ALL') { cw.push('dealer=? COLLATE NOCASE'); cp.push(dealer); }
  const cons = await all(`SELECT consignee_key, MAX(consignee) consignee, MAX(dealer) dealer, COUNT(*) orders, SUM(qty) qty, MAX(doc_date) last FROM sales_rows WHERE ${cw.join(' AND ')} GROUP BY 1 ORDER BY orders DESC, qty DESC LIMIT 500`, ...cp);
  const top = new Map();
  for (const r of await all(`SELECT consignee_key, ${X('F')}||'-'||${X('G')} g, SUM(qty) q FROM sales_rows WHERE ${cw.join(' AND ')} GROUP BY 1,2`, ...cp)) {
    const t = top.get(r.consignee_key); if (!t || r.q > t.q) top.set(r.consignee_key, r);
  }
  for (const r of cons) { r.top = top.get(r.consignee_key)?.g || ''; r.since = days(r.last, today); }
  const dw = await all(`SELECT dealer, MAX(${X('T')}) handler, MAX(${X('N')}) type, COUNT(*) orders, SUM(qty) qty, COUNT(DISTINCT consignee_key) cons, MAX(doc_date) last FROM sales_rows WHERE kind='booking' GROUP BY dealer COLLATE NOCASE ORDER BY orders DESC`);
  for (const r of dw) r.since = days(r.last, today);
  const dealerList = ['ALL', ...(await all(`SELECT DISTINCT dealer d FROM sales_rows WHERE kind='booking' AND dealer IS NOT NULL ORDER BY 1`)).map((x) => x.d)];
  const consList = ['ALL', ...[...new Set(cons.map((x) => x.consignee))].sort()];
  return { dealer, consignee, kpi, bfgsm, month, cons, dealers: dw, dealerList, consList, today };
}

/** ORDER AND DISPATCH REPORT: one shade, a date window (Settings → Rules), by week / party / consignee */
export async function orderDispatchReport() {
  const R = await rules();
  const rows = await all(`SELECT ${X('P')} wk, ${X('O')} rng, dealer, consignee, SUM(qty) qty FROM sales_rows WHERE kind='booking' AND ${X('I')}=? COLLATE NOCASE AND doc_date>=? AND doc_date<? GROUP BY 1,2,dealer,consignee_key ORDER BY MIN(doc_date), dealer, consignee`,
    R.report_shade, R.report_from, R.report_to);
  // DISPATCH QTY: dispatched to the same party + consignee in the same week (dispatch has no shade column)
  const disp = new Map();
  for (const d of await all(`SELECT doc_date, dealer, consignee_key, qty FROM sales_rows WHERE kind='dispatch' AND doc_date>=? AND doc_date<?`, R.report_from, addDays(R.report_to, 7))) {
    const key = `${weekNoFyMon(d.doc_date)}|${K(d.dealer)}|${d.consignee_key}`; disp.set(key, (disp.get(key) || 0) + (d.qty || 0));
  }
  const out = rows.map((r) => ({ A: r.wk, B: r.rng, C: r.dealer, D: r.consignee, E: r.qty, F: disp.get(`${r.wk}|${K(r.dealer)}|${K(r.consignee)}`) || '', H: `${r.wk}-${r.dealer}-${r.consignee}` }));
  return { shade: R.report_shade, from: R.report_from, to: R.report_to, rows: out };
}

/** WEEKLY ORDER QTY SUMMARY SHEET (consignee × week, Σ order qty) + Top Consignee; BF-WEEKLY REPORT (BF × week) */
export async function weeklyPivots({ fy }) {
  const today = now().slice(0, 10);
  const y = +fy || (+today.slice(5, 7) >= 4 ? +today.slice(0, 4) : +today.slice(0, 4) - 1);
  const from = `${y}-04-01`; const to = `${y + 1}-04-01`;
  const cons = await all(`SELECT consignee, consignee_key, ${X('P')} wk, SUM(qty) q FROM sales_rows WHERE kind='booking' AND doc_date>=? AND doc_date<? GROUP BY consignee_key, wk`, from, to);
  const bf = await all(`SELECT ${X('F')} bf, ${X('P')} wk, SUM(qty) q FROM sales_rows WHERE kind='booking' AND doc_date>=? AND doc_date<? GROUP BY 1,2`, from, to);
  const weeks = [...new Set([...cons, ...bf].map((r) => r.wk).filter(Boolean))].sort();
  const pivot = (list, keyF, labelF) => {
    const m = new Map();
    for (const r of list) { const k = keyF(r); if (!m.has(k)) m.set(k, { A: labelF(r), total: 0 }); const o = m.get(k); o[r.wk] = (o[r.wk] || 0) + r.q; o.total += r.q; }
    return [...m.values()];
  };
  const consRows = pivot(cons, (r) => r.consignee_key, (r) => r.consignee).sort((a, b) => String(a.A).localeCompare(String(b.A)));
  const topRows = [...consRows].sort((a, b) => b.total - a.total).map((r) => ({ A: r.A, B: r.total }));
  const bfRows = pivot(bf, (r) => String(r.bf ?? ''), (r) => r.bf).sort((a, b) => Number(a.A) - Number(b.A));
  return { fy: y, weeks, consRows, topRows, bfRows };
}

/** GOLDEN/CADBURY - SUMMARY: one shade (dropdown), every dealer // consignee that booked it */
export async function shadeSummary({ shade = 'GOLDEN YELLOW' }) {
  const today = now().slice(0, 10);
  const rows = await all(`SELECT dealer, consignee, MIN(doc_date) first, MAX(doc_date) last, SUM(qty) qty, COUNT(DISTINCT doc_date) n FROM sales_rows WHERE kind='booking' AND ${X('I')}=? COLLATE NOCASE GROUP BY dealer COLLATE NOCASE, consignee_key ORDER BY last DESC`, shade);
  const bucket = (d) => (d === '' ? '' : d <= 30 ? '0-30 DAYS' : d <= 60 ? '31-60 DAYS' : d <= 90 ? '61-90 DAYS' : 'ABOVE 90 DAYS');
  return {
    shade,
    rows: rows.map((r) => { const h = days(r.last, today); return { A: `${r.dealer}//${r.consignee}`, B: r.dealer, C: r.consignee, D: r.first, E: r.last, F: r.qty, G: r.n > 1 ? Math.round(days(r.first, r.last) / (r.n - 1)) : '', H: h, I: bucket(h) }; }),
  };
}
