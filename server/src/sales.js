// =============================================================================
//  FMS-31 sales tabs (ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0) and Step-4 SELL DATA.
//  Every sales row keeps all its sheet columns (A, B, C …) in sales_rows.cols; the formula columns are
//  filled by sheet.js. Step-4 (columns AE … BM of the FMS tab) is recalculated from these tabs.
// =============================================================================
import { all, get, run, batch, now, httpError } from './db.js';
import { SALES_TABS, fillSalesRow, buildIndex, sellColumns, K, ymd } from './sheet.js';

export const KINDS = Object.fromEntries(Object.entries(SALES_TABS).map(([k, t]) => [k, t.title]));
const tab = (kind) => { const t = SALES_TABS[kind]; if (!t) throw httpError(404, 'Unknown tab'); return t; };

async function context(kind) {
  const dl = await all('SELECT name, type, location, contact_no, contact_person, market FROM dealers');
  const market = new Map(dl.map((d) => [K(d.name), d.market]));
  const info = new Map(dl.map((d) => [K(d.name), { type: d.type, location: d.location, phone: d.contact_no, person: d.contact_person, market: d.market }]));
  const ctx = { dealerMarket: (n) => market.get(K(n)), dealerInfo: (n) => info.get(K(n)) };
  if (kind === 'cancel') {
    const rate = new Map((await all(`SELECT doc_no, json_extract(cols,'$.O') r FROM sales_rows WHERE kind='so'`)).map((x) => [K(x.doc_no), x.r]));
    ctx.soRate = (n) => rate.get(K(n));
  }
  if (kind === 'packing') {
    const b = new Map(); for (const x of await all(`SELECT doc_no, dealer, consignee FROM sales_rows WHERE kind='booking'`)) if (!b.has(K(x.doc_no))) b.set(K(x.doc_no), { C: x.dealer, D: x.consignee });
    ctx.bookingOf = (n) => b.get(K(n));
  }
  return ctx;
}

function stmt(kind, r, batchName, t) {
  const T = tab(kind);
  const inputKey = T.cols.filter((c) => c.in).map((c) => r[c.col] ?? '').join('|');
  return [`INSERT INTO sales_rows(kind, doc_no, doc_date, dealer, consignee, consignee_key, qty, amount, inward_qty, dispatch_qty, cols, row_key, batch, created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(kind, row_key) DO NOTHING`,
  kind, r[T.docNo] != null ? String(r[T.docNo]) : null, T.date ? r[T.date] ?? null : null, T.dealer && r[T.dealer] != null ? String(r[T.dealer]) : null,
  T.consignee ? r[T.consignee] : null, T.consignee ? K(r[T.consignee]) : null, T.qty ? r[T.qty] ?? null : null, T.amount ? r[T.amount] ?? null : null,
  kind === 'open' ? r.F : null, kind === 'open' ? (r.I || 0) + (r.J || 0) : null, JSON.stringify(r), inputKey, batchName, t];
}

function check(kind, r, i) {
  for (const c of tab(kind).cols.filter((x) => x.req)) if (r[c.col] == null || r[c.col] === '') return `Row ${i + 1}: ${c.label} is required`;
  return null;
}

/** Many rows at once (Excel / CSV / PDF / paste, or the old sheet). rows: [{ A: …, B: … }] by sheet column. */
export async function saveSalesRows(kind, rows, { mode = 'append', batchName = null } = {}) {
  tab(kind);
  if (!Array.isArray(rows) || !rows.length) throw httpError(400, 'No rows to upload');
  const ctx = await context(kind);
  const t = now();
  const errors = []; const list = []; const seen = new Map();
  rows.forEach((raw, i) => {
    const r = fillSalesRow(kind, raw, ctx);
    const e = check(kind, r, i);
    if (e) { errors.push({ row: i + 1, error: e }); return; }
    const s = stmt(kind, r, batchName, t);
    const n = (seen.get(s[12]) || 0) + 1; seen.set(s[12], n);
    if (n > 1) s[12] += `#${n}`; // identical lines inside one file are separate rows
    list.push(s);
  });
  if (mode === 'replace') await run('DELETE FROM sales_rows WHERE kind=?', kind);
  const before = (await get('SELECT COUNT(*) n FROM sales_rows WHERE kind=?', kind)).n;
  await batch(list);
  const after = (await get('SELECT COUNT(*) n FROM sales_rows WHERE kind=?', kind)).n;
  return { received: rows.length, added: after - before, skipped: list.length - (after - before), errors: errors.slice(0, 50), error_count: errors.length };
}

/** One row typed in the form. */
export async function addSalesRow(kind, input) {
  const r = fillSalesRow(kind, input, await context(kind));
  const e = check(kind, r, 0);
  if (e) throw httpError(400, e.replace('Row 1: ', ''));
  const s = stmt(kind, r, 'Form entry', now());
  s[12] += `#${Date.now()}`;
  await batch([s]);
  return r;
}

export async function updateSalesRow(kind, id, input) {
  const row = await get('SELECT * FROM sales_rows WHERE id=? AND kind=?', id, kind);
  if (!row) throw httpError(404, 'Row not found');
  const T = tab(kind);
  const old = JSON.parse(row.cols || '{}');
  // typed columns change; formula columns are worked out again
  const base = Object.fromEntries(T.cols.filter((c) => c.in).map((c) => [c.col, c.col in input ? input[c.col] : old[c.col]]));
  const r = fillSalesRow(kind, base, await context(kind));
  const e = check(kind, r, 0);
  if (e) throw httpError(400, e.replace('Row 1: ', ''));
  const s = stmt(kind, r, row.batch, row.created_at);
  await run(`UPDATE sales_rows SET doc_no=?, doc_date=?, dealer=?, consignee=?, consignee_key=?, qty=?, amount=?, inward_qty=?, dispatch_qty=?, cols=? WHERE id=?`, ...s.slice(2, 12), id);
  return r;
}

export async function listSalesRows(kind, { q, month, limit = 1000, offset = 0 } = {}) {
  const T = tab(kind);
  const where = ['kind=?']; const p = [kind];
  if (month) { where.push('substr(doc_date,1,7)=?'); p.push(month); }
  if (q) { where.push('cols LIKE ?'); p.push(`%${q}%`); }
  const total = (await get(`SELECT COUNT(*) n FROM sales_rows WHERE ${where.join(' AND ')}`, ...p)).n;
  const rows = (await all(`SELECT id, cols, batch FROM sales_rows WHERE ${where.join(' AND ')} ORDER BY doc_date, id LIMIT ? OFFSET ?`, ...p, Math.min(+limit || 1000, 5000), +offset || 0))
    .map((x) => ({ id: x.id, batch: x.batch, ...JSON.parse(x.cols || '{}') }));
  if (kind === 'open' && rows.length) {
    // T (SC/S1): XLOOKUP of the UID in FMS BB, else BC → AX
    const map = new Map();
    for (const e of await all(`SELECT json_extract(cols,'$.BB') bb, json_extract(cols,'$.BC') bc, json_extract(cols,'$.AX') ax FROM enquiry_sales WHERE cols IS NOT NULL`)) {
      if (e.bb && !map.has(K(e.bb))) map.set(K(e.bb), e.ax);
      if (e.bc && !map.has(`2|${K(e.bc)}`)) map.set(`2|${K(e.bc)}`, e.ax);
    }
    for (const r of rows) r.T = map.get(K(r.S)) ?? map.get(`2|${K(r.S)}`) ?? r.T ?? '';
  }
  return { tab: T.title, total, rows };
}

/** Recalculate Step-4 (AE … BM) for every enquiry, or only the given record ids. */
export async function recomputeSales(ids = null) {
  const recs = ids
    ? await all(`SELECT id, fields FROM records WHERE process='crr' AND id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
    : await all(`SELECT id, fields FROM records WHERE process='crr'`);
  if (!recs.length) return { updated: 0 };
  const byKind = { so: [], open: [], cutreel: [], cancel: [] };
  for (const r of await all('SELECT kind, cols FROM sales_rows ORDER BY id')) byKind[r.kind]?.push(JSON.parse(r.cols || '{}'));
  const idx = buildIndex(byKind);
  const t = now();
  const list = [];
  for (const r of recs) {
    const f = JSON.parse(r.fields || '{}');
    const o = sellColumns(f, idx);
    if (!o.AM) continue;
    list.push([`INSERT INTO enquiry_sales(record_id, window_from, so_qty, so_amount, so_numbers, so_date, open_amount, cutreel_amount, cancel_amount, amount, net_amount, remark, source, cols, computed_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(record_id) DO UPDATE SET window_from=excluded.window_from, so_qty=excluded.so_qty, so_amount=excluded.so_amount,
      so_numbers=excluded.so_numbers, so_date=excluded.so_date, open_amount=excluded.open_amount, cutreel_amount=excluded.cutreel_amount, cancel_amount=excluded.cancel_amount,
      amount=excluded.amount, net_amount=excluded.net_amount, remark=excluded.remark, source=excluded.source, cols=excluded.cols, computed_at=excluded.computed_at`,
    r.id, ymd(f.enquiry_date), o.AF * 1000, o.AW, [o.BD, o.BE].filter((x) => x && x !== '-').join(', ') || null, o.BG || null, o.BI, o.BH, o.BK,
    o.AG, o.BJ + o.BH - o.BK, o.AE, o.AG_SOURCE || null, JSON.stringify(o), t]);
  }
  await batch(list);
  return { updated: list.length };
}
