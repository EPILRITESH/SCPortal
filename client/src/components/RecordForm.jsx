// Add / edit window for any process – the inputs come from the process fields in project.config.js.
import { useState } from 'react';
import { api } from '../api';
import { Modal, Button, Field, ErrorBox, toast, useApi } from './ui';
import { FieldInput, useMasters } from './fields';
import { Dropdown } from './Dropdown';
import { useEnv, testOnly } from '../env';

export default function RecordForm({ proc, record, defaults = {}, onClose, onSaved }) {
  const [f, setF] = useState(record?.fields || defaults);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const masters = useMasters();
  const { data: dealers } = useApi(proc.key === 'crr' ? '/dealers' : null);
  const newForm = testOnly(useEnv()) && proc.key === 'crr'; // CRR WebApp T5: consignee picked from the dealer's parties
  const { data: parties } = useApi(newForm ? '/crr/parties' : null);
  const change = (key, v) => setF((x) => {
    const n = { ...x, [key]: v };
    // CRR: category + location come from the dealer master (sheet: CLIENT DETAILS)
    if (key === 'dealer') { const d = dealers?.find((y) => y.name === v); if (d) { n.category = d.type || n.category; n.location = d.location || n.location; } }
    return n;
  });
  const fresh = !record;
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const initial = fresh ? Object.fromEntries(proc.fields.filter((fd) => fd.default != null && f[fd.key] == null).map((fd) => [fd.key, fd.default === 'today' ? today : fd.default])) : {};
  const vals = { ...initial, ...f };
  const SECTIONS = { 1: 'Enquiry (Section 1)', 2: 'Order details (Section 2 – optional)', 3: 'Manual columns' };
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = record
        ? await api(`/records/${proc.key}/${record.id}`, { method: 'PUT', body: Object.fromEntries(proc.fields.map((fd) => [fd.key, f[fd.key] ?? null])) })
        : await api(`/records/${proc.key}`, { method: 'POST', body: vals });
      toast(record ? 'Saved' : `${proc.noun} added`);
      onSaved?.(r.id || record.id); onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal open wide onClose={onClose} title={record ? `Edit ${record.code}` : `New ${proc.noun}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Save</Button></>}>
      {[...new Set(proc.fields.filter((fd) => (fd.section || 1) < 3).map((fd) => fd.section || 1))].map((sec) => (
        <div key={sec} className="mb-4">
          {proc.fields.some((fd) => fd.section) && <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-indigo-700">{SECTIONS[sec] || `Section ${sec}`}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            {proc.fields.filter((fd) => (fd.section || 1) === sec).map((fd) => (
              <Field key={fd.key} label={`${fd.label}${fd.required ? ' *' : ''}`} className={fd.type === 'textarea' ? 'sm:col-span-2' : ''}>
                {fd.key === 'dealer' && dealers ? (
                  <Dropdown value={vals.dealer || ''} placeholder="Select dealer" allowCustom onChange={(v) => change('dealer', v)}
                    options={dealers.filter((d) => d.active).map((d) => ({ value: d.name, label: d.name, hint: d.location }))} />
                ) : fd.key === 'consignee' && parties ? (
                  <Dropdown value={vals.consignee || ''} placeholder={vals.dealer ? 'Select consignee of this dealer' : 'Select consignee'} allowCustom onChange={(v) => change('consignee', v)}
                    options={parties.filter((x) => !vals.dealer || x.dealer === vals.dealer).map((x) => ({ value: x.consignee, label: x.consignee, hint: x.location }))} />
                ) : <FieldInput field={fd} value={vals[fd.key]} masters={masters} onChange={(v) => change(fd.key, v)} />}
              </Field>
            ))}
          </div>
        </div>
      ))}
      <div className="mt-3"><ErrorBox error={error} /></div>
    </Modal>
  );
}
