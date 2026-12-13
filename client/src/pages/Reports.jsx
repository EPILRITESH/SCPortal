// CRR reports – replaces the BOTTLENECK tabs and the Looker Studio pages of FMS-31.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi, PageHeader, Card, Stat, Spinner, Tabs, Field, Empty } from '../components/ui';
import { fmtDate, inr } from '../api';

const lakh = (n) => (n ? `₹${(n / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 1 })} L` : '—');
const MONTH = (m) => new Date(`${m}-01T00:00:00`).toLocaleString('en-IN', { month: 'short', year: '2-digit' });

function Bar({ value, target }) {
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const tone = pct >= 100 ? 'bg-emerald-500' : pct >= 75 ? 'bg-amber-400' : 'bg-rose-400';
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 text-right tabular-nums">{value}</span>
      <div className="h-2 w-20 overflow-hidden rounded bg-slate-100"><div className={`h-full ${tone}`} style={{ width: `${pct}%` }} /></div>
      <span className="w-9 text-xs text-slate-400">{target ? `${pct}%` : ''}</span>
    </div>
  );
}

function Table({ cols, rows }) {
  if (!rows?.length) return <Empty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead><tr>{cols.map((c) => <th key={c[0]} className={`th ${c[2] ? 'text-right' : ''}`}>{c[0]}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="hover:bg-slate-50">{cols.map((c) => <td key={c[0]} className={`td ${c[2] ? 'text-right tabular-nums' : ''}`}>{c[1](r)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function Reports() {
  const [range, setRange] = useState({ from: '', to: '' });
  const qs = new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString();
  const { data, loading } = useApi(`/reports/crr?${qs}`, [qs]);
  const [tab, setTab] = useState('bottleneck');
  const { data: overdue } = useApi(tab === 'rescue' ? '/reports/crr/overdue' : null, [tab]);
  if (loading && !data) return <Spinner />;
  const t = data.targets;
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

  return (
    <>
      <PageHeader title="CRR Reports" subtitle={`${fmtDate(data.from, false)} – ${fmtDate(data.to, false)} · by enquiry date`}
        actions={<div className="flex gap-2">
          <Field label="From"><input type="date" className="input" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Field>
          <Field label="To"><input type="date" className="input" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Field>
        </div>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Enquiries" value={data.totals.enquiries.toLocaleString('en-IN')} tone="indigo" />
        <Stat label="SALE DONE" value={data.totals.sales.toLocaleString('en-IN')} sub={`conversion ${pct(data.totals.sales, data.totals.enquiries)}`} tone="green" />
        <Stat label="Sale value" value={lakh(data.totals.amount)} sub={`target ${lakh(t.turnover)} / year`} tone="sky" />
        <Stat label="Still open" value={data.totals.open.toLocaleString('en-IN')} tone="amber" />
        <Stat label="NP (no pickup) share" value={`${data.totals.np_pct}%`} tone="red" />
      </div>
      <div className="mb-3"><Tabs value={tab} onChange={setTab} tabs={[
        { value: 'bottleneck', label: 'Bottleneck (monthly)' }, { value: 'weekly', label: 'Weekly' }, { value: 'scot', label: 'SCOT mix' },
        { value: 'persons', label: 'Lead persons' }, { value: 'dealers', label: 'Dealers' }, { value: 'rescue', label: 'Rescue (overdue)' },
      ]} /></div>

      {tab === 'bottleneck' && (
        <Card title={`Plan vs actual per month (targets: ${t.enquiries} enquiries · ${t.meetings} meetings · ${t.negotiations} negotiations · ${t.sales} sales)`} bodyClass="">
          <Table rows={data.months} cols={[
            ['Month', (r) => MONTH(r.month)],
            ['Enquiries', (r) => <Bar value={r.enquiries} target={t.enquiries} />],
            ['Meetings', (r) => <Bar value={r.meetings} target={t.meetings} />],
            ['Lead assigned', (r) => r.assigned, true],
            ['Negotiations', (r) => <Bar value={r.negotiations} target={t.negotiations} />],
            ['Follow-ups', (r) => r.followups, true],
            ['Sales', (r) => <Bar value={r.sales} target={t.sales} />],
            ['Sale value', (r) => lakh(r.amount), true],
            ['Conversion', (r) => pct(r.sales, r.enquiries), true],
          ]} />
        </Card>
      )}
      {tab === 'weekly' && (
        <Card title="Weekly register (financial-year weeks, Monday – Sunday)" bodyClass="">
          <Table rows={data.weeks} cols={[['Week', (r) => r.week], ['Dates', (r) => r.range], ['Enquiries', (r) => r.enquiries, true], ['Sales', (r) => r.sales, true], ['Sale value', (r) => inr(Math.round(r.amount)), true], ['Conversion', (r) => pct(r.sales, r.enquiries), true]]} />
        </Card>
      )}
      {tab === 'scot' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="SCOT type (meeting outcome)" bodyClass="">
            <Table rows={data.scot} cols={[['SCOT', (r) => r.scot], ['Enquiries', (r) => r.n, true], ['Share', (r) => `${r.pct}%`, true], ['Sales', (r) => r.sales, true], ['Conversion', (r) => pct(r.sales, r.n), true]]} />
          </Card>
          <Card title="Source" bodyClass="">
            <Table rows={data.sources} cols={[['Source', (r) => r.source], ['Enquiries', (r) => r.n, true], ['Sales', (r) => r.sales, true], ['Conversion', (r) => pct(r.sales, r.n), true]]} />
          </Card>
        </div>
      )}
      {tab === 'persons' && (
        <Card title="Lead assigned to (sales person summary)" bodyClass="">
          <Table rows={data.persons} cols={[['Person', (r) => r.person], ['Leads', (r) => r.leads, true], ['Negotiated', (r) => r.negotiated, true], ['Pending follow-up', (r) => r.pending, true], ['Sales', (r) => r.sales, true], ['Sale value', (r) => lakh(r.amount), true], ['Conversion', (r) => pct(r.sales, r.leads), true]]} />
        </Card>
      )}
      {tab === 'dealers' && (
        <Card title="Top 50 dealers" bodyClass="">
          <Table rows={data.dealers} cols={[['Dealer', (r) => r.dealer], ['Enquiries', (r) => r.enquiries, true], ['Sales', (r) => r.sales, true], ['Sale value', (r) => lakh(r.amount), true], ['Conversion', (r) => pct(r.sales, r.enquiries), true]]} />
        </Card>
      )}
      {tab === 'rescue' && (
        <Card title={`Overdue steps – oldest first (${overdue?.length ?? '…'})`} bodyClass="">
          {!overdue ? <Spinner /> : <Table rows={overdue} cols={[
            ['Enquiry', (r) => <Link className="link" to={`/p/crr/${r.record_id}`}>{r.code}</Link>], ['Week', (r) => r.fy_week], ['Dealer', (r) => r.dealer], ['Consignee', (r) => r.consignee],
            ['Waiting step', (r) => r.step], ['Planned', (r) => fmtDate(r.planned_at)], ['Follow-ups', (r) => r.follow_ups, true], ['SCOT', (r) => r.scot || ''], ['Lead', (r) => r.lead || ''],
          ]} />}
        </Card>
      )}
    </>
  );
}
