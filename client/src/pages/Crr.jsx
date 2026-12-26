// CRR WebApp (blueprint "CRR webapp – process, flowchart aur templates"):
//   Today (T7 summary cards + pending follow-ups) · Call list (T3) → Call entry (T4) · Call log · Party master (T2) · Data upload (T1)
// Enquiry (T5) = the CRR ECS form, Pipeline (T6) = FMS-31 steps in Looker / FMS sheet.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PhoneCall, Users, Upload, ClipboardList, AlertTriangle, CheckCircle2, IndianRupee, Phone, Plus, Pencil, RefreshCw } from 'lucide-react';
import { api, auth } from '../api';
import { useApi, Button, Spinner, Empty, Modal, Field, Select, ErrorBox, Stat, toast } from '../components/ui';
import { Dropdown, DateRange } from '../components/Dropdown';
import { Toolbar, TbSearch, TbButton, TbNote, TbSegment } from '../components/fms/Toolbar';
import { Grid, fmt } from '../components/fms/Grid';
import { BulkUpload } from '../components/fms/SalesTab';
import { sheetDate } from '../components/fms/util';
import { useConfig } from '../config';
import RecordForm from '../components/RecordForm';

const TABS = [['today', 'Today'], ['calls', 'Call list'], ['log', 'Call log'], ['parties', 'Party master'], ['upload', 'Data upload']];
const istToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const canEdit = () => ['admin', 'sc'].includes(auth.user?.role);
const SHADE_TO_ECS = { Natural: 'NATURAL', 'Golden Yellow': 'GOLDEN', 'Cadbury Brown': 'CADBURY' };

/** embedded = shown as the CRR CALLING tab of FMS-31: own tab kept in ?sub=, FMS-31 keeps ?tab=crrcall */
export default function Crr({ embedded }) {
  const [sp, setSp0] = useSearchParams();
  const P = embedded ? 'sub' : 'tab';
  const setSp = ({ tab: t }) => setSp0(embedded ? { tab: 'crrcall', sub: t } : { tab: t });
  const tab = TABS.some(([k]) => k === sp.get(P)) ? sp.get(P) : 'today';
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {!embedded && <span className="mr-2 rounded border-2 border-[#1e4d2b] bg-[#34a853] px-4 py-1.5 text-[15px] font-bold text-black">CRR CALLING</span>}
        {TABS.map(([k, l]) => (
          <button key={k} onClick={() => setSp({ tab: k })}
            className={`rounded border px-3 py-1.5 text-[12px] font-bold uppercase ${tab === k ? 'border-[#3949ab] bg-[#3949ab] text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{l}</button>
        ))}
      </div>
      {tab === 'today' ? <Today /> : tab === 'calls' ? <CallList /> : tab === 'log' ? <CallLog /> : tab === 'parties' ? <PartyMaster /> : <DataUpload />}
    </>
  );
}

// ---------------------------------------------------------------------------- T7 · Today / summary
function Today() {
  const t = istToday();
  const [range, setRange] = useState({ from: `${t.slice(0, 7)}-01`, to: t });
  const [person, setPerson] = useState('');
  const { data, loading } = useApi(`/crr/summary?from=${range.from}&to=${range.to}&person=${encodeURIComponent(person)}`, [range.from, range.to, person]);
  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const c = data.cards;
  return (
    <div className="space-y-4">
      <Toolbar>
        <DateRange from={range.from} to={range.to} onChange={(f, to) => setRange({ from: f, to })} />
        <select className="tb-ctl tb-input" value={person} onChange={(e) => setPerson(e.target.value)}><option value="">All persons (ERF)</option>{data.people.map((d) => <option key={d}>{d}</option>)}</select>
        <TbNote>Enquiry date {sheetDate(data.from)} – {sheetDate(data.to)}</TbNote>
      </Toolbar>
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total enquiries" value={fmt(c.enquiries, 0)} sub="CRR numbers in the range" icon={ClipboardList} />
        <Stat label="Pending follow-ups today" value={fmt(c.pending_followups, 0)} sub="planned today or earlier, not done" icon={AlertTriangle} tone="amber" />
        <Stat label="Delayed steps" value={fmt(c.delayed, 0)} sub="done late + overdue" icon={AlertTriangle} tone="red" />
        <Stat label="Sale done %" value={`${c.sale_pct}%`} sub={`${c.sale_done} of ${c.enquiries} enquiries`} icon={CheckCircle2} tone="green" />
        <Stat label="Sales qty / amount" value={`₹ ${fmt(c.sales_amount / 1e5, 2)} L`} sub={`${fmt(c.sales_qty / 1000, 1)} MT (Step-4)`} icon={IndianRupee} tone="green" />
        <Stat label="Calls done" value={fmt(c.calls, 0)} sub="call entries in the range" icon={PhoneCall} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Box title={`Pending follow-ups (planned today or earlier) · ${data.pending.length}`}>
          <Grid height="40vh" rows={data.pending} cols={[
            { k: 'code', label: 'CRR NO.', render: (r) => <Link className="link" to={`/p/crr/${r.id}`}>{r.code}</Link> },
            { k: 'step', label: 'STEP' }, { k: 'planned', label: 'PLANNED', f: (v) => sheetDate(v) },
            { k: 'dealer', label: 'DEALER' }, { k: 'consignee', label: 'CONSIGNEE' }, { k: 'erf', label: 'ERF' }]}
            rowClass={(r) => (r.late ? 'text-rose-700' : '')} />
        </Box>
        <Box title={`Call follow-ups due (next follow-up date today or earlier) · ${data.call_followups.length}`}>
          <Grid height="40vh" rows={data.call_followups} cols={[{ k: 'next_date', label: 'NEXT DATE', f: (v) => sheetDate(v) }, { k: 'dealer', label: 'DEALER' }, { k: 'consignee', label: 'CONSIGNEE' }, { k: 'caller_name', label: 'LAST CALLER' }]} />
        </Box>
        <Box title="Delayed steps (step wise)">
          <Grid height="none" rows={data.delayed} cols={[{ k: 'code', label: 'STEP' }, { k: 'name', label: 'NAME' }, { k: 'late_done', label: 'DONE LATE (range)', num: true }, { k: 'overdue', label: 'OVERDUE NOW', num: true }]} />
        </Box>
        <Box title="Calls done (caller wise)">
          {data.calls.length ? <Grid height="none" rows={data.calls.map((x) => ({ ...x, k: x.caller_name }))} cols={[{ k: 'caller_name', label: 'CALLER' }, { k: 'n', label: 'CALLS', num: true }, { k: 'connected', label: 'CONNECTED', num: true }, { k: 'enquiries', label: 'ENQUIRIES', num: true }]} /> : <Empty text="No calls in this range" />}
        </Box>
        <Box title="Sales (Step-4 SALE DONE) by person">
          <Grid height="none" rows={data.by_person.map((x) => ({ ...x, k: x.name }))} cols={[{ k: 'name', label: 'ERF' }, { k: 'n', label: 'SALES', num: true }, { k: 'qty', label: 'QTY (MT)', num: true, f: (v) => fmt(v / 1000, 1) }, { k: 'amount', label: 'AMOUNT', num: true, f: (v) => fmt(v, 0) }]} />
        </Box>
        <Box title="Sales by dealer (top 10)">
          <Grid height="none" rows={data.by_dealer.map((x) => ({ ...x, k: x.name }))} cols={[{ k: 'name', label: 'DEALER' }, { k: 'n', label: 'SALES', num: true }, { k: 'qty', label: 'QTY (MT)', num: true, f: (v) => fmt(v / 1000, 1) }, { k: 'amount', label: 'AMOUNT', num: true, f: (v) => fmt(v, 0) }]} />
        </Box>
      </div>
    </div>
  );
}
const Box = ({ title, children }) => <div><div className="mb-1 text-[12px] font-bold uppercase text-slate-600">{title}</div>{children}</div>;

// ---------------------------------------------------------------------------- T3 · today's call list
function CallList() {
  const [mode, setMode] = useState('today');
  const [q, setQ] = useState('');
  const [dealer, setDealer] = useState('');
  const [entry, setEntry] = useState(null);
  const { data, loading, reload } = useApi(`/crr/call-list?mode=${mode}`, [mode]);
  const rows = useMemo(() => (data?.rows || []).filter((r) => (!dealer || r.dealer === dealer) && (!q || `${r.dealer} ${r.consignee} ${r.contact} ${r.phone}`.toLowerCase().includes(q.toLowerCase()))), [data, q, dealer]);
  const dealers = useMemo(() => [...new Set((data?.rows || []).map((r) => r.dealer).filter(Boolean))].sort(), [data]);
  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const cols = [
    { k: 'act', label: '', render: (r) => canEdit() && <button onClick={() => setEntry(r)} title="Call entry" className="rounded bg-[#3949ab] px-2 py-0.5 text-[11px] font-bold text-white"><Phone className="mr-1 inline h-3 w-3" />Call</button> },
    { k: 'why', label: 'WHY TODAY', render: (r) => r.called_today ? <span className="font-semibold text-emerald-700">Called today</span> : <span className={r.why === 'Follow-up due' ? 'font-semibold text-amber-700' : 'text-slate-500'}>{r.why}</span> },
    { k: 'dealer', label: 'DEALER' }, { k: 'consignee', label: 'CONSIGNEE', render: (r) => <button className="link text-left" onClick={() => canEdit() && setEntry(r)}>{r.consignee}</button> },
    { k: 'contact', label: 'CONTACT', f: (v, r) => [v, r.phone].filter(Boolean).join(' · ') }, { k: 'call_time', label: 'CALL TIME' },
    { k: 'avg', label: 'AVG ORDER / MONTH (KG)', num: true, f: (v) => fmt(v, 0) },
    { k: 'pending', label: 'PENDING ORDER QTY', num: true, f: (v) => fmt(v, 0) },
    { k: 'pct', label: 'PENDING %', num: true, render: (r) => r.pct == null ? '' : <span className={r.red ? 'font-bold text-rose-700' : ''}>{r.pct}%</span> },
    { k: 'open', label: 'OPEN ORDER PENDING', num: true, f: (v) => fmt(v, 0) },
    { k: 'last_order', label: 'LAST ORDER', f: (v) => sheetDate(v) },
    { k: 'last_dispatch', label: 'LAST DISPATCH', f: (v, r) => v ? `${sheetDate(v)}${r.last_dispatch_qty != null ? ` · ${fmt(r.last_dispatch_qty, 0)}` : ''}` : '' },
    { k: 'freq', label: 'ORDERS / WEEK', num: true }, { k: 'outstanding', label: 'OUTSTANDING' }, { k: 'credit', label: 'CREDIT LIMIT' },
    { k: 'qc', label: 'QC COMPLAINT', render: (r) => r.qc ? <span className="text-rose-700">{r.qc}</span> : '' },
    { k: 'remark', label: 'LAST REMARK', render: (r) => <span title={r.remark} className="block max-w-[260px] truncate">{r.remark}</span> },
    { k: 'next', label: 'NEXT FOLLOW-UP', f: (v) => sheetDate(v) },
    { k: 'last_call', label: 'LAST CALL', f: (v) => v ? `${sheetDate(v.date)} ${v.status}${v.scot ? ` (${v.scot})` : ''} · ${v.by || ''}` : '' },
  ];
  return (
    <>
      <Toolbar right={<TbButton icon={RefreshCw} onClick={reload}>Refresh</TbButton>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search dealer / consignee / phone" />
        <select className="tb-ctl tb-input" value={dealer} onChange={(e) => setDealer(e.target.value)}><option value="">All dealers</option>{dealers.map((d) => <option key={d}>{d}</option>)}</select>
        <TbSegment value={mode} onChange={setMode} options={[{ value: 'today', label: `Today (${data.counts.today})` }, { value: 'called', label: `Called today (${data.counts.called})` }, { value: 'all', label: `All parties (${data.counts.all})` }]} />
        <TbNote>{rows.length} shown</TbNote>
      </Toolbar>
      <Grid rows={rows} cols={cols} rowKey={(r, i) => `${r.k}#${i}`} rowClass={(r) => (r.red ? 'bg-rose-50' : '')} />
      <p className="mt-2 text-xs text-slate-500">
        Today = next follow-up date today or earlier, or a regular party not called for {data.rules.gap}+ days (Settings → Rules). Follow-ups first, then the oldest last order on top.
        Pending order qty = orders − dispatch from {sheetDate(data.rules.from)}; pending % = pending ÷ average order per month (last 6 months), red above {data.rules.red}%.
      </p>
      {entry && <CallEntry party={entry} options={data.options} onClose={() => setEntry(null)} onSaved={reload} />}
    </>
  );
}

// ---------------------------------------------------------------------------- T4 · call entry
function CallEntry({ party, call, options, onClose, onSaved }) {
  const { proc } = useConfig();
  const { data: list } = useApi(party ? null : '/crr/parties');
  const [p, setP] = useState(party || (call ? { k: call.consignee_key, dealer: call.dealer, consignee: call.consignee } : null));
  const [f, setF] = useState(call ? { ...call, enquiry: !!call.enquiry_id } : { status: 'Connected', feedback: '', scot_code: '', shade: '', qc_complaint: '', next_date: '', updation: '', enquiry: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [ecs, setEcs] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { ...f, consignee_key: p?.k };
      const c = call ? await api(`/crr/calls/${call.id}`, { method: 'PUT', body }) : await api('/crr/calls', { method: 'POST', body });
      toast(call ? 'Call updated' : 'Call saved');
      onSaved?.();
      if (f.enquiry && !c.enquiry_id) setEcs(c); else onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (ecs) {
    return <RecordForm proc={proc('crr')} defaults={{ dealer: p.dealer, consignee: p.consignee, source: 'SCOT', category: p.type ? String(p.type).toUpperCase() : undefined, location: p.location, contact_person: p.contact || p.person, contact_no: p.phone ? String(p.phone) : undefined, shade: SHADE_TO_ECS[f.shade], crm_activity: f.feedback }}
      onClose={onClose} onSaved={async (id) => { await api(`/crr/calls/${ecs.id}`, { method: 'PUT', body: { enquiry_id: id } }); onSaved?.(); }} />;
  }
  const opt = (a) => a.map((x) => ({ value: x, label: x }));
  return (
    <Modal open wide onClose={onClose} title={call ? `Call of ${sheetDate(call.call_date)} – edit` : 'Call entry'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>{f.enquiry && !call?.enquiry_id ? 'Save and open enquiry form' : 'Save'}</Button></>}>
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <Field label="Date"><input className="input bg-slate-50" readOnly value={sheetDate(call?.call_date || istToday())} /></Field>
        <Field label="Caller"><input className="input bg-slate-50" readOnly value={call?.caller_name || auth.user?.name || ''} /></Field>
        <Field label="Party *">
          {party || call ? <input className="input bg-slate-50" readOnly value={`${p.consignee} (${p.dealer})`} />
            : <Dropdown value={p?.k || ''} placeholder="Select consignee" onChange={(k) => setP((list || []).find((x) => x.k === k) || null)} options={(list || []).map((x) => ({ value: x.k, label: x.consignee, hint: x.dealer }))} />}
        </Field>
      </div>
      {party && <div className="mb-3 rounded bg-slate-50 px-3 py-2 text-xs text-slate-600">
        {[party.contact, party.phone].filter(Boolean).join(' · ')}{party.call_time ? ` · call ${party.call_time}` : ''} · avg {fmt(party.avg, 0)} kg/month · pending {fmt(party.pending, 0)}{party.pct != null ? ` (${party.pct}%)` : ''} · last order {sheetDate(party.last_order)}{party.remark ? ` · last remark: ${party.remark}` : ''}
      </div>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Call status *"><Select value={f.status} onChange={(e) => set('status', e.target.value)} options={opt(options.status)} /></Field>
        <Field label="SCOT code"><Select value={f.scot_code || ''} placeholder="—" onChange={(e) => set('scot_code', e.target.value)} options={opt(options.scot)} /></Field>
        <Field label="Shade asked"><Select value={f.shade || ''} placeholder="—" onChange={(e) => set('shade', e.target.value)} options={opt(options.shade)} /></Field>
        <Field label="Feedback * (what the customer said)" className="sm:col-span-3"><textarea className="input" rows={2} value={f.feedback || ''} onChange={(e) => set('feedback', e.target.value)} /></Field>
        <Field label="QC complaint"><Select value={f.qc_complaint || ''} placeholder="—" onChange={(e) => set('qc_complaint', e.target.value)} options={opt(options.qc)} /></Field>
        <Field label="Enquiry hai?">
          <label className="flex h-9 items-center gap-2 text-sm"><input type="checkbox" checked={!!f.enquiry} disabled={!!call?.enquiry_id} onChange={(e) => set('enquiry', e.target.checked)} />
            {call?.enquiry_code ? `Yes – ${call.enquiry_code}` : 'Yes, open the CRR ECS form'}</label>
        </Field>
        <Field label={`Next follow-up date${f.enquiry ? '' : ' *'}`}><input type="date" className="input" value={f.next_date || ''} onChange={(e) => set('next_date', e.target.value)} /></Field>
        <Field label="Updation (later update)" className="sm:col-span-3"><input className="input" value={f.updation || ''} onChange={(e) => set('updation', e.target.value)} /></Field>
      </div>
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------- call log (old CRR weekly sheet)
function CallLog() {
  const t = istToday();
  const [range, setRange] = useState({ from: new Date(Date.now() + 330 * 60000 - 6 * 864e5).toISOString().slice(0, 10), to: t });
  const [caller, setCaller] = useState('');
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const { data, loading, reload } = useApi(`/crr/calls?from=${range.from}&to=${range.to}`, [range.from, range.to]);
  const rows = (data?.rows || []).filter((r) => !caller || r.caller_name === caller);
  const callers = [...new Set((data?.rows || []).map((r) => r.caller_name).filter(Boolean))].sort();
  return (
    <>
      <Toolbar right={canEdit() && <TbButton icon={Plus} primary onClick={() => setAdding(true)}>New call</TbButton>}>
        <DateRange from={range.from} to={range.to} onChange={(f, to) => setRange({ from: f, to })} />
        <select className="tb-ctl tb-input" value={caller} onChange={(e) => setCaller(e.target.value)}><option value="">All callers</option>{callers.map((d) => <option key={d}>{d}</option>)}</select>
        <TbNote>{rows.length} calls</TbNote>
      </Toolbar>
      {loading && !data ? <Spinner /> : !rows.length ? <Empty text="No calls in this range" /> : (
        <Grid rows={rows} cols={[
          { k: 'e', label: '', render: (r) => canEdit() && <button onClick={() => setEdit(r)} title="Edit / updation"><Pencil className="h-3.5 w-3.5 text-slate-500" /></button> },
          { k: 'call_date', label: 'DATE', f: (v) => sheetDate(v) }, { k: 'caller_name', label: 'CALLER' }, { k: 'dealer', label: 'DEALER' }, { k: 'consignee', label: 'CONSIGNEE' },
          { k: 'status', label: 'STATUS' }, { k: 'feedback', label: 'FEEDBACK', render: (r) => <span title={r.feedback} className="block max-w-[280px] truncate">{r.feedback}</span> },
          { k: 'scot_code', label: 'SCOT' }, { k: 'shade', label: 'SHADE' }, { k: 'qc_complaint', label: 'QC COMPLAINT' }, { k: 'next_date', label: 'NEXT FOLLOW-UP', f: (v) => sheetDate(v) },
          { k: 'updation', label: 'UPDATION' }, { k: 'enquiry_code', label: 'ENQUIRY', render: (r) => r.enquiry_id ? <Link className="link" to={`/p/crr/${r.enquiry_id}`}>{r.enquiry_code}</Link> : '' }]} />
      )}
      {(edit || adding) && data && <CallEntry call={edit} options={data.options} onClose={() => { setEdit(null); setAdding(false); }} onSaved={reload} />}
    </>
  );
}

// ---------------------------------------------------------------------------- T2 · party master
const PARTY_FIELDS = [['A', 'consignee'], ['B', 'dealer'], ['C', 'type'], ['D', 'phone'], ['E', 'email'], ['F', 'person'], ['G', 'market'], ['H', 'dc_client'], ['I', 'location'], ['J', 'capacity'], ['K', 'call_time']];
function PartyMaster() {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const { data, loading, reload } = useApi('/crr/parties');
  const rows = (data || []).filter((r) => !q || `${r.dealer} ${r.consignee} ${r.location} ${r.person}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Toolbar right={canEdit() && <TbButton icon={Plus} primary onClick={() => setEdit({})}>New party</TbButton>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search dealer / consignee / city" />
        <TbNote>{rows.length} parties</TbNote>
      </Toolbar>
      {loading && !data ? <Spinner /> : (
        <Grid rows={rows} cols={[
          { k: 'e', label: '', render: (r) => canEdit() && <button onClick={() => setEdit(r)}><Pencil className="h-3.5 w-3.5 text-slate-500" /></button> },
          { k: 'dealer', label: 'DEALER' }, { k: 'consignee', label: 'CONSIGNEE' }, { k: 'type', label: 'DIRECT / DEALER' }, { k: 'dc_client', label: 'DC CLIENT' },
          { k: 'person', label: 'CONTACT PERSON', f: (v, r) => v || r.dealer_person }, { k: 'phone', label: 'PHONE', f: (v, r) => v || r.dealer_phone }, { k: 'location', label: 'LOCATION' },
          { k: 'bf', label: 'BF', f: (v) => v.join(', ') }, { k: 'gsm', label: 'GSM', f: (v) => v.join(', ') }, { k: 'shade', label: 'SHADE', f: (v) => v.join(', ') },
          { k: 'capacity', label: 'CAPACITY (MT/MONTH)', num: true }, { k: 'call_time', label: 'PREFERRED CALL TIME' }]} />
      )}
      <p className="mt-2 text-xs text-slate-500">One party = one consignee under its dealer (the H1 'consignee data' list – same rows, no copy). BF / GSM / shade come from the booking history of the last 180 days; contact and location fall back to the dealer master.</p>
      {edit && <PartyForm party={edit} all={data || []} onClose={() => setEdit(null)} onSaved={reload} />}
    </>
  );
}
function PartyForm({ party, all, onClose, onSaved }) {
  const { data: dealers } = useApi('/dealers');
  const [f, setF] = useState(() => ({ consignee: '', dealer: '', phone: '', email: '', person: '', market: 'LOCAL', dc_client: '', location: '', capacity: '', call_time: '', ...party, type: String(party.type || 'DEALER').toUpperCase() }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setError(null);
    if (!f.dealer?.trim() || !f.consignee?.trim()) return setError('Dealer name and consignee name are required');
    if (!f.person?.trim() || !f.phone) return setError('Contact person and phone are required');
    if (String(f.phone).split(/[/,\s]+/).filter(Boolean).some((x) => !/^\d{10}$/.test(x.replace(/^\+?91/, '')))) return setError('Phone must be 10 digits (several numbers: separate with /)');
    const key = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (all.some((x) => x.id !== party.id && key(x.consignee) === key(f.consignee))) return setError('This consignee is already in the party master');
    setBusy(true);
    try {
      const body = Object.fromEntries(PARTY_FIELDS.map(([c, k]) => [c, f[k] ?? '']));
      if (party.id) await api(`/fms/sales/consignee/${party.id}`, { method: 'PUT', body }); else await api('/fms/sales/consignee', { method: 'POST', body });
      toast('Party saved'); onSaved(); onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open wide onClose={onClose} title={party.id ? `Party – ${party.consignee}` : 'New party'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Dealer name *"><Dropdown value={f.dealer} allowCustom placeholder="Select dealer" onChange={(v) => { set('dealer', v); const d = dealers?.find((x) => x.name === v); if (d && !f.location) set('location', d.location || ''); }} options={(dealers || []).filter((d) => d.active).map((d) => ({ value: d.name, label: d.name, hint: d.location }))} /></Field>
        <Field label="Consignee name *"><input className="input" value={f.consignee} onChange={(e) => set('consignee', e.target.value)} /></Field>
        <Field label="Direct / Dealer *"><Select value={f.type} onChange={(e) => set('type', e.target.value)} options={['DEALER', 'DIRECT', 'EXPORT']} /></Field>
        <Field label="DC client"><Select value={f.dc_client || ''} placeholder="—" onChange={(e) => set('dc_client', e.target.value)} options={['SUPER DC', 'DC']} /></Field>
        <Field label="Contact person *"><input className="input" value={f.person} onChange={(e) => set('person', e.target.value)} /></Field>
        <Field label="Phone * (10 digits)"><input className="input" value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="input" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Location (city)"><input className="input" value={f.location} onChange={(e) => set('location', e.target.value)} /></Field>
        <Field label="Local / Export"><Select value={f.market || ''} placeholder="—" onChange={(e) => set('market', e.target.value)} options={['LOCAL', 'EXPORT']} /></Field>
        <Field label="Capacity (MT / month)"><input type="number" className="input" value={f.capacity ?? ''} onChange={(e) => set('capacity', e.target.value)} /></Field>
        <Field label="Preferred call time" className="sm:col-span-2"><input className="input" placeholder="e.g. before 1 PM" value={f.call_time} onChange={(e) => set('call_time', e.target.value)} /></Field>
      </div>
      {party.id && <p className="mt-3 text-xs text-slate-500">From order history: BF {party.bf?.join(', ') || '–'} · GSM {party.gsm?.join(', ') || '–'} · Shade {party.shade?.join(', ') || '–'}</p>}
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------- T1 · ERP data upload
function DataUpload() {
  const t = istToday();
  const { data, reload } = useApi('/crr/upload');
  const { data: meta } = useApi('/fms/meta');
  const [kind, setKind] = useState('so');
  const [from, setFrom] = useState(t);
  const [to, setTo] = useState(t);
  const [fillDown, setFillDown] = useState(true);
  const [pivot, setPivot] = useState(true);
  const [open, setOpen] = useState(false);
  const type = data?.types.find((x) => x.value === kind);
  useEffect(() => { setPivot(!!type?.pivot); }, [type]);
  if (!data || !meta) return <Spinner />;
  return (
    <div className="max-w-5xl space-y-4">
      <div className="rounded border border-slate-300 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Report type *" className="sm:col-span-2"><Select value={kind} onChange={(e) => setKind(e.target.value)} options={data.types} /></Field>
          <Field label="From date *"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To date *"><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-5 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={fillDown} onChange={(e) => setFillDown(e.target.checked)} /> Fill blank rows (order no, date, party, consignee from the line above)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={pivot} onChange={(e) => setPivot(e.target.checked)} /> One row per order no (qty and amount added up)</label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Button icon={Upload} disabled={!canEdit() || !from || !to || from > to} onClick={() => setOpen(true)}>Choose file (ERP export as it is)</Button>
          <span className="text-xs text-slate-500">Goes into: {meta.sales[kind]?.title}. Order nos already in the portal are skipped; dates outside the period are skipped.</span>
        </div>
      </div>
      <div>
        <div className="mb-1 text-[12px] font-bold uppercase text-slate-600">Last uploads</div>
        {data.log.length ? <Grid height="none" rows={data.log.map((x, i) => ({ ...x, k: i }))} cols={[{ k: 'at', label: 'UPLOADED', f: (v) => sheetDate(v) + ' ' + String(v).slice(11, 16) }, { k: 'type', label: 'REPORT' },
          { k: 'from', label: 'PERIOD', f: (v, r) => `${sheetDate(v)} – ${sheetDate(r.to)}` }, { k: 'file', label: 'FILE' }, { k: 'lines', label: 'LINES', num: true }, { k: 'added', label: 'NEW', num: true },
          { k: 'duplicate', label: 'DUPLICATE', num: true }, { k: 'out_of_range', label: 'OUT OF PERIOD', num: true }, { k: 'error_count', label: 'NOT LOADED', num: true }]} /> : <Empty text="No uploads yet" />}
      </div>
      {open && <BulkUpload kind={kind} tab={meta.sales[kind]} erp={{ from, to, fillDown, pivot }} onClose={() => setOpen(false)} onDone={reload} />}
    </div>
  );
}

export { CallEntry };
