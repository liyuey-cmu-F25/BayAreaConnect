// App state.
// • Local mode (no VITE_API_URL): everything lives in this browser's localStorage, seeded with sample data.
// • Server mode (VITE_API_URL set): shelters, activities, shifts, registrations… come from the backend and
//   update in real time over Server-Sent Events. Only device-specific things (who is signed in, saved items,
//   my registrations, drafts, last search) stay in localStorage.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildSeed, SEED_VERSION, withSampleParticipants } from './seed.js';
import * as rules from './rules.js';

const KEY = 'bat-state-v1';
const LOCAL_KEY = 'bat-local-v1';
const CACHE_KEY = 'bat-shared-cache-v1';
const RAW_API = import.meta.env.VITE_API_URL;
export const SERVER_MODE = RAW_API != null && String(RAW_API).trim() !== '';
const API = SERVER_MODE ? (String(RAW_API).trim() === '/' ? '' : String(RAW_API).trim().replace(/\/$/, '')) : '';

const COLLECTIONS = ['users', 'providers', 'shelters', 'sites', 'activities', 'occurrences', 'shifts', 'assignments', 'registrations', 'notices'];
const LOCAL_DEFAULT = { session: { userId: null }, myRegs: [], saved: { shelters: [], events: [] }, drafts: {}, lastSearch: null, lastQuery: null };
const pickLocal = (s) => Object.fromEntries(Object.keys(LOCAL_DEFAULT).map((k) => [k, s[k] ?? LOCAL_DEFAULT[k]]));
const pickShared = (s) => ({ ...Object.fromEntries(COLLECTIONS.map((c) => [c, s[c]])), nextRef: s.nextRef });

const ACTION_NAMES = new Map([
  [rules.register, 'register'], [rules.cancelRegistration, 'cancelRegistration'], [rules.signUp, 'signUp'], [rules.withdraw, 'withdraw'],
  [rules.checkIn, 'checkIn'], [rules.undoCheckIn, 'undoCheckIn'], [rules.saveShelter, 'saveShelter'], [rules.quickUpdateBeds, 'quickUpdateBeds'],
  [rules.publishActivity, 'publishActivity'], [rules.updateOccurrence, 'updateOccurrence'], [rules.dismissNotice, 'dismissNotice'],
  [rules.deleteShelter, 'deleteShelter'], [rules.deleteActivity, 'deleteActivity'], [rules.createShift, 'createShift'], [rules.updateShift, 'updateShift'], [rules.deleteShift, 'deleteShift'],
]);

const Ctx = createContext(null);
const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

function deviceId() {
  let id = null;
  try { id = localStorage.getItem('bat-device'); } catch { /* ignore */ }
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `d-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    try { localStorage.setItem('bat-device', id); } catch { /* ignore */ }
  }
  return id;
}

function loadInitial() {
  if (!SERVER_MODE) {
    const s = readJSON(KEY);
    return s && s.version === SEED_VERSION ? withSampleParticipants(s) : buildSeed();
  }
  // Server mode: start from the last copy we saw (works offline) or sample data until the server answers.
  const local = { ...LOCAL_DEFAULT, ...(readJSON(LOCAL_KEY) || {}) };
  const cache = readJSON(CACHE_KEY);
  const shared = cache?.shared || pickShared(buildSeed());
  return { ...shared, ...local, version: SEED_VERSION };
}

function applyChanges(state, changes, nextRef) {
  const next = { ...state };
  const touched = new Set(changes.map((c) => c.collection));
  touched.forEach((c) => { next[c] = [...(state[c] || [])]; });
  for (const ch of changes) {
    const arr = next[ch.collection];
    const i = arr.findIndex((r) => r.id === ch.id);
    if (ch.op === 'delete') { if (i >= 0) arr.splice(i, 1); } else if (i >= 0) arr[i] = ch.data;
    else if (ch.collection === 'notices') arr.unshift(ch.data);
    else arr.push(ch.data);
  }
  if (nextRef != null) next.nextRef = nextRef;
  return next;
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(loadInitial);
  const ref = useRef(state);
  ref.current = state;
  const versionRef = useRef(SERVER_MODE ? (readJSON(CACHE_KEY)?.version ?? 0) : 0);
  const [sync, setSync] = useState(SERVER_MODE ? (readJSON(CACHE_KEY) ? 'cached' : 'connecting') : 'local');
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

  // Persist
  useEffect(() => {
    if (!SERVER_MODE) { writeJSON(KEY, state); return; }
    writeJSON(LOCAL_KEY, pickLocal(state));
    if (versionRef.current) writeJSON(CACHE_KEY, { version: versionRef.current, shared: pickShared(state) });
  }, [state]);

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, []);

  /* ---------- server mode: snapshot + live patches ---------- */
  const commitShared = useCallback((fn) => setState((s) => { const n = fn(s); ref.current = n; return n; }), []);
  const refetch = useCallback(async () => {
    const r = await fetch(`${API}/api/state`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`state ${r.status}`);
    const { version, shared } = await r.json();
    versionRef.current = version;
    commitShared((s) => ({ ...s, ...shared }));
    setSync('live');
  }, [commitShared]);
  const applyPatch = useCallback((p) => {
    if (!p || p.version == null || p.version <= versionRef.current) return; // already have it
    if (p.version !== versionRef.current + 1) { refetch().catch(() => setSync('offline')); return; } // missed one: resync
    versionRef.current = p.version;
    commitShared((s) => applyChanges(s, p.changes || [], p.nextRef));
  }, [commitShared, refetch]);

  useEffect(() => {
    if (!SERVER_MODE) return undefined;
    let es; let closed = false;
    const connect = () => {
      es = new EventSource(`${API}/api/events`);
      es.addEventListener('hello', (e) => {
        const { version } = JSON.parse(e.data);
        if (version !== versionRef.current) refetch().catch(() => setSync('offline')); else setSync('live');
      });
      es.addEventListener('patch', (e) => applyPatch(JSON.parse(e.data)));
      es.addEventListener('reset', () => refetch().catch(() => setSync('offline')));
      es.onerror = () => { if (!closed) setSync((s) => (s === 'live' ? 'reconnecting' : s === 'connecting' ? 'offline' : s)); };
    };
    connect();
    return () => { closed = true; es?.close(); };
  }, [applyPatch, refetch]);

  /**
   * Run a business rule. Local mode: applied here. Server mode: sent to the backend, which applies the same
   * rule authoritatively and broadcasts the change. Always returns a Promise of the rule's result.
   */
  const run = useCallback(async (fn, args) => {
    if (!SERVER_MODE) {
      const res = fn(ref.current, args, Date.now());
      if (res && res.ok && res.state) { ref.current = res.state; setState(res.state); }
      return res;
    }
    const action = ACTION_NAMES.get(fn);
    if (!action) return { ok: false, error: 'This action is not available.' };
    let res;
    try {
      const r = await fetch(`${API}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, args: { ...args, deviceId: deviceId() } }) });
      res = await r.json();
    } catch {
      return { ok: false, error: 'We couldn’t reach the server, so nothing was saved. Check your connection and try again.' };
    }
    if (res.ok) {
      applyPatch({ version: res.version, changes: res.changes, nextRef: res.nextRef });
      // Device-only side effects
      if (action === 'register' && res.reg) commitShared((s) => ({ ...s, myRegs: [res.reg.id, ...s.myRegs] }));
      if (action === 'cancelRegistration' && res.reg) commitShared((s) => ({ ...s, myRegs: s.myRegs.filter((x) => x !== res.reg.id) }));
      if (action === 'publishActivity') commitShared((s) => { const d = { ...s.drafts }; delete d[args.userId]; return { ...s, drafts: d }; });
    }
    return res;
  }, [applyPatch, commitShared]);

  const update = useCallback((fn) => setState((s) => { const n = fn(s); ref.current = n; return n; }), []);
  const reset = useCallback(() => {
    if (SERVER_MODE) { // shared data belongs to everyone: only this device's items are cleared
      const n = { ...ref.current, ...LOCAL_DEFAULT, session: ref.current.session };
      ref.current = n; setState(n); return;
    }
    const s = buildSeed(); s.session = ref.current.session; ref.current = s; setState(s);
  }, []);

  const value = useMemo(() => ({
    state, run, update, reset, now, user: rules.currentUser(state),
    offline: !online || simOffline || (SERVER_MODE && sync === 'offline'), simOffline, setSimOffline,
    guard, setGuard, pendingNav, setPendingNav, serverMode: SERVER_MODE, sync,
  }), [state, run, update, reset, now, online, simOffline, guard, pendingNav, sync]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
