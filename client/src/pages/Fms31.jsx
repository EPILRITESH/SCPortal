// FMS-31 (CRR VER: 3) – one page with the same tabs as the Google Sheet.
import { useSearchParams } from 'react-router-dom';
import { useApi, Spinner } from '../components/ui';
import FmsGrid from '../components/fms/FmsGrid';
import SalesTab from '../components/fms/SalesTab';
import { EcsForm, DataLog } from '../components/fms/EcsAndData';
import ClientDetails from '../components/fms/ClientDetails';
import Bottleneck from '../components/fms/Bottleneck';

const TABS = [
  ['fms', 'FMS - 31 CRR'], ['ecs', 'CRR - ECS FORM'], ['data', 'Data'], ['so', 'ORDER SHEET SO'],
  ['open', 'OPEN ORDER'], ['cutreel', 'CUT-REEL'], ['cancel', 'CANCEL S0'], ['client', 'CLIENT DETAILS'], ['bottleneck', 'BOTTLENECK'],
];

export default function Fms31() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'fms';
  const { data: meta } = useApi('/fms/meta', []);
  return (
    <div className="flex min-h-full flex-col">
      <div className="mb-3 flex items-baseline gap-3">
        <h1 className="text-lg font-bold text-slate-800">FMS-31 (CRR VER: 3)</h1>
        <span className="text-xs text-slate-500">{TABS.find((t) => t[0] === tab)?.[1]}</span>
      </div>
      <div className="flex-1">
        {!meta ? <Spinner /> : tab === 'fms' ? <FmsGrid meta={meta} />
          : tab === 'ecs' ? <EcsForm /> : tab === 'data' ? <DataLog />
            : meta.sales[tab] ? <SalesTab key={tab} kind={tab} tab={meta.sales[tab]} />
              : tab === 'client' ? <ClientDetails /> : <Bottleneck />}
      </div>
      {/* sheet-style tab bar at the bottom */}
      <div className="sticky bottom-0 z-20 mt-3 flex gap-0.5 overflow-x-auto border-t border-slate-300 bg-slate-100 px-1 pt-1">
        {TABS.map(([k, label]) => (
          <button key={k} onClick={() => setSp({ tab: k })}
            className={`whitespace-nowrap rounded-t px-3 py-1.5 text-xs font-semibold ${tab === k ? 'bg-white text-indigo-700 shadow' : 'text-slate-600 hover:bg-slate-200'}`}>{label}</button>
        ))}
      </div>
    </div>
  );
}
