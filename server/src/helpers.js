// =============================================================================
//  Helper sheets that used to feed FMS-31, now worked out inside the portal.
//
//  H4  SC (OPEN ORDER) HELPER SHEET -4
//      INWARD QTY, SO MADE QTY, CANCEL QTY are pasted (sales_rows kinds inward / somade / cancelqty).
//      OPEN ORDER - SHEET is calculated from them, exactly like the sheet's formulas:
//        G SO SIZE RECEIVED = Σ SO MADE QTY!H   (same consignee E + party order no C + order no B)
//        H CANCEL QTY       = Σ CANCEL QTY!H    (same key)
//        I RECO QTY         = typed when the order is closed (blank = 0 while open); "Close order" fills G − H
//        J DIRECT CANCEL    = typed when the order is closed (blank = 0 while open); "Close order" fills F − I
//        K DISPATCH QTY     = Σ SO MADE QTY!L (delivery qty as a number); typed when shipped without an SO line
//        L = F − (G + J)  ·  M = N ÷ F  ·  N = max(L, 0)  ·  O = F × 30
//      The rows from `open_order_from` on become FMS-31 → OPEN ORDER (no more copy-paste), and Step-4 is recalculated.
//
//  H5  SC (ORDER SO) HELPER SHEET -5
//      ORDER SHEET SO = FMS-31 ORDER SHEET SO + the older SOs (kind sohist). New SOs: one place only (FMS-31 → ORDER SHEET SO).
//      CRR / NBD (D, E, G, H): number of bills of the dealer / consignee in the 180 days before the SO date; > 0 → CRR, else NBD.
// =============================================================================
import { all, get, run, batch, now, setting } from './db.js';
import { fillSalesRow, monthText, weekRange, weekNoMon, txt, K, fyOf } from './sheet.js';

const J = (s) => JSON.parse(s || '{}');
const n = (v) => { const x = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const key = (e, c, b) => `${K(e)}|${K(txt(c))}|${K(txt(b))}`;
export const H4_KINDS = ['inward', 'somade', 'cancelqty'];

async function rowsOf(kind) {
  return (await all('SELECT id, cols FROM sales_rows WHERE kind=? ORDER BY doc_date, id', kind)).map((x) => ({ id: x.id, ...J(x.cols) }));
}
export const openOrderFrom = async () => (await rules()).open_order_from;

/** rules that were typed inside the sheet formulas, now one place (Settings → Rules) */
export const RULE_DEFAULTS = {
  crr_days: 180, // CRR / NBD: bills of the dealer / consignee in the last N days
  active_days: 90, // 'Active' customer: ordered in the last N days (SCOT order frequency window)
  avg_months: 6, // SCOT avg order size / month: SO qty of the last N months ÷ N
  bfgsm_days: 180, // SCOT BF / GSM / shade: unique values of the last N days
  default_rate: 30, // AMT (30/-): qty × rate when no rate is known
  open_order_from: '2026-04-01', // orders from this date fill FMS-31 → OPEN ORDER
  report_shade: 'GOLDEN YELLOW', // H3 ORDER AND DISPATCH REPORT shade
  report_from: '2026-04-01', report_to: '2027-01-01',
  call_gap_days: 7, // CRR call list: a regular party not called for N days comes back on today's list
  pending_red_pct: 100, // CRR call list: pending % above this is shown red
};
export async function rules() {
  let saved = {};
  try { saved = JSON.parse((await setting('rules')) || '{}'); } catch { saved = {}; }
  const legacy = await setting('open_order_from');
  return { ...RULE_DEFAULTS, ...(legacy ? { open_order_from: legacy } : {}), ...saved };
}

/** OPEN ORDER - SHEET rows (A … T) from the three pasted tabs */
export async function openOrderSheet() {
  const [inw, so, ca, manual] = [await rowsOf('inward'), await rowsOf('somade'), await rowsOf('cancelqty'), await all('SELECT * FROM open_order_manual')];
  const man = new Map(manual.map((m) => [K(m.uid), m]));
  const G = new Map(); const Kd = new Map(); const H = new Map();
  const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
  for (const r of so) { const k = key(r.E, r.C, r.B); add(G, k, n(r.H)); add(Kd, k, n(r.L ?? r.I)); }
  for (const r of ca) add(H, key(r.E, r.C, r.B), n(r.H));
  return inw.map((r) => {
    const k = key(r.E, r.C, r.B); const uid = `${txt(r.E)}-${txt(r.C)}-${txt(r.B)}`;
    const F = n(r.F); const g = G.get(k) || 0; const h = H.get(k) || 0;
    const m = man.get(K(uid));
    // RECO / DIRECT CANCEL are typed when the order is closed (blank while it is open); "Close order" types I = G − H, J = F − I
    const I = m?.reco ?? 0; const Jc = m?.direct_cancel ?? 0;
    const L = F - (g + Jc); const N = L > 0 ? L : 0;
    return {
      id: r.id, A: r.A, B: r.B, C: txt(r.C), D: r.D, E: r.E, F, G: g, H: h, I, J: Jc, K: m?.dispatch ?? (Kd.get(k) || 0), L, M: F ? N / F : 1, N, O: F * 30,
      P: weekRange(r.A), Q: weekNoMon(r.A), R: monthText(r.A), S: uid, T: r.A ? r.A.slice(5, 7) : '',
      auto_I: m?.reco == null, auto_J: m?.direct_cancel == null, auto_K: m?.dispatch == null,
    };
  });
}

/** after a change in INWARD / SO MADE / CANCEL QTY or a typed RECO / DIRECT CANCEL: fill SO MADE J, CANCEL I and rebuild FMS-31 OPEN ORDER */
export async function rebuildOpenOrder() {
  const sheet = await openOrderSheet();
  if (!sheet.length) return { open: 0 }; // nothing pasted yet: FMS-31 OPEN ORDER stays as it is
  const byUid = new Map(sheet.map((x) => [K(x.S), x]));
  // SO MADE QTY J (RECO QTY) and CANCEL QTY I (DIRECT CANCEL QTY): the order's value on its first row only
  const upd = [];
  for (const [kind, col, from] of [['somade', 'J', 'I'], ['cancelqty', 'I', 'J']]) {
    const seen = new Set();
    for (const r of await rowsOf(kind)) {
      const k = K(`${txt(r.E)}-${txt(r.C)}-${txt(r.B)}`);
      const v = !seen.has(k) ? (byUid.get(k)?.[from] ?? 0) : 0; seen.add(k);
      if (r[col] !== v) { const { id, ...cols } = r; cols[col] = v; upd.push(['UPDATE sales_rows SET cols=? WHERE id=?', JSON.stringify(cols), id]); }
    }
  }
  await batch(upd);
  // FMS-31 OPEN ORDER = the sheet rows from open_order_from on (A … O as they are; P … S are FMS-31's own formulas)
  const from = await openOrderFrom();
  const t = now();
  const list = sheet.filter((x) => x.A && x.A >= from).map((x, i) => {
    const r = fillSalesRow('open', { A: x.A, B: x.B, C: x.C, D: x.D, E: x.E, F: x.F, G: x.G, H: x.H, I: x.I, J: x.J, K: x.K, L: x.L, M: x.M, N: x.N, O: x.O });
    return [`INSERT INTO sales_rows(kind, doc_no, doc_date, dealer, consignee, consignee_key, qty, amount, inward_qty, dispatch_qty, cols, row_key, batch, created_at)
      VALUES('open',?,?,?,?,?,?,?,?,?,?,?,?,?)`, r.C != null ? String(r.C) : null, r.A, r.D, r.E, K(r.E), r.F, r.O, r.F, (r.I || 0) + (r.J || 0), JSON.stringify(r),
    `h4|${x.S}|${i}`, 'From OPEN ORDER helper', t];
  });
  await batch([['DELETE FROM sales_rows WHERE kind=?', 'open'], ...list]);
  return { open: list.length };
}

/** typed RECO / DIRECT CANCEL / DISPATCH of one order (blank = back to the formula) */
export async function setOpenManual(uid, { reco, direct_cancel, dispatch }, by) {
  const v = (x) => (x === '' || x == null ? null : n(x));
  await run(`INSERT INTO open_order_manual(uid, reco, direct_cancel, dispatch, updated_at, updated_by) VALUES(?,?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET reco=excluded.reco, direct_cancel=excluded.direct_cancel, dispatch=excluded.dispatch, updated_at=excluded.updated_at, updated_by=excluded.updated_by`,
  uid, v(reco), v(direct_cancel), v(dispatch), now(), by || null);
}

/** MONTHLY / WEEKLY OPEN ORDER - ACTUAL SHEET and Open Pending Order Qty */
export async function openOrderReports() {
  const sheet = await openOrderSheet(); const inw = await rowsOf('inward'); const so = await rowsOf('somade');
  const totalPending = sheet.reduce((s, x) => s + x.N, 0);
  const sumBy = (rows, k, v) => { const m = new Map(); for (const r of rows) { const kk = k(r); if (kk) m.set(kk, (m.get(kk) || 0) + n(v(r))); } return m; };
  const report = (keyIn, keySo, soVal, keySheet, label) => {
    const inQ = sumBy(inw, keyIn, (r) => r.F); const dis = sumBy(so, keySo, soVal);
    const dc = sumBy(sheet, keySheet, (r) => r.J); const reco = sumBy(sheet, keySheet, (r) => r.G);
    const keys = [...new Set([...inQ.keys()])].sort();
    const last = [...keys].reverse().find((k) => (inQ.get(k) || 0) > 0);
    return keys.map((k) => {
      const c = inQ.get(k) || 0; const f = k === last ? totalPending : 0;
      return { ...label(k), C: c, D: dis.get(k) || 0, E: dc.get(k) || 0, F: f, G: c ? f / c : 0, H: c * 30, I: reco.get(k) || 0 };
    });
  };
  const ym = (s) => (s ? s.slice(0, 7) : '');
  const monthly = report((r) => ym(r.A), (r) => ym(r.G), (r) => r.J, (r) => ym(r.A), (k) => ({ k, A: k.slice(5, 7), B: monthText(`${k}-01`) }));
  const wkKey = (s) => (s ? `${fyOf(s)}|${weekNoMon(s)}` : '');
  const firstDay = new Map(); for (const r of inw) if (r.A) { const k = wkKey(r.A); if (!firstDay.has(k)) firstDay.set(k, r.A); }
  const weekly = report((r) => wkKey(r.A), (r) => wkKey(r.G), (r) => r.L ?? r.I, (r) => wkKey(r.A), (k) => ({ k, A: k.split('|')[1], B: weekRange(firstDay.get(k)) }));
  const pend = new Map(); for (const x of sheet) pend.set(x.E, (pend.get(x.E) || 0) + x.N);
  const pending = [...pend.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(([A, B]) => ({ A, B }));
  return { monthly, weekly, pending, totalPending };
}

// ---------------------------------------------------------------------------- H5 · ORDER SO
async function allSo() {
  const rows = await all(`SELECT id, kind, cols FROM sales_rows WHERE kind IN ('so','sohist') ORDER BY doc_date, id`);
  return rows.map((x) => ({ id: x.id, kind: x.kind, ...J(x.cols) }));
}

/** fill D / E / G / H (+ FMS-31 Q) of the SO rows saved without them: bills of the dealer / consignee in the 180 days before */
export async function autoCrrNbd() {
  const rows = await allSo();
  const todo = rows.filter((r) => r.kind === 'so' && r._auto);
  if (!todo.length) return { updated: 0 };
  const byDealer = new Map(); const byCons = new Map();
  const push = (m, k, d) => { if (!m.has(k)) m.set(k, []); m.get(k).push(d); };
  for (const r of rows) if (r.A) { push(byDealer, K(r.C), r.A); push(byCons, K(r.F), r.A); }
  const days = +(await rules()).crr_days || 180;
  const minus180 = (s) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - days); return d.toISOString().slice(0, 10); };
  const count = (list, a) => { const lo = minus180(a); return (list || []).filter((d) => d > lo && d < a).length; };
  const upd = [];
  for (const r of todo) {
    const D = count(byDealer.get(K(r.C)), r.A); const G = count(byCons.get(K(r.F)), r.A);
    const E = D > 0 ? 'CRR' : 'NBD'; const H = G > 0 ? 'CRR' : 'NBD'; const Q = E === 'CRR' && H === 'CRR' ? 'CRR' : 'NBD';
    if (r.D !== D || r.E !== E || r.G !== G || r.H !== H || r.Q !== Q) {
      const { id, kind, ...cols } = r; Object.assign(cols, { D, E, G, H, Q });
      upd.push(['UPDATE sales_rows SET cols=? WHERE id=?', JSON.stringify(cols), id]);
    }
  }
  await batch(upd);
  return { updated: upd.length };
}

/** UNIQUE CONSIGNEE (consignee + the dealer of its first SO) and MONTHLY SALES (Σ amount by month) over all SOs */
export async function soReports() {
  const rows = await allSo();
  const first = new Map(); const month = new Map();
  for (const r of rows) {
    if (r.F && !first.has(K(r.F))) first.set(K(r.F), { A: r.F, B: r.C });
    if (r.A) { const k = r.A.slice(0, 7); month.set(k, (month.get(k) || 0) + n(r.K)); }
  }
  return {
    unique: [...first.values()].sort((a, b) => String(a.A).localeCompare(String(b.A))),
    monthly: [...month.entries()].sort().map(([k, v]) => ({ k, A: monthText(`${k}-01`), B: v })),
    total: rows.length, from: rows[0]?.A || null, to: rows.at(-1)?.A || null,
  };
}
