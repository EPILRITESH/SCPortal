// FMS-31 (CRR VER: 3) – one page with the same tabs as the Google Sheet.
import { useSearchParams } from 'react-router-dom';
import { useApi, Spinner } from '../components/ui';
import FmsGrid from '../components/fms/FmsGrid';
import SalesTab from '../components/fms/SalesTab';
import { EcsForm } from '../components/fms/EcsAndData';
import ClientDetails from '../components/fms/ClientDetails';
import Bottleneck from '../components/fms/Bottleneck';
import Helpers from './Helpers';
import Crr from './Crr';
import { useEnv, testOnly } from '../env';

const TABS_ALL = [
  ['fms', 'FMS - 31 CRR'], ['ecs', 'CRR - ECS FORM'], ['so', 'ORDER SHEET SO'],
  ['open', 'OPEN ORDER'], ['cutreel', 'CUT-REEL'], ['cancel', 'CANCEL S0'], ['client', 'CLIENT DETAILS'], ['bottleneck', 'BOTTLENECK'],
  ['helpers', 'HELPER SHEETS', true], ['crrcall', 'CRR CALLING', true], // test portal only
];

export default function Fms31() {
  const [sp, setSp] = useSearchParams();
  const test = testOnly(useEnv());
  const TABS = TABS_ALL.filter((t) => !t[2] || test);
  const tab = TABS.some((t) => t[0] === sp.get('tab')) ? sp.get('tab') : 'fms';
  const { data: meta } = useApi('/fms/meta', []);
  return (
    <div className="flex min-h-full flex-col">
      <div className="fms-head">
        <h1 className="fms-title">FMS-31 (CRR VER: 3)</h1>
        <span className="fms-tabname">{TABS.find((t) => t[0] === tab)?.[1]}</span>
      </div>
      <div className="flex-1">
        {tab === 'helpers' ? <Helpers embedded /> : tab === 'crrcall' ? <Crr embedded />
          : !meta ? <Spinner /> : tab === 'fms' ? <FmsGrid meta={meta} />
          : tab === 'ecs' ? <EcsForm />
            : meta.sales[tab] ? <SalesTab key={tab} kind={tab} tab={meta.sales[tab]} />
              : tab === 'client' ? <ClientDetails /> : <Bottleneck />}
      </div>
      {/* sheet-style tab bar at the bottom */}
      <div className="sticky bottom-0 z-20 mt-3 flex gap-1 overflow-x-auto border-t-2 border-[#3949ab] bg-slate-100 px-1 pt-1">
        {TABS.map(([k, label, isNew]) => (
          <button key={k} onClick={() => setSp({ tab: k })}
            className={`whitespace-nowrap rounded-t px-3 py-1.5 text-xs font-bold ${tab === k ? 'bg-[#3949ab] text-white shadow' : isNew ? 'border border-b-0 border-[#1e4d2b] bg-[#b7e1c1] text-slate-900 hover:bg-[#a5d8b1]' : 'border border-b-0 border-slate-400 bg-[#c5c7ee] text-slate-800 hover:bg-[#b7baea]'}`}>{label}</button>
        ))}
      </div>
    </div>
  );
}
