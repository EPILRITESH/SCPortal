// SC - CRR DECK 2024-25: the old Looker Studio report, page for page.
// Left: the list of pages. Right: the report canvas (grey header band with logo + filters, then the page),
// scaled to fill the width like Looker's "fit to width".
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, auth } from '../api';
import { Spinner, ErrorBox, toast } from '../components/ui';
import { MultiDropdown, DateRange, Dropdown } from '../components/Dropdown';
import { mergeTargets, monthText, weekNo, groupBy, markActualDuplicates } from '../components/deck/lib.js';
import { P1, P2, P3, P4, OPEN_SORTS, P5, P51, P6, P7, P8, P9, P91, P92, P10, P11, P12, P13 } from '../components/deck/pages.jsx';

const W = 1000; // canvas width the pages are drawn for
const FY0 = '2025-04-01';
const STD = (d = 'DEALER NAME', s = 'Sales Person') => [['dealer', d], ['sp', s], ['month', 'Month'], ['week', 'Week'], ['date']];
const PAGES = [
  { id: '1', name: '1) Sales Overview Sheet', C: P1, ctl: STD() },
  { id: '2', name: '2) Leads Overview Sheet', C: P2, ctl: STD() },
  { id: '3', name: '3) ACTUAL - CRR TURNOVER SUMMERY', C: P3, ctl: STD('Dealer Name', 'SALES PERSON') },
  { id: '4', name: '4) OPEN ORDER SUMMARY SHEET', C: P4, ctl: [['sorting', 'SORTING', OPEN_SORTS]], from: '' },
  { id: '5', name: '5) ACTUAL DATE - SC - 5*9 (W) & (M)', C: P5, ctl: [['date']] },
  { id: '5-1', name: '5-1) CRR TYPE WISE - SC - ACTUAL DATE', C: P51, ctl: [['sp', 'SALES PERSON'], ['week', 'Week'], ['date']] },
  { id: '6', name: '6) ACTUAL - BOTTLENECK SHEET', C: P6, ctl: [['date', '', 'teal']], from: '2025-07-01' },
  { id: '7', name: '7) OTHER - 5*9 (W) & (M) Report', C: P7, ctl: STD() },
  { id: '8', name: '8) ACTUAL DATE - S1 - 5*9 (W) & (M)', C: P8, ctl: [['dealer', 'Dealer Name'], ['sp', 'SALES PERSON'], ['week', 'Week'], ['date']] },
  { id: '9', name: '9) CRR TYPE WISE SHEET', C: P9, ctl: [['date', 'Select date range']], from: '' },
  { id: '9-1', name: '9-1) CRR TYPE WISE SHEET', C: P91, ctl: [['date', 'Select date range']], from: '' },
  { id: '9-2', name: '9-2) CRR TYPE WISE SHEET', C: P92, ctl: [['date', 'Select date range']], from: '' },
  { id: '10', name: '10) S1 - SALES LIST', C: P10, ctl: [['dealer', 'Dealer Name'], ['week', 'Week', null, 'teal'], ['date', 'Select date range']], from: '' },
  { id: '11', name: '11) PF SUMMARY SHEET', C: P11, ctl: [['sorting', 'SORTING', [{ value: 'k|desc', label: 'Month (newest first)' }, { value: 'k|asc', label: 'Month (oldest first)' }, { value: 'pf|desc', label: 'No of PF (high → low)' }, { value: 'done|desc', label: 'Sale done (high → low)' }]]], from: '' },
  { id: '12', name: '12) RESCUE SHEET', C: P12, ctl: [['sorting', 'SORTING', [{ value: 'd|asc', label: 'Enquiry date (oldest first)' }, { value: 'd|desc', label: 'Enquiry date (newest first)' }, { value: 'delay|asc', label: 'Delay (most first)' }, { value: 'dl|asc', label: 'Dealer name (A → Z)' }]]], from: '' },
  { id: '13', name: '13) NP SHEET', C: P13, ctl: [['date', 'Select date range']], from: '' },
];

function useScale(ref) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const fit = () => setScale(Math.max(0.6, Math.min(1.6, Math.floor(((el.clientWidth - 24) / W) * 1000) / 1000)));
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return scale;
}

export default function Deck() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [page, setPage] = useState(() => sessionStorage.getItem('deck.page') || '1');
  const [filters, setFilters] = useState({});
  const wrap = useRef(null); const canvas = useRef(null);
  const scale = useScale(wrap);
  const [h, setH] = useState(800);
  const isAdmin = auth.user?.role === 'admin';

  useEffect(() => { api('/deck/data').then((d) => { markActualDuplicates(d.e); setData(d); }).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { sessionStorage.setItem('deck.page', page); wrap.current?.scrollTo(0, 0); }, [page]);
  useLayoutEffect(() => {
    const el = canvas.current; if (!el) return undefined;
    const ro = new ResizeObserver(() => setH(el.offsetHeight)); ro.observe(el);
    return () => ro.disconnect();
  }, [data, page]);

  const P = PAGES.find((p) => p.id === page) || PAGES[0];
  const today = data?.today || new Date().toISOString().slice(0, 10);
  const f = filters[P.id] || { from: P.from ?? FY0, to: P.from === '' ? '' : today, dealer: [], sp: [], month: [], week: [], sorting: '' };
  const setF = (patch) => setFilters((all) => ({ ...all, [P.id]: { ...f, ...patch } }));
  const T = useMemo(() => mergeTargets(data?.targets), [data]);

  const opts = useMemo(() => {
    if (!data) return {};
    const cnt = (k) => Object.fromEntries([...groupBy(data.e, k).entries()].map(([a, b]) => [a, b.length]));
    const ms = [...groupBy(data.e.filter((r) => r.d), (r) => r.d.slice(0, 7)).keys()].sort().reverse();
    const ws = [...new Set(data.e.filter((r) => r.d).map((r) => weekNo(r.d)))].sort().reverse();
    return {
      dealer: { options: [...new Set(data.e.map((r) => r.dl).filter(Boolean))].sort(), counts: cnt('dl') },
      sp: { options: [...new Set(data.e.map((r) => r.sp).filter(Boolean))].sort(), counts: cnt('sp') },
      month: { options: ms.map((m) => monthText(`${m}-01`)), counts: cnt((r) => monthText(r.d)) },
      week: { options: ws, counts: cnt((r) => weekNo(r.d)) },
    };
  }, [data]);

  const saveC7 = async (c7) => { const s = await api('/deck/settings', { method: 'PUT', body: { c7 } }); setData((d) => ({ ...d, c7: s.c7 })); toast('FMS-20 numbers saved'); };

  return (
    <div className="flex h-full">
      <nav className="dk-pages">
        {PAGES.map((p) => <button type="button" key={p.id} onClick={() => setPage(p.id)} className={p.id === P.id ? 'on' : ''} title={p.name}>{p.name}</button>)}
      </nav>
      <div ref={wrap} className="min-w-0 flex-1 overflow-auto py-3">
        {err ? <ErrorBox error={err} /> : !data ? <Spinner /> : (
          <div style={{ height: h * scale, width: W * scale, margin: '0 auto' }}>
            <div ref={canvas} className="dk-canvas" style={{ width: W, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
              <div className="dk-head">
                <div className="dk-logo"><img src="/logo.png" alt="EMINENT" /></div>
                <div className="dk-ctls">
                  {P.ctl.map(([k, label, extra, tone]) => {
                    if (k === 'date') return <DateRange key={k} long className={`dk-ctl dk-date ${label === 'teal' || extra === 'teal' || P.id === '6' ? 'dk-teal' : ''}`} label={label || 'Select date range'} from={f.from} to={f.to} onChange={(a, b) => setF({ from: a, to: b })} />;
                    if (k === 'sorting') return <Dropdown key={k} variant="dk" className="w-[150px]" value={f.sorting} onChange={(v) => setF({ sorting: v })} placeholder="SORTING" options={extra} />;
                    return <MultiDropdown key={k} className={`dk-ctl ${tone === 'teal' ? 'dk-teal' : ''}`} label={label} values={f[k]} onChange={(v) => setF({ [k]: v })} options={opts[k].options} counts={opts[k].counts} />;
                  })}
                </div>
              </div>
              <div className="dk-body"><P.C data={data} f={f} T={T} canEdit={isAdmin} saveC7={saveC7} /></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
