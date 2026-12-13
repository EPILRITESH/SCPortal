// Step-4 SELL DATA: upload ERP exports (Excel / CSV) – replaces pasting into ORDER SHEET SO / OPEN ORDER / CUT-REEL / CANCEL S0.
import { useMemo, useState } from 'react';
import { Upload, RefreshCw, Trash2 } from 'lucide-react';
import { useApi, PageHeader, Card, Button, Tabs, Spinner, Empty, ErrorBox, Field, Select, Stat, toast } from '../components/ui';
import { api, auth, fmtDate, inr } from '../api';

// columns we need per data type, with header names used in the old sheet tabs
const COLS = {
  so: [['doc_date', 'Date', ['F', 'DATE', 'SO DATE', 'ORDER DATE']], ['doc_no', 'SO number', ['SO NO.', 'SO NO', 'SO NUMBER']], ['dealer', 'Dealer', ['DEALER NAME', 'PARTY NAME', 'DEALER']],
    ['consignee', 'Consignee', ['CONSIGNEE NAME', 'CONSIGNEE']], ['qty', 'Quantity (kg)', ['QUANTITY', 'QTY']], ['amount', 'Amount (₹)', ['AMOUNT', 'AMT']]],
  open: [['doc_date', 'Order date', ['ORDER DATE', 'DATE']], ['doc_no', 'Order no', ['PARTY OEDER NO.', 'PARTY ORDER NO.', 'ORDER NO.']], ['dealer', 'Party', ['PARTY NAME', 'DEALER NAME']],
    ['consignee', 'Consignee', ['CONSIGNEE NAME', 'CONSIGNEE']], ['inward_qty', 'Inward qty', ['INWARD QTY']], ['dispatch_qty', 'Dispatch qty', ['DISPATCH QTY']],
    ['qty', 'Pending qty', ['PENDING ORDER QTY']], ['amount', 'Amount (₹)', ['AMT (30/-)', 'AMOUNT', 'AMT']]],
  cutreel: [['doc_date', 'Date', ['DATE']], ['doc_no', 'Bill no', ['BILL NO']], ['dealer', 'Dealer', ['DEALER NAME']], ['consignee', 'Consignee', ['CONSIGNEE NAME']],
    ['qty', 'Qty', ['QTY']], ['amount', 'Amount (₹)', ['AMOUNT']]],
  cancel: [['doc_date', 'Date', ['DATE']], ['doc_no', 'SO number', ['SC- SO NUMBER', 'SC - SO NO.', 'SO NUMBER', 'SO NO']], ['qty', 'Cancel qty', ['CANCEL QTY']],
    ['amount', 'Amount (₹)', ['AMOUNT (30/-)', 'AMOUNT']], ['item', 'Reason', ['EXTRA MATERIAL DISPATCH AGAINST S.O QTY', 'REASON']]],
};
const norm = (s) => String(s ?? '').trim().toUpperCase().replace(/\s+/g, ' ');

function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
const cellOut = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

function Uploader({ kinds, onDone }) {
  const [kind, setKind] = useState('so');
  const [sheet, setSheet] = useState(null); // { name, header, body }
  const [map, setMap] = useState({});
  const [mode, setMode] = useState('append');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const autoMap = (header, k) => Object.fromEntries(COLS[k].map(([key, , names]) => [key, header.findIndex((h) => names.includes(norm(h)))]).map(([key, i]) => [key, i >= 0 ? String(i) : '']));
  const pick = async (file) => {
    setError(null); setResult(null);
    try {
      let rows;
      if (/\.csv$/i.test(file.name)) rows = parseCsv(await file.text());
      else { const { default: readXlsx } = await import('read-excel-file'); rows = (await readXlsx(file)).map((r) => r.map(cellOut)); }
      // header = first row that has a date-like / name-like header
      const hi = Math.max(0, rows.findIndex((r) => r.some((c) => ['CONSIGNEE NAME', 'SO NO.', 'SO NO', 'DATE', 'ORDER DATE', 'SC- SO NUMBER'].includes(norm(c)))));
      const header = rows[hi].map((h) => String(h ?? ''));
      setSheet({ name: file.name, header, body: rows.slice(hi + 1) });
      setMap(autoMap(header, kind));
    } catch (e) { setError(`Could not read the file: ${e.message}`); }
  };
  const changeKind = (k) => { setKind(k); setMode(k === 'open' ? 'replace' : 'append'); if (sheet) setMap(autoMap(sheet.header, k)); };
  const rows = useMemo(() => (sheet ? sheet.body.map((r) => Object.fromEntries(COLS[kind].map(([key]) => [key, map[key] !== '' && map[key] != null ? r[Number(map[key])] ?? null : null]))) : []), [sheet, map, kind]);

  const send = async () => {
    setBusy(true); setError(null);
    try {
      const x = await api('/sales/upload', { method: 'POST', body: { kind, rows, mode, file: sheet.name } });
      setResult(x); toast(`${x.added} rows added`); onDone();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Card title="Upload sales data (Excel / CSV)">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Data type"><Select value={kind} onChange={(e) => changeKind(e.target.value)} options={kinds.map((k) => ({ value: k.kind, label: k.label }))} /></Field>
        <Field label="File" hint="ERP export or the old sheet tab downloaded as .xlsx / .csv">
          <input type="file" accept=".xlsx,.csv" className="input" onChange={(e) => e.target.files[0] && pick(e.target.files[0])} />
        </Field>
        <Field label="How to load" hint={mode === 'replace' ? 'All old rows of this type are removed first (use for open-order snapshot)' : 'Rows already loaded are skipped'}>
          <Select value={mode} onChange={(e) => setMode(e.target.value)} options={[{ value: 'append', label: 'Add new rows' }, { value: 'replace', label: 'Replace all rows of this type' }]} />
        </Field>
      </div>
      {sheet && (
        <>
          <div className="mt-4 text-xs font-semibold uppercase text-slate-500">Match the columns ({sheet.body.length} rows in {sheet.name})</div>
          <div className="mt-2 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {COLS[kind].map(([key, label]) => (
              <Field key={key} label={label}>
                <Select value={map[key] ?? ''} placeholder="— not in file —" onChange={(e) => setMap((m) => ({ ...m, [key]: e.target.value }))}
                  options={sheet.header.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}` }))} />
              </Field>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto rounded border border-slate-200">
            <table className="w-full text-xs">
              <thead><tr>{COLS[kind].map(([k, l]) => <th key={k} className="th !py-2">{l}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{COLS[kind].map(([k]) => <td key={k} className="td !py-1.5">{String(r[k] ?? '')}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Button icon={Upload} loading={busy} onClick={send}>Upload {rows.length} rows</Button>
            <span className="text-xs text-slate-500">Step-4 (SALE DONE / NOT SALE) of every enquiry is recalculated after the upload.</span>
          </div>
        </>
      )}
      {result && (
        <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Received {result.received} · added {result.added} · already there {result.skipped} · not loaded {result.error_count} · enquiries recalculated {result.recomputed}
          {result.errors?.slice(0, 5).map((e) => <div key={e.row} className="text-rose-700">Row {e.row}: {e.error}</div>)}
        </div>
      )}
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Card>
  );
}

function SettingsCard({ onSaved }) {
  const { data, reload } = useApi('/sales/settings');
  const [f, setF] = useState(null);
  if (!data) return null;
  const v = f || { windowDays: data.windowDays, windowStart: data.windowStart, ...data.targets };
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const save = async () => {
    try {
      await api('/sales/settings', { method: 'PUT', body: { windowDays: v.windowDays, windowStart: v.windowStart,
        targets: { enquiries: +v.enquiries, meetings: +v.meetings, negotiations: +v.negotiations, sales: +v.sales, turnover: +v.turnover } } });
      toast('Saved – Step-4 recalculated'); setF(null); reload(); onSaved();
    } catch (e) { toast(e.message, 'error'); }
  };
  return (
    <Card title="Sale matching rule & monthly targets (admin)">
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Sale window (days)" hint="Sheet: 7 days from the enquiry date"><input className="input" type="number" value={v.windowDays} onChange={set('windowDays')} /></Field>
        <Field label="Window starts"><Select value={v.windowStart} onChange={set('windowStart')} options={[{ value: 'enquiry', label: 'Enquiry date (sheet rule)' }, { value: 'week', label: 'Monday of enquiry week' }]} /></Field>
        <Field label="Target enquiries / month"><input className="input" type="number" value={v.enquiries} onChange={set('enquiries')} /></Field>
        <Field label="Target meetings / month"><input className="input" type="number" value={v.meetings} onChange={set('meetings')} /></Field>
        <Field label="Target negotiations / month"><input className="input" type="number" value={v.negotiations} onChange={set('negotiations')} /></Field>
        <Field label="Target sales / month"><input className="input" type="number" value={v.sales} onChange={set('sales')} /></Field>
        <Field label="Turnover target / year (₹)"><input className="input" type="number" value={v.turnover} onChange={set('turnover')} /></Field>
        <div className="flex items-end"><Button onClick={save} disabled={!f}>Save</Button></div>
      </div>
    </Card>
  );
}

export default function SalesData() {
  const role = auth.user?.role;
  const canUpload = role === 'admin' || role === 'mis';
  const { data: sum, reload } = useApi('/sales/summary');
  const [kind, setKind] = useState('so');
  const [q, setQ] = useState('');
  const { data: rows, loading, reload: reloadRows } = useApi(`/sales/rows?kind=${kind}&q=${encodeURIComponent(q)}`, [kind, q]);
  const refresh = () => { reload(); reloadRows(); };
  const recompute = async () => { const x = await api('/sales/recompute', { method: 'POST' }); toast(`${x.updated} enquiries recalculated`); reload(); };
  const clear = async () => {
    if (!window.confirm(`Delete ALL ${sum.kinds.find((k) => k.kind === kind)?.label} rows?`)) return;
    const x = await api(`/sales/rows?kind=${kind}`, { method: 'DELETE' }); toast(`${x.deleted} rows deleted`); refresh();
  };
  if (!sum) return <Spinner />;
  const rem = Object.fromEntries(sum.remark.map((r) => [r.remark, r]));

  return (
    <>
      <PageHeader title="Sales Data (Step-4)" subtitle={`An enquiry is SALE DONE when an SO, open order or cut-reel sale for the same consignee falls within ${sum.settings.windowDays} days of the enquiry date`}
        actions={canUpload && <Button variant="secondary" icon={RefreshCw} onClick={recompute}>Recalculate Step-4</Button>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Enquiries – SALE DONE" value={rem['SALE DONE']?.n ?? 0} sub={inr(Math.round(rem['SALE DONE']?.amount || 0))} tone="green" />
        <Stat label="Enquiries – NOT SALE" value={rem['NOT SALE']?.n ?? 0} tone="red" />
        {sum.kinds.slice(0, 2).map((k) => <Stat key={k.kind} label={k.label} value={k.n} sub={k.n ? `${fmtDate(k.first, false)} – ${fmtDate(k.last, false)}` : 'nothing uploaded'} tone="sky" />)}
      </div>
      {canUpload && <div className="mb-4"><Uploader kinds={sum.kinds} onDone={refresh} /></div>}
      {role === 'admin' && <div className="mb-4"><SettingsCard onSaved={refresh} /></div>}
      <Card title="Uploaded rows" bodyClass="" actions={<>
        <Tabs value={kind} onChange={setKind} tabs={sum.kinds.map((k) => ({ value: k.kind, label: k.label.split(' (')[0], count: k.n }))} />
        <input className="input !w-56" placeholder="Search SO no, dealer, consignee" value={q} onChange={(e) => setQ(e.target.value)} />
        {role === 'admin' && <Button size="sm" variant="secondary" icon={Trash2} onClick={clear}>Delete all</Button>}
      </>}>
        {loading && !rows ? <Spinner /> : !rows?.length ? <Empty /> : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0"><tr>{['Date', 'Doc no', 'Dealer', 'Consignee', 'Qty', 'Amount', ...(kind === 'open' ? ['Inward', 'Dispatch'] : []), 'Upload'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td className="td whitespace-nowrap">{fmtDate(r.doc_date, false)}</td><td className="td">{r.doc_no}</td><td className="td">{r.dealer}</td><td className="td">{r.consignee}</td>
                  <td className="td text-right tabular-nums">{r.qty?.toLocaleString('en-IN')}</td><td className="td text-right tabular-nums">{inr(r.amount)}</td>
                  {kind === 'open' && <><td className="td text-right">{r.inward_qty?.toLocaleString('en-IN')}</td><td className="td text-right">{r.dispatch_qty?.toLocaleString('en-IN')}</td></>}
                  <td className="td text-xs text-slate-400">{r.batch}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
