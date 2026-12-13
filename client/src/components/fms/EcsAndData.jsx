// "CRR - ECS FORM" tab (form responses, same columns as the Google Form sheet) and "Data" tab (step form responses).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ChevronLeft, ChevronRight } from 'lucide-react';
import { auth } from '../../api';
import { useApi, Spinner, Empty } from '../ui';
import { useConfig } from '../../config';
import RecordForm from '../RecordForm';
import { sheetDate } from './util';

const ECS = [['Timestamp', (r) => sheetDate(r.created_at)], ['ENQUIRY DATE', (r) => sheetDate(r.fields.enquiry_date)], ['ENQUIRY NO.', null],
  ...['dealer', 'consignee', 'requirement', 'quality', 'erf', 'source', 'type', 'lhb', 'so_number', 'shade', 'bf_gsm_size_reels', 'crm_activity'].map((k) => [k, (r) => r.fields[k]]),
  ['DELIVERY DATE', (r) => sheetDate(r.fields.delivery_date)], ...['category', 'location', 'contact_no', 'email', 'contact_person'].map((k) => [k, (r) => r.fields[k]])];

export function EcsForm() {
  const { proc } = useConfig();
  const p = proc('crr');
  const [month, setMonth] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(null);
  const [page, setPage] = useState(1);
  const last = month ? new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10) : '';
  const { data, loading, reload } = useApi(`/records/crr?limit=5000&q=${encodeURIComponent(q)}${month ? `&from=${month}-01&to=${last}` : ''}`, [q, month]);
  useEffect(() => { setPage(1); }, [q, month]);
  const label = (k) => p.fields.find((f) => f.key === k)?.label || k;
  const can = ['admin', 'sc'].includes(auth.user?.role);
  const rows = data || [];
  const shown = rows.slice((page - 1) * 100, page * 100);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input className="ls-input w-64" placeholder="Search enquiry no, dealer, consignee" value={q} onChange={(e) => setQ(e.target.value)} />
        <input type="month" className="ls-input w-40" value={month} onChange={(e) => setMonth(e.target.value)} />
        <span className="text-sm text-slate-500">{rows.length} responses</span>
        {can && <button className="ls-btn-primary ml-auto" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New Entry (FMS SHEET 31 - VER-3 CRR ECS Form)</button>}
      </div>
      {loading && !data ? <Spinner /> : !rows.length ? <Empty /> : (
        <div className="max-h-[70vh] overflow-auto border border-slate-300 bg-white">
          <table className="border-separate border-spacing-0 text-[12px]">
            <thead className="sticky top-0 z-10"><tr>{ECS.map(([h]) => <th key={h} className="whitespace-nowrap border-b border-r border-slate-400 bg-[#fff2cc] px-2 py-1.5 text-[11px] font-bold uppercase">{label(h)}</th>)}</tr></thead>
            <tbody>{shown.map((r) => (
              <tr key={r.id} className="odd:bg-[#eef4fc] hover:!bg-[#c9def7]">
                {ECS.map(([h, fn]) => (
                  <td key={h} className="whitespace-nowrap border-b border-r border-slate-200 px-2 py-1">
                    {fn ? fn(r) : <><Link className="link" to={`/p/crr/${r.id}`}>{r.code}</Link>{can && <button className="ml-2 text-[10px] text-slate-400 underline" onClick={() => setEdit(r)}>edit</button>}</>}
                  </td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {rows.length > 100 && (
        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-600">
          <span>{(page - 1) * 100 + 1} – {Math.min(page * 100, rows.length)} / {rows.length}</span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <button disabled={page * 100 >= rows.length} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
      {adding && <RecordForm proc={p} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
      {edit && <RecordForm proc={p} record={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}

export function DataLog() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading } = useApi(`/fms/data?q=${encodeURIComponent(q)}&page=${page}&size=200`, [q, page]);
  useEffect(() => { setPage(1); }, [q]);
  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <input className="ls-input w-64" placeholder="Search UID (enquiry no)" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-sm text-slate-500">{data?.total ?? '…'} step updates (Looker "Click Here" form responses)</span>
      </div>
      {loading && !data ? <Spinner /> : !data?.rows.length ? <Empty /> : (
        <div className="max-h-[70vh] overflow-auto border border-slate-300 bg-white">
          <table className="w-full border-separate border-spacing-0 text-[12px]">
            <thead className="sticky top-0"><tr>{['UID', 'Step-Code', 'Timestamp', 'Status', 'Next Follow up Date', 'Remark', 'By'].map((h) => <th key={h} className="border-b border-r border-slate-400 bg-[#d9ead3] px-2 py-1.5 text-left text-[11px] font-bold">{h}</th>)}</tr></thead>
            <tbody>{data.rows.map((r, i) => (
              <tr key={i} className="odd:bg-[#eef4fc] hover:bg-[#c9def7]">{[r.uid, r.step, sheetDate(r.ts), r.status, sheetDate(r.next_date), r.remark, r.by_name || 'Sheet'].map((v, j) => <td key={j} className="whitespace-nowrap border-b border-r border-slate-200 px-2 py-1">{v}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {data && data.total > 200 && (
        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-600">
          <span>Page {page} / {Math.ceil(data.total / 200)}</span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <button disabled={page * 200 >= data.total} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
    </>
  );
}
