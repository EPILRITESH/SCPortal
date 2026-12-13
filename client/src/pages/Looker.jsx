// Looker – same as the "FMS-31 (CRR VER: 3)" Looker Studio report: every pending step whose planned date has come,
// with the "Click Here" form (Step-1 Done / Step-2 Done / Step-3 Done or Next Follow Up date).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useApi, Spinner, Empty } from '../components/ui';
import StepModal from '../components/StepModal';
import { sheetDate } from '../components/fms/util';

const STEP = (t) => (t.step_code === 'M1' ? 'MEETING' : t.step_code === 'L2' ? 'LEAD ASSIGN TO' : t.follow_ups > 0 ? 'FOLLOW UP' : 'NEGOTIATION');
const uniq = (a) => [...new Set(a.filter(Boolean))].sort();

function Drop({ label, value, onChange, options }) {
  return (
    <label className="flex flex-col text-[11px] font-semibold uppercase text-slate-500">
      {label}
      <select className="input !mt-0.5 !w-52 !py-1.5 text-sm normal-case" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

export default function Looker() {
  const { data, loading, reload } = useApi('/tasks?when=due&scope=all&process=crr', []);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [dealer, setDealer] = useState('');
  const [cons, setCons] = useState('');
  const [lead, setLead] = useState('');
  const [step, setStep] = useState('');
  const [page, setPage] = useState(1);
  const [task, setTask] = useState(null);
  const all = useMemo(() => (data || []).map((t) => ({ ...t, stepName: STEP(t) })), [data]);
  const rows = all.filter((t) => (!from || t.planned_at.slice(0, 10) >= from) && (!to || t.planned_at.slice(0, 10) <= to)
    && (!dealer || t.fields.dealer === dealer) && (!cons || t.fields.consignee === cons)
    && (!lead || t.fields.lead_assigned_to === lead) && (!step || t.stepName === step));
  useEffect(() => { setPage(1); }, [from, to, dealer, cons, lead, step]);
  const shown = rows.slice((page - 1) * 100, page * 100);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-slate-800">FMS-31 (CRR VER: 3)</h1>
          <div className="text-xs text-slate-500">Pending steps – planned date reached, actual empty</div>
        </div>
        <div className="rounded-lg border border-slate-200 px-5 py-2 text-center">
          <div className="text-[11px] font-semibold uppercase text-slate-500">TOTAL ENQUIRY NO.</div>
          <div className="text-3xl font-bold text-slate-800">{rows.length}</div>
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col text-[11px] font-semibold uppercase text-slate-500">Select date range
          <span className="mt-0.5 flex items-center gap-1">
            <input type="date" className="input !w-36 !py-1.5 text-sm" value={from} onChange={(e) => setFrom(e.target.value)} />–
            <input type="date" className="input !w-36 !py-1.5 text-sm" value={to} onChange={(e) => setTo(e.target.value)} />
          </span>
        </label>
        <Drop label="DEALER NAME" value={dealer} onChange={setDealer} options={uniq(all.map((t) => t.fields.dealer))} />
        <Drop label="CONSIGNEE NAME" value={cons} onChange={setCons} options={uniq(all.map((t) => t.fields.consignee))} />
        <Drop label="LEAD ASSIGNED TO" value={lead} onChange={setLead} options={uniq(all.map((t) => t.fields.lead_assigned_to))} />
        <Drop label="Step" value={step} onChange={setStep} options={['MEETING', 'LEAD ASSIGN TO', 'NEGOTIATION', 'FOLLOW UP']} />
      </div>
      {loading && !data ? <Spinner /> : !rows.length ? <Empty text="No pending step" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="border-b-2 border-slate-300 bg-slate-50 text-left">
              {['#', 'Planned', 'ENQUIRY NO.', 'Step', 'DEALER NAME', 'CONSIGNEE NAME', 'ERF', 'LHB', 'LEAD ASSIGNED TO', 'Click Here'].map((h) => <th key={h} className="whitespace-nowrap px-2 py-2 font-semibold">{h}</th>)}
            </tr></thead>
            <tbody>{shown.map((t, i) => (
              <tr key={t.id} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-2 py-1.5 text-slate-500">{(page - 1) * 100 + i + 1}.</td>
                <td className="whitespace-nowrap px-2 py-1.5">{sheetDate(t.planned_at)}</td>
                <td className="px-2 py-1.5"><Link className="link" to={`/p/crr/${t.record_id}`}>{t.code}</Link></td>
                <td className="whitespace-nowrap px-2 py-1.5">{t.stepName}{t.follow_ups > 0 && <span className="ml-1 text-xs text-slate-400">({t.follow_ups})</span>}</td>
                <td className="px-2 py-1.5">{t.fields.dealer}</td>
                <td className="px-2 py-1.5">{t.fields.consignee}</td>
                <td className="px-2 py-1.5">{t.fields.erf}</td>
                <td className="px-2 py-1.5">{t.fields.lhb}</td>
                <td className="px-2 py-1.5">{t.fields.lead_assigned_to}</td>
                <td className="px-2 py-1.5"><button className="font-medium text-sky-700 underline" onClick={() => setTask({ ...t, title: `${t.fields.consignee || ''} – ${t.fields.dealer || ''}` })}>Click Here</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-600">
        <span>{rows.length ? (page - 1) * 100 + 1 : 0} - {Math.min(page * 100, rows.length)} / {rows.length}</span>
        <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
        <button disabled={page * 100 >= rows.length} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
      </div>
      {task && <StepModal task={task} onClose={() => setTask(null)} onDone={reload} />}
    </div>
  );
}
