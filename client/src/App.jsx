import { Routes, Route, Navigate } from 'react-router-dom';
import { auth } from './api';
import { ConfigProvider } from './config';
import { Toaster } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Looker from './pages/Looker';
import Deck from './pages/Deck';
import RecordDetail from './pages/RecordDetail';
import Settings from './pages/Settings';
import Guide from './pages/Guide';
import Fms31 from './pages/Fms31';
import Helpers from './pages/Helpers';
import { useEnv, prodOnly } from './env';

// Helper Sheets: production portal only (Dev / Test go back to the Dashboard)
function ProdOnly({ children }) {
  const env = useEnv();
  if (env === null) return null;
  return prodOnly(env) ? children : <Navigate to="/" replace />;
}

function Private({ children }) {
  return auth.token ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <ConfigProvider>
      <Toaster />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Private><Layout /></Private>}>
          <Route index element={<Deck />} />
          <Route path="looker" element={<Looker />} />
          <Route path="deck" element={<Navigate to="/" replace />} />
          <Route path="helpers" element={<ProdOnly><Helpers /></ProdOnly>} />
          <Route path="p/:process" element={<Navigate to="/fms" replace />} />
          <Route path="p/:process/:id" element={<RecordDetail />} />
          <Route path="guide" element={<Guide />} />
          <Route path="fms" element={<Fms31 />} />
          <Route path="sales" element={<Navigate to="/fms?tab=so" replace />} />
          <Route path="reports" element={<Navigate to="/fms?tab=bottleneck" replace />} />
          <Route path="dealers" element={<Navigate to="/fms?tab=client" replace />} />
          <Route path="settings" element={auth.user?.role === 'admin' ? <Settings /> : <Navigate to="/" />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ConfigProvider>
  );
}
