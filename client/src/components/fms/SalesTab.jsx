// ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0 tab: all sheet columns, add one row with a form,
// or many rows from Excel / CSV / PDF / copy-paste. Formula columns (MONTH, WEEK NO., UID NO. …) fill themselves.
import { Toolbar, TbSearch, TbMonth, TbButton, TbNote } from './Toolbar.jsx';
import { useEffect, useMemo, useState } from 'react';
import { Plus, Upload, Download, Pencil, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, auth } from '../../api';
import { useApi, Button, Spinner, Empty, Modal, Field, Select, ErrorBox, toast } from '../ui';
import { useMasters } from '../fields';
import { salesCell, downloadCsv, readTableFile, parsePasted, normHead } from './util';

function RowForm({ kind, tab, row, onClose, onSaved }) {
  const masters = useMasters();
  const inputs = tab.cols.filter((c) => c.in);
  const [f, setF] = useState(() => Object.fromEntries(inputs.map((c) => [c.col, row?.[c.col] ?? c.def ?? ''])));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      if (row) await api(`/fms/sales/${kind}/${row.id}`, { method: 'PUT', body: f });
      else await api(`/fms/sales/${kind}`, { method: 'POST', body: f });
      toast(row ? 'Row saved' : 'Row added – Step-4 recalculated'); onSaved(); onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open wide onClose={onClose} title={`${tab.title} – ${row ? 'edit row' : 'new row'}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        {inputs.map((c) => (
          <Field key={c.col} label={`${c.col} · ${c.label}${c.req ? ' *' : ''}`}>
            {c.options ? <Select value={f[c.col] ?? ''} placeholder="" onChange={(e) => setF({ ...f, [c.col]: e.target.value })} options={c.options} />
              : c.master ? <Select allowCustom placeholder="" value={f[c.col] ?? ''} onChange={(e) => setF({ ...f, [c.col]: e.target.value })} options={masters(c.master)} />
               : <input className="input" type={c.type === 'date' ? 'date' : c.type === 'number' ? 'number' : 'text'} value={f[c.col] ?? ''} onChange={(e) => setF({ ...f, [c.col]: e.target.value })} />}
          </Field>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">Calculated by themselves: {tab.cols.filter((c) => !c.in).map((c) => `${c.col} ${c.label}`).join(' · ')}</p>
      <div className="mt-2"><ErrorBox error={error} /></div>
    </Modal>
  );
}

// header in the file ↔ sheet column label: exact name, a known other name, or one contains the other
const SAME = [['DATE', 'FDATE', 'SODATE', 'ORDERDATE', 'BILLDATE', 'INVOICEDATE'], ['SONO', 'SONUMBER', 'ORDERNO', 'SODOCNO', 'VOUCHERNO'],
  ['QTY', 'QUANTITY'], ['AMOUNT', 'AMT', 'VALUE', 'NETAMOUNT', 'AMT30'], ['DEALERNAME', 'PARTYNAME', 'DEALER', 'PARTY'],
  ['CONSIGNEENAME', 'CONSIGNEE', 'SHIPTO', 'SHIPTOPARTY'], ['BILLNO', 'INVOICENO', 'BILLNUMBER'], ['PARTYPO', 'PONO', 'PARTYORDERNO', 'PARTYOEDERNO']];
function score(h, label) {
  const a = normHead(h); const b = normHead(label);
  if (!a) return 0;
  if (a === b) return 3;
  if (SAME.some((g) => g.includes(a) && g.includes(b))) return 2;
  return a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)) ? 1 : 0;
}

/** erp (CRR data upload, T1): { from, to, fillDown, pivot } → check first (new / duplicate), then load through /crr/upload */
export function BulkUpload({ kind, tab, onClose, onDone, erp }) {
  const inputs = tab.cols.filter((c) => c.in);
  const [sheet, setSheet] = useState(null);
  const [map, setMap] = useState({});
  const [mode, setMode] = useState('append');
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const load = (rows, name) => {
    if (!rows.length) { setError('No rows found'); return; }
    // header row = the row with most known column names
    let hi = 0; let best = -1;
    rows.slice(0, 15).forEach((r, i) => {
      const n = r.filter((h) => inputs.some((c) => score(h, c.label) >= 2)).length;
      if (n > best) { best = n; hi = i; }
    });
    const header = rows[hi].map((h, i) => String(h ?? '') || `Column ${i + 1}`);
    setSheet({ name, header, body: rows.slice(hi + 1) });
    // same name as the sheet column, else same position as the sheet (A, B, C …)
    const used = new Set();
    setMap(Object.fromEntries(inputs.map((c) => {
      let byName = -1; let top = 0;
      header.forEach((h, i) => { const sc = score(h, c.label); if (sc > top && !used.has(i)) { top = sc; byName = i; } });
      if (byName >= 0) used.add(byName);
      const pos = c.col.charCodeAt(0) - 65;
      return [c.col, byName >= 0 ? String(byName) : best <= 0 && pos < header.length ? String(pos) : ''];
    })));
    setError(null); setResult(null);
  };
  const pick = async (file) => { try { load(await readTableFile(file), file.name); } catch (e) { setError(`Could not read ${file.name}: ${e.message}`); } };
  const rows = useMemo(() => (sheet ? sheet.body.map((r) => Object.fromEntries(inputs.map((c) => [c.col, map[c.col] !== '' && map[c.col] != null ? r[+map[c.col]] ?? null : null]))) : []), [sheet, map, inputs]);
  const [check, setCheck] = useState(null);
  useEffect(() => { setCheck(null); }, [sheet, map, erp?.from, erp?.to, erp?.fillDown, erp?.pivot]);
  const sendErp = async (dryRun) => {
    setBusy(true); setError(null);
    try {
      const o = await api('/crr/upload', { method: 'POST', body: { kind, rows, ...erp, file: sheet.name, dryRun } });
      if (dryRun) setCheck(o); else { setCheck(o); setResult(null); toast(`${o.added} rows added to ${tab.title}`); onDone(o); }
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const send = async () => {
    if (erp) return sendErp(false);
    setBusy(true); setError(null);
    try {
      // big tabs go in parts of 1,500 rows (the first part replaces the tab when asked)
      const x = { received: 0, added: 0, skipped: 0, errors: [], error_count: 0 };
      for (let i = 0; i < rows.length; i += 1500) {
        const o = await api(`/fms/sales/${kind}/bulk`, { method: 'POST', body: { rows: rows.slice(i, i + 1500), mode: i ? 'append' : mode, file: sheet.name } });
        x.received += o.received; x.added += o.added; x.skipped += o.skipped; x.error_count += o.error_count;
        x.errors.push(...(o.errors || []).map((e) => ({ ...e, row: e.row + i, error: e.error.replace(/^Row \d+/, `Row ${e.row + i}`) })));
        setResult({ ...x, progress: `${Math.min(i + 1500, rows.length)} / ${rows.length}` });
      }
      setResult(x); toast(`${x.added} rows added to ${tab.title}`); onDone();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open wide onClose={onClose} title={`${tab.title} – bulk upload`}
      footer={<><Button variant="secondary" onClick={onClose}>Close</Button>
        {sheet && erp && <Button variant="secondary" loading={busy && !check} onClick={() => sendErp(true)}>Check {rows.length} lines</Button>}
        {sheet && (!erp || (check?.dryRun && check.rows > 0)) && <Button icon={Upload} loading={busy} onClick={send}>{erp ? `Upload ${check.rows} new rows` : `Upload ${rows.length} rows`}</Button>}</>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Excel / CSV / PDF file" hint="ERP export or the sheet tab downloaded"><input type="file" accept=".xlsx,.xls,.csv,.txt,.pdf" className="input" onChange={(e) => e.target.files[0] && pick(e.target.files[0])} /></Field>
        {!erp && <Field label="How to load" hint={mode === 'replace' ? `Every old row of ${tab.title} is removed first` : 'Rows already there are skipped'}>
          <Select value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: 'append', label: 'Add new rows' }, { value: 'replace', label: 'Replace the whole tab' }]} />
        </Field>}
      </div>
      <Field className="mt-3" label="…or paste rows copied from Excel / Google Sheet (with the header row)">
        <textarea className="input font-mono text-xs" rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} onBlur={() => paste.trim() && load(parsePasted(paste), 'Pasted rows')} />
      </Field>
      {sheet && (
        <>
          <div className="mt-4 text-xs font-semibold uppercase text-slate-500">Match the columns ({sheet.body.length} rows from {sheet.name})</div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {inputs.map((c) => (
              <Field key={c.col} label={`${c.col} · ${c.label}${c.req ? ' *' : ''}`}>
                <Select value={map[c.col] ?? ''} placeholder="— not in file —" onChange={(e) => setMap({ ...map, [c.col]: e.target.value })} options={sheet.header.map((h, i) => ({ value: String(i), label: h }))} />
              </Field>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto rounded border border-slate-200">
            <table className="text-xs"><thead><tr>{inputs.map((c) => <th key={c.col} className="th !py-1.5">{c.col} {c.label}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{inputs.map((c) => <td key={c.col} className="td !py-1 whitespace-nowrap">{String(r[c.col] ?? '')}</td>)}</tr>)}</tbody></table>
          </div>
        </>
      )}
      {check && <div className={`mt-3 rounded px-3 py-2 text-sm ${check.dryRun ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-800'}`}>
        <b>{check.dryRun ? 'Check result' : 'Uploaded'}:</b> {check.lines} lines in file · {check.filled} blank cells filled from the line above · <b>{check.rows} new</b> · {check.duplicate} duplicate order no. (already in the portal) · {check.out_of_range} outside {erp?.from} – {erp?.to}
        {!check.dryRun && <> · added {check.added} · not loaded {check.error_count}</>}
        {check.errors?.slice(0, 5).map((e) => <div key={e.row} className="text-rose-700">{e.error}</div>)}</div>}
      {result && <div className="mt-3 rounded bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Received {result.received} · added {result.added} · already there {result.skipped} · not loaded {result.error_count}{result.progress ? ` · sending ${result.progress}…` : ""}
        {result.errors?.slice(0, 5).map((e) => <div key={e.row} className="text-rose-700">{e.error}</div>)}</div>}
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Modal>
  );
}

export default function SalesTab({ kind, tab }) {
  const [q, setQ] = useState('');
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [bulk, setBulk] = useState(false);
  const qs = `q=${encodeURIComponent(q)}&month=${month}`;
  const { data, loading, reload } = useApi(`/fms/sales/${kind}?${qs}&page=${page}&size=500`, [kind, qs, page]);
  useEffect(() => { setPage(1); }, [kind, qs]);
  const role = auth.user?.role;
  const can = (role === 'admin' || role === 'sc') && !tab.readonly;
  const del = async (r) => {
    if (!window.confirm('Delete this row?')) return;
    await api(`/fms/sales/${kind}/${r.id}`, { method: 'DELETE' }); toast('Row deleted'); reload();
  };
  const exp = async () => {
    const all = await api(`/fms/sales/${kind}?${qs}&size=5000`);
    downloadCsv(tab.title, tab.cols.map((c) => c.label), all.rows.map((r) => tab.cols.map((c) => r[c.col])));
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / 500)) : 1;
  return (
    <>
      <Toolbar right={<>
        <TbButton icon={Download} onClick={exp}>Export</TbButton>
        {can && <TbButton icon={Upload} onClick={() => setBulk(true)} title="Excel / CSV / PDF">Bulk upload</TbButton>}
        {can && <TbButton icon={Plus} primary onClick={() => setForm({})}>Add row</TbButton>}
      </>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search any column" />
        {tab.date && <TbMonth value={month} onChange={setMonth} />}
        <TbNote>{data?.total ?? '…'} rows</TbNote>
      </Toolbar>
      {loading && !data ? <Spinner /> : !data?.rows.length ? <Empty /> : (
        <div className="max-h-[70vh] overflow-auto border border-slate-300 bg-white">
          <table className="border-separate border-spacing-0 text-[12px]">
            <thead className="sticky top-0 z-10">
              <tr className="text-[10px] text-slate-500">{tab.cols.map((c) => <th key={c.col} className="border-b border-r border-slate-300 bg-slate-100 py-0.5">{c.col}</th>)}<th className="border-b border-slate-300 bg-slate-100" /></tr>
              <tr>{tab.cols.map((c) => <th key={c.col} className={`whitespace-nowrap border-b border-r border-slate-400 px-2 py-1 text-[11px] font-bold ${c.in ? 'bg-[#fff2cc]' : 'bg-[#d9ead3]'}`}>{c.label}</th>)}<th className="border-b border-slate-400 bg-white" /></tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className="odd:bg-[#eef4fc] hover:!bg-[#c9def7]">
                  {tab.cols.map((c) => <td key={c.col} className={`whitespace-nowrap border-b border-r border-slate-200 px-2 py-1 ${c.type === 'number' ? 'text-right tabular-nums' : ''}`}>{salesCell(c, r[c.col])}</td>)}
                  <td className="whitespace-nowrap border-b border-slate-200 px-1">
                    {can && <button className="p-1 text-slate-400 hover:text-slate-700" title="Edit" onClick={() => setForm(r)}><Pencil className="h-3.5 w-3.5" /></button>}
                    {can && role === 'admin' && <button className="p-1 text-slate-400 hover:text-rose-600" title="Delete" onClick={() => del(r)}><Trash2 className="h-3.5 w-3.5" /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-3 text-sm text-slate-600">
          <span>Page {page} / {pages}</span>
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      )}
      {tab.note && <p className="mt-1 text-xs font-semibold text-[#3949ab]">{tab.note}</p>}
      <p className="mt-1 text-xs text-slate-400">Yellow = typed / uploaded · Green = formula, filled by itself.{!tab.helper || tab.helper === 'h4' ? ' Every change recalculates SELL DATA (Step-4) in the FMS tab.' : ''} Bulk upload takes the sheet tab downloaded as CSV / Excel (dates like 01/04/2026 are fine).</p>
      {form && <RowForm kind={kind} tab={tab} row={form.id ? form : null} onClose={() => setForm(null)} onSaved={reload} />}
      {bulk && <BulkUpload kind={kind} tab={tab} onClose={() => setBulk(false)} onDone={reload} />}
    </>
  );
}
