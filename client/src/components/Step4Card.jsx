// CRR enquiry: Step-4 SELL DATA (calculated from uploaded sales) + every follow-up cycle of Step-3.
import { Link } from 'react-router-dom';
import { useApi, Card, Spinner, Badge, Empty } from './ui';
import { fmtDate, inr } from '../api';

const Row = ({ k, v }) => <div className="grid grid-cols-5 gap-2 py-0.5"><dt className="col-span-2 text-slate-500">{k}</dt><dd className="col-span-3 break-words">{v ?? '—'}</dd></div>;

export default function Step4Card({ id, version }) {
  const { data } = useApi(`/enquiry/${id}/step4?v=${version}`, [id, version]);
  if (!data) return <Card title="Step 4 · Sell data"><Spinner /></Card>;
  const s = data.sales || {};
  const d = data.derived || {};
  return (
    <>
      <Card title="Step 4 · Sell data (auto)" actions={s.remark && <Badge color={s.remark === 'SALE DONE' ? 'green' : 'slate'}>{s.remark}</Badge>}>
        <dl className="text-sm">
          <Row k="Sale window" v={s.window_from && `${fmtDate(s.window_from, false)} – ${fmtDate(s.window_to, false)}`} />
          <Row k="Amount" v={s.amount ? `${inr(Math.round(s.amount))} (${s.source})` : s.source === 'C7/D7' ? 'C7/D7 confirmed' : null} />
          <Row k="SO qty" v={s.so_qty ? `${(s.so_qty / 1000).toFixed(2)} MT` : null} />
          <Row k="SO numbers" v={s.so_numbers} />
          <Row k="Open order / cut-reel" v={(s.open_amount || s.cutreel_amount) ? `${inr(Math.round(s.open_amount || 0))} / ${inr(Math.round(s.cutreel_amount || 0))}` : null} />
          <Row k="Cancelled" v={s.cancel_amount ? inr(Math.round(s.cancel_amount)) : null} />
          <Row k="Net (SO + cut-reel − cancel)" v={s.net_amount ? inr(Math.round(s.net_amount)) : null} />
          <Row k="Week / month" v={d.fy_week && `${d.fy_week} (${d.week_range}) · FY ${d.fy} month ${d.fy_month}`} />
          <Row k="Sales person · SC/S1" v={`${d.sales_person || '—'} · ${d.sc_s1}`} />
          <Row k="CRR type" v={d.crr_type} />
          {data.dealer && <Row k="Dealer contact" v={<>{data.dealer.contact_person} {data.dealer.contact_no && <a className="link" href={`tel:${data.dealer.contact_no}`}>{data.dealer.contact_no}</a>}</>} />}
        </dl>
        {data.lines.length > 0 && (
          <table className="mt-3 w-full text-xs">
            <thead><tr><th className="th !py-1.5">Date</th><th className="th !py-1.5">Type</th><th className="th !py-1.5">Doc</th><th className="th !py-1.5 text-right">Amount</th></tr></thead>
            <tbody>{data.lines.map((l) => <tr key={l.id}><td className="td !py-1">{fmtDate(l.doc_date, false)}</td><td className="td !py-1">{l.kind}</td><td className="td !py-1">{l.doc_no}</td><td className="td !py-1 text-right">{inr(l.amount)}</td></tr>)}</tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-slate-400">Matched on consignee name in the uploaded <Link className="link" to="/sales">sales data</Link>.</p>
      </Card>
      <Card title={`Follow-up history (${data.followups.length})`}>
        {!data.followups.length ? <Empty text="No follow-ups – negotiation finished in one go" /> : (
          <ol className="space-y-2 text-sm">
            {data.followups.map((f) => (
              <li key={f.id} className="border-b border-slate-100 pb-2 last:border-0">
                <div className="font-medium text-slate-800">#{f.followup_no} · {fmtDate(f.done_at)} → next {fmtDate(f.next_date, false)}</div>
                <div className="text-xs text-slate-500">{f.user_name || 'Sheet import'}{f.planned_at && ` · was due ${fmtDate(f.planned_at, false)}`}</div>
                {f.remark && <div className="text-xs text-slate-600">“{f.remark}”</div>}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
