// Looker – exact copy of the "FMS-31 (CRR VER: 3)" Looker Studio report (same canvas, positions, sizes and colours):
// every pending step whose planned date has come, with the "Click Here" form
// (Step-1 Done / Step-2 Done / Step-3 Done or Next Follow Up date).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApi } from '../components/ui';
import { MultiDropdown, DateRange } from '../components/Dropdown';
import StepModal from '../components/StepModal';

const STEP = (t) => (t.step_code === 'M1' ? 'MEETING' : t.step_code === 'L2' ? 'LEAD ASSIGN TO' : 'NEGOTIATION / FOLLOW UP');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-04-01 19:00:00" → "Apr 1, 2026, 7:00:00 PM" (Looker format) */
const lookerDate = (s) => {
  if (!s) return '';
  const [d, t = '00:00:00'] = s.split(' ');
  const [y, m, dd] = d.split('-').map(Number);
  const [h, mi, se = '00'] = t.split(':');
  const hh = Number(h);
  return `${MON[m - 1]} ${dd}, ${y}, ${hh % 12 || 12}:${mi}:${se} ${hh < 12 ? 'AM' : 'PM'}`;
};
const fyTitle = () => { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; };
// column, header, width (px) – widths measured from the report
const COLS = [['planned_at', 'Planned', 128], ['code', 'ENQUIRY NO.', 72], ['stepName', 'Step', 210], ['dealer', 'DEALER NAME', 200], ['consignee', 'CONSIGNEE NAME', 214],
  ['erf', 'ERF', 44], ['lhb', 'LHB', 84], ['lead', 'LEAD ASSIGNED TO', 92]];
const PAGE = 100;
const W = 1200; // report canvas width
const FOOT = 20; // "Data Last Updated" line under the canvas
const MIN_H = 560; // smallest canvas height (header + filters + a few rows)

/** fill the free width; the canvas height follows the free height (the table gets the rest and scrolls inside) */
function useFit() {
  const ref = useRef(null);
  const [fit, setFit] = useState({ scale: 1, h: 900 });
  useLayoutEffect(() => {
    const run = () => {
      const el = ref.current;
      if (!el) return;
      const cs = getComputedStyle(el.parentElement);
      const availW = el.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const availH = window.innerHeight - el.getBoundingClientRect().top - 10;
      let scale = Math.floor(Math.min(availW / W, 1.6) * 1000) / 1000;
      let h = availH / scale - FOOT;
      if (h < MIN_H) { h = MIN_H; scale = Math.max(0.4, availH / (MIN_H + FOOT)); } // very short window: shrink a bit
      setFit({ scale, h: Math.floor(h) });
    };
    run();
    const ro = new ResizeObserver(run);
    ro.observe(ref.current.parentElement);
    window.addEventListener('resize', run);
    return () => { ro.disconnect(); window.removeEventListener('resize', run); };
  }, []);
  return [ref, fit];
}

export default function Looker() {
  const { data, reload } = useApi('/tasks?when=due&scope=all&process=crr', []);
  const [range, setRange] = useState(['', '']);
  const [f, setF] = useState({ dealer: [], consignee: [], lead: [], stepName: [] });
  const [sort, setSort] = useState(['planned_at', 1]);
  const [page, setPage] = useState(1);
  const [task, setTask] = useState(null);
  const [loadedAt, setLoadedAt] = useState(new Date());
  useEffect(() => { if (data) setLoadedAt(new Date()); }, [data]);

  const all = useMemo(() => (data || []).map((t) => ({
    ...t, stepName: STEP(t), dealer: t.fields.dealer || 'null', consignee: t.fields.consignee || 'null', lead: t.fields.lead_assigned_to || 'null', erf: t.fields.erf, lhb: t.fields.lhb,
  })), [data]);
  const inRange = (t) => (!range[0] || t.planned_at.slice(0, 10) >= range[0]) && (!range[1] || t.planned_at.slice(0, 10) <= range[1]);
  const pass = (t, skip) => inRange(t) && Object.entries(f).every(([k, v]) => k === skip || !v.length || v.includes(t[k]));
  const rows = all.filter((t) => pass(t)).sort((a, b) => {
    const [k, dir] = sort; const x = String(a[k] ?? ''); const y = String(b[k] ?? '');
    return (x < y ? -1 : x > y ? 1 : a.planned_at.localeCompare(b.planned_at)) * dir;
  });
  // each filter lists its values with record counts, counted with the other filters applied (like Looker)
  const optsOf = (k) => {
    const c = {};
    all.filter((t) => pass(t, k)).forEach((t) => { c[t[k]] = (c[t[k]] || 0) + 1; });
    return { options: Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)), counts: c };
  };
  useEffect(() => { setPage(1); }, [range, f, sort]);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const at = (left, top, width, height) => ({ position: 'absolute', left, top, width, height });
  const [fitRef, { scale, h: canvasH }] = useFit();
  const tableH = canvasH - 226 - 52;

  return (
    <div ref={fitRef} className="mx-auto overflow-hidden" style={{ width: W * scale, height: (canvasH + FOOT) * scale }}>
      <div style={{ width: W, height: canvasH + FOOT, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
      <div className="lk-canvas" style={{ height: canvasH }}>
        {/* TOTAL ENQUIRY NO. */}
        <div className="lk-count-label" style={{ ...at(32, 8), textAlign: 'center', width: 180 }}>TOTAL ENQUIRY NO.</div>
        <div className="lk-count" style={at(22, 34, 198, 34)}>{data ? rows.length : ''}</div>
        {/* title */}
        <div className="lk-title" style={at(264, 26, 616, 44)}>FMS-31 (CRR VER: 3) {fyTitle()}</div>
        {/* date range */}
        <div style={at(970, 20, 200, 50)}><DateRange className="h-full w-full" from={range[0]} to={range[1]} onChange={(a, b) => setRange([a, b])} /></div>
        {/* filters */}
        <div style={at(22, 126, 200, 44)}><MultiDropdown className="h-full w-full" label="DEALER NAME" values={f.dealer} onChange={(v) => setF({ ...f, dealer: v })} {...optsOf('dealer')} /></div>
        <div style={at(266, 126, 200, 44)}><MultiDropdown className="h-full w-full" label="CONSIGNEE NAME" values={f.consignee} onChange={(v) => setF({ ...f, consignee: v })} {...optsOf('consignee')} /></div>
        <div style={at(508, 126, 200, 44)}><MultiDropdown className="h-full w-full" label="LEAD ASSIGNED TO" values={f.lead} onChange={(v) => setF({ ...f, lead: v })} {...optsOf('lead')} /></div>
        <div style={at(772, 126, 224, 44)}><MultiDropdown className="h-full w-full" label="Step" values={f.stepName} onChange={(v) => setF({ ...f, stepName: v })} {...optsOf('stepName')} /></div>
        {/* table */}
        <div className="lk-table-wrap" style={at(18, 226, 1170, tableH)}>
          <table className="lk-table">
            <colgroup><col style={{ width: 42 }} />{COLS.map(([k, , w]) => <col key={k} style={{ width: w }} />)}<col style={{ width: 84 }} /></colgroup>
            <thead><tr>
              <th />
              {COLS.map(([k, l]) => (
                <th key={k} onClick={() => setSort([k, sort[0] === k ? -sort[1] : 1])}>{l}{sort[0] === k && <span className="ml-1 text-[9px]">{sort[1] > 0 ? '▲' : '▼'}</span>}</th>
              ))}
              <th style={{ cursor: 'default' }}>Click Here</th>
            </tr></thead>
            <tbody>
              {shown.map((t, i) => (
                <tr key={t.id}>
                  <td style={{ textAlign: 'left' }}>{(page - 1) * PAGE + i + 1}.</td>
                  <td title={lookerDate(t.planned_at)} style={{ textTransform: 'none' }}>{lookerDate(t.planned_at)}</td>
                  <td><Link to={`/p/crr/${t.record_id}`} className="hover:underline">{t.code}</Link></td>
                  <td title={t.follow_ups ? `Follow ups done: ${t.follow_ups}` : ''}>{t.stepName}</td>
                  <td title={t.dealer}>{t.dealer}</td>
                  <td title={t.consignee}>{t.consignee}</td>
                  <td>{t.erf}</td><td>{t.lhb}</td><td>{t.fields.lead_assigned_to || 'null'}</td>
                  <td><button className="lk-link" onClick={() => setTask({ ...t, title: `${t.fields.consignee || ''} – ${t.fields.dealer || ''}` })}>Click Here</button></td>
                </tr>
              ))}
              {data && !shown.length && <tr><td colSpan={10} style={{ textTransform: 'none' }}>No data</td></tr>}
              {!data && <tr><td colSpan={10} style={{ textTransform: 'none' }}>Loading…</td></tr>}
            </tbody>
          </table>
        </div>
        {/* pager */}
        <div className="lk-pager" style={{ right: 26, top: 226 + tableH + 8 }}>
          <span>{rows.length ? (page - 1) * PAGE + 1 : 0} - {Math.min(page * PAGE, rows.length)} / {rows.length}</span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <button disabled={page * PAGE >= rows.length} onClick={() => setPage(page + 1)} className="disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="lk-footer">Data Last Updated: {loadedAt.toLocaleDateString('en-GB')} {loadedAt.toLocaleTimeString('en-US')}</div>
      </div>
      {task && <StepModal task={task} onClose={() => setTask(null)} onDone={reload} />}
    </div>
  );
}
