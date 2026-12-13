// Dealer master (sheet: CLIENT DETAILS) – category and location of a new enquiry are filled from here.
import { Toolbar, TbSearch, TbButton, TbNote } from './Toolbar.jsx';
import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { useApi, PageHeader, Card, Button, Spinner, Empty, Modal, Field, Select, Badge, ErrorBox, toast } from '../ui';
import { api, auth } from '../../api';

const FIELDS = [['name', 'Dealer name'], ['type', 'Type / category'], ['location', 'Location'], ['contact_no', 'Contact no'], ['email', 'Email'], ['contact_person', 'Contact person']];

function DealerForm({ dealer, onClose, onSaved }) {
  const [f, setF] = useState(dealer || { market: 'LOCAL', active: 1 });
  const [error, setError] = useState(null);
  const save = async () => {
    try {
      if (dealer) await api(`/dealers/${dealer.id}`, { method: 'PUT', body: f });
      else await api('/dealers', { method: 'POST', body: f });
      toast('Saved'); onSaved(); onClose();
    } catch (e) { setError(e.message); }
  };
  return (
    <Modal open wide onClose={onClose} title={dealer ? dealer.name : 'New dealer'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, l]) => (
          <Field key={k} label={l}><input className="input" value={f[k] || ''} disabled={k === 'name' && !!dealer} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
        ))}
        <Field label="Local / Export"><Select value={f.market || ''} onChange={(e) => setF({ ...f, market: e.target.value })} options={['LOCAL', 'EXPORT']} /></Field>
        <Field label="Active"><Select value={f.active ? '1' : '0'} onChange={(e) => setF({ ...f, active: e.target.value === '1' })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]} /></Field>
      </div>
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Modal>
  );
}

export default function ClientDetails() {
  const { data, loading, reload } = useApi('/dealers');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const can = ['admin', 'sc'].includes(auth.user?.role);
  if (loading && !data) return <Spinner />;
  const rows = (data || []).filter((d) => !q || Object.values(d).some((v) => String(v ?? '').toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <Toolbar right={can && <TbButton icon={Plus} primary onClick={() => setEdit({})}>New dealer</TbButton>}>
        <TbSearch value={q} onChange={setQ} placeholder="Search dealer, city, contact…" width={260} />
        <TbNote>{rows.length} of {data.length} dealers · the enquiry form takes category and location from here</TbNote>
      </Toolbar>
      <Card bodyClass="">
        {!rows.length ? <Empty /> : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="w-full">
              <thead className="sticky top-0"><tr>{[...FIELDS.map((x) => x[1]), 'Market', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{rows.map((d) => (
                <tr key={d.id} className={d.active ? '' : 'opacity-50'}>
                  <td className="td font-medium">{d.name}</td><td className="td">{d.type}</td><td className="td">{d.location}</td>
                  <td className="td">{d.contact_no && <a className="link" href={`tel:${d.contact_no}`}>{d.contact_no}</a>}</td>
                  <td className="td">{d.email}</td><td className="td">{d.contact_person}</td>
                  <td className="td"><Badge color={d.market === 'EXPORT' ? 'purple' : 'slate'}>{d.market || '—'}</Badge></td>
                  <td className="td">{can && <button className="text-slate-400 hover:text-slate-700" onClick={() => setEdit(d)}><Pencil className="h-4 w-4" /></button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Card>
      {edit && <DealerForm dealer={edit.id ? edit : null} onClose={() => setEdit(null)} onSaved={reload} />}
    </>
  );
}
