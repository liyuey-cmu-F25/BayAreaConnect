// Front-end persistence (no back-end): app state lives in localStorage on this device.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildSeed, SEED_VERSION } from './seed.js';
import { currentUser } from './rules.js';

const KEY = 'bat-state-v1';
const Ctx = createContext(null);

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.version === SEED_VERSION) return s;
  } catch { /* storage blocked or corrupted: fall back to seed */ }
  return buildSeed();
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(load);
  const ref = useRef(state);
  ref.current = state;
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [simOffline, setSimOffline] = useState(false);
  const [now, setNow] = useState(Date.now());
  // Unsaved-changes guard: a form sets a message while it has unpublished edits; navigation asks first.
  const [guard, setGuard] = useState(null);
  const [pendingNav, setPendingNav] = useState(null);
  useEffect(() => {
    if (!guard) return undefined;
    const h = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [guard]);

  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }, [state]);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, []);

  /** Run a pure rule `(state, args, now) => {ok, state}`; commits state on success and returns the result. */
  const run = useCallback((fn, args) => {
    const res = fn(ref.current, args, Date.now());
    if (res && res.ok && res.state) { ref.current = res.state; setState(res.state); }
    return res;
  }, []);
  const update = useCallback((fn) => setState((s) => { const n = fn(s); ref.current = n; return n; }), []);
  const reset = useCallback(() => { const s = buildSeed(); s.session = ref.current.session; ref.current = s; setState(s); }, []);

  const value = useMemo(() => ({
    state, run, update, reset, now, user: currentUser(state),
    offline: !online || simOffline, simOffline, setSimOffline,
    guard, setGuard, pendingNav, setPendingNav,
  }), [state, run, update, reset, now, online, simOffline, guard, pendingNav]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
