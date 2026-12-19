// Which portal this is: 'live' (production), 'test' or 'local' (dev). Asked once from /api/health.
import { useEffect, useState } from 'react';
import { api } from './api';

let cached = null;
const load = () => (cached ||= api('/health').then((h) => h.env || 'local').catch(() => 'local'));

export function useEnv() {
  const [env, setEnv] = useState(null); // null while loading
  useEffect(() => { let on = true; load().then((e) => on && setEnv(e)); return () => { on = false; }; }, []);
  return env;
}

/** Helper Sheets and Settings → Rules are shown on the production portal only. */
export const prodOnly = (env) => env === 'live';
