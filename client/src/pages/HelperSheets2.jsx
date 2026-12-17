// Helper sheets, part 2: H1 SCOT Sheet, H3 reports (party analysis, order & dispatch, weekly pivots, shade summary), H5 cross-sell.
import { useMemo, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, auth } from '../api';
import { useApi, Spinner, Empty, toast } from '../components/ui';
import { Toolbar, TbSearch, TbButton, TbNote, TbSegment } from '../components/fms/Toolbar';
import { sheetDate, downloadCsv, readTableFile } from '../components/fms/util';
import { Grid, fmt, pctf } from '../components/fms/Grid';

const canEdit = () => ['admin', 'sc'].includes(auth.user?.role);
const dash = (v) => (v === '' || v == null ? '-' : v);
const STATUS_TONE = { Calling: 'bg-sky-100 text-sky-800', PF: 'bg-amber-100 text-amber-800', NP: 'bg-rose-100 text-rose-800', NO: 'bg-slate-200 text-slate-700', ORD: 'bg-emerald-100 text-emerald-800', PR: 'bg-violet-100 text-violet-800', PI: 'bg-indigo-100 text-indigo-800', PD: 'bg-orange-100 text-orange-800', PQC: 'bg-teal-100 text-teal-800' };
const csvOf = (name, cols, rows) => downloadCsv(name, cols.map((c) => c.label), rows.map((r) => cols.map((c) => r[c.k])));

// ============================================================================ H1 · SCOT Sheet
function CallCell({ row, date, value, statuses, onSaved }) {
  const [open, setOpen] = useState(false);
  const can = canEdit();
  const save = async (status) => {
    setOpen(false);
    let remark;
    if (status && status !== value) remark = window.prompt(`${row.D} · ${sheetDate(date)} · ${status}\nRemark of the call (optional):`) ?? undefined;
    await api('/helpers/scot/call', { method: 'PUT', body: { consignee_key: row.k, date, status, remark } });
    onSaved(row.k, date, status, remark);
  };
  return (
    <div className="relative">
      <button disabled={!can} onClick={() => setOpen(!open)} className={`min-w-[46px] rounded px-1 text-[11px] font-semibold ${value ? STATUS_TONE[value] || 'bg-yellow-100 text-yellow-900' : 'text-slate-300 hover:bg-slate-100'}`}>{value || '·'}</button>
      {open && (
        <div className="absolute left-0 top-6 z-30 grid w-40 grid-cols-3 gap-1 rounded border border-slate-300 bg-white p-1 shadow-lg">
          {statuses.map((s) => <button key={s} onClick={() => save(s)} className={`rounded px-1 py-0.5 text-[11px] font-semibold ${STATUS_TONE[s]}`}>{s}</button>)}
          <button onClick={() => { const t = window.prompt('Short note for this day (e.g. SWITCH OFF, rate issue):', value || ''); if (t != null) save(t.trim()); }} className="col-span-2 rounded border px-1 text-[11px]">Other…</button>
          <button onClick={() => save('')} className="rounded border px-1 text-[11px] text-rose-600">Clear</button>
        </div>
      )}
    </div>
  );
}

function NoteCell({ row, onSaved }) {
  const [edit, setEdit] = useState(null);
  const save = async () => { const v = edit; setEdit(null); await api('/helpers/scot/note', { method: 'PUT', body: { consignee_key: row.k, remarks: v } }); onSaved(row.k, v); toast('Remark saved'); };
  if (edit != null) return <input autoFocus className="w-56 rounded border border-indigo-400 px-1" value={edit} onChange={(e) => setEdit(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null); }} />;
  return <span className={`block min-w-[120px] max-w-[260px] truncate ${canEdit() ? 'cursor-text' : ''}`} title={row.AB || (canEdit() ? 'Click to type' : '')} onClick={() => canEdit() && setEdit(row.AB || '')}>{row.AB}</span>;
}

export function ScotSheet() {
  const [month, setMonth] = useState('');
  const { data, loading, setData, reload } = useApi(`/helpers/scot?month=${month}`, [month]);
  const importOld = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.csv';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try { const table = (await readTableFile(f)).filter((r) => r.some((c) => c !== '' && c != null)).map((r) => r.map((c) => (c == null ? '' : c))); const o = await api('/helpers/scot/import', { method: 'POST', body: { table } }); toast(`${o.calls} calling statuses and ${o.notes} remarks loaded (${o.dates} date columns)`); reload(); } catch (e) { toast(e.message, 'error'); }
    };
    inp.click();
  };
  const [q, setQ] = useState('');
  const [show, setShow] = useState('active');
  const [dealer, setDealer] = useState('');
  const rows = useMemo(() => (data?.rows || []).filter((r) => (!q || `${r.C} ${r.D}`.toLowerCase().includes(q.toLowerCase()))
    && (!dealer || r.C === dealer) && (show === 'all' || (show === 'active' ? r.MI === 'REGULAR' : show === 'pending' ? r.M > 0 || r.O > 0 : !!data.dates.some((d) => r[d])))), [data, q, show, dealer]);
  const dealers = useMemo(() => [...new Set((data?.rows || []).map((r) => r.C).filter(Boolean))].sort(), [data]);
  if (loading && !data) return <Spinner />;
  const patch = (k, f) => setData({ ...data, rows: data.rows.map((r) => (r.k === k ? f(r) : r)) });
  const onCall = (k, date, status, remark) => patch(k, (r) => ({ ...r, [date]: status, ...(remark ? { AA: remark } : {}) }));
  const onNote = (k, v) => patch(k, (r) => ({ ...r, AB: v }));
  const fixed = [
    { k: 'E', label: 'D C CLIENT' }, { k: 'C', label: 'DEALER NAME', w: 180 }, { k: 'D', label: 'CONSIGNEE NAME', w: 220 }, { k: 'F', label: 'Direct / Dealer' },
    { k: 'G', label: 'CONTACT DETAILS (DEALER)' }, { k: 'H', label: 'CONTACT PERSON (DEALER)' }, { k: 'I', label: 'AVERAGE ORDER SIZE /MONTH (180 days)', num: 1, f: (v) => fmt(v, 0) },
    { k: 'J', label: 'BF' }, { k: 'K', label: 'GSM' }, { k: 'L', label: '3 shade' }, { k: 'M', label: 'PENDING ORDER/AS OF TODAY', num: 1, f: (v) => fmt(v, 0) },
    { k: 'N', label: 'PENDING % (PENDING QTY / AVERAGE ORDER)', num: 1, f: pctf }, { k: 'O', label: 'OPEN ORDER PENDING AS OF TODAY', num: 1, f: (v) => fmt(v, 0) },
    { k: 'P', label: 'CAPACITY MT/Month (SCOPE OF WORK)', num: 1, f: (v) => fmt(v) }, { k: 'Q', label: 'Last Date Order', f: (v) => dash(sheetDate(v)) },
    { k: 'R', label: 'Last Dispatch Date', f: (v) => dash(sheetDate(v)) }, { k: 'S', label: `Last Dispatch QTY (${data.S1})`, num: 1, f: (v) => fmt(v, 0) },
    { k: 'T', label: 'ORDER FREQUENCY / WEEK', num: 1 }, { k: 'U', label: 'Total Quantity (kg)', num: 1, f: (v) => fmt(v, 0) }, { k: 'V', label: 'LAST NBD Calling' },
    { k: 'W', label: 'ETA DATE', f: (v) => (v === '-' ? '-' : sheetDate(v)) }, { k: 'X', label: 'CREDIT LIMIT', num: 1, f: (v) => (v === '-' ? '-' : fmt(v)) }, { k: 'Y', label: 'OUTSTANDING AMOUNT' },
    { k: 'Z', label: 'QC TYPES' }, { k: 'AA', label: 'REMARKS', w: 200 }, { k: 'AB', label: 'Remarks', typed: 1, render: (r) => <NoteCell row={r} onSaved={onNote} /> },
    { k: 'AC', label: 'USUAL ORDER DATE' }, { k: 'AD', label: 'EXPORT PAYMENT RECEIVED AMOUNT', num: 1, f: (v) => fmt(v) }, { k: 'AE', label: 'EXPORT DELAY DAYS PAYMENT RECEIVED', num: 1 },
    { k: 'AF', label: 'PAYMENT TERMS' },
  ];
  const dateCols = data.dates.map((d) => ({ k: d, label: sheetDate(d), typed: 1, render: (r) => <CallCell row={r} date={d} value={r[d]} statuses={data.statuses} onSaved={onCall} /> }));
  const cols = [...fixed, ...dateCols, { k: 'MI', label: 'NBD RED CLIENT', rowTone: 1 }];
  const called = (d) => rows.filter((r) => r[d]).length;
  return (
    <>
      <Toolbar right={<>{auth.user?.role === 'admin' && <TbButton icon={Upload} onClick={importOld} title="CSV / Excel of the old SCOT Sheet tab: calling statuses of every date column + Remarks">Import from sheet</TbButton>}<TbButton icon={Download} onClick={() => csvOf(`SCOT Sheet ${data.month}`, cols, rows)}>Export</TbButton></>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search dealer / consignee" />
        <select className="tb-ctl tb-input" value={dealer} onChange={(e) => setDealer(e.target.value)}><option value="">All dealers</option>{dealers.map((d) => <option key={d}>{d}</option>)}</select>
        <input type="month" className="tb-ctl tb-input" value={data.month} onChange={(e) => setMonth(e.target.value)} title="Month of the calling columns" />
        <TbSegment value={show} onChange={setShow} options={[{ value: 'active', label: 'Regular' }, { value: 'pending', label: 'Pending' }, { value: 'called', label: 'Called' }, { value: 'all', label: 'All' }]} />
        <TbNote>{rows.length} clients · today {called(data.today)} called</TbNote>
      </Toolbar>
      <Grid cols={cols} rows={rows} height="68vh" rowClass={(r) => (r.MI === 'RED CLIENT' ? '!bg-rose-50' : '')} />
      <p className="mt-1 text-xs text-slate-500">One row per consignee of <b>consignee data</b>. Yellow = typed: the daily calling status (Calling, PF, NP, NO, ORD, PR, PI, PD, PQC or a short note) and Remarks. REMARKS shows the latest call remark. Everything else is worked out from ORDER SHEET SO, all booking data (BF / GSM / shade, last order), Dispatch Data, H4 open orders, FMS-3 OTD, CLIENT DETAILS, CREDIT LIMIT, QC and EXPORT tabs. Windows (180 days, 6 months, 90 days) are in Settings → Rules.</p>
    </>
  );
}

// ============================================================================ H3 reports
function KpiStrip({ k }) {
  const items = [['TOTAL ORDERS', fmt(k.orders, 0)], ['TOTAL QTY (KG)', fmt(k.qty, 0)], ['TOTAL QTY (TON)', fmt(k.ton, 1)], ['AVG KG / ORDER', fmt(k.avg, 0)], ['CONSIGNEES', fmt(k.consignees, 0)],
    ['GRADES (BF-GSM-COLOR)', fmt(k.grades, 0)], ['FIRST ORDER', sheetDate(k.first)], ['LAST ORDER', sheetDate(k.last)], ['DAYS SINCE LAST ORDER', k.since]];
  return (
    <div className="mb-3 grid grid-cols-3 gap-2 md:grid-cols-9">
      {items.map(([l, v]) => <div key={l} className="rounded border border-[#3949ab]/30 bg-white p-2 text-center"><div className="text-[10px] font-bold text-slate-500">{l}</div><div className="text-lg font-bold text-[#1a237e]">{v}</div></div>)}
    </div>
  );
}

export function PartyAnalysis() {
  const [dealer, setDealer] = useState('ALL'); const [cons, setCons] = useState('ALL');
  const { data, loading } = useApi(`/helpers/h3/party?dealer=${encodeURIComponent(dealer)}&consignee=${encodeURIComponent(cons)}`, [dealer, cons]);
  if (loading && !data) return <Spinner />;
  if (!data.dealers.length) return <Empty text="No booking data yet – paste it in the 'all booking data' tab" />;
  return (
    <>
      <div className="mb-2 rounded bg-[#1a237e] px-3 py-1.5 text-sm font-bold text-white">PARTY ANALYSIS – Dealer / Consignee booking analysis (live from 'all booking data')</div>
      <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
        <label className="font-bold">SELECT DEALER ▶ <select className="tb-ctl tb-input ml-1 !w-72" value={dealer} onChange={(e) => { setDealer(e.target.value); setCons('ALL'); }}>{data.dealerList.map((d) => <option key={d}>{d}</option>)}</select></label>
        <label className="font-bold">SELECT CONSIGNEE ▶ <select className="tb-ctl tb-input ml-1 !w-72" value={cons} onChange={(e) => setCons(e.target.value)}>{data.consList.map((d) => <option key={d}>{d}</option>)}</select></label>
        <span className="text-xs text-slate-500">Consignee list follows the selected dealer. Choose ALL to see everything. Consignee &amp; Dealer tables are sorted by No. of Orders (most repeated first).</span>
      </div>
      <KpiStrip k={data.kpi} />
      <div className="grid gap-3 xl:grid-cols-2">
        <div><div className="mb-1 text-xs font-bold">BF &amp; GSM BOUGHT (selection)</div>
          <Grid height="40vh" cols={[{ k: 'bf', label: 'BF' }, { k: 'gsm', label: 'GSM' }, { k: 'orders', label: 'ORDERS', num: 1 }, { k: 'qty', label: 'QTY (KG)', num: 1, f: (v) => fmt(v, 0) }, { k: 'share', label: 'SHARE %', num: 1, f: (v) => `${(v * 100).toFixed(1)}%` }]} rows={data.bfgsm} /></div>
        <div><div className="mb-1 text-xs font-bold">MONTH-WISE (selection)</div>
          <Grid height="40vh" cols={[{ k: 'label', label: 'MONTH' }, { k: 'orders', label: 'ORDERS', num: 1 }, { k: 'qty', label: 'QTY (KG)', num: 1, f: (v) => fmt(v, 0) }]} rows={data.month} /></div>
        <div><div className="mb-1 text-xs font-bold">CONSIGNEE-WISE – most repeated parties (for selected dealer)</div>
          <Grid height="45vh" cols={[{ k: 'consignee', label: 'CONSIGNEE', w: 200 }, { k: 'dealer', label: 'DEALER' }, { k: 'orders', label: 'ORDERS', num: 1 }, { k: 'qty', label: 'QTY (KG)', num: 1, f: (v) => fmt(v, 0) }, { k: 'top', label: 'TOP BF-GSM (QTY)' }, { k: 'last', label: 'LAST ORDER', f: sheetDate }, { k: 'since', label: 'DAYS SINCE', num: 1 }]} rows={data.cons} /></div>
        <div><div className="mb-1 text-xs font-bold">DEALER-WISE – all dealers, most repeated first</div>
          <Grid height="45vh" cols={[{ k: 'dealer', label: 'DEALER', w: 200 }, { k: 'handler', label: 'HANDLER' }, { k: 'type', label: 'TYPE' }, { k: 'orders', label: 'ORDERS', num: 1 }, { k: 'qty', label: 'QTY (KG)', num: 1, f: (v) => fmt(v, 0) }, { k: 'cons', label: 'CONSIGNEES', num: 1 }, { k: 'last', label: 'LAST ORDER', f: sheetDate }, { k: 'since', label: 'DAYS SINCE', num: 1 }]} rows={data.dealers} /></div>
      </div>
      <p className="mt-1 text-xs text-slate-500">ORDERS in the BF &amp; GSM, consignee and dealer tables count booking lines (as the sheet did); TOTAL ORDERS and MONTH-WISE count distinct order numbers.</p>
    </>
  );
}

export function OrderDispatch() {
  const { data, loading } = useApi('/helpers/h3/order-dispatch', []);
  const [q, setQ] = useState('');
  if (loading && !data) return <Spinner />;
  const rows = data.rows.filter((r) => !q || `${r.A} ${r.C} ${r.D}`.toLowerCase().includes(q.toLowerCase()));
  const cols = [{ k: 'A', label: 'Week' }, { k: 'B', label: 'Date Range' }, { k: 'C', label: 'Party Name', w: 200 }, { k: 'D', label: 'Consignee', w: 200 }, { k: 'E', label: 'Order Qty', num: 1, f: (v) => fmt(v) }, { k: 'F', label: 'DISPTACH QTY', num: 1, f: (v) => fmt(v) }, { k: 'H', label: 'UNIQUE ID' }];
  return (<><Toolbar right={<TbButton icon={Download} onClick={() => csvOf('ORDER AND DISPATCH REPORT', cols, rows)}>Export</TbButton>}><TbSearch value={q} onChange={setQ} /><TbNote>{rows.length} rows · only {data.shade}, {sheetDate(data.from)} to before {sheetDate(data.to)} (Settings → Rules)</TbNote></Toolbar>
    {!rows.length ? <Empty /> : <Grid cols={cols} rows={rows} total={{ A: 'Total', E: fmt(rows.reduce((s, r) => s + r.E, 0)), F: fmt(rows.reduce((s, r) => s + (+r.F || 0), 0)) }} />}
    <p className="mt-1 text-xs text-slate-500">DISPTACH QTY = dispatched to the same party + consignee in that week (Dispatch Data has no shade column).</p></>);
}

export function WeeklyPivot({ which }) {
  const [fy, setFy] = useState('');
  const { data, loading } = useApi(`/helpers/h3/weekly?fy=${fy}`, [fy]);
  if (loading && !data) return <Spinner />;
  const fys = Array.from({ length: 4 }, (_, i) => data.fy + 1 - i).filter((y) => y <= new Date().getFullYear());
  const head = <Toolbar><select className="tb-ctl tb-input" value={data.fy} onChange={(e) => setFy(e.target.value)}>{fys.map((y) => <option key={y} value={y}>FY {y}-{String(y + 1).slice(2)}</option>)}</select><TbNote>Σ order qty from all booking data</TbNote></Toolbar>;
  if (which === 'top') return (<>{head}<Grid cols={[{ k: 'A', label: 'Consignee Name', w: 320 }, { k: 'B', label: 'TOTAL', num: 1, f: (v) => fmt(v, 0) }]} rows={data.topRows} /></>);
  const rows = which === 'bf' ? data.bfRows : data.consRows;
  const cols = [{ k: 'A', label: which === 'bf' ? 'BF' : 'Consignee', w: which === 'bf' ? 60 : 240 }, ...data.weeks.map((w) => ({ k: w, label: w, num: 1, f: (v) => fmt(v, 0) })), { k: 'total', label: 'Grand Total', num: 1, f: (v) => fmt(v, 0) }];
  const tot = { A: 'Grand Total' }; for (const c of cols.slice(1)) tot[c.k] = fmt(rows.reduce((s, r) => s + (r[c.k] || 0), 0), 0);
  return (<>{head}{!rows.length ? <Empty /> : <Grid cols={cols} rows={rows} total={tot} />}</>);
}

export function ShadeSummary() {
  const [shade, setShade] = useState('GOLDEN YELLOW');
  const { data, loading } = useApi(`/helpers/h3/shade?shade=${encodeURIComponent(shade)}`, [shade]);
  if (loading && !data) return <Spinner />;
  const cols = [{ k: 'A', label: 'UID', w: 260 }, { k: 'B', label: 'DEALER NAME' }, { k: 'C', label: 'CONSIGNEE NAME' }, { k: 'D', label: 'FIRST ORDER DATE', f: sheetDate }, { k: 'E', label: 'LAST ORDER DATE', f: sheetDate },
    { k: 'F', label: 'TOTAL QTY (KG)', num: 1, f: (v) => fmt(v, 0) }, { k: 'G', label: 'AVG DAYS', num: 1 }, { k: 'H', label: 'LAST ORDER DATE TO TODAY', num: 1 }, { k: 'I', label: 'LAST ORDER FROM' }];
  return (<><Toolbar right={<TbButton icon={Download} onClick={() => csvOf(`${shade} SUMMARY`, cols, data.rows)}>Export</TbButton>}><span className="text-xs font-bold">&gt;&gt; DROPDOWN</span>
    <select className="tb-ctl tb-input" value={shade} onChange={(e) => setShade(e.target.value)}>{['GOLDEN YELLOW', 'CADBURY BROWN', 'NATURAL'].map((s) => <option key={s}>{s}</option>)}</select><TbNote>{data.rows.length} parties · AVG DAYS = days between first and last order ÷ (order days − 1)</TbNote></Toolbar>
    {!data.rows.length ? <Empty /> : <Grid cols={cols} rows={data.rows} />}</>);
}

// ============================================================================ H5 cross-sell
export function CrossSell({ which }) {
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [dealer, setDealer] = useState('');
  const { data, loading } = useApi(`/helpers/crosssell?from=${from}&to=${to}&dealer=${encodeURIComponent(dealer)}`, [from, to, dealer]);
  if (loading && !data) return <Spinner />;
  const head = (
    <Toolbar>
      <label className="text-xs font-bold">START DATE <input type="date" className="tb-ctl tb-input" value={data.from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label className="text-xs font-bold">STOP DATE <input type="date" className="tb-ctl tb-input" value={data.to} onChange={(e) => setTo(e.target.value)} /></label>
      {which === 'cons' && <select className="tb-ctl tb-input !w-72" value={dealer} onChange={(e) => setDealer(e.target.value)}><option value="">Select dealer…</option>{data.dealerList.map((d) => <option key={d}>{d}</option>)}</select>}
      <TbNote>Billing = Σ SO qty (MT) in the window</TbNote>
    </Toolbar>
  );
  const p1 = (v) => (v == null || v === '' ? '' : Number(v).toFixed(1));
  if (which === 'dealer') {
    const cols = [{ k: 'B', label: 'Customer Name (DEALER)', w: 260 }, { k: 'C', label: 'Total Bussiness available With This Client (QTY (MT))/MONTH', num: 1, f: (v) => fmt(v) }, { k: 'D', label: 'Billing We Do With This Client (QTY (MT))', num: 1, f: (v) => fmt(v, 1) },
      { k: 'E', label: '% Of Billing We Do Our Wallet share', num: 1, f: p1 }, { k: 'F', label: '% Of Billing we loose', num: 1, f: p1 }, { k: 'G', label: 'Qty Of Billing We Loose', num: 1, f: (v) => fmt(v, 1) }];
    return (<>{head}{!data.dealers.length ? <Empty text="Add dealers in the DEALER POTENTIAL tab" /> : <Grid cols={cols} rows={data.dealers} />}
      <p className="mt-1 text-xs text-slate-500">Wallet share. Potential is typed in DEALER POTENTIAL. (The sheet sorted the dealer list but read billing from the unsorted list, so billing sat on the wrong dealer; here it is matched by dealer.)</p></>);
  }
  const cols = [{ k: 'B', label: 'CONSIGNEE', w: 260 }, { k: 'D', label: 'Billing We Do With This Client (QTY (MT))', num: 1, f: (v) => fmt(v, 1) }, { k: 'H', label: 'No of Products He Buys From us', num: 1 },
    { k: 'I', label: 'No Of Products we Can Sell To Him', num: 1 }, { k: 'J', label: '% Products He does Not Buy', num: 1, f: p1 }];
  return (<>{head}{!dealer ? <Empty text="Select a dealer" /> : !data.consignees.length ? <Empty /> : <Grid cols={cols} rows={data.consignees} />}
    <p className="mt-1 text-xs text-slate-500">Products he buys = distinct BF-GSM-colour combos booked in the window (all booking data); products we can sell = PRODUCT LIST SKU ({data.products}).</p></>);
}
