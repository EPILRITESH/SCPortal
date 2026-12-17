// =============================================================================
//  Helper sheets, part 2 – worked out inside the portal from one copy of each table:
//    H5  cross-sell (wallet share by dealer / by consignee)
//    H1  SCOT Sheet + Report C            (see scot.js)
//    H3  booking → packing → party analysis (see h3.js)
// =============================================================================
import { all } from './db.js';
import { K, addDays } from './sheet.js';

const J = (s) => JSON.parse(s || '{}');
const n = (v) => { const x = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
export async function rowsOf(kind, where = '', ...p) {
  return (await all(`SELECT id, cols FROM sales_rows WHERE kind=? ${where} ORDER BY doc_date, id`, kind, ...p)).map((x) => ({ id: x.id, ...J(x.cols) }));
}

/**
 * H5 · QTY WISE (DEALER/DIRECT) CROSSSELL and AVG RUPEE SHEET (DEALER/DIRECT)
 *   C  Total business available with this client (MT / month)  – DEALER POTENTIAL list
 *   D  Billing we do with this client (MT) = Σ SO qty (FMS-31 ORDER SHEET SO + older SOs) in [start, stop] ÷ 1000
 *   E  % wallet share = D ÷ C × 100 · F % we lose = G ÷ C × 100 · G qty we lose = C − D
 * (The sheet sorted B:C by potential but D still read the unsorted list, so billing sat on the wrong dealer; matched by dealer here.)
 */
export async function crossSell({ from, to, dealer }) {
  const so = await all(`SELECT dealer, consignee, consignee_key, doc_date, qty FROM sales_rows WHERE kind IN ('so','sohist') AND doc_date>=? AND doc_date<=?`, from, to);
  const pot = await rowsOf('potential');
  const products = (await rowsOf('product')).length;
  const byDealer = new Map();
  for (const r of so) byDealer.set(K(r.dealer), (byDealer.get(K(r.dealer)) || 0) + n(r.qty));
  const dealers = pot.map((p) => {
    const C = n(p.B); const D = (byDealer.get(K(p.A)) || 0) / 1000; const G = C - D;
    return { id: p.id, B: p.A, C, D, E: C ? (D / C) * 100 : null, F: C ? (G / C) * 100 : null, G };
  }).sort((a, b) => b.C - a.C);
  let consignees = [];
  if (dealer) {
    // H: products he buys from us = unique products booked by the consignee in the window (H3 all booking data); I = products in the list
    const book = await all(`SELECT consignee_key, json_extract(cols,'$.J') combo FROM sales_rows WHERE kind='booking' AND dealer=? COLLATE NOCASE AND doc_date>=? AND doc_date<=?`, dealer, from, to);
    const prod = new Map();
    for (const b of book) { if (!prod.has(b.consignee_key)) prod.set(b.consignee_key, new Set()); if (b.combo) prod.get(b.consignee_key).add(K(b.combo)); }
    const m = new Map();
    for (const r of so.filter((x) => K(x.dealer) === K(dealer))) {
      const k = r.consignee_key; if (!m.has(k)) m.set(k, { B: r.consignee, D: 0 }); m.get(k).D += n(r.qty) / 1000;
    }
    consignees = [...m.entries()].sort((a, b) => String(a[1].B).localeCompare(String(b[1].B))).map(([k, x]) => {
      const H = x.D === 0 ? 0 : prod.get(k)?.size || 0;
      return { B: x.B, D: x.D, H, I: products, J: !products || !H ? 0 : 100 - (H / products) * 100 };
    });
  }
  const dealerList = [...new Set(so.map((r) => r.dealer).filter(Boolean))].sort();
  return { from, to, dealers, consignees, dealerList, products };
}

export { addDays };
