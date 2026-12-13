// "FMS - 31 CRR" tab: the sheet itself – columns A … BO in sheet order with the sheet's header bands,
// manual columns (SCOT TYPE, Runs, LEAD ASSIGNED TO, AK, BA, BL, BN, BO) typed straight in the cell.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { api, auth } from '../../api';
import { useApi, Tabs, Spinner, Empty, Button, toast } from '../ui';
import { useMasters } from '../fields';
import { useConfig } from '../../config';
import StepModal from '../StepModal';
import RecordForm from '../RecordForm';
import { fmsCell, downloadCsv } from './util';

// header band colours of the sheet groups
const BAND = {
  'ENQUIRY CAPTURE DATA': 'bg-[#f1c232] text-black', 'Step-1 (MEETING)': 'bg-[#6aa84f] text-white', 'Step-2 (LEAD ASSIGN TO)': 'bg-[#3d85c6] text-white',
  'Step-3 (NEGOTIATION )': 'bg-[#e69138] text-white', 'SELL DATA': 'bg-[#674ea7] text-white',
};
const STEP_OF = { P: 'M1', W: 'L2', AA: 'N3' };
const WIDE = { A: 150, B: 92, C: 92, D: 220, E: 220, N: 140, O: 140, U: 140, V: 140, Y: 140, Z: 140, AU: 220, BB: 300, BC: 240, BM: 260, AK: 180, AL: 110 };
const FROZEN = ['ROW', 'A', 'B', 'C'];
const widthOf = (c) => (c === 'ROW' ? 44 : WIDE[c] || 110);

function EditCell({ col, value, field, masters, onSave }) {
  const [editing, setEditing] = useState(false);
  const opts = col === 'BO' ? ['YES', 'NO'] : field?.master ? masters(field.master) : null;
  if (!editing) {
    return <div className="min-h-[18px] cursor-text rounded px-0.5 hover:bg-yellow-100" title="Click to type" onClick={() => setEditing(true)}>{fmsCell(col, value)}</div>;
  }
  const done = (v) => { setEditing(false); if ((v ?? '') !== (value ?? '')) onSave(v); };
  if (opts) {
    return (
      <select autoFocus className="w-full rounded border border-indigo-400 bg-white text-[12px]" defaultValue={value || ''} onBlur={(e) => done(e.target.value)} onChange={(e) => done(e.target.value)}>
        <option value="" />{opts.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  }
  const date = ['BA', 'BL', 'BN'].includes(col);
  return <input autoFocus type={date ? 'date' : 'text'} className="w-full rounded border border-indigo-400 px-1 text-[12px]" defaultValue={value || ''}
    onBlur={(e) => done(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setEditing(false); }} />;
}

export default function FmsGrid({ meta }) {
  const { proc } = useConfig();
  const p = proc('crr');
  const masters = useMasters();
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [month, setMonth] = useState('');
  const [step, setStep] = useState('');
  const [order, setOrder] = useState('DESC');
  const [page, setPage] = useState(1);
  const [task, setTask] = useState(null);
  const [adding, setAdding] = useState(false);
  const [rows, setRows] = useState(null);
  const qs = `status=${status}&q=${encodeURIComponent(q)}&month=${month}&step=${step}&order=${order}`;
  const { data, loading, reload } = useApi(`/fms/crr?${qs}&page=${page}&size=100`, [qs, page]);
  useEffect(() => { setPage(1); }, [qs]);
  useEffect(() => { if (data) setRows(data.rows); }, [data]);
  const role = auth.user?.role;
  const canType = role === 'admin' || role === 'sc';
  const fieldOf = (col) => p.fields.find((f) => f.key === meta.edit[col]);

  const groups = useMemo(() => {
    const g = []; let cur = null;
    for (const c of meta.columns) {
      if (c.group || !cur) { cur = { name: c.group || '', span: 0 }; g.push(cur); }
      cur.span++;
    }
    return g;
  }, [meta]);

  const save = async (row, col, value) => {
    try {
      const nr = await api(`/fms/crr/${row.id}/cell`, { method: 'PUT', body: { col, value } });
      setRows((rs) => rs.map((x) => (x.id === row.id ? { ...nr, row: x.row } : x)));
      toast(`${row.code}: ${meta.columns.find((c) => c.col === col).label} saved`);
    } catch (e) { toast(e.message, 'error'); }
  };
  const openStep = (row, col) => {
    const code = STEP_OF[col];
    const s = p.steps.find((x) => x.code === code);
    setTask({ id: row.ids[code], code: row.code, title: `${row.E} – ${row.D}`, planned_at: row[{ M1: 'N', L2: 'U', N3: 'Y' }[code]], step: s });
  };
  const exportAll = async () => {
    const all = await api(`/fms/crr?${qs}&size=all&order=ASC`);
    downloadCsv('FMS-31-CRR', meta.columns.map((c) => `${c.col} ${c.label}`), all.rows.map((r) => meta.columns.map((c) => r[c.col])));
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  let left = 0;
  const leftOf = {};
  for (const c of FROZEN) { leftOf[c] = left; left += widthOf(c); }
  const sticky = (c) => (c in leftOf ? { position: 'sticky', left: leftOf[c], zIndex: 3 } : {});
  const cols = meta.columns;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Tabs value={status} onChange={setStatus} tabs={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }]} />
        <input className="input !w-56" placeholder="Search enquiry no, dealer, consignee" value={q} onChange={(e) => setQ(e.target.value)} />
        <input type="month" className="input !w-40" title="Enquiry month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <select className="input !w-48" value={step} onChange={(e) => setStep(e.target.value)}>
          <option value="">Pending at any step</option>{p.steps.map((s) => <option key={s.code} value={s.code}>Pending: {s.name}</option>)}
        </select>
        <Button variant="secondary" size="sm" onClick={() => setOrder(order === 'DESC' ? 'ASC' : 'DESC')}>{order === 'DESC' ? 'Newest first' : 'Sheet order'}</Button>
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" icon={Download} onClick={exportAll}>Export</Button>
          {canType && <Button icon={Plus} onClick={() => setAdding(true)}>New Entry (ECS Form)</Button>}
        </div>
      </div>
      {loading && !rows ? <Spinner /> : !rows?.length ? <Empty /> : (
        <div className="max-h-[72vh] overflow-auto border border-slate-300 bg-white">
          <table className="border-separate border-spacing-0 text-[12px]" style={{ tableLayout: 'fixed', width: ['ROW', ...cols.map((c) => c.col)].reduce((a, c) => a + widthOf(c), 0) }}>
            <colgroup>{['ROW', ...cols.map((c) => c.col)].map((c) => <col key={c} style={{ width: widthOf(c) }} />)}</colgroup>
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-100 text-[10px] text-slate-500">
                <th className="border-b border-r border-slate-300 bg-slate-100" style={sticky('ROW')} />
                {cols.map((c) => <th key={c.col} className="border-b border-r border-slate-300 bg-slate-100 py-0.5 font-medium" style={sticky(c.col)}>{c.col === 'FU' ? '' : c.col}</th>)}
              </tr>
              <tr>
                <th className="border-b border-r border-slate-300 bg-slate-100" style={sticky('ROW')} />
                {groups.map((g, i) => {
                  const firstCol = cols[groups.slice(0, i).reduce((s, x) => s + x.span, 0)].col;
                  return <th key={i} colSpan={g.span} className={`border-b border-r border-slate-400 px-2 py-1 text-left font-bold ${BAND[g.name] || 'bg-slate-50'}`}>
                    <span>{g.name}{firstCol === 'N' || firstCol === 'T' || firstCol === 'Y' ? ' · SAME DAY' : ''}</span>
                  </th>;
                })}
              </tr>
              <tr>
                <th className="border-b border-r border-slate-400 bg-[#fff2cc] px-1 text-[10px]" style={sticky('ROW')}>ROW</th>
                {cols.map((c) => (
                  <th key={c.col} title={c.label} style={sticky(c.col)}
                    className={`whitespace-normal break-words border-b border-r border-slate-400 px-1 py-1 text-center text-[10.5px] font-bold uppercase leading-tight ${meta.edit[c.col] ? 'bg-[#fff2cc]' : 'bg-[#d9ead3]'}`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-sky-50/60">
                  <td className="border-b border-r border-slate-200 bg-slate-50 text-center text-[10px] text-slate-400" style={sticky('ROW')}>{r.row}</td>
                  {cols.map((c) => {
                    const v = r[c.col];
                    const base = 'border-b border-r border-slate-200 px-1 py-1 truncate';
                    const st = c.col in leftOf ? 'bg-white' : '';
                    if (c.col === 'C') return <td key="C" className={`${base} ${st}`} style={sticky('C')}><Link className="link" to={`/p/crr/${r.id}`}>{v}</Link></td>;
                    if (STEP_OF[c.col]) {
                      const pend = r.pending[STEP_OF[c.col]];
                      return <td key={c.col} className={`${base} text-center`}>
                        {v === 'Done' ? <span className="font-semibold text-emerald-700">Done</span>
                          : pend && canType ? <button className="link underline" onClick={() => openStep(r, c.col)}>Click Here</button> : ''}
                      </td>;
                    }
                    if (meta.edit[c.col] && canType) {
                      return <td key={c.col} className={`${base} !overflow-visible bg-[#fffbea]`}><EditCell col={c.col} value={v} field={fieldOf(c.col)} masters={masters} onSave={(nv) => save(r, c.col, nv)} /></td>;
                    }
                    const late = ['Q', 'X', 'AD'].includes(c.col) && Number(v) < 0;
                    const tone = c.col === 'AE' ? (v === 'SALE DONE' ? 'bg-emerald-100 font-semibold text-emerald-800' : v ? 'text-slate-500' : '')
                      : c.col === 'AV' && v === 'DUPLICATE' ? 'bg-rose-100 text-rose-700' : late ? 'bg-rose-100 font-semibold text-rose-700' : '';
                    return <td key={c.col} title={String(v ?? '')} className={`${base} ${st} ${tone} ${typeof v === 'number' ? 'text-right tabular-nums' : ''}`} style={sticky(c.col)}>{fmsCell(c.col, v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-600">
          <span>{(page - 1) * data.size + 1} – {Math.min(page * data.size, data.total)} / {data.total}</span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
      <p className="mt-1 text-xs text-slate-400">Yellow headers = typed by SC in the sheet (click the cell). Green headers = formula / Looker, filled automatically. Delay: planned date − actual date (minus = late), like the sheet.</p>
      {task && <StepModal task={task} onClose={() => setTask(null)} onDone={reload} />}
      {adding && <RecordForm proc={p} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}
