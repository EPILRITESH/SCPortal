// SC - CRR DECK: helpers shared by every page (dates, weeks, grouping, number formats, heat colours, targets).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const D = (s) => new Date(`${s}T00:00:00Z`);
const S = (d) => d.toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return S(d); };
const wd = (s) => { const w = D(s).getUTCDay(); return w === 0 ? 7 : w; }; // Mon 1 … Sun 7
export const monday = (s) => addDays(s, 1 - wd(s));
const fyOf = (s) => (+s.slice(5, 7) >= 4 ? +s.slice(0, 4) : +s.slice(0, 4) - 1);
/** DATA - ACTUAL "Week": WEEK-01 is the Monday-week holding 1 April; dates before it belong to last year's count */
export function weekNo(s) {
  if (!s) return '';
  const m = monday(s); const y = +s.slice(0, 4);
  let base = monday(`${y}-04-01`);
  if (m < base) base = monday(`${y - 1}-04-01`);
  const n = Math.floor((D(m) - D(base)) / (7 * 864e5)) + 1;
  return `WEEK-${String(n).padStart(2, '0')}`;
}
/** ISO week number (Looker "WK NO.") */
export function isoWeek(s) {
  const d = D(s); d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - y) / 864e5 + 1) / 7);
}
const dm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
/** "07/12 to 13/12" (long: "07/12/26 to 13/12/26") */
export const weekRange = (s, long = false) => { const m = monday(s); const e = addDays(m, 6); return long ? `${dm(m)}/${m.slice(2, 4)} to ${dm(e)}/${e.slice(2, 4)}` : `${dm(m)} to ${dm(e)}`; };
export const monthText = (s) => (s ? `${MON[+s.slice(5, 7) - 1]}.${s.slice(2, 4)}` : '');
export const monthKey = (s) => s.slice(0, 7);
/** month numbers as the old report showed them: seq = months from Nov.25 (Nov.25 = 1), cal = Jan 1…Dec 12, fy = Apr 01…Mar 12 */
export const monthNo = (s, kind) => {
  const y = +s.slice(0, 4); const m = +s.slice(5, 7);
  if (kind === 'cal') return m;
  if (kind === 'fy') return String(m >= 4 ? m - 3 : m + 9).padStart(2, '0');
  return (y - 2025) * 12 + m - 10;
};
export const days = (a, b) => Math.round((D(a) - D(b)) / 864e5);
export const showDate = (s) => (s ? `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}` : '');

// ---------------- numbers ----------------
const trim = (n, d = 2) => String(Number(n.toFixed(d)));
export const int = (v) => (v == null || v === '' ? '' : Math.round(v).toLocaleString('en-US'));
export const cr = (v) => `${trim((v || 0) / 1e7)} Cr`;
export const lacs = (v) => `${trim((v || 0) / 1e5)} Lacs`;
/** Looker compact: 1.21 Cr · 34.22 Lac · 26354.25 */
export const amt = (v, lac = 'Lac') => { const n = v || 0; const a = Math.abs(n); return a >= 1e7 ? `${trim(n / 1e7)} Cr` : a >= 1e5 ? `${trim(n / 1e5)} ${lac}` : trim(n); };
export const pct = (v, d = 0) => (v == null || !Number.isFinite(v) ? '-' : `${(v * 100).toFixed(d)}%`);
/** a / b − 1 (the old report's "Meeting / ECS %" style) */
export const rel = (a, b) => (b ? a / b - 1 : a ? null : -1);
export const ratio = (a, b) => (b ? a / b : null);
export const dash = (v, f) => (!v ? '-' : (typeof f === 'function' ? f : int)(v));

// ---------------- heat colours (Looker "color scale": white → colour by value in the column) ----------------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function mix(color, t) {
  const [r, g, b] = hex(color); const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(255 + (r - 255) * k)},${Math.round(255 + (g - 255) * k)},${Math.round(255 + (b - 255) * k)})`;
}
export const C = {
  green: '#4caf50', head: '#4caf50', headLight: '#7dc383', yellow: '#ffd54f', orange: '#ff7043', amber: '#fbbc04', blue: '#1a73e8', sky: '#64b5f6',
  teal: '#12b5cb', tealDark: '#00838f', mint: '#57bb8a', red: '#e06666', pink: '#e91e63', purple: '#9575cd', lilac: '#ce93d8', deep: '#f4511e',
};

// ---------------- grouping ----------------
export function groupBy(rows, key) {
  const m = new Map();
  for (const r of rows) { const k = typeof key === 'function' ? key(r) : r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
  return m;
}
export const uniq = (a) => [...new Set(a)];
export const sum = (rows, f) => rows.reduce((s, r) => s + (+f(r) || 0), 0);

// "SC" / "S1" from the sales person (DATA - ACTUAL column W)
export const scS1 = (sp) => (['CHANDANI', 'PRIYANKA', 'AMISHA'].includes(sp) ? 'SC' : ['S1', 'S2'].includes(sp) ? 'S1' : '');
export const SCOTS = ['PF', 'NO', 'ORD', 'NP', 'PR', 'PD', 'PI', 'PQC'];

// ---------------- targets (Settings → deck targets; these are the numbers the old report used) ----------------
export const DEFAULT_TARGETS = {
  turnover: { w: 6.25e7, m: 25e7 },
  sc: { w: { ecs: 150, meet: 135, nego: 105, closed: 52, turn: 6.25e7 }, m: { ecs: 600, meet: 540, nego: 420, closed: 208, turn: 25e7 }, pct: { ecs: 0, meet: -0.1, nego: -0.3, closed: -0.65, turn: 0 } },
  s1: { w: { ecs: 10, meet: 10, nego: 7, closed: 3, avg: 1e6 }, m: { ecs: 40, meet: 40, nego: 28, closed: 12, avg: 1e6 }, pct: { ecs: 0, meet: -0.1, nego: -0.3, closed: -0.7, turn: 0 } },
  others: { w: { ecs: 20, meet: 20, nego: 20, closed: 7, avg: 1e6 }, m: { ecs: 86, meet: 86, nego: 86, closed: 30, avg: 1e6 } },
  crrType: { w: 20, m: 40, mByType: { GOLDEN: 80 } },
  bottleneck: {
    plan: { ecs: 640, meet: 580, nego: 568, sale: 208, turn: 24e7, uniq: 240, avg: 4e6, tpc: 1.5, margin: 0.1, profit: 2.4e7 },
    planned: { ecs: -0.2, meet: -0.2, nego: -0.4, sale: -0.2, turn: -0.4, uniq: -0.5, avg: -0.4, tpc: -0.2, margin: 0, profit: -0.4 },
  },
  npPlan: 0.1,
};
export function mergeTargets(t = {}) {
  const out = JSON.parse(JSON.stringify(DEFAULT_TARGETS));
  const deep = (a, b) => { for (const k of Object.keys(b || {})) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) deep((a[k] ||= {}), b[k]); else a[k] = b[k]; } };
  deep(out, t);
  return out;
}

// ---------------- filters ----------------
/** does row r pass the page filters, when its date is `date` */
export function pass(f, r, date) {
  if (f.from && (!date || date < f.from)) return false;
  if (f.to && (!date || date > f.to)) return false;
  if (f.month?.length && !f.month.includes(monthText(date))) return false;
  if (f.week?.length && !f.week.includes(weekNo(date))) return false;
  if (f.dealer?.length && !f.dealer.includes(r.dl)) return false;
  if (f.sp?.length && !f.sp.includes(r.sp)) return false;
  return true;
}
/** the 5 steps of an enquiry as events with their actual dates (DATA - ACTUAL) */
export const EVENTS = { ecs: 'd', meet: 'm', assign: 'l', nego: 'n', closed: 's4' };
/** count / amounts of events whose own date passes the filters, grouped by `key(date, r)` */
export function actualBy(e, f, key, opts = {}) {
  const out = new Map();
  const slot = (k) => { if (!out.has(k)) out.set(k, { ecs: 0, meet: 0, assign: 0, nego: 0, closed: 0, turn: 0, cons: new Set(), ag: 0, bj: 0, rows: [] }); return out.get(k); };
  for (const r of e) {
    if (opts.where && !opts.where(r)) continue;
    for (const [ev, col] of Object.entries(EVENTS)) {
      const dt = r[col];
      if (!dt || !pass(f, r, dt)) continue;
      const k = key(dt, r); if (k == null) continue;
      const s = slot(k); s[ev]++;
      if (ev === 'ecs') s.rows.push(r);
      if (ev === 'closed' && r.ok4) { s.turn += r.bj + r.bh - r.bk; s.ag += r.ag; s.bj += r.bj; s.cons.add(r.cn); }
    }
  }
  return out;
}
/** planned-date metrics of a set of enquiries (cohort by enquiry date) */
export function cohort(rows) {
  const sd = rows.filter((r) => r.sd); const ok = sd.filter((r) => r.ok);
  const cons = new Set(sd.map((r) => r.cn));
  return {
    ecs: rows.length, meet: rows.filter((r) => r.m).length, nego: rows.filter((r) => r.n).length, closed: sd.length, uniq: cons.size,
    ag: sum(ok, (r) => r.ag), turn: sum(ok, (r) => r.bj), avg: cons.size ? sum(ok, (r) => r.ag) / cons.size : 0,
  };
}

/** DATA - ACTUAL "Duplicate Values" (U): a sale counts once per consignee per week of the sale date (first enquiry wins) */
export function markActualDuplicates(e) {
  const seen = new Set();
  for (const r of e) {
    r.ok4 = 0;
    if (!r.s4) continue;
    const k = `${r.cn}/${weekNo(r.s4)}-${r.s4.slice(2, 4)}`;
    if (!seen.has(k)) { seen.add(k); r.ok4 = 1; }
  }
  return e;
}
