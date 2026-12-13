// The 16 pages of the SC - CRR DECK, laid out like the old Looker Studio report.
// Every page gets the raw rows (data), its filters (f) and the targets (T) and builds its tables from them.
import { useMemo, useState } from 'react';
import LTable, { Title } from './LTable.jsx';
import { BarsLog, Funnel } from './Charts.jsx';
import { Dropdown, DateRange } from '../Dropdown.jsx';
import {
  C, pass, actualBy, cohort, groupBy, sum, uniq, monday, weekNo, isoWeek, weekRange, monthText, monthKey, monthNo, days, showDate,
  int, cr, lacs, amt, pct, rel, ratio, dash, scS1, SCOTS,
} from './lib.js';

const noSp = (f) => ({ ...f, sp: [] });
const desc = (a, b) => (a < b ? 1 : a > b ? -1 : 0);
const num = { align: 'right' };

// ---------------------------------------------------------------- 1) Sales Overview Sheet
function Score({ label, value, bg, w = 70, big }) {
  return (
    <div className="dk-score" style={{ width: w }}>
      <div className="dk-score-l">{label}</div>
      <div className={`dk-score-v ${big ? 'dk-big' : ''}`} style={{ background: bg }}>{value}</div>
    </div>
  );
}

export function P1({ data, f }) {
  const rows = useMemo(() => data.e.filter((r) => pass(f, r, r.d)), [data, f]);
  const m = cohort(rows);
  const dealers = useMemo(() => {
    const g = groupBy(rows, (r) => `${r.dl}|${r.erf}`);
    return [...g.values()].map((rs) => ({ dl: rs[0].dl, erf: rs[0].erf, turn: sum(rs.filter((r) => r.sd && r.ok), (r) => r.ag) }));
  }, [rows]);
  const weeks = useMemo(() => {
    const g = groupBy(rows, (r) => monday(r.d));
    return [...g.entries()].sort((a, b) => desc(a[0], b[0])).map(([k, rs]) => {
      const o = { k, wk: isoWeek(k), week: weekNo(rs[0].d).replace('-', ''), range: weekRange(k) };
      for (const s of SCOTS) { o[s] = rs.filter((r) => r.scot === s).length; o[`${s}_c`] = rs.filter((r) => r.scot === s && r.sd).length; }
      o.all = rs.filter((r) => r.scot).length; o.all_c = rs.filter((r) => r.scot && r.sd).length;
      return o;
    });
  }, [rows]);
  const scots = SCOTS.filter((s) => weeks.some((w) => w[s]));
  const sc = [...scots, 'all'];
  return (
    <>
      <div className="dk-scores">
        <div className="flex flex-wrap gap-x-3 gap-y-3" style={{ width: 640 }}>
          <Score label="No. ECS Lead" value={int(m.ecs)} bg={C.green} />
          <Score label="No. Meeting" value={int(m.meet)} bg={C.green} />
          <Score label="No. Negotiation" value={int(m.nego)} bg={C.green} w={82} />
          <Score label="No. Closed" value={int(m.closed)} bg={C.green} />
          <Score label="No. Unique Consignee" value={int(m.uniq)} bg="#1e88e5" w={82} />
          <Score label="Avg. Rs Sales" value={`${(m.avg / 1e5).toFixed(2)} Lac`} bg="#1e88e5" w={82} />
          <Score label="Closed / Consignee" value={m.uniq ? Math.round(m.closed / m.uniq) : 0} bg="#00acc1" w={100} />
          <div className="basis-full" />
          <Score label="Meeting / ECS %" value={pct(rel(m.meet, m.ecs), 2)} bg={C.yellow} w={92} />
          <Score label="Negotiation / Meeting %" value={pct(rel(m.nego, m.meet), 2)} bg={C.yellow} w={112} />
          <Score label="Close / Negotiation %" value={pct(rel(m.closed, m.nego), 2)} bg={C.yellow} w={100} />
          <Score label="Closed / ECS %" value={pct(rel(m.closed, m.ecs), 2)} bg={C.yellow} w={92} />
        </div>
        <Score label="Closed / ECS %" value={pct(rel(m.closed, m.ecs), 2)} bg="#81c784" w={120} big />
      </div>
      <LTable title="SC - CRR DECK 2024-25 (PLANNED DATE)" head="yellow" boxed={false} rowNum height={330} sort={{ key: 'dl', dir: 'asc' }}
        cols={[{ key: 'dl', label: 'DEALER NAME', w: 420 }, { key: 'erf', label: 'ERF', w: 120 }, { key: 'turn', label: 'TURNOVER', ...num, fmt: (v) => amt(v) }]}
        rows={dealers} total={{ erf: 'Grand total', turn: amt(sum(dealers, (r) => r.turn)) }} />
      <LTable title="SCOT TYPES BY WEEK (PLANNED DATE)" head="none" boxed={false} band="SCOT TYPE / SCOT TYPE / CLOSED" height={300} fontSize={10.5} headSize={9.5} dense
        groups={[[{ label: '', span: 3 }, ...sc.map((s) => ({ label: s === 'all' ? 'Grand total' : s, span: 2, align: 'center' }))]]}
        cols={[
          { key: 'wk', label: 'WK NO.', w: 40 }, { key: 'week', label: 'Week', w: 58 }, { key: 'range', label: 'Week Range', w: 88, nosort: true },
          ...sc.flatMap((s) => [
            { key: s, label: 'SCOT TYPE', w: 40, ...num, heat: s === 'all' ? undefined : C.teal, fmt: dash },
            { key: `${s}_c`, label: 'CLOSED', w: 42, ...num, heat: s === 'all' ? undefined : C.mint, fmt: dash },
          ]),
        ]}
        rows={weeks} sort={{ key: 'wk', dir: 'desc' }}
        total={{ range: 'Grand total', ...Object.fromEntries(sc.flatMap((s) => [[s, int(sum(weeks, (w) => w[s]))], [`${s}_c`, int(sum(weeks, (w) => w[`${s}_c`]))]])) }} />
    </>
  );
}

// ---------------------------------------------------------------- 2) Leads Overview Sheet
export function P2({ data, f, canEdit, saveC7 }) {
  const rows = useMemo(() => data.e.filter((r) => pass(f, r, r.d)), [data, f]);
  const months = useMemo(() => {
    const g = groupBy(rows, (r) => monthKey(r.d));
    return [...g.entries()].sort((a, b) => desc(a[0], b[0])).map(([k, rs]) => ({ label: monthText(`${k}-01`), values: Object.fromEntries(SCOTS.map((s) => [s, rs.filter((r) => r.scot === s).length])) }));
  }, [rows]);
  const c7 = useMemo(() => {
    const all = data.e.filter((r) => r.src === 'C7/D7' && pass({ ...f, from: '', to: '' }, r, r.d));
    const g = groupBy(all, (r) => monthText(r.d));
    const keys = uniq([...Object.keys(data.c7 || {}), ...g.keys()]);
    const k2d = (k) => { const i = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(k.slice(0, 3)); return `20${k.slice(4)}-${String(i + 1).padStart(2, '0')}`; };
    return keys.map((k) => ({ k: k2d(k), month: k, fms20: +(data.c7?.[k] ?? 0), fms31: (g.get(k) || []).length })).filter((x) => x.fms20 || x.fms31).sort((a, b) => desc(a.k, b.k));
  }, [data, f]);
  const [edit, setEdit] = useState(null);
  const series = SCOTS.filter((s) => months.some((m) => m.values[s]));
  return (
    <>
      <Title>SCOT TYPES BY MONTHS (PLANNED DATE)</Title>
      <BarsLog groups={months} series={series} width={640} height={240} />
      <div className="h-16" />
      <div className="flex items-end justify-between" style={{ width: 600 }}>
        <div className="dk-title dk-title-lg">C7/D7 - LEADS SHEET</div>
        {canEdit && !edit && <button type="button" className="dk-link" onClick={() => setEdit(Object.fromEntries(c7.map((x) => [x.month, x.fms20])))}>Edit FMS-20 numbers</button>}
      </div>
      {edit ? (
        <div className="dk-edit" style={{ width: 600 }}>
          <p>C7 leads come from FMS-20 (another sheet). Type the number for each month:</p>
          <div className="grid grid-cols-4 gap-2">
            {Object.keys(edit).map((k) => (
              <label key={k} className="flex items-center gap-2">{k}<input type="number" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></label>
            ))}
            <label className="flex items-center gap-2">New month<input placeholder="Jan.27" onBlur={(e) => { const v = e.target.value.trim(); if (v) { setEdit({ ...edit, [v]: 0 }); e.target.value = ''; } }} /></label>
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" className="dk-btn" onClick={async () => { await saveC7(Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, +v || 0]))); setEdit(null); }}>Save</button>
            <button type="button" className="dk-link" onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <LTable head="yellow" boxed={false} rowNum fontSize={15} height={360} style={{ width: 600 }}
          cols={[{ key: 'month', label: 'MONTH', w: 140, sortVal: (r) => r.k }, { key: 'fms20', label: 'C7 LEADS IN (FMS-20)', ...num, heat: C.blue }, { key: 'fms31', label: 'C7/D7 LEADS IN (FMS-31)', ...num, heat: C.mint }]}
          rows={c7} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- 3) ACTUAL - CRR TURNOVER SUMMERY
function turnover(data, f, keyOf) {
  const out = new Map();
  const slot = (k, d) => { if (!out.has(k)) out.set(k, { k, d, so: 0, s1: 0, sc: 0, open: 0, expCrr: 0, expNbd: 0, nbd: 0, cut: 0, cancel: 0 }); return out.get(k); };
  const g = noSp(f);
  for (const [A, dl, , K, P, Q] of data.so) {
    if (!A || !pass(g, { dl }, A)) continue;
    const s = slot(keyOf(A), A);
    if (Q === 'CRR') s.so += +K || 0;
    if (Q === 'NBD') s.nbd += +K || 0;
    if (P === 'EXPORT' && Q === 'CRR') s.expCrr += +K || 0;
    if (P === 'EXPORT' && Q === 'NBD') s.expNbd += +K || 0;
  }
  for (const r of data.e) {
    if (!r.s4 || !r.ok4 || !pass(f, r, r.s4)) continue;
    const w = scS1(r.sp); if (!w) continue;
    slot(keyOf(r.s4), r.s4)[w === 'SC' ? 'sc' : 's1'] += r.bj + r.bh - r.bk;
  }
  for (const o of data.open) { if (o[0] && pass(g, { dl: o[2] }, o[0])) slot(keyOf(o[0]), o[0]).open += +o[10] || 0; }
  if (!f.dealer?.length) {
    for (const [A, J] of data.cut) if (A && pass(g, {}, A)) slot(keyOf(A), A).cut += +J || 0;
    for (const [A, F] of data.cancel) if (A && pass(g, {}, A)) slot(keyOf(A), A).cancel += +F || 0;
  }
  return [...out.values()].map((s) => ({ ...s, auto: s.so - s.sc - s.s1 })).sort((a, b) => desc(a.k, b.k));
}
function turnoverCols(W, plan) {
  const share = (k) => (r) => (r.so ? r[k] / r.so : 0);
  return [
    { key: 'plan', label: 'PLANNED TOTAL SALES', ...num, get: () => plan, fmt: cr, fill: C.orange, w: 62 },
    { key: 'so', label: `TOTAL CRR SO${W === 'M' ? ' (M)' : ''}`, ...num, fmt: cr, heat: C.amber, w: 72 },
    { key: 'auto', label: `AUTO SALES (${W}) (-)`, ...num, fmt: cr, heat: C.blue, w: 66 },
    { key: 'autoP', label: `AUTO SALES % (${W})`, ...num, get: share('auto'), fmt: (v) => pct(v), heat: '#ff9800', w: 52 },
    { key: 's1', label: `S1 SALES (${W}) (-)`, ...num, fmt: cr, heat: C.blue, w: 58 },
    { key: 's1P', label: `S1 SALES % (${W})`, ...num, get: share('s1'), fmt: (v) => pct(v), heat: C.amber, w: 50 },
    { key: 'sc', label: `SC SALES (${W}) (-)`, ...num, fmt: cr, heat: C.blue, w: 60 },
    { key: 'scP', label: `SC SALES % (${W})`, ...num, get: share('sc'), fmt: (v) => pct(v), heat: '#ff9800', w: 50 },
    { key: 'open', label: `OPEN ORDER (${W}) (-)`, ...num, fmt: cr, heat: C.blue, w: 64 },
    { key: 'expCrr', label: 'EXPORT CRR SALES', ...num, fmt: cr, heat: C.green, w: 64 },
    { key: 'expNbd', label: 'EXPORT NBD SALES', ...num, fmt: cr, heat: C.lilac, w: 64 },
    { key: 'nbd', label: 'NBD SO SALES (6M)', ...num, fmt: cr, heat: C.teal, w: 64 },
    { key: 'nbdP', label: 'NBD SO SALES %', ...num, get: share('nbd'), fmt: (v) => pct(v, 2), heat: C.red, w: 60 },
    { key: 'cut', label: 'CUT-REEL SALES', ...num, fmt: cr, heat: C.purple, w: 60 },
    { key: 'cancel', label: 'CANCEL SO SALES', ...num, fmt: cr, heat: C.red, w: 60 },
  ];
}
function turnoverTotal(rows, plan, first) {
  const t = Object.fromEntries(['so', 'auto', 's1', 'sc', 'open', 'expCrr', 'expNbd', 'nbd', 'cut', 'cancel'].map((k) => [k, sum(rows, (r) => r[k])]));
  return {
    [first]: 'Grand total', plan: cr(plan), ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, cr(v)])),
    autoP: pct(t.so ? t.auto / t.so : 0), s1P: pct(t.so ? t.s1 / t.so : 0), scP: pct(t.so ? t.sc / t.so : 0), nbdP: pct(t.so ? t.nbd / t.so : 0, 2),
  };
}
export function P3({ data, f, T }) {
  const weeks = useMemo(() => turnover(data, f, monday).map((r) => ({ ...r, week: weekNo(r.d), range: weekRange(r.k, true) })), [data, f]);
  const months = useMemo(() => turnover(data, f, monthKey).map((r) => ({ ...r, no: monthNo(r.d, 'seq'), month: monthText(r.d) })), [data, f]);
  return (
    <>
      <LTable title="WEEKLY - TURNOVER SUMMERY (ACTUAL DATE)" height={430} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'week', label: 'Week', w: 70, sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 120, nosort: true }, ...turnoverCols('W', T.turnover.w)]}
        rows={weeks} total={turnoverTotal(weeks, T.turnover.w, 'range')} />
      <LTable title="MONTHLY - TURNOVER SUMMERY (ACTUAL DATE)" height={430} fontSize={11.5} sort={{ key: 'no', dir: 'desc' }}
        cols={[{ key: 'no', label: 'MO. NO.', w: 44 }, { key: 'month', label: 'Month', w: 60, sortVal: (r) => r.k }, ...turnoverCols('M', T.turnover.m)]}
        rows={months} total={turnoverTotal(months, T.turnover.m, 'month')} />
    </>
  );
}

// ---------------------------------------------------------------- 4) OPEN ORDER SUMMARY SHEET
const mt = (v) => (+v || 0) / 1000;
const openRow = (o) => ({ date: o[0], no: +o[1] || 0, dl: o[2], cn: o[3], inward: mt(o[4]), reco: mt(o[5]), cancel: mt(o[6]) + mt(o[7]), dispatch: mt(o[8]), pending: mt(o[9]) });
const OPEN_COLS = [
  { key: 'inward', label: 'INWARD QTY (MT)', ...num, fmt: int, heat: C.amber },
  { key: 'reco', label: 'RECO QTY (MT)', ...num, fmt: int, heat: C.mint },
  { key: 'dispatch', label: 'DISPATCH QTY (MT)', ...num, fmt: int, heat: C.teal },
  { key: 'cancel', label: 'CANCEL QTY (MT)', ...num, fmt: int, heat: '#f28b82' },
];
const openTotal = (rows, first) => ({ [first]: 'Grand total', ...Object.fromEntries(['inward', 'reco', 'dispatch', 'cancel', 'pending'].map((k) => [k, int(sum(rows, (r) => r[k]))])) });
export const OPEN_SORTS = [
  { value: 'no|desc', label: 'Order no. (newest first)' }, { value: 'no|asc', label: 'Order no. (oldest first)' },
  { value: 'pending|desc', label: 'Pending qty (high → low)' }, { value: 'inward|desc', label: 'Inward qty (high → low)' }, { value: 'dl|asc', label: 'Dealer name (A → Z)' },
];
export function P4({ data, f }) {
  const rows = useMemo(() => data.open.filter((o) => o[0] && pass(noSp(f), { dl: o[2] }, o[0])).map(openRow), [data, f]);
  const weeks = useMemo(() => {
    const g = groupBy(rows, (r) => monday(r.date));
    return [...g.entries()].map(([k, rs]) => ({ k, wk: isoWeek(k), week: weekNo(k), range: weekRange(k), ...Object.fromEntries(['inward', 'reco', 'dispatch', 'cancel', 'pending'].map((c) => [c, sum(rs, (r) => r[c])])) }));
  }, [rows]);
  const [key, dir] = (f.sorting || 'no|desc').split('|');
  return (
    <>
      <LTable key={f.sorting} title="OPEN ORDER - SUMMERY SHEET (PLANNED DATE)" height={300} sort={{ key, dir }}
        cols={[{ key: 'no', label: 'ORDER NO.', w: 50 }, { key: 'dl', label: 'DEALER NAME', w: 170 }, { key: 'cn', label: 'CONSIGNEE NAME', w: 170 }, ...OPEN_COLS,
          { key: 'pending', label: 'PENDING OPEN ORDER QTY (MT)', ...num, fmt: int, heat: '#f28b82' }]}
        rows={rows} total={openTotal(rows, 'cn')} />
      <LTable title="WEEKLY - OPEN ORDER - SUMMERY SHEET (ACTUAL DATE)" height={330} sort={{ key: 'k', dir: 'asc' }}
        cols={[{ key: 'wk', label: 'WK. No.', w: 40, sortVal: (r) => r.k }, { key: 'week', label: 'Week No.', w: 80, sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 110, nosort: true }, ...OPEN_COLS,
          { key: 'pending', label: 'PENDING ORDER QTY (MT) - As on now', ...num, fmt: int, heat: '#f28b82' }]}
        rows={weeks} total={openTotal(weeks, 'range')} />
    </>
  );
}

// ---------------------------------------------------------------- 5 / 8) 5 * 9 reports (plan vs actual per week / month)
const STEPS59 = [
  ['ecs', 'ECS', 'No. ECS Lead'], ['meet', 'Meeting', 'No. Meeting'], ['nego', 'Negotiation', 'No. Negotiation'], ['closed', 'Closed', 'No. Closed'],
];
/** planned unique consignee / avg / turnover (unset → unique = closed plan, avg = turnover ÷ unique or 10 Lacs) */
export const planMore = (plan) => {
  const uniq = +plan.uniq || +plan.closed || 0;
  const avg = +plan.avg || (+plan.turn && uniq ? plan.turn / uniq : 1e6);
  return { uniq, avg, turn: +plan.turn || uniq * avg };
};
function cols59(W, plan, pctPlan) {
  const pm = planMore(plan);
  return [
    ...STEPS59.flatMap(([k, name, actual]) => [
      { key: `p_${k}`, label: k === 'nego' ? `Planned Negotiation (${W})` : `Planned ${name}`, ...num, get: () => plan[k], fmt: int, fill: C.orange, w: k === 'nego' ? 76 : 58 },
      { key: k, label: k === 'ecs' && W === 'W' ? 'No. ECS Leads' : actual, ...num, fmt: int, heat: C.amber, w: k === 'nego' ? 76 : 58 },
      { key: `pp_${k}`, label: `Planned ${name} % (${W})`, ...num, get: () => pctPlan[k] ?? 0, fmt: (v) => pct(v), w: k === 'nego' ? 76 : 62 },
      { key: `r_${k}`, label: `${name.toUpperCase()} % (${W})`, ...num, get: (r) => rel(r[k], plan[k]), fmt: (v) => pct(v), heat: C.sky, w: k === 'nego' ? 82 : 62 },
    ]),
    { key: 'p_uniq', label: W === 'M' ? 'Planned Unique Consignee (M)' : 'Planned Unique Consignee', ...num, get: () => pm.uniq, fmt: int, fill: C.orange, w: 72 },
    { key: 'uniq', label: 'No. Unique Consignee', ...num, fmt: int, heat: C.amber, w: 72 },
    { key: 'p_avg', label: 'Planned Avg Rs Sales', ...num, get: () => pm.avg, fmt: (v) => amt(v, 'Lacs'), fill: C.orange, w: 74 },
    { key: 'avg', label: 'Avg Rs Sales', ...num, fmt: (v) => amt(v), heat: C.mint, w: 64 },
    { key: 'p_turn', label: 'Planned Turnover', ...num, get: () => pm.turn, fmt: cr, fill: C.orange, w: 64 },
    { key: 'turn', label: 'TOTAL CRR SALES (ACT)', ...num, fmt: (v) => amt(v), heat: C.mint, w: 72 },
  ];
}
const total59 = (rows, plan, pctPlan, first, all) => {
  const o = { [first]: 'Grand total' };
  for (const [k] of STEPS59) {
    const t = sum(rows, (r) => r[k]);
    Object.assign(o, { [`p_${k}`]: int(plan[k]), [k]: int(t), [`pp_${k}`]: pct(pctPlan[k] ?? 0), [`r_${k}`]: pct(rel(t / Math.max(1, rows.length), plan[k])) });
  }
  const pm = planMore(plan); const u = all ? all.cons.size : 0;
  Object.assign(o, { p_uniq: int(pm.uniq), uniq: int(u), p_avg: amt(pm.avg, 'Lacs'), avg: amt(u ? all.bj / u : 0), p_turn: cr(pm.turn), turn: amt(sum(rows, (r) => r.turn)) });
  return o;
};
function report59(data, f, where, who, monthKind) {
  const flat = (m, extra) => [...m.entries()].map(([k, s]) => ({ ...extra(k), ecs: s.ecs, meet: s.meet, nego: s.nego, closed: s.closed, turn: s.turn, uniq: s.cons.size, avg: s.cons.size ? s.bj / s.cons.size : 0 }));
  const wk = actualBy(data.e, f, (dt, r) => `${monday(dt)}|${who(r)}`, { where });
  const mo = actualBy(data.e, f, (dt, r) => `${monthKey(dt)}|${who(r)}`, { where });
  return {
    all: actualBy(data.e, f, () => 'all', { where }).get('all'),
    weeks: flat(wk, (k) => { const [d, w] = k.split('|'); return { k, d, wk: isoWeek(d), week: weekNo(d), range: weekRange(d, true), who: w }; }),
    months: flat(mo, (k) => { const [d, w] = k.split('|'); return { k, d, no: monthNo(`${d}-01`, monthKind), month: monthText(`${d}-01`), who: w }; }),
  };
}
export function P5({ data, f, T }) {
  const { weeks, months, all } = useMemo(() => report59(data, f, (r) => scS1(r.sp) === 'SC', () => 'SC', 'seq'), [data, f]);
  return (
    <>
      <LTable title="SC - 5 * 9 (W) Report (ACTUAL DATE)" height={420} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'wk', label: 'WEEK NO.', w: 46, align: 'center', sortVal: (r) => r.k }, { key: 'week', label: 'Week', w: 70, align: 'center', sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 130, align: 'center', nosort: true }, { key: 'who', label: 'SC', w: 40, align: 'center' }, ...cols59('W', T.sc.w, T.sc.pct)]}
        rows={weeks} total={total59(weeks, T.sc.w, T.sc.pct, 'range', all)} />
      <LTable title="SC - 5 * 9 (M) Report (ACTUAL DATE)" height={330} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'no', label: 'MO. NO.', w: 44, align: 'center', sortVal: (r) => r.k }, { key: 'month', label: 'Month', w: 60, align: 'center', sortVal: (r) => r.k }, { key: 'who', label: 'SC', w: 40, align: 'center' }, ...cols59('M', T.sc.m, T.sc.pct)]}
        rows={months} total={total59(months, T.sc.m, T.sc.pct, 'who', all)} />
    </>
  );
}

// ---------------------------------------------------------------- 5-1) CRR TYPE WISE (ACTUAL DATE)
const actualMetrics = (s) => ({ ecs: s.ecs, meet: s.meet, nego: s.nego, closed: s.closed, uniq: s.cons.size, turn: s.turn, avg: s.cons.size ? s.bj / s.cons.size : 0 });
const CRR_ACT_COLS = [
  { key: 'ecs', label: 'No. ECS Lead', ...num, fmt: int, heat: C.amber },
  { key: 'meet', label: 'No. Meeting', ...num, fmt: int, heat: C.amber },
  { key: 'me', label: 'MEETING / ECS %', ...num, get: (r) => ratio(r.meet, r.ecs), fmt: (v) => pct(v), heat: C.blue },
  { key: 'nego', label: 'No. Negotiation', ...num, fmt: int, heat: C.amber },
  { key: 'nm', label: 'NEGOTIATION / MEETING %', ...num, get: (r) => ratio(r.nego, r.meet), fmt: (v) => pct(v), heat: C.blue },
  { key: 'closed', label: 'No. Closed', ...num, fmt: int, heat: C.amber },
  { key: 'ce', label: 'CLOSED / ECS %', ...num, get: (r) => ratio(r.closed, r.ecs), fmt: (v) => pct(v), heat: C.blue },
  { key: 'uniq', label: 'No. Unique Consignee', ...num, fmt: int, heat: C.amber },
  { key: 'avg', label: 'Avg Rs Sales', ...num, fmt: (v) => amt(v), heat: '#cfe2f3' },
  { key: 'turn', label: 'TOTAL CRR SALES (ACT)', ...num, fmt: (v) => cr(v), heat: '#cfe2f3' },
];
/** grand total row: counts add up, unique consignee / avg are taken over all rows together (`all` = actualBy(... () => 'all')) */
const actTotal = (all, first) => {
  const t = all ? actualMetrics(all) : { ecs: 0, meet: 0, nego: 0, closed: 0, uniq: 0, turn: 0, avg: 0 };
  return { [first]: 'Grand total', ecs: int(t.ecs), meet: int(t.meet), nego: int(t.nego), closed: int(t.closed), uniq: int(t.uniq), avg: amt(t.avg), turn: cr(t.turn), me: pct(ratio(t.meet, t.ecs)), nm: pct(ratio(t.nego, t.meet)), ce: pct(ratio(t.closed, t.ecs)) };
};
export function P51({ data, f }) {
  const [type, setType] = useState('');
  const { types, months, funnel, all } = useMemo(() => {
    const all = actualBy(data.e, f, () => 'all').get('all');
    const t = actualBy(data.e, f, (dt, r) => r.crr || '(blank)');
    const m = actualBy(data.e, f, (dt, r) => `${monthKey(dt)}|${r.crr || '(blank)'}`);
    const fu = actualBy(data.e, f, () => 'all', { where: (r) => !type || r.crr === type }).get('all');
    return {
      all,
      types: [...t.entries()].map(([k, s]) => ({ crr: k, ...actualMetrics(s) })),
      months: [...m.entries()].map(([k, s]) => { const [d, c] = k.split('|'); return { k: d, no: monthNo(`${d}-01`, 'seq'), month: monthText(`${d}-01`), crr: c, ...actualMetrics(s) }; })
        .sort((a, b) => desc(a.k, b.k) || b.ecs - a.ecs),
      funnel: fu ? [{ label: 'No. ECS Lead', value: fu.ecs }, { label: 'No. Meeting', value: fu.meet }, { label: 'No. Negotiation', value: fu.nego }, { label: 'No. Closed', value: fu.closed }] : [],
    };
  }, [data, f, type]);
  return (
    <>
      <LTable title="CRR TYPES WISE REPORT (ACTUAL DATE)" head="none" height={300} fontSize={11.5} sort={{ key: 'crr', dir: 'desc' }} 
        cols={[{ key: 'crr', label: 'CRR-TYPE', w: 90 }, ...CRR_ACT_COLS]} rows={types} total={actTotal(all, 'crr')} />
      <LTable title="MONTHLY CRR TYPES WISE REPORT (ACTUAL DATE)" head="none" height={360} fontSize={11.5} blankRepeats={['no', 'month']}
        cols={[{ key: 'no', label: 'MO. NO.', w: 40, nosort: true }, { key: 'month', label: 'Month', w: 54, nosort: true }, { key: 'crr', label: 'CRR-TYPE', w: 90, nosort: true }, ...CRR_ACT_COLS.map((c) => ({ ...c, nosort: true }))]}
        rows={months} total={actTotal(all, 'crr')} />
      <div className="mt-6">
        <Dropdown variant="dk" className="w-[150px]" value={type} onChange={setType} placeholder="CRR-TYPE" options={uniq(data.e.map((r) => r.crr).filter(Boolean)).sort()} />
      </div>
      <Title className="mt-3">CRR TYPE WISE SALES FUNNEL (ACTUAL DATA)</Title>
      <Funnel steps={funnel} />
    </>
  );
}

// ---------------------------------------------------------------- 6) ACTUAL - BOTTLENECK SHEET
const BN_STEPS = [
  [0, 'ecs', 'No. ECS Lead'], [1, 'meet', 'No. Meeting'], [3, 'nego', 'No. Negotiation'], [4, 'sale', 'Sale Done'], [5, 'turn', 'Turnover'], [6, 'uniq', 'No. Unique Consignee'],
  [7, 'avg', 'Avg Rs Sales'], [8, 'tpc', 'No. Transaction per Consignee'], [9, 'margin', 'Margin'], [10, 'profit', 'Profit'],
];
export function P6({ data, f, T }) {
  const { months, cells } = useMemo(() => {
    const m = actualBy(data.e, f, (dt) => monthKey(dt));
    const have = [...m.keys()].sort();
    const keys = [];
    if (have.length) {
      const end = (f.to || data.today).slice(0, 7);
      for (let k = have[0]; k <= end; ) { keys.push(k); const [y, mo] = k.split('-').map(Number); k = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; }
    }
    const empty = { ecs: 0, meet: 0, nego: 0, closed: 0, cons: new Set() };
    const cell = {};
    for (const k of keys) {
      const s = m.get(k) || empty; const uniqN = s.cons.size;
      const t = data.e.filter((r) => r.s4 && r.ok4 && monthKey(r.s4) === k && pass(f, r, r.s4)).reduce((a, r) => a + r.bj, 0);
      const actual = { ecs: s.ecs, meet: s.meet, nego: s.nego, sale: s.closed, turn: t, uniq: uniqN, avg: uniqN ? t / uniqN : 0, tpc: uniqN ? s.closed / uniqN : 0, margin: 0.1, profit: t * 0.1 };
      cell[k] = Object.fromEntries(BN_STEPS.map(([, id]) => { const p = T.bottleneck.plan[id]; return [id, p ? (actual[id] - p) / p : 0]; }));
    }
    return { months: keys, cells: cell };
  }, [data, f, T]);
  const rows1 = BN_STEPS.map(([no, id, name]) => ({ no, name, planned: T.bottleneck.planned[id], ...Object.fromEntries(months.map((k) => [k, cells[k][id]])) }));
  const rows2 = BN_STEPS.flatMap(([no, id, name]) => [...months].reverse().map((k) => ({ no, k, month: monthText(`${k}-01`), name, planned: T.bottleneck.planned[id], v: cells[k][id] })));
  return (
    <>
      <LTable title="CRR - BOTTLENECK SHEET (ACTUAL DATE) - M" head="none" boxed={false} band="MONTH / (Planned - Actual) %" height={300}
        cols={[{ key: 'no', label: 'NO.', w: 40, nosort: true }, { key: 'name', label: 'STEP NAME', w: 170, nosort: true }, { key: 'planned', label: 'PLANNED BOTTLENECK (M)', w: 100, fmt: (v) => pct(v, 2), nosort: true },
          ...months.map((k) => ({ key: k, label: monthText(`${k}-01`), ...num, w: 128, fmt: (v) => pct(v, 2), heat: C.blue, nosort: true }))]}
        rows={rows1} />
      <LTable title="CRR - BOTTLENECK SHEET (ACTUAL DATE) - M" head="none" boxed={false} height={520} blankRepeats={['no']}
        cols={[{ key: 'no', label: 'NO.', w: 40, nosort: true }, { key: 'month', label: 'MONTH', w: 60, nosort: true }, { key: 'name', label: 'STEP NAME', w: 180, nosort: true },
          { key: 'planned', label: 'PLANNED BOTTLENECK (M)', w: 130, fmt: (v) => pct(v, 2), nosort: true }, { key: 'v', label: '(Planned - Actual) %', ...num, fmt: (v) => pct(v, 2), heat: C.blue, nosort: true }]}
        rows={rows2} pageSize={200} />
    </>
  );
}

// ---------------------------------------------------------------- 7) OTHER - 5*9 (W) & (M) (PLANNED DATE)
function othersCols(plan, W) {
  const pm = planMore(plan);
  const pl = (k, label) => ({ key: `p_${k}`, label, ...num, get: () => plan[k], fmt: int, fill: C.deep, w: 46 });
  const ac = (k, label) => ({ key: k, label, ...num, fmt: int, heat: C.amber, w: 50 });
  const pr = (key, label, a, b, fill) => ({ key, label, ...num, get: () => rel(plan[a], plan[b]), fmt: (v) => pct(v), ...(fill ? { fill: C.deep } : {}), w: 44 });
  const rr = (key, label, a, b, heat) => ({ key, label, ...num, get: (r) => rel(r[a], r[b]), fmt: (v) => pct(v), ...(heat ? { heat: C.sky } : {}), w: 48 });
  return [pl('ecs', 'PL ECS'), ac('ecs', 'ECS'), pl('meet', 'PL Meet'), ac('meet', 'Meet'), pr('pme', W === 'M' ? 'PL M/E' : 'Pl M/E', 'meet', 'ecs', W === 'W'), rr('me', 'Meet / ECS', 'meet', 'ecs'),
    pl('nego', 'PL Nego'), ac('nego', 'Nego'), pr('pnm', W === 'M' ? 'PL N/M' : 'Pl N/M', 'nego', 'meet', W === 'W'), rr('nm', 'Nego / Meet', 'nego', 'meet'),
    pl('closed', 'PL Closed'), ac('closed', 'Closed'), pr('pcn', 'Pl C/N', 'closed', 'nego'), rr('cn', 'Close / Nego', 'closed', 'nego', true),
    pr('pce', 'PL C/E', 'closed', 'ecs'), rr('ce', 'Closed / ECS %', 'closed', 'ecs', true),
    { key: 'p_uniq', label: 'PL Unique Consignee', ...num, get: () => pm.uniq, fmt: int, fill: C.deep, w: 68 },
    { key: 'uniq', label: 'Unique Consignee', ...num, fmt: int, heat: C.amber, w: 68 },
    { key: 'p_avg', label: W === 'M' ? 'PL Avg Rs Sales' : 'Planned Avg Rs Sale', ...num, get: () => pm.avg, fmt: (v) => amt(v, 'Lacs'), fill: C.deep, w: 62 },
    { key: 'avg', label: 'Avg Rs Sales', ...num, fmt: (v) => amt(v), w: 70 },
    { key: 'p_turn', label: 'Planned Turnover', ...num, get: () => pm.turn, fmt: cr, fill: C.deep, w: 60 },
    { key: 'turn', label: 'Total CRR Turnover', ...num, fmt: (v) => amt(v), w: 64 }];
}
const othersTotal = (rows, plan, first, all) => {
  const t = Object.fromEntries(['ecs', 'meet', 'nego', 'closed'].map((k) => [k, sum(rows, (r) => r[k])]));
  const pm = planMore(plan);
  return { [first]: 'Grand total', ...Object.fromEntries(['ecs', 'meet', 'nego', 'closed'].flatMap((k) => [[`p_${k}`, int(plan[k])], [k, int(t[k])]])),
    pme: pct(rel(plan.meet, plan.ecs)), me: pct(rel(t.meet, t.ecs)), pnm: pct(rel(plan.nego, plan.meet)), nm: pct(rel(t.nego, t.meet)), pcn: pct(rel(plan.closed, plan.nego)), cn: pct(rel(t.closed, t.nego)),
    pce: pct(rel(plan.closed, plan.ecs)), ce: pct(rel(t.closed, t.ecs)), p_uniq: int(pm.uniq), uniq: int(all.uniq), p_avg: amt(pm.avg, 'Lacs'), avg: amt(all.avg), p_turn: cr(pm.turn), turn: amt(all.turn) };
};
export function P7({ data, f, T }) {
  const { weeks, months, all } = useMemo(() => {
    const rows = data.e.filter((r) => r.ao && r.ao !== 'SC' && pass(f, r, r.d));
    const met = (rs) => cohort(rs);
    const w = [...groupBy(rows, (r) => `${monday(r.d)}|${r.ao}`).entries()].map(([k, rs]) => { const [d, a] = k.split('|'); return { k, wk: isoWeek(d), week: weekNo(d), range: weekRange(d), ao: a, ...met(rs) }; });
    const m = [...groupBy(rows, (r) => `${monthKey(r.d)}|${r.ao}`).entries()].map(([k, rs]) => { const [d, a] = k.split('|'); return { k, no: monthNo(`${d}-01`, 'cal'), month: monthText(`${d}-01`), ao: a, ...met(rs) }; });
    return { weeks: w, months: m, all: cohort(rows) };
  }, [data, f]);
  return (
    <>
      <LTable title="Others - 5 * 9 (W) Report (PLANNED DATE)" height={330} fontSize={11} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'wk', label: 'WK NO.', w: 36, align: 'center', sortVal: (r) => r.k }, { key: 'week', label: 'Week', w: 64, align: 'center', sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 96, align: 'center', nosort: true }, { key: 'ao', label: 'ASSIGNED TO OTHER', w: 66, align: 'center' }, ...othersCols(T.others.w, 'W')]}
        rows={weeks} total={othersTotal(weeks, T.others.w, 'range', all)} />
      <LTable title="Others - 5 * 9 (M) Report (PLANNED DATE)" height={330} fontSize={11} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'no', label: 'MO - NO.', w: 40, align: 'center', sortVal: (r) => r.k }, { key: 'month', label: 'Month', w: 60, align: 'center', sortVal: (r) => r.k }, { key: 'ao', label: 'ASSIGNED TO OTHER', w: 70, align: 'center' }, ...othersCols(T.others.m, 'M')]}
        rows={months} total={othersTotal(months, T.others.m, 'ao', all)} />
    </>
  );
}

// ---------------------------------------------------------------- 8) ACTUAL DATE - S1 - 5*9 (W) & (M)
export function P8({ data, f, T }) {
  const [month, setMonth] = useState('');
  const where = (r) => r.erf === 'S1' || r.erf === 'S2';
  const { weeks, months, all } = useMemo(() => report59(data, f, where, (r) => r.erf, 'seq'), [data, f]);
  const fu = useMemo(() => actualBy(data.e, { ...f, month: month ? [month] : f.month }, () => 'all', { where: (r) => r.erf === 'S1' }).get('all'), [data, f, month]);
  const monthOpts = uniq(data.e.filter(where).map((r) => monthText(r.d))).sort((a, b) => desc(`20${a.slice(4)}${a.slice(0, 3)}`, `20${b.slice(4)}${b.slice(0, 3)}`));
  return (
    <>
      <LTable title="S1 & S2 - 5 * 9 (W) Report (ACTUAL DATE)" height={330} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'wk', label: 'WEEK NO.', w: 44, align: 'center', sortVal: (r) => r.k }, { key: 'week', label: 'Week', w: 66, align: 'center', sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 128, align: 'center', nosort: true }, { key: 'who', label: 'ERF', w: 36, align: 'center' }, ...cols59('W', T.s1.w, T.s1.pct)]}
        rows={weeks} total={total59(weeks, T.s1.w, T.s1.pct, 'range', all)} />
      <LTable title="S1 - 5 * 9 (M) Report (ACTUAL DATE)" height={280} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'no', label: 'MO. NO.', w: 44, align: 'center', sortVal: (r) => r.k }, { key: 'month', label: 'Month', w: 60, align: 'center', sortVal: (r) => r.k }, { key: 'who', label: 'ERF', w: 36, align: 'center' }, ...cols59('M', T.s1.m, T.s1.pct)]}
        rows={months} total={total59(months, T.s1.m, T.s1.pct, 'who', all)} />
      <div className="mt-6"><Dropdown variant="dk" className="w-[150px]" value={month} onChange={setMonth} placeholder="Month" options={monthOpts} /></div>
      <Title className="mt-3">S1 - CRR SALES FUNNEL (ACTUAL DATA)</Title>
      <Funnel steps={fu ? [{ label: 'No. ECS Lead', value: fu.ecs }, { label: 'No. Meeting', value: fu.meet }, { label: 'No. Negotiation', value: fu.nego }, { label: 'No. Closed', value: fu.closed }] : []} />
    </>
  );
}

// ---------------------------------------------------------------- 9) CRR TYPE WISE SHEET (PLANNED DATE)
const crrCols = (plan, W) => [
  { key: 'plan', label: `PLANNED CRR TYPE (${W})`, ...num, get: plan, fmt: int, ...(W === 'M' ? { heat: '#ef8a62' } : {}) },
  { key: 'ecs', label: 'No. ECS Lead', ...num, fmt: int, heat: C.deep },
  { key: 'meet', label: 'No. Meeting', ...num, fmt: int, heat: C.amber },
  { key: 'nego', label: 'No. Negotiation', ...num, fmt: int, heat: C.amber },
  { key: 'closed', label: 'No. Closed', ...num, fmt: int, heat: C.amber },
  { key: 'turn', label: 'TOTAL TURNOVER (SO)', ...num, fmt: (v) => amt(v) },
  { key: 'avg', label: 'Avg Rs Sales.', ...num, fmt: (v) => lacs(v), heat: C.mint },
  { key: 'ce', label: 'Closed / ECS %', ...num, get: (r) => rel(r.closed, r.ecs), fmt: (v) => pct(v), heat: '#f6b26b' },
];
const crrTotal = (rows, first, plan) => {
  const c = cohort(rows.flatMap((r) => r.rs));
  return { [first]: 'Grand total', plan: plan != null ? int(plan) : '', ecs: int(c.ecs), meet: int(c.meet), nego: int(c.nego), closed: int(c.closed), turn: amt(c.turn), avg: lacs(c.avg), ce: pct(rel(c.closed, c.ecs)) };
};
export function P9({ data, f, T }) {
  const [till, setTill] = useState(['', '']);
  const { weeks, months, tillRows } = useMemo(() => {
    const rows = data.e.filter((r) => pass(f, r, r.d));
    const met = (rs) => ({ ...cohort(rs), rs });
    const w = [...groupBy(rows, (r) => `${monday(r.d)}|${r.crr}`).entries()].map(([k, rs]) => { const [d, c] = k.split('|'); return { k, week: weekNo(d), range: weekRange(d), crr: c, ...met(rs) }; });
    const m = [...groupBy(rows, (r) => `${monthKey(r.d)}|${r.crr}`).entries()].map(([k, rs]) => { const [d, c] = k.split('|'); return { k, no: monthNo(`${d}-01`, 'cal'), month: monthText(`${d}-01`), crr: c, ...met(rs) }; });
    const tr = data.e.filter((r) => pass({ from: till[0], to: till[1] }, r, r.d));
    const t = [...groupBy(tr, (r) => r.crr).entries()].map(([c, rs]) => ({ crr: c, ...met(rs) }));
    return { weeks: w, months: m, tillRows: t };
  }, [data, f, till]);
  const pm = (r) => T.crrType.mByType?.[r.crr] ?? T.crrType.m;
  return (
    <>
      <LTable title="WEEKLY - CRR TYPE WISE SHEET (PLANNED DATE)" height={300} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'week', label: 'Week', w: 70, align: 'center', sortVal: (r) => r.k }, { key: 'range', label: 'Week Range', w: 96, align: 'center', nosort: true }, { key: 'crr', label: 'CRR-TYPE', w: 80, align: 'center' }, ...crrCols(() => T.crrType.w, 'W')]}
        rows={weeks} total={crrTotal(weeks, 'range')} />
      <LTable title="MONTHLY - CRR TYPE WISE SHEET (PLANNED DATE)" height={300} fontSize={11.5} sort={{ key: 'k', dir: 'desc' }}
        cols={[{ key: 'no', label: 'MO - NO.', w: 50, align: 'center', sortVal: (r) => r.k }, { key: 'month', label: 'Month', w: 70, align: 'center', sortVal: (r) => r.k }, { key: 'crr', label: 'CRR-TYPE', w: 80, align: 'center' }, ...crrCols(pm, 'M')]}
        rows={months} total={crrTotal(months, 'crr', T.crrType.m)} />
      <div className="mt-10 flex justify-end"><DateRange long className="dk-ctl dk-yellow !h-[34px] min-w-[150px]" from={till[0]} to={till[1]} onChange={(a, b) => setTill([a, b])} /></div>
      <LTable title="TILL TODAY - CRR TYPE WISE SHEET (PLANNED DATE)" height={330} fontSize={11.5} sort={{ key: 'ce', dir: 'desc' }}
        cols={[{ key: 'crr', label: 'CRR-TYPE', w: 90, align: 'center' }, ...crrCols(() => 0, 'W').filter((c) => c.key !== 'plan').map((c) => (c.key === 'ce' ? { ...c, heat: C.deep } : c.key === 'ecs' ? { ...c, heat: C.amber } : c))]}
        rows={tillRows} total={crrTotal(tillRows, 'crr')} />
    </>
  );
}

// ---------------------------------------------------------------- 9-1) CRR TYPE WISE SHEET (by source)
const srcCols = [
  { key: 'ecs', label: 'No. ECS Lead', ...num, fmt: int, heat: C.amber },
  { key: 'meet', label: 'No. Meeting', ...num, fmt: int, heat: C.amber },
  { key: 'nego', label: 'No. Negotiation', ...num, fmt: int, heat: C.amber },
  { key: 'closed', label: 'No. Closed', ...num, fmt: int, heat: C.amber },
  { key: 'me', label: 'Meeting / ECS %', ...num, get: (r) => rel(r.meet, r.ecs), fmt: (v) => pct(v, 2), heat: C.teal },
  { key: 'ne', label: 'Negotiation / ECS %', ...num, get: (r) => rel(r.nego, r.ecs), fmt: (v) => pct(v, 2), heat: C.teal },
  { key: 'ce', label: 'Closed / ECS %', ...num, get: (r) => rel(r.closed, r.ecs), fmt: (v) => pct(v, 2), heat: C.teal },
];
const srcTotal = (rows, first) => { const c = cohort(rows.flatMap((r) => r.rs)); return { [first]: 'Grand total', ecs: int(c.ecs), meet: int(c.meet), nego: int(c.nego), closed: int(c.closed), me: pct(rel(c.meet, c.ecs), 2), ne: pct(rel(c.nego, c.ecs), 2), ce: pct(rel(c.closed, c.ecs), 2) }; };
export function P91({ data, f }) {
  const { months, sources } = useMemo(() => {
    const rows = data.e.filter((r) => pass(f, r, r.d));
    const m = [...groupBy(rows, (r) => `${monthKey(r.d)}|${r.src}|${r.crr}`).entries()].map(([k, rs]) => { const [d, s, c] = k.split('|'); return { k: d, month: monthText(`${d}-01`), src: s, crr: c, ...cohort(rs), rs }; })
      .sort((a, b) => desc(a.k, b.k) || b.ecs - a.ecs);
    const s = [...groupBy(rows, (r) => `${r.src}|${r.crr}`).entries()].map(([k, rs]) => { const [a, c] = k.split('|'); return { src: a, crr: c, ...cohort(rs), rs }; });
    return { months: m, sources: s };
  }, [data, f]);
  return (
    <>
      <LTable title="MONTHLY - CRR TYPE WISE SHEET (PLANNED DATE)" height={330} fontSize={11.5}
        cols={[{ key: 'month', label: 'Month', w: 60, align: 'center', sortVal: (r) => r.k }, { key: 'src', label: 'SOURCE', w: 64, align: 'center' }, { key: 'crr', label: 'CRR-TYPE', w: 90, align: 'center' }, ...srcCols]}
        rows={months} total={srcTotal(months, 'crr')} />
      <LTable title="SOURCE WISE- CRR TYPE WISE SHEET (PLANNED DATE)" height={330} fontSize={11.5} sort={{ key: 'ecs', dir: 'desc' }}
        cols={[{ key: 'src', label: 'SOURCE', w: 70, align: 'center' }, { key: 'crr', label: 'CRR-TYPE', w: 90, align: 'center' }, ...srcCols]}
        rows={sources} total={srcTotal(sources, 'crr')} />
    </>
  );
}

// ---------------------------------------------------------------- 9-2) CRR TYPE WISE SHEET (pivot by week / month)
function pivot(rows, keyOf, labelOf, metrics) {
  const periods = [...groupBy(rows, keyOf).keys()].sort(desc);
  const types = [...groupBy(rows, (r) => r.crr).entries()].sort((a, b) => b[1].length - a[1].length);
  const byKey = groupBy(rows, (r) => `${r.crr}|${keyOf(r)}`);
  const out = types.map(([t]) => {
    const o = { crr: t };
    for (const p of periods) { const c = cohort(byKey.get(`${t}|${p}`) || []); for (const m of metrics) o[`${p}_${m.key}`] = m.calc(c); }
    return o;
  });
  const total = { crr: 'Grand total' };
  for (const p of periods) { const c = cohort(rows.filter((r) => keyOf(r) === p)); for (const m of metrics) total[`${p}_${m.key}`] = m.fmt(m.calc(c)); }
  return { periods, rows: out, total, labelOf };
}
const PV = {
  ecs: { key: 'ecs', label: 'No. ECS Lead', calc: (c) => c.ecs, fmt: (v) => dash(v), heat: C.amber },
  meet: { key: 'meet', label: 'No. Meeting', calc: (c) => c.meet, fmt: (v) => dash(v), heat: C.amber },
  nego: { key: 'nego', label: 'No. Negotiation', calc: (c) => c.nego, fmt: (v) => dash(v), heat: C.amber },
  closed: { key: 'closed', label: 'No. Closed', calc: (c) => c.closed, fmt: (v) => dash(v), heat: C.amber },
  me: { key: 'me', label: 'Meeting / ECS %', calc: (c) => (c.ecs ? rel(c.meet, c.ecs) : null), fmt: (v) => (v == null ? '-' : pct(v)), heat: '#34a853' },
  nm: { key: 'nm', label: 'Negotiation / Meeting', calc: (c) => (c.meet ? rel(c.nego, c.meet) : null), fmt: (v) => (v == null ? '-' : pct(v)), heat: '#34a853' },
  ce: { key: 'ce', label: 'Closed / ECS %', calc: (c) => (c.ecs ? rel(c.closed, c.ecs) : null), fmt: (v) => (v == null ? '-' : pct(v)), heat: '#34a853' },
};
function PivotTable({ title, band, pv, metrics, sub }) {
  return (
    <LTable title={title} band={band} bandBg={C.head} bandAlign="left" head="none" height={260} fontSize={11.5} pageSize={1000}
      groups={[[{ label: '', span: 1 }, ...pv.periods.map((p) => ({ label: pv.labelOf(p), span: metrics.length }))], ...(sub ? [[{ label: '', span: 1 }, ...pv.periods.map((p) => ({ label: sub(p), span: metrics.length }))]] : [])]}
      cols={[{ key: 'crr', label: 'CRR-TYPE', w: 82, nosort: true }, ...pv.periods.flatMap((p) => metrics.map((m) => ({ key: `${p}_${m.key}`, label: m.label, ...num, w: 64, fmt: m.fmt, heat: m.heat, nosort: true })))]}
      rows={pv.rows} total={pv.total} />
  );
}
export function P92({ data, f }) {
  const rows = useMemo(() => data.e.filter((r) => pass(f, r, r.d)), [data, f]);
  const wm = [PV.ecs, PV.meet, PV.nego, PV.closed, PV.me, PV.nm, PV.ce];
  const mm = [PV.ecs, PV.meet, PV.nego, PV.closed, PV.ce];
  const w = useMemo(() => pivot(rows, (r) => monday(r.d), (p) => weekNo(p), wm), [rows]);
  const m = useMemo(() => pivot(rows, (r) => monthKey(r.d), (p) => monthText(`${p}-01`), mm), [rows]);
  return (
    <>
      <PivotTable title="WEEKLY - CRR TYPE WISE SHEET (PLANNED DATE)" band="Week / Week Range / No. ECS Lead / No. Meeting / No. Negotiation / No. Closed / Meeting / ECS % / Negotiation / Meeting / Closed / ECS %" pv={w} metrics={wm} sub={(p) => weekRange(p)} />
      <PivotTable title="MONTHLY - CRR TYPE WISE SHEET (PLANNED DATE)" band="Month / No. ECS Lead / No. Meeting / No. Negotiation / No. Closed / Closed / ECS %" pv={m} metrics={mm} />
    </>
  );
}

// ---------------------------------------------------------------- 10) S1 - SALES LIST
export function P10({ data, f }) {
  const { leads, sales } = useMemo(() => {
    const rows = data.e.filter((r) => r.erf === 'S1' && pass(f, r, r.d)).sort((a, b) => desc(a.d, b.d));
    const pairs = (rs) => { const seen = new Set(); return rs.filter((r) => { const k = `${r.dl}|${r.cn}`; if (seen.has(k)) return false; seen.add(k); return true; }); };
    return { leads: pairs(rows), sales: pairs(rows.filter((r) => r.sd)) };
  }, [data, f]);
  const cols = [{ key: 'dl', label: 'Dealer Name', w: 150 }, { key: 'cn', label: 'Consignee Name', w: 160 }];
  return (
    <div className="grid grid-cols-2 gap-3">
      <LTable title="S1 - ECS LEADS" rowNum pageSize={100} height={300} rows={leads} cols={cols} fontSize={11.5} />
      <LTable title="S1 - SALE DONE" rowNum pageSize={100} height={300} rows={sales} cols={cols} fontSize={11.5} />
    </div>
  );
}

// ---------------------------------------------------------------- 11) PF SUMMARY SHEET
export function P11({ data, f }) {
  const rows = useMemo(() => [...groupBy(data.e.filter((r) => pass(f, r, r.d)), (r) => monthKey(r.d)).entries()].map(([k, rs]) => {
    const pf = rs.filter((r) => r.scot === 'PF');
    return { k, month: monthText(`${k}-01`), pf: pf.length, done: pf.filter((r) => r.sd).length, notDone: pf.filter((r) => !r.sd).length };
  }), [data, f]);
  const [key, dir] = (f.sorting || 'k|desc').split('|');
  return (
    <LTable key={f.sorting} title="PF SUMMARY SHEET" head="light" boxed={false} rowNum height={420} sort={{ key, dir }}
      cols={[{ key: 'month', label: 'Month', align: 'center', sortVal: (r) => r.k }, { key: 'pf', label: 'No of PF', align: 'center' }, { key: 'done', label: 'No of Sale Done', align: 'center' }, { key: 'notDone', label: 'No of Sale Not Done', align: 'center' }]}
      rows={rows} />
  );
}

// ---------------------------------------------------------------- 12) RESCUE SHEET
export function P12({ data, f }) {
  const today = data.today;
  const { meet, nego } = useMemo(() => {
    const open = data.e.filter((r) => r.st === 'Open' && pass(f, r, r.d));
    return {
      meet: open.filter((r) => !r.m && r.ty === 'CRR' && r.np && r.np.slice(0, 10) <= today).map((r) => ({ ...r, delay: days(r.np.slice(0, 10), today) })),
      nego: open.filter((r) => r.m && !r.n && (r.ab || r.yp) && (r.ab || r.yp).slice(0, 10) <= today).map((r) => ({ ...r, next: r.ab || r.yp, delay: days((r.ab || r.yp).slice(0, 10), today) })),
    };
  }, [data, f]);
  const [key, dir] = (f.sorting || 'd|asc').split('|');
  const base = [
    { key: 'd', label: 'ENQUIRY DATE', w: 90, align: 'center', fmt: showDate }, { key: 'c', label: 'ENQUIRY NO.', w: 80, align: 'center' },
    { key: 'dl', label: 'DEALER NAME', w: 190 }, { key: 'cn', label: 'CONSIGNEE NAME', w: 190 }, { key: 'src', label: 'SOURCE', w: 60 },
  ];
  return (
    <>
      <LTable key={`m${f.sorting}`} title="MEETING RESCUE SHEET" height={300} sort={{ key, dir }} fontSize={11.5}
        cols={[...base, { key: 'delay', label: 'DELAY DAYS', w: 70 }]} rows={meet} />
      <LTable key={`n${f.sorting}`} title="NEGOTIATION RESCUE SHEET" height={300} sort={{ key, dir }} fontSize={11.5}
        cols={[...base, { key: 'next', label: 'NEXT FOLLOW UP DATE', w: 90, align: 'center', fmt: (v) => showDate(v?.slice(0, 10)) }, { key: 'delay', label: 'DELAY DAYS', w: 70 }]} rows={nego} />
    </>
  );
}

// ---------------------------------------------------------------- 13) NP SHEET
const SCOT_HEAT = { PF: C.teal, NO: '#93c47d', ORD: '#e91e8c', NP: '#ff9800', PR: '#8e7cc3', PD: '#6fa8dc', PI: '#f06292', PQC: '#f4511e' };
export function P13({ data, f, T }) {
  const { rows, months, np } = useMemo(() => {
    const e = data.e.filter((r) => r.scot && pass(f, r, r.d));
    const count = (rs) => Object.fromEntries(SCOTS.map((s) => [s, rs.filter((r) => r.scot === s).length]));
    const r1 = [...groupBy(e, (r) => `${monthKey(r.d)}|${r.crr}`).entries()].map(([k, rs]) => { const [d, c] = k.split('|'); const n = count(rs); return { k: d, no: monthNo(`${d}-01`, 'fy'), month: monthText(`${d}-01`), crr: c, ...n, npP: rs.length ? n.NP / rs.length : 0, rs }; })
      .sort((a, b) => desc(a.k, b.k) || b.PF - a.PF);
    const r2 = [...groupBy(e, (r) => monthKey(r.d)).entries()].map(([k, rs]) => ({ k, month: monthText(`${k}-01`), ...count(rs) })).sort((a, b) => desc(a.k, b.k));
    const r3 = r1.map((r) => ({ k: r.k, no: r.no, month: r.month, crr: r.crr, NP: r.NP }));
    return { rows: r1, months: r2, np: r3 };
  }, [data, f]);
  const all = rows.flatMap((r) => r.rs);
  const tot = Object.fromEntries(SCOTS.map((s) => [s, int(all.filter((r) => r.scot === s).length)]));
  const sc = (s) => ({ key: s, label: s, ...num, fmt: (v) => dash(v), heat: SCOT_HEAT[s], w: 46, nosort: true });
  return (
    <>
      <LTable title="SCOT TYPES MONTHWISE SHEET" head="yellow" boxed={false} height={300} fontSize={10.5} blankRepeats={[]}
        cols={[{ key: 'no', label: 'MONTH NO.', w: 54, nosort: true }, { key: 'month', label: 'MONTH', w: 60, nosort: true }, { key: 'crr', label: 'CRR-TYPE', w: 100, nosort: true },
          sc('PF'), sc('NO'), sc('ORD'), sc('NP'),
          { key: 'pl', label: 'PL NP %', ...num, get: () => T.npPlan, fmt: (v) => pct(v), fill: '#ff9800', w: 50, nosort: true },
          { key: 'npP', label: 'NP %', ...num, fmt: (v) => (v ? pct(v) : '-'), heat: '#93c47d', w: 46, nosort: true },
          sc('PR'), sc('PD'), sc('PI'), sc('PQC')]}
        rows={rows} total={{ crr: 'Grand total', ...tot, pl: pct(T.npPlan), npP: pct(all.length ? all.filter((r) => r.scot === 'NP').length / all.length : 0) }} />
      <LTable title="SCOT TYPES MONTHWISE SHEET" head="none" boxed={false} band="SCOT TYPE / SCOT TYPE" height={300} fontSize={10.5}
        cols={[{ key: 'month', label: 'Month', w: 60, nosort: true }, ...SCOTS.map((s) => ({ key: s, label: s, ...num, fmt: (v) => dash(v), heat: C.teal, nosort: true }))]}
        rows={months} />
      <LTable title="NP MONTHWISE SHEET" head="yellow" boxed={false} height={330} fontSize={10.5} style={{ width: 300 }}
        cols={[{ key: 'no', label: 'MONTH NO.', nosort: true }, { key: 'month', label: 'MONTH', nosort: true }, { key: 'crr', label: 'CRR-TYPE', nosort: true }, { key: 'NP', label: 'NP', ...num, fmt: (v) => dash(v), heat: C.teal, nosort: true }]}
        rows={np} />
    </>
  );
}
