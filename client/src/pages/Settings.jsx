// Admin settings: users, drop-down masters, working calendar + holidays, step doer/TAT, backup key.
import { useEffect, useState } from 'react';
import { mergeTargets } from '../components/deck/lib.js';
import { Plus, Trash2, KeyRound, RefreshCw } from 'lucide-react';
import { useApi, PageHeader, Tabs, Card, Button, Field, Select, Modal, ErrorBox, Badge, Spinner, toast } from '../components/ui';
import { useConfig } from '../config';
import { api } from '../api';
import { useEnv, testOnly } from '../env';

function Users() {
  const { roles } = useConfig();
  const { data, reload } = useApi('/users');
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const save = async () => {
    setError(null);
    try {
      if (form.id) await api(`/users/${form.id}`, { method: 'PUT', body: form });
      else await api('/users', { method: 'POST', body: form });
      toast('User saved'); setForm(null); reload();
    } catch (e) { setError(e.message); }
  };
  const inp = (k, label, type = 'text') => <Field label={label}><input className="input" type={type} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>;
  return (
    <Card title="Users" actions={<Button size="sm" icon={Plus} onClick={() => setForm({ role: Object.keys(roles)[1] || 'admin' })}>Add user</Button>} bodyClass="overflow-x-auto">
      <table className="w-full">
        <thead><tr>{['Name', 'Login', 'Mobile', 'Role', 'Status', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{(data || []).map((u) => (
          <tr key={u.id}>
            <td className="td">{u.name}</td><td className="td">{u.login}</td><td className="td">{u.phone}</td><td className="td">{roles[u.role] || u.role}</td>
            <td className="td">{u.active ? <Badge color="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
            <td className="td text-right"><Button size="sm" variant="ghost" onClick={() => setForm({ ...u, password: '' })}>Edit</Button></td>
          </tr>))}</tbody>
      </table>
      {form && (
        <Modal open title={form.id ? `Edit ${form.name}` : 'Add user'} onClose={() => setForm(null)} footer={<Button onClick={save}>Save</Button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            {inp('name', 'Name')}{form.id ? <Field label="Login"><input className="input" disabled value={form.login} /></Field> : inp('login', 'Login ID')}
            {inp('phone', 'Mobile')}{inp('email', 'Email', 'email')}
            <Field label="Role"><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={Object.entries(roles).map(([value, label]) => ({ value, label }))} /></Field>
            {form.id && <Field label="Status"><Select value={String(form.active)} onChange={(e) => setForm({ ...form, active: Number(e.target.value) })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]} /></Field>}
            {inp('password', form.id ? 'New temporary password (optional)' : 'Temporary password', 'password')}
          </div>
          <p className="mt-2 text-xs text-slate-500">The user must change a temporary password at first login. 8+ characters, letters and numbers.</p>
          <div className="mt-3"><ErrorBox error={error} /></div>
        </Modal>
      )}
    </Card>
  );
}

function Masters() {
  const { masters } = useConfig();
  const { data, reload } = useApi('/masters');
  const [add, setAdd] = useState({});
  const save = async (type) => {
    try { await api('/masters', { method: 'POST', body: { type, name: add[type] } }); setAdd({ ...add, [type]: '' }); reload(); } catch (e) { toast(e.message, 'error'); }
  };
  const del = async (m) => { await api(`/masters/${m.id}`, { method: 'DELETE' }); reload(); };
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {masters.map((m) => (
        <Card key={m.type} title={m.label}>
          <div className="mb-3 flex gap-2">
            <input className="input" placeholder="Add new…" value={add[m.type] || ''} onChange={(e) => setAdd({ ...add, [m.type]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save(m.type)} />
            <Button size="sm" icon={Plus} onClick={() => save(m.type)} />
          </div>
          {(data || []).filter((x) => x.type === m.type).map((x) => (
            <div key={x.id} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-sm last:border-0">{x.name}
              <button className="text-slate-300 hover:text-rose-600" onClick={() => del(x)}><Trash2 className="h-4 w-4" /></button></div>
          ))}
        </Card>
      ))}
    </div>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function CalendarTab() {
  const { data, reload } = useApi('/calendar');
  const [h, setH] = useState({ date: '', name: '' });
  if (!data) return <Spinner />;
  const off = String(data.weekly_off).split(',').filter(Boolean).map(Number);
  const put = async (body) => { await api('/calendar', { method: 'PUT', body }); toast('Saved'); reload(); };
  const addH = async () => { try { await api('/holidays', { method: 'POST', body: h }); setH({ date: '', name: '' }); reload(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Working hours & weekly off (used for every planned date)">
        <div className="mb-4 grid grid-cols-2 gap-3">
          <Field label="Work starts (hour)"><input className="input" type="number" defaultValue={data.work_start_hour} onBlur={(e) => put({ work_start_hour: Number(e.target.value) })} /></Field>
          <Field label="Work ends (hour)"><input className="input" type="number" defaultValue={data.work_end_hour} onBlur={(e) => put({ work_end_hour: Number(e.target.value) })} /></Field>
        </div>
        <div className="label">Weekly off</div>
        <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => (
          <button key={d} onClick={() => put({ weekly_off: (off.includes(i) ? off.filter((x) => x !== i) : [...off, i]).join(',') })}
            className={`rounded-lg border px-3 py-1.5 text-sm ${off.includes(i) ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-600'}`}>{d}</button>))}</div>
      </Card>
      <Card title="Holidays">
        <div className="mb-3 flex gap-2">
          <input className="input" type="date" value={h.date} onChange={(e) => setH({ ...h, date: e.target.value })} />
          <input className="input" placeholder="Name" value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} />
          <Button size="sm" icon={Plus} onClick={addH} />
        </div>
        {data.holidays.map((x) => (
          <div key={x.date} className="flex items-center justify-between border-b border-slate-100 py-1.5 text-sm last:border-0">{x.date} · {x.name}
            <button className="text-slate-300 hover:text-rose-600" onClick={async () => { await api(`/holidays/${x.date}`, { method: 'DELETE' }); reload(); }}><Trash2 className="h-4 w-4" /></button></div>
        ))}
      </Card>
    </div>
  );
}

function Steps() {
  const { processes, roles, reload } = useConfig();
  const { data: users } = useApi('/users');
  const save = async (s, patch) => {
    const tat = s.tat || {};
    const body = { doer_role: s.doer, doer_user_id: s.doer_user_id || null, tat_days: tat.days ?? '', tat_hours: tat.hours ?? '', ...patch };
    await api(`/steps/${s.code}`, { method: 'PUT', body }); toast(`Step ${s.no} saved`); reload();
  };
  return processes.map((p) => (
    <Card key={p.key} title={p.label} className="mb-4" bodyClass="overflow-x-auto">
      <table className="w-full">
        <thead><tr>{['Step', 'Doer role', 'Doer person (optional)', 'TAT days', 'TAT hours'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{p.steps.map((s) => (
          <tr key={s.code}>
            <td className="td">{s.no}. {s.name}</td>
            <td className="td"><Select value={s.doer} onChange={(e) => save(s, { doer_role: e.target.value })} options={Object.entries(roles).map(([value, label]) => ({ value, label }))} /></td>
            <td className="td"><Select value={s.doer_user_id || ''} placeholder="Anyone with the role" onChange={(e) => save(s, { doer_user_id: e.target.value ? Number(e.target.value) : null })}
              options={(users || []).filter((u) => u.active).map((u) => ({ value: u.id, label: u.name }))} /></td>
            <td className="td"><input className="input !w-20" type="number" defaultValue={s.tat?.days ?? ''} onBlur={(e) => save(s, { tat_days: e.target.value })} /></td>
            <td className="td"><input className="input !w-20" type="number" defaultValue={s.tat?.hours ?? ''} onBlur={(e) => save(s, { tat_hours: e.target.value })} /></td>
          </tr>))}</tbody>
      </table>
    </Card>
  ));
}

function Backup() {
  const [k, setK] = useState(null);
  const { data: info, reload } = useApi('/backup/info', []);
  const [edit, setEdit] = useState(null);
  const load = async (rotate) => {
    if (rotate && !window.confirm('Make a new key? The old key stops working – put the new one in the backup job (Script properties → BACKUP_KEY).')) return;
    setK(await api(`/backup/key${rotate ? '?rotate=1' : ''}`)); reload();
  };
  const saveLinks = async () => { await api('/backup/info', { method: 'PUT', body: edit }); setEdit(null); reload(); toast('Saved'); };
  const last = info?.last;
  return (
    <Card title="Daily backup (separate from the FMS-31 Google Sheet)">
      {info && (
        <div className="mb-4 grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-2">
          <div><span className="label">Backup sheet (latest copy, one tab per table)</span>
            {info.sheet_url ? <a className="link break-all" href={info.sheet_url} target="_blank" rel="noreferrer">EPIL SC Portal – Backup (live)</a> : <span className="text-slate-400">not set</span>}</div>
          <div><span className="label">Backup folder (daily .xlsx copies, 60 days)</span>
            {info.folder_url ? <a className="link break-all" href={info.folder_url} target="_blank" rel="noreferrer">EPIL SC Portal – Backup</a> : <span className="text-slate-400">not set</span>}</div>
          <div><span className="label">Last backup</span>
            {last ? <span className={Date.now() - new Date(last.at) > 30 * 3600e3 ? 'font-semibold text-rose-700' : 'font-semibold text-emerald-700'}>
              {new Date(last.at).toLocaleString('en-IN')} · {last.tables} tabs · {last.rows.toLocaleString('en-IN')} rows{Date.now() - new Date(last.at) > 30 * 3600e3 ? ' – more than a day old, check the backup job' : ''}</span>
              : <span className="font-semibold text-rose-700">Never – the backup job is not running yet</span>}</div>
          <div><span className="label">Schedule</span>Daily at {info.hour}:00 IST · mail to {info.emails.join(', ')}</div>
          <div className="sm:col-span-2">{!edit ? <button className="text-xs text-slate-500 underline" onClick={() => setEdit({ sheet_url: info.sheet_url, folder_url: info.folder_url })}>Change links</button> : (
            <div className="grid gap-2 sm:grid-cols-2">
              <input className="input" placeholder="Backup sheet link" value={edit.sheet_url} onChange={(e) => setEdit({ ...edit, sheet_url: e.target.value })} />
              <input className="input" placeholder="Backup folder link" value={edit.folder_url} onChange={(e) => setEdit({ ...edit, folder_url: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" onClick={saveLinks}>Save</Button><Button size="sm" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button></div>
            </div>)}</div>
        </div>
      )}
      <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600">
        <li>Open <b>script.google.com</b> → New project (a separate project, not inside the FMS sheet) → paste <code>backup/google-apps-script.gs</code>.</li>
        <li>Fill BACKUP_SHEET_ID and COPIES_FOLDER_ID (from the links above).</li>
        <li>Project Settings → Script properties → add <b>BACKUP_KEY</b> with the key below. The key is never written in the script file.</li>
        <li>Run <b>setup</b> once and allow access, then run <b>runBackup</b> once to test. After that it runs by itself every day.</li>
        <li>The job refuses to write into the FMS-31 CRR sheet, so the working sheet can never be overwritten.</li>
      </ol>
      {!k ? <Button icon={KeyRound} onClick={() => load(false)}>Show backup key</Button> : (
        <div className="space-y-2 text-sm">
          <div><span className="label">Backup key (keep private)</span><code className="block break-all rounded bg-slate-100 p-2">{k.key}</code></div>
          <Button variant="secondary" icon={RefreshCw} onClick={() => load(true)}>Make a new key</Button>
        </div>
      )}
    </Card>
  );
}


// SC - CRR DECK planned numbers (the old Looker report had them typed into its fields)
const DECK_ROWS = [
  ['Turnover target', [['turnover.w', 'per week (₹)'], ['turnover.m', 'per month (₹)']]],
  ['SC – 5*9 per week', [['sc.w.ecs', 'ECS'], ['sc.w.meet', 'Meeting'], ['sc.w.nego', 'Negotiation'], ['sc.w.closed', 'Closed'], ['sc.w.uniq', 'Unique consignee'], ['sc.w.avg', 'Avg Rs sales (₹)'], ['sc.w.turn', 'Turnover (₹)']]],
  ['SC – 5*9 per month', [['sc.m.ecs', 'ECS'], ['sc.m.meet', 'Meeting'], ['sc.m.nego', 'Negotiation'], ['sc.m.closed', 'Closed'], ['sc.m.uniq', 'Unique consignee'], ['sc.m.avg', 'Avg Rs sales (₹)'], ['sc.m.turn', 'Turnover (₹)']]],
  ['S1 & S2 – 5*9 per week', [['s1.w.ecs', 'ECS'], ['s1.w.meet', 'Meeting'], ['s1.w.nego', 'Negotiation'], ['s1.w.closed', 'Closed'], ['s1.w.uniq', 'Unique consignee'], ['s1.w.avg', 'Avg Rs sales (₹)'], ['s1.w.turn', 'Turnover (₹)']]],
  ['S1 & S2 – 5*9 per month', [['s1.m.ecs', 'ECS'], ['s1.m.meet', 'Meeting'], ['s1.m.nego', 'Negotiation'], ['s1.m.closed', 'Closed'], ['s1.m.uniq', 'Unique consignee'], ['s1.m.avg', 'Avg Rs sales (₹)'], ['s1.m.turn', 'Turnover (₹)']]],
  ['Others (OSR / S1 / S2) per week', [['others.w.ecs', 'ECS'], ['others.w.meet', 'Meeting'], ['others.w.nego', 'Negotiation'], ['others.w.closed', 'Closed'], ['others.w.uniq', 'Unique consignee'], ['others.w.avg', 'Avg Rs sales (₹)'], ['others.w.turn', 'Turnover (₹)']]],
  ['Others (OSR / S1 / S2) per month', [['others.m.ecs', 'ECS'], ['others.m.meet', 'Meeting'], ['others.m.nego', 'Negotiation'], ['others.m.closed', 'Closed'], ['others.m.uniq', 'Unique consignee'], ['others.m.avg', 'Avg Rs sales (₹)'], ['others.m.turn', 'Turnover (₹)']]],
  ['CRR type plan', [['crrType.w', 'per week'], ['crrType.m', 'per month'], ['crrType.mByType.GOLDEN', 'GOLDEN per month']]],
  ['Bottleneck plan per month', [['bottleneck.plan.ecs', 'ECS lead'], ['bottleneck.plan.meet', 'Meeting'], ['bottleneck.plan.nego', 'Negotiation'], ['bottleneck.plan.sale', 'Sale done'], ['bottleneck.plan.turn', 'Turnover (₹)'], ['bottleneck.plan.uniq', 'Unique consignee'], ['bottleneck.plan.avg', 'Avg Rs sales (₹)'], ['bottleneck.plan.tpc', 'Transactions / consignee'], ['bottleneck.plan.margin', 'Margin (0.1 = 10%)'], ['bottleneck.plan.profit', 'Profit (₹)']]],
  ['NP sheet', [['npPlan', 'PL NP % (0.1 = 10%)']]],
];
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k) => { a = a[k] ||= {}; }); a[ks.at(-1)] = v; };
function DeckTargets() {
  const [t, setT] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api('/deck/settings').then((d) => setT(mergeTargets(d.targets))); }, []);
  if (!t) return <Spinner />;
  const save = async () => { setSaving(true); try { await api('/deck/settings', { method: 'PUT', body: { targets: t } }); toast('Deck targets saved'); } finally { setSaving(false); } };
  return (
    <Card title="SC - CRR Deck: planned numbers" actions={<Button size="sm" onClick={save} disabled={saving}>Save</Button>}>
      <p className="mb-3 text-sm text-slate-600">Blank unique consignee = same as Closed; blank avg = turnover ÷ unique consignee (or 10 Lacs); blank turnover = unique × avg. These are the "Planned" numbers the deck compares against (5*9 reports, turnover summary, CRR type sheet, bottleneck, NP sheet).</p>
      <div className="space-y-3">
        {DECK_ROWS.map(([title, fields]) => (
          <div key={title}>
            <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{title}</div>
            <div className="flex flex-wrap gap-3">
              {fields.map(([path, label]) => (
                <label key={path} className="text-xs text-slate-600">{label}
                  <input type="number" step="any" className="input mt-0.5 !w-36" value={getPath(t, path) ?? ''}
                    onChange={(e) => { const n = JSON.parse(JSON.stringify(t)); setPath(n, path, e.target.value === '' ? '' : Number(e.target.value)); setT(n); }} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

const RULES = [
  ['crr_days', 'CRR / NBD window (days)', 'A dealer / consignee with a bill in the last N days is CRR, else NBD (ORDER SHEET SO D, E, G, H).', 'number'],
  ['active_days', 'Active customer (days)', 'Order frequency / week on the SCOT sheet counts order dates of the last N days.', 'number'],
  ['avg_months', 'Avg order size (months)', 'SCOT avg order size / month = SO qty of the last N months ÷ N.', 'number'],
  ['bfgsm_days', 'BF / GSM / shade window (days)', 'SCOT BF, GSM and 3 shade = unique values of the last N days.', 'number'],
  ['default_rate', 'Default rate (₹/kg)', 'AMT (30/-) = qty × this rate when no rate is known.', 'number'],
  ['open_order_from', 'Open orders fill FMS-31 from', 'H4 orders dated on/after this go to FMS-31 → OPEN ORDER.', 'date'],
  ['report_shade', 'Order & dispatch report shade', 'H3 ORDER AND DISPATCH REPORT counts only this shade.', 'text'],
  ['report_from', 'Order & dispatch report from', '', 'date'], ['report_to', 'Order & dispatch report to (not included)', '', 'date'],
  ['call_gap_days', 'Call list: days without a call', 'A regular party not called for this many days comes back on today\'s call list.', 'number'],
  ['pending_red_pct', 'Call list: pending % shown red above', 'Pending order qty ÷ average order per month × 100.', 'number'],
];
function Rules() {
  const [d, setD] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { api('/settings/rules').then(setD); }, []);
  if (!d) return <Spinner />;
  const save = async () => { setSaving(true); try { const o = await api('/settings/rules', { method: 'PUT', body: d.rules }); setD({ ...d, rules: o.rules }); toast('Rules saved – sheets recalculated'); } finally { setSaving(false); } };
  return (
    <Card title="Rules that were typed inside the sheet formulas" actions={<Button size="sm" onClick={save} disabled={saving}>Save</Button>}>
      <p className="mb-3 text-sm text-slate-600">Financial year starts in April; week 1 is the week of 1 April. Planned times (7 pm, Sunday + holidays off) are under <b>Calendar &amp; holidays</b>; person names are <b>Users</b>.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {RULES.map(([k, label, help, type]) => (
          <label key={k} className="text-xs text-slate-600"><span className="font-semibold text-slate-700">{label}</span>
            <input type={type} step="any" className="input mt-0.5" value={d.rules[k] ?? ''} placeholder={String(d.defaults[k])}
              onChange={(e) => setD({ ...d, rules: { ...d.rules, [k]: e.target.value } })} />
            {help && <span className="mt-0.5 block text-[11px] text-slate-500">{help} Default {String(d.defaults[k])}.</span>}
          </label>
        ))}
      </div>
    </Card>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('users');
  const live = testOnly(useEnv()); // Rules: test portal only
  const T = { users: Users, masters: Masters, calendar: CalendarTab, steps: Steps, deck: DeckTargets, rules: live ? Rules : Users, backup: Backup }[tab];
  return (
    <>
      <PageHeader title="Settings" />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'users', label: 'Users' }, { value: 'masters', label: 'Drop-down lists' }, { value: 'calendar', label: 'Calendar & holidays' }, { value: 'steps', label: 'Step doer & TAT' }, { value: 'deck', label: 'Deck targets' }, ...(live ? [{ value: 'rules', label: 'Rules' }] : []), { value: 'backup', label: 'Backup' }]} /></div>
      <T />
    </>
  );
}
