// =============================================================================
//  FMS-31 CRR – the Google Sheet formulas, column by column, in JavaScript.
//  Every function names the sheet column it copies. Pure functions (no database) so they can be tested.
// =============================================================================

// ---------------------------------------------------------------------------
// Google Sheets text helpers
// ---------------------------------------------------------------------------
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n, l = 2) => String(n).padStart(l, '0');
/** TRIM(CLEAN(x)) */
export const trimClean = (s) => String(s ?? '').replace(/[\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim();
/** PROPER(): first letter of every word upper, rest lower (a word starts after any non-letter) */
export function proper(s) {
  let out = ''; let prevLetter = false;
  for (const ch of String(s ?? '')) {
    const isL = /\p{L}/u.test(ch);
    out += isL ? (prevLetter ? ch.toLowerCase() : ch.toUpperCase()) : ch;
    prevLetter = isL;
  }
  return out;
}
const P = (s) => proper(trimClean(s));
/** SUMIFS / MATCH text compare: not case-sensitive */
export const K = (s) => trimClean(s).toUpperCase();

// ---------------------------------------------------------------------------
// Dates ('YYYY-MM-DD' strings, UTC maths)
// ---------------------------------------------------------------------------
export const ymd = (v) => {
  if (v == null || v === '') return null;
  const t = String(v).trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  // sheet / CSV dates: 01/04/2026, 1-4-26, 01-Apr-26, 01.04.2026 (day first, as the sheets show them)
  m = t.match(/^(\d{1,2})[/.-](\d{1,2}|[A-Za-z]{3})[/.-](\d{2}|\d{4})$/);
  if (m) {
    const mo = /^\d+$/.test(m[2]) ? +m[2] : MON.findIndex((x) => x.toLowerCase() === m[2].toLowerCase()) + 1;
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (mo >= 1 && mo <= 12 && +m[1] >= 1 && +m[1] <= 31) return `${y}-${pad(mo)}-${pad(+m[1])}`;
  }
  return null;
};
const D = (s) => new Date(`${s}T00:00:00Z`);
const S = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return S(d); };
/** WEEKDAY(d, 2): Monday 1 … Sunday 7 */
const wd2 = (s) => ((D(s).getUTCDay() + 6) % 7) + 1;
export const monday = (s) => addDays(s, 1 - wd2(s));
/** TEXT(d,"MMM.YY") → Apr.26 */
export const monthText = (s) => (s ? `${MON[+s.slice(5, 7) - 1]}.${s.slice(2, 4)}` : '');
/** TEXT(d,"YY") */
export const yearText = (s) => (s ? s.slice(2, 4) : '');
/** financial year start (YEAR(EDATE(d,-3))) */
export const fyOf = (s) => (+s.slice(5, 7) >= 4 ? +s.slice(0, 4) : +s.slice(0, 4) - 1);
/** AM "Week": week 1 starts on the Monday of 1 April's week, or the next Monday when 1 April is Fri/Sat/Sun */
export function weekNo(s) {
  if (!s) return '';
  const a = `${fyOf(s)}-04-01`;
  const w = wd2(a);
  const start = addDays(a, -(w - 1) + (w >= 5 ? 7 : 0));
  const n = Math.floor((D(s) - D(start)) / (7 * 864e5)) + 1;
  return `WEEK-${n < 0 ? `-${pad(-n)}` : pad(n)}`;
}
/** helper sheets (H4 / H5) week: WEEK-01 = the Monday-week that holds 1 April (no shift for Fri/Sat/Sun) */
export function weekNoMon(s) {
  if (!s) return '';
  const a = `${fyOf(s)}-04-01`;
  const n = 1 + Math.floor((dayDiff(s, a) + wd2(a) - 1) / 7);
  return `WEEK-${pad(n)}`;
}
/** text of a cell as the sheet shows it (64.0 → "64") */
export const txt = (v) => (v == null ? '' : typeof v === 'number' ? String(Number.isInteger(v) ? v : +v.toFixed(6)) : String(v).trim());
/** ORDER SHEET SO col M: WEEK-01/26 */
export const weekNoFy = (s) => (s ? `${weekNo(s)}/${String(fyOf(s)).slice(2)}` : '');
/** AL "30/03 to 05/04" */
export const weekRange = (s) => {
  if (!s) return '';
  const m = monday(s); const e = addDays(m, 6);
  return `${m.slice(8, 10)}/${m.slice(5, 7)} to ${e.slice(8, 10)}/${e.slice(5, 7)}`;
};
/** AT month no of the financial year: Apr 01 … Mar 12 */
export const fyMonthNo = (s) => (s ? pad(+s.slice(5, 7) >= 4 ? +s.slice(5, 7) - 3 : +s.slice(5, 7) + 9) : '');
/** H3 week: WEEK-01/26 = the Monday-week that holds 1 April, /yy = financial year */
export const weekNoFyMon = (s) => (s ? `${weekNoMon(s)}/${String(fyOf(s)).slice(2)}` : '');
/** H3 week range: 30/12/24 to 05/01/25 */
export const weekRangeYY = (s) => {
  if (!s) return '';
  const m = monday(s); const e = addDays(m, 6); const f = (x) => `${x.slice(8, 10)}/${x.slice(5, 7)}/${x.slice(2, 4)}`;
  return `${f(m)} to ${f(e)}`;
};
/** financial quarter Q1 (Apr–Jun) … Q4 (Jan–Mar) */
export const quarterOf = (s) => (s ? `Q${Math.floor(((+s.slice(5, 7) + 8) % 12) / 3) + 1}` : '');
function dayDiff(a, b) { return Math.round((D(a) - D(b)) / 864e5); }

// ---------------------------------------------------------------------------
// Tabs of the sheet (columns in sheet order). in: typed by the user / ERP; calc: formula.
// ---------------------------------------------------------------------------
const c = (col, label, key, opt = {}) => ({ col, label, key, ...opt });
export const SALES_TABS = {
  so: {
    title: 'ORDER SHEET SO', date: 'A', consignee: 'F', docNo: 'B', amount: 'K', qty: 'J',
    cols: [c('A', 'F (DATE)', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'So No.', 'so_no', { in: 1, req: 1 }), c('C', 'Dealer Name', 'dealer', { in: 1, req: 1, master: 'dealer' }),
      c('D', 'A (NO OF BILLS)', 'bills_dealer', { in: 1, type: 'number' }), c('E', 'NBD /CRR (DEALER)', 'nbd_dealer', { in: 1, options: ['CRR', 'NBD'] }),
      c('F', 'Consignee Name', 'consignee', { in: 1, req: 1 }), c('G', 'B (NO OF BILLS)', 'bills_cons', { in: 1, type: 'number' }),
      c('H', 'NBD&CRR (Consignee)', 'nbd_cons', { in: 1, options: ['CRR', 'NBD'] }), c('I', 'Party P.O.', 'party_po', { in: 1 }),
      c('J', 'Quantity', 'qty', { in: 1, type: 'number', req: 1 }), c('K', 'Amount', 'amount', { in: 1, type: 'number', req: 1 }),
      c('L', 'MONTH', 'month'), c('M', 'WEEK NO.', 'week_fy'), c('N', 'UID NO.', 'uid'), c('O', 'RATE', 'rate', { type: 'number' }),
      c('P', 'Category', 'category'), c('Q', 'CRR/NBD - SO SALES', 'crr_nbd'), c('R', 'WEEK NO.', 'week')],
  },
  open: {
    title: 'OPEN ORDER', date: 'A', consignee: 'E', docNo: 'C', amount: 'O', qty: 'F',
    cols: [c('A', 'ORDER DATE', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'ORDER NO.', 'order_no', { in: 1 }), c('C', 'PARTY OEDER NO.', 'party_order_no', { in: 1 }),
      c('D', 'PARTY NAME', 'dealer', { in: 1, req: 1, master: 'dealer' }), c('E', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }), c('F', 'INWARD QTY', 'inward', { in: 1, type: 'number' }),
      c('G', 'SO SIZE RECEIVED  QTY', 'received', { in: 1, type: 'number' }), c('H', 'CANCEL QTY', 'cancel', { in: 1, type: 'number' }), c('I', 'RECO QTY', 'reco', { in: 1, type: 'number' }),
      c('J', 'DIRECT CANCEL QTY', 'direct_cancel', { in: 1, type: 'number' }), c('K', 'DISPATCH QTY', 'dispatch', { in: 1, type: 'number' }),
      c('L', 'PENDING OPEN ORDER', 'pending', { in: 1, type: 'number' }), c('M', 'PENDING OPEN ORDER  %', 'pending_pct', { in: 1, type: 'number' }),
      c('N', 'PENDING ORDER QTY', 'pending_qty', { in: 1, type: 'number' }), c('O', 'AMT (30/-)', 'amount', { in: 1, type: 'number' }),
      c('P', 'MONTH', 'month'), c('Q', 'WEEK NO.', 'week'), c('R', 'YEAR', 'year'), c('S', 'UID NO.', 'uid'), c('T', 'SC/S1', 'sc_s1')],
  },
  cutreel: {
    title: 'CUT-REEL', date: 'A', consignee: 'C', docNo: 'D', amount: 'J', qty: 'H',
    cols: [c('A', 'Date', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'DEALER NAME', 'dealer', { in: 1, req: 1, master: 'dealer' }), c('C', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }),
      c('D', 'bill no', 'bill_no', { in: 1 }), c('E', 'BF', 'bf', { in: 1 }), c('F', 'GSM', 'gsm', { in: 1 }), c('G', 'SIZE', 'size', { in: 1 }),
      c('H', 'QTY', 'qty', { in: 1, type: 'number', req: 1 }), c('I', 'RATE', 'rate', { in: 1, type: 'number' }), c('J', 'AMOUNT', 'amount', { in: 1, type: 'number' }),
      c('K', 'MONTH', 'month'), c('L', 'WEEK NO.', 'week'), c('M', 'YEAR', 'year'), c('N', 'UID NO.', 'uid')],
  },
  cancel: {
    title: 'CANCEL S0', date: 'A', consignee: null, docNo: 'G', amount: 'F', qty: 'C',
    cols: [c('A', 'DATE', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'SO NO', 'so_no_short', { in: 1, type: 'number' }), c('C', 'CANCEL QTY', 'qty', { in: 1, type: 'number', req: 1 }),
      c('D', 'SC- SO NUMBER', 'so_number', { in: 1 }), c('E', 'EXTRA MATERIAL DISPATCH AGAINST S.O QTY', 'reason', { in: 1, options: ['S. O QTY CANCEL', 'EXTRA MATERIAL DISPATCH AGAINST S.O QTY'] }),
      c('F', 'AMOUNT (30/-)', 'amount', { type: 'number' }), c('G', 'SC -  SO NO.', 'so_no'), c('H', 'MONTH', 'month'), c('I', 'WEEK NO.', 'week'), c('J', 'YEAR', 'year'), c('K', 'RATE', 'rate', { type: 'number' })],
  },
  // ---- SC (OPEN ORDER) HELPER SHEET -4: the three tabs that are pasted; OPEN ORDER - SHEET is worked out from them (helpers.js)
  inward: {
    title: 'INWARD QTY', helper: 'h4', date: 'A', consignee: 'E', dealer: 'D', docNo: 'B', qty: 'F', amount: null,
    cols: [c('A', 'DATE', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'ORDER NO.', 'order_no', { in: 1, req: 1 }), c('C', 'PARTY ORDER NO.', 'party_order_no', { in: 1 }),
      c('D', 'PARTY NAME', 'dealer', { in: 1, req: 1, master: 'dealer' }), c('E', 'consignee name', 'consignee', { in: 1, req: 1 }), c('F', 'Inward qty', 'qty', { in: 1, type: 'number', req: 1 }),
      c('G', 'YEAR', 'year'), c('H', 'UID', 'uid'), c('I', 'Week NO.', 'week'), c('J', 'Month', 'month')],
  },
  somade: {
    title: 'SO MADE QTY', helper: 'h4', date: 'A', consignee: 'E', dealer: 'D', docNo: 'F', qty: 'H', amount: null,
    cols: [c('A', 'DATE', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'ORDER NO.', 'order_no', { in: 1, req: 1 }), c('C', 'PARTY ORDER NO.', 'party_order_no', { in: 1 }),
      c('D', 'PARTY NAME', 'dealer', { in: 1, master: 'dealer' }), c('E', 'consignee name', 'consignee', { in: 1, req: 1 }), c('F', 'SO NO.', 'so_no', { in: 1 }),
      c('G', 'SO DATE', 'so_date', { in: 1, type: 'date' }), c('H', 'SO QTY', 'qty', { in: 1, type: 'number' }), c('I', 'DELIVERY QTY', 'delivery', { in: 1 }),
      c('J', 'RECO QTY', 'reco', { type: 'number' }), c('K', 'YEAR', 'year'), c('L', 'PROPER QTY', 'proper', { type: 'number' }), c('M', 'UID', 'uid'),
      c('N', 'Week NO.', 'week'), c('O', 'UID', 'uid2'), c('P', 'Month', 'month')],
  },
  cancelqty: {
    title: 'CANCEL QTY', helper: 'h4', date: 'A', consignee: 'E', dealer: 'D', docNo: 'F', qty: 'H', amount: null,
    cols: [c('A', 'ORDER DATE', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'ORDER NO.', 'order_no', { in: 1, req: 1 }), c('C', 'PARTY ORDER NO.', 'party_order_no', { in: 1 }),
      c('D', 'PARTY NAME', 'dealer', { in: 1, master: 'dealer' }), c('E', 'consignee name', 'consignee', { in: 1, req: 1 }), c('F', 'SO NO.', 'so_no', { in: 1 }),
      c('G', 'SO DATE', 'so_date', { in: 1, type: 'date' }), c('H', 'CANCEL QTY', 'qty', { in: 1, type: 'number', req: 1 }), c('I', 'DIRECT CANCEL QTY', 'direct_cancel', { type: 'number' }),
      c('J', 'QTY', 'qty2', { in: 1 }), c('K', 'UID', 'uid'), c('L', 'Week NO.', 'week'), c('M', 'UID', 'uid2'), c('N', 'Month', 'month')],
  },
  // ---- SC (ORDER SO) HELPER SHEET -5: SO list before FMS-31 started (Apr 2025 – Mar 2026). New SOs go in FMS-31 → ORDER SHEET SO only.
  sohist: {
    title: 'ORDER SHEET SO (old, before Apr 2026)', helper: 'h5', date: 'A', consignee: 'F', dealer: 'C', docNo: 'B', amount: 'K', qty: 'J',
    cols: [c('A', 'Date', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'So No.', 'so_no', { in: 1, req: 1 }), c('C', 'Dealer Name', 'dealer', { in: 1, req: 1, master: 'dealer' }),
      c('D', 'A (NO OF BILLS)', 'bills_dealer', { type: 'number' }), c('E', 'NBD /CRR (DEALER)', 'nbd_dealer'), c('F', 'Consignee Name', 'consignee', { in: 1, req: 1 }),
      c('G', 'B (NO OF BILLS)', 'bills_cons', { type: 'number' }), c('H', 'NBD&CRR (Consignee)', 'nbd_cons'), c('I', 'Party P.O.', 'party_po', { in: 1 }),
      c('J', 'Quantity', 'qty', { in: 1, type: 'number', req: 1 }), c('K', 'Amount', 'amount', { in: 1, type: 'number', req: 1 }), c('L', 'Month', 'month'), c('M', 'WEEK', 'week')],
  },
  // ---- DISPATCH file: bill-wise dispatch ('DS…' bill = LOCAL, 'EX…' bill = EXPORT). Feeds H1 SCOT (last dispatch date / qty) and H3.
  dispatch: {
    title: 'Dispatch Data', helper: 'disp', date: 'A', dealer: 'B', consignee: 'C', docNo: 'D', qty: 'H', amount: 'J',
    cols: [c('A', 'Date', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'Dealer Name', 'dealer', { in: 1, req: 1, master: 'dealer' }), c('C', 'Consignee Name', 'consignee', { in: 1, req: 1 }),
      c('D', 'Bill No.', 'bill_no', { in: 1 }), c('E', 'BF', 'bf', { in: 1 }), c('F', 'GSM', 'gsm', { in: 1 }), c('G', 'Size', 'size', { in: 1 }),
      c('H', 'Qty', 'qty', { in: 1, type: 'number', req: 1 }), c('I', 'Rate', 'rate', { in: 1, type: 'number' }), c('J', 'Amount', 'amount', { type: 'number' }),
      c('K', 'Month', 'month'), c('L', 'Week', 'week'), c('M', 'LOCAL / EXPORT', 'market'),
      c('N', 'Local amt', 'local_amt', { type: 'number' }), c('O', 'Export amt', 'export_amt', { type: 'number' }), c('P', 'Local qty', 'local_qty', { type: 'number' }),
      c('Q', 'Export Qty', 'export_qty', { type: 'number' }), c('R', 'Location', 'location'), c('S', 'DEALER / DIRECT', 'dd'), c('T', 'party name (handler)', 'handler')],
  },
  // ---- H5 cross-sell masters
  potential: {
    title: 'DEALER POTENTIAL (cross-sell)', helper: 'h5', date: null, dealer: 'A', consignee: null, docNo: 'A', qty: 'B', amount: null,
    cols: [c('A', 'Customer Name (DEALER)', 'dealer', { in: 1, req: 1, master: 'dealer' }), c('B', 'Total Bussiness available With This Client (QTY (MT))/MONTH', 'potential', { in: 1, type: 'number', req: 1 })],
  },
  product: {
    title: 'PRODUCT LIST SKU', helper: 'h5', date: null, dealer: null, consignee: null, docNo: 'A', qty: null, amount: null,
    cols: [c('A', 'PRODUCT LIST', 'product', { in: 1, req: 1 })],
  },
  // ---- H3 · SC (CLIENT NATURE SHEET) HELPER SHEET -3
  booking: {
    title: 'all booking data', helper: 'h3', date: 'B', dealer: 'C', consignee: 'D', docNo: 'A', qty: 'K', amount: null,
    cols: [c('A', 'order no', 'order_no', { in: 1, req: 1 }), c('B', 'Order Date', 'date', { in: 1, type: 'date', req: 1 }), c('C', 'Dealer Name', 'dealer', { in: 1, req: 1, master: 'dealer' }),
      c('D', 'Consignee Name', 'consignee', { in: 1, req: 1 }), c('E', 'Party P.O.', 'party_po', { in: 1 }), c('F', 'BF', 'bf', { in: 1 }), c('G', 'GSM', 'gsm', { in: 1 }),
      c('H', 'Size', 'size', { in: 1 }), c('I', 'Color', 'color', { in: 1, options: ['NATURAL', 'GOLDEN YELLOW', 'CADBURY BROWN'] }), c('J', 'Combo', 'combo'),
      c('K', 'Quantity', 'qty', { in: 1, type: 'number', req: 1 }), c('L', 'week day', 'weekday'), c('M', 'BF  Color', 'bf_color'), c('N', 'DEALER / DIRECT', 'dd'),
      c('O', 'Week Range', 'week_range'), c('P', 'Week', 'week'), c('Q', 'Month', 'month'), c('R', 'Month No.', 'month_no'), c('S', 'Quarter', 'quarter'),
      c('T', 'Dealer Name (handler)', 'handler'), c('U', 'UID', 'uid')],
  },
  packing: {
    title: 'packing data', helper: 'h3', date: 'A', dealer: 'C', consignee: 'D', docNo: 'B', qty: 'I', amount: null,
    cols: [c('A', 'Pack.Date', 'date', { in: 1, type: 'date', req: 1 }), c('B', 'Reel No', 'reel_no', { in: 1, req: 1 }), c('C', 'PARTY NAME', 'dealer'), c('D', 'CONGINEE NAME', 'consignee'),
      c('E', 'BF', 'bf', { in: 1 }), c('F', 'GSM', 'gsm', { in: 1 }), c('G', 'Size', 'size', { in: 1 }), c('H', 'color', 'color', { in: 1 }), c('I', 'Net Wt.', 'qty', { in: 1, type: 'number', req: 1 }),
      c('J', 'Joints', 'joints', { in: 1 }), c('K', 'Order', 'order_no', { in: 1 }), c('L', 'Agbord', 'agbord', { in: 1 }), c('M', 'Raping', 'raping', { in: 1 }), c('N', 'Remark', 'remark', { in: 1 }),
      c('O', 'Jumbo No.', 'jumbo', { in: 1 }), c('P', 'Diameter', 'diameter', { in: 1 }), c('Q', 'WEEK NO.', 'week'), c('R', 'WEEK RANGE', 'week_range'), c('S', 'UNIQUE CODE', 'uid'),
      c('T', 'RUN WEEK', 'run_week'), c('U', 'RUN MONTH', 'run_month')],
  },
  // ---- masters (one copy each; H1 Consignee Details / DEALER-DIRECT-EXPORT and H5 consignee data are the same list)
  consignee: {
    title: 'consignee data', helper: 'master', date: null, dealer: 'B', consignee: 'A', docNo: 'A', qty: null, amount: null,
    cols: [c('A', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }), c('B', 'DEALER NAME', 'dealer', { in: 1, master: 'dealer' }), c('C', 'TYPE', 'type', { in: 1, options: ['DEALER', 'DIRECT', 'EXPORT'] }),
      c('D', 'NUMBER (CONSIGNEE)', 'phone', { in: 1 }), c('E', 'Email (CONSGINEE)', 'email', { in: 1 }), c('F', 'CONTACT PERSON (CONSIGNEE)', 'person', { in: 1 }),
      c('G', 'LOCAL / EXPORT', 'market', { in: 1, options: ['LOCAL', 'EXPORT'] }),
      // party master (CRR WebApp T2)
      c('H', 'DC CLIENT', 'dc_client', { in: 1, options: ['SUPER DC', 'DC'] }), c('I', 'LOCATION', 'location', { in: 1 }),
      c('J', 'CAPACITY (MT / MONTH)', 'capacity', { in: 1, type: 'number' }), c('K', 'PREFERRED CALL TIME', 'call_time', { in: 1 })],
  },
  dc: {
    title: 'New DC Sheet', helper: 'h1', date: null, dealer: 'B', consignee: 'A', docNo: 'A', qty: null, amount: null,
    cols: [c('A', 'CONSIGNEE NAME (DC CLIENT)', 'consignee', { in: 1, req: 1 }), c('B', 'DEALER NAME', 'dealer', { in: 1, master: 'dealer' })],
  },
  superdc: {
    title: 'New Super DC Sheet', helper: 'h1', date: null, dealer: 'B', consignee: 'A', docNo: 'A', qty: null, amount: null,
    cols: [c('A', 'SUPER DC CLIENT (GC)', 'consignee', { in: 1, req: 1 }), c('B', 'DEALER NAME', 'dealer', { in: 1, master: 'dealer' })],
  },
  capacity: {
    title: '4) Consignee Wise / Qty Wise', helper: 'h1', date: null, dealer: null, consignee: 'A', docNo: 'A', qty: 'B', amount: null,
    cols: [c('A', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }), c('B', 'CAPACITY MT/Month (SCOPE OF WORK)', 'capacity', { in: 1, type: 'number', req: 1 })],
  },
  otd: {
    title: 'FMS -3 OTD (pending order)', helper: 'h1', date: null, dealer: null, consignee: 'A', docNo: 'A', qty: 'B', amount: null,
    cols: [c('A', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }), c('B', 'PENDING QTY (kg)', 'pending', { in: 1, type: 'number', req: 1 })],
  },
  credit: {
    title: 'CREDIT LIMIT SHEET', helper: 'h1', date: null, dealer: null, consignee: 'A', docNo: 'A', qty: null, amount: 'C',
    cols: [c('A', 'Party', 'party', { in: 1, req: 1 }), c('B', 'Credit Limit Approved', 'limit', { in: 1, type: 'number' }), c('C', 'Outstanding Amount', 'outstanding', { in: 1, type: 'number' }),
      c('D', 'Balance', 'balance', { type: 'number' }), c('E', 'Payment Terms', 'terms', { in: 1 })],
  },
  payment: {
    title: 'PAYMENT SHEET (outstanding)', helper: 'h1', date: null, dealer: null, consignee: 'A', docNo: 'A', qty: null, amount: 'B',
    cols: [c('A', 'Party', 'party', { in: 1, req: 1 }), c('B', 'OUTSTANDING AMOUNT', 'outstanding', { in: 1, type: 'number', req: 1 })],
  },
  qc: {
    title: 'QC SHEET', helper: 'h1', date: 'A', dealer: null, consignee: 'B', docNo: 'C', qty: null, amount: null,
    cols: [c('A', 'Date', 'date', { in: 1, type: 'date' }), c('B', 'Consignee Name', 'consignee', { in: 1, req: 1 }), c('C', 'QC TYPE', 'qc_type', { in: 1, req: 1 }), c('D', 'Remark', 'remark', { in: 1 })],
  },
  exporttrack: {
    title: 'EXPORT -TRACKING SHEET', helper: 'h1', date: 'C', dealer: null, consignee: 'A', docNo: 'B', qty: 'F', amount: null,
    cols: [c('A', 'Consignee Name', 'consignee', { in: 1, req: 1 }), c('B', 'Bill No.', 'bill_no', { in: 1 }), c('C', 'Date', 'date', { in: 1, type: 'date' }), c('D', 'GSM', 'gsm', { in: 1 }),
      c('E', 'BF', 'bf', { in: 1 }), c('F', 'QTY', 'qty', { in: 1, type: 'number' }), c('G', '$ RATE', 'usd_rate', { in: 1, type: 'number' }), c('H', 'ETA', 'eta', { in: 1, type: 'date' }),
      c('I', 'EXPORT PAYMENT RECEIVED AMOUNT', 'received', { in: 1, type: 'number' }), c('J', 'EXPORT DELAY DAYS PAYMENT RECEIVED', 'delay', { in: 1, type: 'number' })],
  },
  redclient: {
    title: 'RED CLIENT', helper: 'h1', date: null, dealer: 'A', consignee: 'B', docNo: 'B', qty: null, amount: null,
    cols: [c('A', 'DEALER NAME', 'dealer', { in: 1, master: 'dealer' }), c('B', 'CONSIGNEE NAME', 'consignee', { in: 1, req: 1 }), c('C', 'REASON', 'reason', { in: 1 })],
  },
};
SALES_TABS.so.dealer = 'C'; SALES_TABS.open.dealer = 'D'; SALES_TABS.cutreel.dealer = 'B';
SALES_TABS.so.note = 'D / E / G / H left empty are worked out by themselves: bills of the dealer / consignee in the 180 days before the SO date (> 0 = CRR, else NBD).';
SALES_TABS.open.readonly = true;
SALES_TABS.open.note = 'Fills itself from Helper Sheets → H4 · OPEN ORDER (paste INWARD QTY / SO MADE QTY / CANCEL QTY there; RECO / DIRECT CANCEL are typed there when an order is closed).';

const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
};

/**
 * Fill the formula columns of one sales row (input: { A: '2026-04-01', B: 'S0000…', … }).
 * Values already present (rows imported from the old sheet) are kept as they were.
 * ctx: { dealerMarket(name) → LOCAL/EXPORT, soRate(soNo) → rate }
 */
export function fillSalesRow(kind, input, ctx = {}) {
  const t = SALES_TABS[kind];
  const r = {};
  for (const col of t.cols) {
    let v = input[col.col];
    if (typeof v === 'string') v = v.trim();
    if (v === '' || v === undefined) v = null;
    if (v != null && col.type === 'number') v = num(v);
    if (v != null && col.type === 'date') v = ymd(v);
    r[col.col] = v ?? (col.in && col.def ? col.def : null);
  }
  const keep = (col, f) => { if (r[col] == null || r[col] === '') r[col] = f(); };
  const A = r.A;
  if (kind === 'so') {
    keep('L', () => monthText(A)); keep('M', () => weekNoFy(A)); keep('R', () => weekNo(A));
    keep('N', () => (A ? `${P(r.C)}-${P(r.F)}-${P(r.M)}` : ''));
    keep('O', () => (A && r.J ? r.K / r.J : null));
    keep('P', () => (A && ctx.dealerMarket ? ctx.dealerMarket(r.C) || '' : ''));
    // D/E/G/H left blank: the 180-day rule fills them after saving (helpers.js autoCrrNbd)
    if (r.E == null && r.H == null && r.D == null && r.G == null) r._auto = 1;
    if (!r._auto) keep('Q', () => (A ? (r.E === 'CRR' && r.H === 'CRR' ? 'CRR' : 'NBD') : ''));
  } else if (kind === 'inward') {
    keep('G', () => (A ? A.slice(0, 4) : '')); keep('H', () => (r.B == null ? '' : txt(r.B).includes('-') ? txt(r.B) : `${txt(r.B)}-${A ? A.slice(0, 4) : ''}`));
    keep('I', () => weekNoMon(A)); keep('J', () => monthText(A));
  } else if (kind === 'somade') {
    keep('K', () => (A ? A.slice(0, 4) : '')); keep('L', () => num(r.I)); keep('M', () => (r.B == null ? '' : txt(r.B).includes('-') ? txt(r.B) : `${txt(r.B)}-${A ? A.slice(0, 4) : ''}`));
    keep('N', () => weekNoMon(r.G)); keep('O', () => `${txt(r.E)}-${txt(r.C)}-${txt(r.B)}`); keep('P', () => monthText(r.G));
  } else if (kind === 'cancelqty') {
    keep('K', () => (r.B == null ? '' : txt(r.B).includes('-') ? txt(r.B) : `${txt(r.B)}-${txt(r.J)}`)); keep('L', () => weekNoMon(r.G));
    keep('M', () => `${txt(r.E)}-${txt(r.C)}-${txt(r.B)}`); keep('N', () => monthText(r.G));
  } else if (kind === 'sohist') {
    keep('L', () => monthText(A)); keep('M', () => weekNoMon(A));
  } else if (kind === 'open') {
    keep('P', () => monthText(A)); keep('Q', () => weekNo(A)); keep('R', () => yearText(A));
    keep('S', () => (A ? `${P(r.D)}-${P(r.E)}-${P(r.Q)}` : ''));
  } else if (kind === 'cutreel') {
    keep('J', () => (r.H != null && r.I != null ? r.H * r.I : null));
    keep('K', () => monthText(A)); keep('L', () => weekNo(A)); keep('M', () => yearText(A));
    keep('N', () => (A ? `${P(r.B)}-${P(r.C)}-${P(r.L)}` : ''));
  } else if (kind === 'dispatch') {
    keep('J', () => (r.H != null && r.I != null ? r.H * r.I : null));
    keep('K', () => (A ? `${MON[+A.slice(5, 7) - 1]}-${A.slice(2, 4)}` : '')); keep('L', () => weekNo(A));
    keep('M', () => { const b = txt(r.D).toUpperCase(); return b.startsWith('DS') ? 'LOCAL' : b.startsWith('EX') ? 'EXPORT' : ''; });
    keep('N', () => (r.M === 'LOCAL' ? r.J : null)); keep('O', () => (r.M === 'EXPORT' ? r.J : null));
    keep('P', () => (r.M === 'LOCAL' ? r.H : null)); keep('Q', () => (r.M === 'EXPORT' ? r.H : null));
    { const di = ctx.dealerInfo?.(r.B); keep('R', () => di?.location || ''); keep('S', () => (di?.type || '').toUpperCase()); keep('T', () => di?.person || ''); }
  } else if (kind === 'booking') {
    const Bd = r.B;
    keep('J', () => [txt(r.F), txt(r.G), txt(r.I)].join('-')); keep('L', () => (Bd ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][D(Bd).getUTCDay()] : ''));
    keep('M', () => `${txt(r.F)}  ${txt(r.I)}`); keep('N', () => (ctx.dealerInfo?.(r.C)?.type || '').toUpperCase());
    keep('O', () => weekRangeYY(Bd)); keep('P', () => weekNoFyMon(Bd)); keep('Q', () => monthText(Bd)); keep('R', () => fyMonthNo(Bd)); keep('S', () => quarterOf(Bd));
    keep('T', () => ctx.dealerInfo?.(r.C)?.person || ''); keep('U', () => `${txt(r.C)}//${txt(r.D)}`);
  } else if (kind === 'packing') {
    const b = ctx.bookingOf?.(r.K);
    keep('C', () => b?.C || ''); keep('D', () => b?.D || '');
    keep('Q', () => weekNoFyMon(A)); keep('R', () => weekRangeYY(A)); keep('S', () => `${weekNoFyMon(A)}-${txt(r.C)}-${txt(r.D)}`);
  } else if (kind === 'credit') {
    keep('D', () => (r.B ?? 0) - (r.C ?? 0));
  } else if (kind === 'cancel') {
    // G: the full SO number (sheet built it as "S" & 5 digits & "2526"; the ERP number in D is used when given)
    keep('G', () => r.D || (r.B != null ? `S${pad(r.B, 5)}${A ? `${String(fyOf(A)).slice(2)}${String(fyOf(A) + 1).slice(2)}` : ''}` : ''));
    keep('K', () => (r.B != null ? (ctx.soRate && ctx.soRate(r.G)) || 30 : null));
    keep('F', () => (r.C > 0 ? r.C * (r.K ?? 30) : 0));
    keep('H', () => monthText(A)); keep('I', () => weekNo(A)); keep('J', () => yearText(A));
  }
  return r;
}

// ---------------------------------------------------------------------------
// FMS - 31 CRR, columns AE … BO for one enquiry row
// idx (built once from the sales tabs by buildIndex):
//   soByCons, openByCons, cutByCons: Map(K(consignee) → rows sorted by date)
//   soByUid, openByUid, cutByUid: Map(K(uid) → rows)   soByNo: Map(K(so no) → rows)   cancelBySo: Map(K(G) → rows)
// ---------------------------------------------------------------------------
export function buildIndex(rowsByKind) {
  const idx = { soByCons: new Map(), openByCons: new Map(), cutByCons: new Map(), soByUid: new Map(), openByUid: new Map(), cutByUid: new Map(), soByNo: new Map(), cancelBySo: new Map(), soByConsWeek: new Map() };
  const push = (m, k, v) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const r of rowsByKind.so || []) {
    push(idx.soByCons, K(r.F), r); push(idx.soByUid, K(r.N), r); push(idx.soByNo, K(r.B), r);
    if (r.A) push(idx.soByConsWeek, `${K(r.F)}|${monday(r.A)}`, r);
  }
  for (const r of rowsByKind.open || []) { push(idx.openByCons, K(r.E), r); push(idx.openByUid, K(r.S), r); }
  for (const r of rowsByKind.cutreel || []) { push(idx.cutByCons, K(r.C), r); push(idx.cutByUid, K(r.N), r); }
  for (const r of rowsByKind.cancel || []) push(idx.cancelBySo, K(r.G), r);
  return idx;
}

const sumOf = (rows, col, test = () => true) => (rows || []).reduce((s, r) => s + (test(r) ? Number(r[col]) || 0 : 0), 0);
const inWin = (from, to, inclusive = false) => (r) => r.A && from && r.A >= from && (inclusive ? r.A <= to : r.A < to);

/** f = enquiry fields (sheet A–M + manual columns), returns { AE … BM } exactly like the sheet */
export function sellColumns(f, idx) {
  const B = ymd(f.enquiry_date);
  if (!B) return {};
  const E = K(f.consignee);
  const o = {};
  o.AL = weekRange(B); o.AM = weekNo(B); o.FYW = weekNoFy(B); o.AN = monthText(B); o.AO = yearText(B);
  o.AP = f.runs ? f.runs : f.source || '';
  o.AT = fyMonthNo(B);
  // AF: SO quantity (MT), consignee, [B, B+7)
  o.AF = sumOf(idx.soByCons.get(E), 'J', inWin(B, addDays(B, 7))) / 1000;
  // AG: SO amount, else open order AMT, else cut-reel amount; window starts at ONLY S1 DATE when ERF = S1
  const st = f.erf === 'S1' ? ymd(f.only_s1_date) : B;
  const win = st ? inWin(st, addDays(st, 7)) : () => false;
  const soA = sumOf(idx.soByCons.get(E), 'K', win);
  const opA = sumOf(idx.openByCons.get(E), 'O', win);
  const cuA = sumOf(idx.cutByCons.get(E), 'J', win);
  o.AG = soA > 0 ? soA : opA > 0 ? opA : cuA;
  o.AG_SOURCE = soA > 0 ? 'SO' : opA > 0 ? 'OPEN ORDER' : cuA > 0 ? 'CUT-REEL' : '';
  // AE: REMARK (C7/D7 enquiry marked NO in BO is never a sale)
  o.AE = f.source === 'C7/D7' && f.c7d7_sales === 'NO' ? 'NOT SALE' : o.AG === 0 ? 'NOT SALE' : 'SALE DONE';
  // BB / BC / BM unique keys
  o.BB = `${P(f.dealer)}-${P(f.consignee)}-${P(o.AM)}`;
  const wn = +o.AM.replace('WEEK-', '');
  o.BC = `${P(f.consignee)}-${P(f.requirement)}-WEEK-${pad(wn + 1)}`;
  o.BM = `${P(f.dealer)}-${P(o.AM)}`;
  const bb = K(o.BB); const bc = K(o.BC);
  // AH / AJ: open order inward / dispatch by UID (BB, else BC)
  const byU = (m, u, ...cols) => cols.reduce((s, col) => s + sumOf(m.get(u), col), 0);
  o.AH = byU(idx.openByUid, bb, 'F') || byU(idx.openByUid, bc, 'F');
  o.AJ = byU(idx.openByUid, bb, 'I', 'J') || byU(idx.openByUid, bc, 'I', 'J');
  // AI: open order RECO + DIRECT CANCEL, consignee, [B, B+7)
  o.AI = sumOf(idx.openByCons.get(E), 'I', inWin(B, addDays(B, 7))) + sumOf(idx.openByCons.get(E), 'J', inWin(B, addDays(B, 7)));
  // AR sales person / AS assigned to other / AX SC-S1
  const Kf = f.erf || ''; const T = f.lead_assigned_to || ''; const R = f.scot_type || '';
  const sc = Kf === 'SC1' || Kf === 'SC2';
  if (!Kf) o.AR = '';
  else if (Kf === 'S1' || Kf === 'S2') o.AR = Kf;
  else if (T === 'PRIYANKA' || /SC1|SC2|OSR1|OSR2/.test(T) || (R === 'NO' && sc) || (sc && /S1|S2|OSR1|OSR2/.test(T))) o.AR = T === 'PRIYANKA' ? 'PRIYANKA' : 'CHANDANI';
  else o.AR = R === 'NO' || Kf === T ? Kf : T;
  o.AS = Kf ? (['S1', 'S2', 'OSR1', 'OSR2'].includes(T) ? T : 'SC') : '';
  o.AX = !o.AR ? '' : ['CHANDANI', 'PRIYANKA', 'OTHER'].includes(o.AR) ? 'SC' : o.AR === 'S1' ? 'S1' : '';
  // AU duplicate key (AV / AY / AZ need all rows – see sheetTotals)
  o.AU = o.AE === 'SALE DONE' ? `${f.consignee}/${o.AM}/${o.AI}` : '';
  // AW: SO amount, consignee, [B, B+7] (both days included)
  o.AW = sumOf(idx.soByCons.get(E), 'K', inWin(B, addDays(B, 7), true));
  // BD / BE / BF: first SO number of the enquiry week, else of the next week
  o.BF = addDays(monday(B), 7);
  o.BD = idx.soByConsWeek.get(`${E}|${monday(B)}`)?.[0]?.B || '-';
  o.BE = o.BD !== '-' ? '' : idx.soByConsWeek.get(`${E}|${o.BF}`)?.[0]?.B || '';
  // BH cut-reel, BI open order, BJ SO, BK cancel – actual sales by UID / SO number
  o.BH = sumOf(idx.cutByUid.get(bb), 'J') + sumOf(idx.cutByUid.get(bc), 'J');
  o.BI = sumOf(idx.openByUid.get(bb), 'O') + sumOf(idx.openByUid.get(bc), 'O');
  const soU = (u) => sumOf(idx.soByUid.get(u), 'K');
  const soN = (n) => (n && n !== '-' ? sumOf(idx.soByNo.get(K(n)), 'K') : 0);
  o.BJ = (soU(bb) === 0 ? soN(o.BD) : soU(bb)) + (soU(bc) === 0 ? soN(o.BE) : soU(bc));
  const cn = (n) => (n && n !== '-' ? sumOf(idx.cancelBySo.get(K(n)), 'F') : 0);
  o.BK = cn(o.BD) + cn(o.BE);
  // BG: date of the actual sale
  const first = (rows) => rows?.[0]?.A || '';
  if (!o.BI && !o.BH && !o.BK && !o.BJ) o.BG = '';
  else if (o.BI > 0) o.BG = first(idx.openByUid.get(bb));
  else if (o.BH > 0) o.BG = first(idx.cutByUid.get(bb)) || first(idx.cutByUid.get(bc));
  else if (o.BJ > 0) o.BG = first(idx.soByUid.get(bb)) || first(idx.soByUid.get(bc)) || first(idx.soByNo.get(K(o.BD))) || first(idx.soByNo.get(K(o.BE)));
  else o.BG = first(idx.cancelBySo.get(K(o.BD))) || first(idx.cancelBySo.get(K(o.BE)));
  return o;
}

/** AV duplicates, AY weekly total, AZ monthly total – need every row in sheet order (by timestamp). */
export function sheetTotals(rows, soWeekTotals, soMonthTotals) {
  const seenAU = new Map(); const countAU = new Map(); const seenW = new Set(); const seenM = new Set();
  for (const r of rows) if (r.AU) countAU.set(r.AU, (countAU.get(r.AU) || 0) + 1);
  for (const r of rows) {
    if (r.AU) { const n = (seenAU.get(r.AU) || 0) + 1; seenAU.set(r.AU, n); r.AV = n === 1 ? 'OK' : countAU.get(r.AU) > 1 ? 'DUPLICATE' : 'OK'; } else r.AV = '-';
    // AY: first row of each week shows the SO amount of that week (sheet compared WEEK-01 with WEEK-01/26 and always got 0; fixed)
    if (r.AM && !seenW.has(r.AM)) { seenW.add(r.AM); r.AY = soWeekTotals.get(r.FYW) || 0; } else r.AY = '';
    if (r.AN && !seenM.has(r.AN)) { seenM.add(r.AN); r.AZ = soMonthTotals.get(r.AN) || 0; } else r.AZ = '';
  }
  return rows;
}

/** Steps N … AD for one enquiry from its step instances (Planned / Actual / Status / Delay like the sheet). */
export function stepColumns(insts, today) {
  const by = Object.fromEntries((insts || []).filter((i) => i.state !== 'cancelled').map((i) => [i.step_code, i]));
  const delay = (p, a) => (!p ? '' : dayDiff(p.slice(0, 10), (a || today).slice(0, 10)));
  const m = by.M1; const l = by.L2; const n = by.N3;
  return {
    N: m?.planned_at || '', O: m?.actual_at || '', P: m?.actual_at ? 'Done' : '', Q: delay(m?.planned_at, m?.actual_at),
    U: l?.planned_at || '', V: l?.actual_at || '', W: l?.actual_at ? 'Done' : '', X: delay(l?.planned_at, l?.actual_at),
    Y: n?.planned_at || '', Z: n?.actual_at || '', AA: n?.actual_at ? 'Done' : '', AD: delay(n?.planned_at, n?.actual_at),
    FU: n?.follow_ups || 0,
    ids: { M1: m?.id, L2: l?.id, N3: n?.id }, pending: { M1: m?.state === 'pending', L2: l?.state === 'pending', N3: n?.state === 'pending' },
  };
}

// ---------------------------------------------------------------------------
// Column list of the FMS tab (sheet row 1 group, row 3 header) – drawn by the client in this order
// ---------------------------------------------------------------------------
export const FMS_COLUMNS = [
  ['A', 'Timestamp', 'ENQUIRY CAPTURE DATA'], ['B', 'ENQUIRY DATE'], ['C', 'ENQUIRY NO.'], ['D', 'DEALER NAME'], ['E', 'CONSIGNEE NAME'], ['F', 'REQUIREMENT'],
  ['G', 'CATEGORY'], ['H', 'LOCATION'], ['I', 'TYPE'], ['J', 'QUALITY'], ['K', 'ERF'], ['L', 'LHB'], ['M', 'SOURCE'],
  ['N', 'PLANNED', 'Step-1 (MEETING)'], ['O', 'ACTUAL'], ['P', 'STATUS'], ['Q', 'DELAY'], ['R', 'SCOT TYPE'], ['S', 'Runs'],
  ['T', 'LEAD ASSIGNED TO', 'Step-2 (LEAD ASSIGN TO)'], ['U', 'PLANNED-2'], ['V', 'ACTUAL-2'], ['W', 'STATUS-2'], ['X', 'DELAY-2'],
  ['Y', 'PLANNED-3', 'Step-3 (NEGOTIATION )'], ['Z', 'ACTUAL-3'], ['AA', 'STATUS-3'], ['AB', 'NEXT FOLLOW UP DATE'], ['FU', 'FOLLOW UP COUNT'], ['AC', 'SCOT TYPE-3'], ['AD', 'DELAY-3'],
  ['AE', 'REMARK', 'SELL DATA'], ['AF', 'ACTUAL ORDER QTY (MT)'], ['AG', 'SO + OPEN ORDER AMT'], ['AH', 'TOTAL OPEN ORDER INWARD QTY'], ['AI', 'OPEN ORDER DISPATCH QTY (SC/S1)'],
  ['AJ', 'TOTAL OPEN ORDER DISPATCH QTY'], ['AK', 'COMMENT FROM LINK'], ['AL', 'Week Range'], ['AM', 'Week'], ['AN', 'Month'], ['AO', 'Year'], ['AP', 'CRR-TYPE'],
  ['AQ', 'Dream Clients'], ['AR', 'Sales Person'], ['AS', 'ASSIGNED TO OTHER'], ['AT', 'Month No.'], ['AU', 'DUPLICATES VALUES'], ['AV', 'DUPLICATES COUNTS'], ['AW', 'SO AMT'],
  ['AX', 'SC / S1 - SALES'], ['AY', 'TOTAL SALES (W)'], ['AZ', 'TOTAL SALES (M)'], ['BA', 'ONLY S1 DATE'], ['BB', 'UID. NO.'], ['BC', 'UID. NO -2'],
  ['BD', 'SO NUMBER (CURRECT WEEK)'], ['BE', 'SO NUMBER (NEXT WEEK)'], ['BF', 'NEXT DATE'], ['BG', 'SO DATE'], ['BH', 'TOTAL CUT-REEL ACTUAL SALES'],
  ['BI', 'TOTAL OPEN ORDER  ACTUAL SALES'], ['BJ', 'TOTAL SO ACTUAL SALES'], ['BK', 'TOTAL CANCEL ORDER  ACTUAL SALES'], ['BL', 'LAST ORDER DATE'], ['BM', 'DEALER-WEEK'],
  ['BN', 'PI/PQC/PD (NEXT FOLLOWUP DATE)'], ['BO', 'C7/D7 SALES'],
].map(([col, label, group]) => ({ col, label, group }));

/** columns of the FMS tab that the SC types directly in the sheet → record field */
export const FMS_EDIT = { R: 'scot_type', S: 'runs', T: 'lead_assigned_to', AK: 'comment', BA: 'only_s1_date', BL: 'last_order_date', BN: 'pi_followup_date', BO: 'c7d7_sales' };
