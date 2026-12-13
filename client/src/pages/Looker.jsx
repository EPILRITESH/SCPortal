// Looker – same as the "FMS-31 (CRR VER: 3)" Looker Studio report: every pending step whose planned date has come,
// with the "Click Here" form (Step-1 Done / Step-2 Done / Step-3 Done or Next Follow Up date).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react';
import { useApi, Spinner } from '../components/ui';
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
const COLS = [['planned_at', 'Planned'], ['code', 'ENQUIRY NO.'], ['stepName', 'Step'], ['dealer', 'DEALER NAME'], ['consignee', 'CONSIGNEE NAME'],
  ['erf', 'ERF'], ['lhb', 'LHB'], ['lead', 'LEAD ASSIGNED TO']];

export default function Looker() {
  const { data, loading, reload } = useApi('/tasks?when=due&scope=all&process=crr', []);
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
  const shown = rows.slice((page - 1) * 100, page * 100);
  const head = (k, label) => (
    <th key={k} className="cursor-pointer select-none hover:bg-[#303f9f]" onClick={() => setSort([k, sort[0] === k ? -sort[1] : 1])}>
      <span className="inline-flex items-center gap-1">{label}{sort[0] === k && (sort[1] > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}</span>
    </th>
  );

  return (
    <div className="ls-page">
      <div className="mb-6 grid grid-cols-[auto_1fr_auto] items-start gap-6">
        <div className="text-center">
          <div className="mb-1 text-[15px] font-bold tracking-tight">TOTAL ENQUIRY NO.</div>
          <div className="ls-count min-w-[7.5rem]">{rows.length}</div>
        </div>
        <div className="flex justify-center pt-2"><h1 className="ls-title">FMS-31 (CRR VER: 3) {fyTitle()}</h1></div>
        <div className="pt-2"><DateRange from={range[0]} to={range[1]} onChange={(a, b) => setRange([a, b])} /></div>
      </div>
      <div className="mb-6 flex flex-wrap gap-6">
        <MultiDropdown label="DEALER NAME" values={f.dealer} onChange={(v) => setF({ ...f, dealer: v })} {...optsOf('dealer')} />
        <MultiDropdown label="CONSIGNEE NAME" values={f.consignee} onChange={(v) => setF({ ...f, consignee: v })} {...optsOf('consignee')} />
        <MultiDropdown label="LEAD ASSIGNED TO" values={f.lead} onChange={(v) => setF({ ...f, lead: v })} {...optsOf('lead')} />
        <MultiDropdown label="Step" values={f.stepName} onChange={(v) => setF({ ...f, stepName: v })} {...optsOf('stepName')} />
      </div>
      {loading && !data ? <Spinner /> : (
        <div className="max-h-[62vh] overflow-auto border border-slate-300">
          <table className="ls-table">
            <thead><tr><th className="w-10" />{COLS.map(([k, l]) => head(k, l))}<th>Click Here</th></tr></thead>
            <tbody>
              {shown.map((t, i) => (
                <tr key={t.id}>
                  <td className="!text-left">{(page - 1) * 100 + i + 1}.</td>
                  <td className="whitespace-nowrap">{lookerDate(t.planned_at)}</td>
                  <td><Link className="hover:underline" to={`/p/crr/${t.record_id}`}>{t.code}</Link></td>
                  <td className="whitespace-nowrap">{t.stepName}{t.follow_ups > 0 && <span className="ml-1 text-[10px] text-slate-600" title="Follow ups done">({t.follow_ups})</span>}</td>
                  <td className="max-w-[14rem] truncate uppercase" title={t.dealer}>{t.dealer}</td>
                  <td className="max-w-[14rem] truncate uppercase" title={t.consignee}>{t.consignee}</td>
                  <td>{t.erf}</td><td>{t.lhb}</td><td>{t.fields.lead_assigned_to}</td>
                  <td><button className="font-medium text-black underline hover:text-indigo-700" onClick={() => setTask({ ...t, title: `${t.fields.consignee || ''} – ${t.fields.dealer || ''}` })}>Click Here</button></td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={10} className="!py-8 text-slate-500">No data</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-2 flex items-center justify-end gap-3 text-[12px] text-slate-700">
        <span>{rows.length ? (page - 1) * 100 + 1 : 0} - {Math.min(page * 100, rows.length)} / {rows.length}</span>
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
        <button disabled={page * 100 >= rows.length} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="mt-6 text-[10px] text-slate-500">Data Last Updated: {loadedAt.toLocaleDateString('en-GB')} {loadedAt.toLocaleTimeString('en-US')}</div>
      {task && <StepModal task={task} onClose={() => setTask(null)} onDone={reload} />}
    </div>
  );
}
