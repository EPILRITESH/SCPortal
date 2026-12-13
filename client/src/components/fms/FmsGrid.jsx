// "FMS - 31 CRR" tab: the sheet itself – columns A … BO in sheet order with the sheet's header bands,
// manual columns (SCOT TYPE, Runs, LEAD ASSIGNED TO, AK, BA, BL, BN, BO) typed straight in the cell.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { api, auth } from '../../api';
import { useApi, Spinner, Empty, toast } from '../ui';
import { Dropdown, DateRange } from '../Dropdown';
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

const LISTS = { BO: ['YES', 'NO'] };
// dropdown order = the sheet's Data validation lists (R, S, T); values added later in Settings come after
const SHEET_ORDER = {
  R: ['ORD', 'NP', 'PF', 'PR', 'PD', 'PQC', 'NO', 'PQTY', 'GC', 'PI', 'ANO'],
  S: ['GOLDEN', 'CRR EXPORT', 'OTHER', 'GC', 'CADBURY', '28 BF', 'SUPER DC', '22 , 24 BF', '24 bf( NATURAL)', '22 BF (NATURAL)', '20,22 BF (NATURAL)', 'NATURAL', '20 BF', '18 /20 BF NATURAL', '18 BF NATURAL', '28 BF NATURAL'],
  T: ['S1', 'S2', 'CHANDANI', 'MUSKAN', 'KAMINI', 'OSR1', 'OSR2'],
};
const inSheetOrder = (col, list) => {
  const o = SHEET_ORDER[col];
  if (!o) return list;
  const rank = (x) => { const i = o.indexOf(x); return i < 0 ? 999 : i; };
  return [...list].sort((a, b) => rank(a) - rank(b));
};
const DATE_EDIT = ['BA', 'BL', 'BN'];

/** manual sheet column: dropdown always visible (SCOT TYPE, Runs, LEAD ASSIGNED TO, C7/D7), date / text on click */
function EditCell({ col, value, field, masters, onSave }) {
  const [editing, setEditing] = useState(false);
  const opts = LISTS[col] || (field?.master ? inSheetOrder(col, masters(field.master)) : field?.options) || null;
  if (opts) return <Dropdown size="sm" value={value || ''} options={opts} placeholder="" onChange={(v) => onSave(v)} />;
  if (!editing) {
    return <div className="min-h-[18px] cursor-text truncate rounded px-0.5 hover:bg-yellow-100" title={value ? String(value) : 'Click to type'} onClick={() => setEditing(true)}>{fmsCell(col, value)}</div>;
  }
  const done = (v) => { setEditing(false); if ((v ?? '') !== (value ?? '')) onSave(v); };
  return <input autoFocus type={DATE_EDIT.includes(col) ? 'date' : 'text'} className="w-full rounded border border-indigo-500 px-1 text-[12px]" defaultValue={value || ''}
    onBlur={(e) => done(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setEditing(false); }} />;
}

// conditional colours copied from the Google Sheet (Format → Conditional formatting of "FMS - 31 CRR")
const PAIRS = { Q: ['N', 'O'], X: ['U', 'V'], AD: ['Y', 'Z'] };
function sheetColour(col, r, dream, today) {
  if (PAIRS[col]) {
    const [pl, ac] = PAIRS[col];
    if (!r[pl]) return '';
    if (r[ac]) return r[ac] > r[pl] ? 'bg-[#f4c7c3]' : '';  // done after the planned time → red
    return 'bg-[#fce8b2]';                                     // planned, not done yet → yellow
  }
  if (col === 'AE') return r.AE === 'SALE DONE' ? 'bg-[#b6d7a8]' : r.AE === 'NOT SALE' ? 'bg-[#e06666]' : '';
  if (col === 'E') return dream.has(String(r.E || '').trim().toUpperCase()) ? 'bg-[#00ff00]' : '';  // consignee is a Dream Client
  if (col === 'C') {                                                                                // comment (AK) given → yellow
    const ak = String(r.AK ?? '').trim();
    if (!ak) return '';
    return /^\d{4}-\d{2}-\d{2}/.test(ak) && ak.slice(0, 10) <= today ? '' : 'bg-[#ffff00]';
  }
  return '';
}

export default function FmsGrid({ meta }) {
  const { proc } = useConfig();
  const p = proc('crr');
  const masters = useMasters();
  const [q, setQ] = useState('');
  const [range, setRange] = useState(['', '']);
  const [step, setStep] = useState('');
  const [order, setOrder] = useState('DESC');
  const [page, setPage] = useState(1);
  const [task, setTask] = useState(null);
  const [adding, setAdding] = useState(false);
  const [rows, setRows] = useState(null);
  const qs = `q=${encodeURIComponent(q)}&from=${range[0]}&to=${range[1]}&step=${step}&order=${order}`;
  const { data, loading, reload } = useApi(`/fms/crr?${qs}&page=${page}&size=100`, [qs, page]);
  useEffect(() => { setPage(1); }, [qs]);
  useEffect(() => { if (data) setRows(data.rows); }, [data]);
  const role = auth.user?.role;
  const dream = useMemo(() => new Set(masters('dream_client').map((x) => x.trim().toUpperCase())), [masters]);
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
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
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input className="ls-input w-64" placeholder="Search enquiry no, dealer, consignee" value={q} onChange={(e) => setQ(e.target.value)} />
        <DateRange label="Enquiry date range" from={range[0]} to={range[1]} onChange={(a, b) => setRange([a, b])} />
        <div className="w-60"><Dropdown value={step} onChange={setStep} placeholder="All steps" className="ls-box !h-[38px] !min-h-0 !rounded-sm !text-[12px]"
          options={p.steps.map((s) => ({ value: s.code, label: `Pending: ${s.name}` }))} /></div>
        <div className="w-40"><Dropdown value={order} onChange={(v) => setOrder(v || 'DESC')} clearable={false} className="ls-box !h-[38px] !min-h-0 !rounded-sm !text-[12px]"
          options={[{ value: 'DESC', label: 'Newest first' }, { value: 'ASC', label: 'Oldest first' }]} /></div>
        <div className="ml-auto flex gap-2">
          <button className="ls-btn" onClick={exportAll}><Download className="h-4 w-4" />Export</button>
          {canType && <button className="ls-btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />New Entry (ECS Form)</button>}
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
                    <span className="sticky inline-block" style={{ left: left + 6 }}>{g.name}{firstCol === 'N' || firstCol === 'T' || firstCol === 'Y' ? ' · SAME DAY' : ''}</span>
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
                    if (c.col === 'C') return <td key="C" className={`${base} ${sheetColour('C', r, dream, today) || st}`} style={sticky('C')}><Link className="link" to={`/p/crr/${r.id}`}>{v}</Link></td>;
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
                    const tone = sheetColour(c.col, r, dream, today) || (c.col === 'AE' && v ? 'font-semibold' : '');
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
