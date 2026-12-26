// Helper sheets that fed FMS-31, now inside the portal.
//   H4 · SC (OPEN ORDER) HELPER SHEET -4: paste INWARD / SO MADE / CANCEL QTY → OPEN ORDER - SHEET, monthly / weekly / pending reports
//        → FMS-31 OPEN ORDER fills itself (no more copy-paste).
//   H5 · SC (ORDER SO) HELPER SHEET -5: unique consignee, monthly sales over every SO (FMS-31 ORDER SHEET SO + the older SOs).
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { api, auth } from '../api';
import { useApi, Spinner, Empty, toast } from '../components/ui';
import SalesTab from '../components/fms/SalesTab';
import { Toolbar, TbSearch, TbButton, TbNote, TbSegment } from '../components/fms/Toolbar';
import { sheetDate, downloadCsv } from '../components/fms/util';
import { Grid, fmt, pctf } from '../components/fms/Grid';
import { ScotSheet, PartyAnalysis, OrderDispatch, WeeklyPivot, ShadeSummary, CrossSell } from './HelperSheets2';

const FILES = {
  h1: { short: 'H1 · CRR-SCOT', title: 'SC (CRR-SCOT) HELPER SHEET -1', tabs: [['scot', 'SCOT Sheet'], ['consignee', 'consignee data'], ['dc', 'New DC Sheet'], ['superdc', 'New Super DC Sheet'],
    ['capacity', '4) Consignee Wise / Qty Wise'], ['otd', 'FMS -3 OTD'], ['credit', 'CREDIT LIMIT SHEET'], ['payment', 'PAYMENT SHEET'], ['qc', 'QC SHEET'], ['exporttrack', 'EXPORT -TRACKING SHEET'], ['redclient', 'RED CLIENT']] },
  h3: { short: 'H3 · CLIENT NATURE', title: 'SC (CLIENT NATURE SHEET) HELPER SHEET -3', tabs: [['party', 'PARTY ANALYSIS'], ['booking', 'all booking data'], ['packing', 'packing data'],
    ['odr', 'ORDER AND DISPATCH REPORT'], ['wkorder', 'WEEKLY ORDER QTY SUMMARY SHEET'], ['topcons', 'Top Consignee'], ['bfweek', 'BF-WEEKLY REPORT'], ['shade', 'GOLDEN/CADBURY - SUMMARY']] },
  h4: { short: 'H4 · OPEN ORDER', title: 'SC (OPEN ORDER) HELPER SHEET -4', tabs: [['oosheet', 'OPEN ORDER - SHEET'], ['inward', 'INWARD QTY'], ['somade', 'SO MADE QTY'], ['cancelqty', 'CANCEL QTY'],
    ['oomonth', 'MONTHLY OPEN ORDER - ACTUAL SHEET'], ['ooweek', 'WEEKLY OPEN ORDER - ACTUAL SHEET'], ['oopending', 'Open Pending Order Qty']] },
  h5: { short: 'H5 · ORDER SO', title: 'SC (ORDER SO) HELPER SHEET -5', tabs: [['unique', 'UNIQUE CONSIGNEE'], ['monthly', 'MONTHLY SALES'], ['xdealer', 'QTY WISE(DEALERDIRECT)CROSSSELL'], ['xcons', 'AVG RUPEE SHEET (DEALER/DIRECT)'],
    ['potential', 'DEALER POTENTIAL'], ['product', 'PRODUCT LIST SKU'], ['sohist', 'ORDER SHEET SO (old)']] },
  disp: { short: 'DISPATCH', title: 'DISPATCH', tabs: [['dispatch', 'Dispatch Data'], ['cutreel', 'CUT-REEL PARTY']] },
};
/** a typed cell of OPEN ORDER - SHEET (RECO / DIRECT CANCEL / DISPATCH): click to type, blank = back to the formula */
function TypedCell({ row, field, value, auto, can, onSaved }) {
  const [edit, setEdit] = useState(null);
  const save = async () => {
    const body = { uid: row.S, reco: row.auto_I ? null : row.I, direct_cancel: row.auto_J ? null : row.J, dispatch: row.auto_K ? null : row.K, [field]: edit === '' ? null : Number(edit) };
    setEdit(null);
    await api('/helpers/open-order/manual', { method: 'PUT', body }); toast('Saved – OPEN ORDER and Step-4 recalculated'); onSaved();
  };
  if (edit != null) return <input autoFocus className="w-24 rounded border border-indigo-400 px-1 text-right" value={edit} onChange={(e) => setEdit(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEdit(null); }} />;
  return (
    <span className={`block min-w-[60px] ${can ? 'cursor-text' : ''} ${auto ? '' : 'font-semibold text-[#7a4b00]'}`} title={can ? 'Click to type · empty = formula' : ''}
      onClick={() => can && setEdit(auto ? '' : String(value ?? ''))}>{value ? fmt(value) : auto ? '' : '0'}</span>
  );
}

function OpenOrderSheet() {
  const { data, loading, reload } = useApi('/helpers/open-order', []);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const role = auth.user?.role; const can = role === 'admin' || role === 'sc';
  const rows = useMemo(() => (data?.rows || []).filter((r) => (!q || `${r.B} ${r.C} ${r.D} ${r.E}`.toLowerCase().includes(q.toLowerCase()))
    && (show === 'all' || (show === 'pending' ? r.N > 0 : r.auto_I && r.auto_J))), [data, q, show]);
  const close = async (r) => {
    const I = r.G - r.H; const J = r.F - I;
    if (!window.confirm(`Close order ${r.B} (${r.E})?\nRECO QTY = SO received − cancel = ${fmt(I)}\nDIRECT CANCEL QTY = inward − reco = ${fmt(J)}`)) return;
    await api('/helpers/open-order/manual', { method: 'PUT', body: { uid: r.S, reco: I, direct_cancel: J, dispatch: r.auto_K ? null : r.K } });
    toast(`Order ${r.B} closed`); reload();
  };
  const cell = (field, key, autoKey) => (r) => <TypedCell row={r} field={field} value={r[key]} auto={r[autoKey]} can={can} onSaved={reload} />;
  const cols = [
    { k: 'A', label: 'ORDER DATE', f: sheetDate }, { k: 'B', label: 'ORDER NO.' }, { k: 'C', label: 'PARTY ORDER NO.' }, { k: 'D', label: 'PARTY NAME' }, { k: 'E', label: 'CONSIGNEE NAME' },
    { k: 'F', label: 'INWARD QTY', num: 1, f: fmt }, { k: 'G', label: 'SO SIZE RECEIVED QTY', num: 1, f: fmt }, { k: 'H', label: 'CANCEL QTY', num: 1, f: fmt },
    { k: 'I', label: 'RECO QTY', num: 1, typed: 1, render: cell('reco', 'I', 'auto_I') }, { k: 'J', label: 'DIRECT CANCEL QTY', num: 1, typed: 1, render: cell('direct_cancel', 'J', 'auto_J') },
    { k: 'K', label: 'DISPATCH QTY', num: 1, render: cell('dispatch', 'K', 'auto_K') }, { k: 'L', label: 'PENDING OPEN ORDER', num: 1, f: fmt }, { k: 'M', label: 'PENDING OPEN ORDER %', num: 1, f: pctf },
    { k: 'N', label: 'PENDING ORDER QTY', num: 1, f: fmt }, { k: 'O', label: 'AMT (30/-)', num: 1, f: fmt }, { k: 'P', label: 'Week Range' }, { k: 'Q', label: 'Week' }, { k: 'R', label: 'Month' },
    { k: 'S', label: 'UID' }, { k: 'T', label: 'MONTH NO.' },
    ...(can ? [{ k: 'x', label: '', render: (r) => (r.auto_I && r.auto_J ? <button className="rounded border border-slate-300 px-1.5 text-[11px] text-slate-600 hover:bg-white" onClick={() => close(r)}>Close order</button> : null) }] : []),
  ];
  const sum = (k) => fmt(rows.reduce((s, r) => s + (r[k] || 0), 0));
  const exp = () => downloadCsv('OPEN ORDER - SHEET', cols.filter((c) => c.k !== 'x').map((c) => c.label), rows.map((r) => cols.filter((c) => c.k !== 'x').map((c) => r[c.k])));
  return (
    <>
      <Toolbar right={<TbButton icon={Download} onClick={exp}>Export</TbButton>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search order / party / consignee" />
        <TbSegment value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'pending', label: 'Pending' }, { value: 'open', label: 'Not closed' }]} />
        <TbNote>{rows.length} orders · worked out from INWARD / SO MADE / CANCEL QTY · orders from {sheetDate(data?.from)} fill FMS-31 → OPEN ORDER</TbNote>
      </Toolbar>
      {loading && !data ? <Spinner /> : !rows.length ? <Empty /> : (
        <Grid cols={cols} rows={rows} total={{ A: 'Total', F: sum('F'), G: sum('G'), H: sum('H'), I: sum('I'), J: sum('J'), K: sum('K'), L: sum('L'), N: sum('N'), O: sum('O') }} />
      )}
      <p className="mt-1 text-xs text-slate-500">Yellow columns are typed when an order is closed (bold brown = typed). <b>Close order</b> types RECO = SO received − cancel and DIRECT CANCEL = inward − reco. Click a RECO / DIRECT CANCEL / DISPATCH cell to type another number; leave it empty to go back to the formula.</p>
    </>
  );
}

function OpenReports({ which }) {
  const { data, loading } = useApi('/helpers/open-order/reports', []);
  if (loading && !data) return <Spinner />;
  if (which === 'oopending') {
    const rows = data.pending;
    return (<><Toolbar><TbNote>{rows.length} consignees · total pending {fmt(data.totalPending)}</TbNote></Toolbar>
      <Grid cols={[{ k: 'A', label: 'CONSIGNEE NAME', w: 320 }, { k: 'B', label: 'PENDING QTY', num: 1, f: (v) => fmt(v) }]} rows={rows} total={{ A: 'Total', B: fmt(data.totalPending) }} /></>);
  }
  const rows = which === 'oomonth' ? data.monthly : data.weekly;
  const cols = [{ k: 'A', label: which === 'oomonth' ? 'Month No.' : 'Week No.' }, { k: 'B', label: which === 'oomonth' ? 'Month.' : 'Week Range' },
    { k: 'C', label: 'INWARD QTY', num: 1, f: fmt }, { k: 'D', label: 'DISPATCH QTY', num: 1, f: fmt }, { k: 'E', label: 'DIRECT CANCEL QTY', num: 1, f: fmt },
    { k: 'F', label: 'PENDING ORDER QTY', num: 1, f: fmt }, { k: 'G', label: 'PENDING OPEN ORDER %', num: 1, f: pctf }, { k: 'H', label: 'AMT (30/-)', num: 1, f: fmt }, { k: 'I', label: 'RECO QTY', num: 1, f: fmt }];
  const sum = (k) => fmt(rows.reduce((s, r) => s + (r[k] || 0), 0));
  return (<><Toolbar><TbNote>Pending is "as on now": shown on the latest {which === 'oomonth' ? 'month' : 'week'} with inward</TbNote></Toolbar>
    <Grid cols={cols} rows={[...rows].reverse()} total={{ B: 'Total', C: sum('C'), D: sum('D'), E: sum('E'), F: sum('F'), H: sum('H'), I: sum('I') }} /></>);
}

function SoReports({ which }) {
  const { data, loading } = useApi('/helpers/so/reports', []);
  const [q, setQ] = useState('');
  if (loading && !data) return <Spinner />;
  const note = `${fmt(data.total, 0)} SOs from ${sheetDate(data.from)} to ${sheetDate(data.to)} (FMS-31 ORDER SHEET SO + older SOs)`;
  if (which === 'monthly') {
    return (<><Toolbar><TbNote>{note}</TbNote></Toolbar>
      <Grid cols={[{ k: 'A', label: 'Month', w: 90 }, { k: 'B', label: 'Sales', num: 1, f: (v) => fmt(v) }]} rows={[...data.monthly].reverse()} total={{ A: 'Total', B: fmt(data.monthly.reduce((s, r) => s + r.B, 0)) }} /></>);
  }
  const rows = data.unique.filter((r) => !q || `${r.A} ${r.B}`.toLowerCase().includes(q.toLowerCase()));
  return (<><Toolbar right={<TbButton icon={Download} onClick={() => downloadCsv('UNIQUE CONSIGNEE', ['Unique Consignee', 'Dealer name'], rows.map((r) => [r.A, r.B]))}>Export</TbButton>}>
    <TbSearch value={q} onChange={setQ} placeholder="Search consignee / dealer" /><TbNote>{rows.length} consignees · {note}</TbNote></Toolbar>
    <Grid cols={[{ k: 'A', label: 'Unique Consignee', w: 320 }, { k: 'B', label: 'Dealer name', w: 320 }]} rows={rows} /></>);
}

/** embedded = shown as the HELPER SHEETS tab of FMS-31: own tab kept in ?sub=, FMS-31 keeps ?tab=helpers */
export default function Helpers({ embedded }) {
  const [sp, setSp0] = useSearchParams();
  const P = embedded ? 'sub' : 'tab';
  const setSp = ({ file: f, tab: t }) => setSp0({ ...(embedded ? { tab: 'helpers' } : {}), file: f, ...(t ? { [P]: t } : {}) });
  const file = FILES[sp.get('file')] ? sp.get('file') : 'h1';
  const tabs = FILES[file].tabs;
  const tab = tabs.some((t) => t[0] === sp.get(P)) ? sp.get(P) : tabs[0][0];
  const subBar = (
    <div className={`${embedded ? 'mb-2 flex-wrap rounded border border-slate-300' : 'sticky bottom-0 z-20 mt-3 overflow-x-auto border-t-2 border-[#3949ab]'} flex gap-1 bg-slate-100 px-1 pt-1`}>
      {tabs.map(([k, label]) => (
        <button key={k} onClick={() => setSp({ file, tab: k })}
          className={`whitespace-nowrap rounded-t px-3 py-1.5 text-xs font-bold ${tab === k ? 'bg-[#3949ab] text-white shadow' : 'border border-b-0 border-slate-400 bg-[#c5c7ee] text-slate-800 hover:bg-[#b7baea]'}`}>{label}</button>
      ))}
    </div>
  );
  const { data: meta } = useApi('/fms/meta', []);
  return (
    <div className="flex min-h-full flex-col">
      <div className={embedded ? 'mb-2 flex flex-wrap items-center gap-2' : 'fms-head'}>
        <h1 className={embedded ? 'text-[15px] font-bold text-slate-800' : 'fms-title'}>{FILES[file].title}</h1>
        <span className="fms-tabname">{tabs.find((t) => t[0] === tab)?.[1]}</span>
        <div className="ml-auto flex gap-1">
          {Object.entries(FILES).map(([k, f]) => (
            <button key={k} onClick={() => setSp({ file: k })} className={`rounded px-3 py-1.5 text-xs font-bold ${file === k ? 'bg-[#3949ab] text-white' : 'border border-slate-400 bg-white text-slate-700 hover:bg-slate-50'}`}>
              {f.short}</button>
          ))}
        </div>
      </div>
      {embedded && subBar}
      <div className="flex-1">
        {!meta ? <Spinner />
          : tab === 'oosheet' ? <OpenOrderSheet />
            : ['oomonth', 'ooweek', 'oopending'].includes(tab) ? <OpenReports which={tab} />
              : ['unique', 'monthly'].includes(tab) ? <SoReports which={tab} />
              : tab === 'scot' ? <ScotSheet />
              : tab === 'party' ? <PartyAnalysis />
              : tab === 'odr' ? <OrderDispatch />
              : tab === 'wkorder' ? <WeeklyPivot which="cons" /> : tab === 'topcons' ? <WeeklyPivot which="top" /> : tab === 'bfweek' ? <WeeklyPivot which="bf" />
              : tab === 'shade' ? <ShadeSummary />
              : tab === 'xdealer' ? <CrossSell which="dealer" /> : tab === 'xcons' ? <CrossSell which="cons" />
                : <SalesTab key={tab} kind={tab} tab={meta.sales[tab]} />}
      </div>
      {!embedded && subBar}
    </div>
  );
}
