// Bay Area Together — backend API with real-time updates.
//
// • Database: Supabase Postgres when SUPABASE_URL + SUPABASE_SECRET_KEY are set (run server/supabase/schema.sql once),
//   otherwise SQLite (node:sqlite). Every shelter, activity, occurrence, shift, assignment, registration and notice
//   is its own row.
// • Business rules: the SAME pure functions as the front end (src/lib/rules.js) run here, ONE action at a time
//   (queued), so capacity checks ("never exceed capacity", "check in exactly once") can't race.
// • Real time: Server-Sent Events. After each create / update / delete is saved, the changed rows are pushed
//   to every connected browser as a versioned patch.
// • Sample data: seeded only when the database is empty and never wiped automatically.
//   POST /api/admin/reset (header x-admin-key: ADMIN_KEY) restores fresh sample data on purpose.
//
// Configuration: environment variables or a `.env` file (see .env.example).
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rules from '../src/lib/rules.js';
import { COLLECTIONS, sqliteStore, supabaseStore } from './stores.js';
import { withSampleParticipants } from '../src/lib/seed.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of [path.join(ROOT, '.env'), path.join(ROOT, 'server', '.env')]) {
  if (existsSync(f)) { try { process.loadEnvFile(f); } catch { /* ignore malformed .env */ } }
}
const env = process.env;
const PORT = Number(env.PORT || 8787);
const HOST = env.HOST || '0.0.0.0';
const ALLOW_ORIGINS = (env.ALLOW_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean);
const SERVE_DIST = env.SERVE_DIST !== 'false';
const DIST = path.join(ROOT, 'dist');

// Actions a browser may request. Each maps to a pure rule `(state, args, now) => { ok, state, ... }`.
export const ACTIONS = {
  register: rules.register,
  cancelRegistration: rules.cancelRegistration,
  signUp: rules.signUp,
  withdraw: rules.withdraw,
  checkIn: rules.checkIn,
  undoCheckIn: rules.undoCheckIn,
  saveShelter: rules.saveShelter,
  quickUpdateBeds: rules.quickUpdateBeds,
  publishActivity: rules.publishActivity,
  updateOccurrence: rules.updateOccurrence,
  dismissNotice: rules.dismissNotice,
  deleteShelter: rules.deleteShelter,
  deleteActivity: rules.deleteActivity,
  createShift: rules.createShift,
  updateShift: rules.updateShift,
  deleteShift: rules.deleteShift,
};

export function storeFromEnv({ log = console.log, dbPath } = {}) {
  const provider = (env.DB_PROVIDER || (env.SUPABASE_URL && env.SUPABASE_SECRET_KEY ? 'supabase' : 'sqlite')).toLowerCase();
  if (provider === 'supabase' && !dbPath) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) throw new Error('DB_PROVIDER=supabase needs SUPABASE_URL and SUPABASE_SECRET_KEY.');
    return supabaseStore({ url: env.SUPABASE_URL, key: env.SUPABASE_SECRET_KEY, log });
  }
  return sqliteStore(path.resolve(ROOT, dbPath || env.DB_PATH || 'server/data/bay-area-together.sqlite'), { log });
}

// Registrations carry a private deviceId (proves who may cancel). It never leaves the server.
const publicRecord = (c, rec) => {
  if (c !== 'registrations' || !rec || !('deviceId' in rec)) return rec;
  const { deviceId, ...rest } = rec; // eslint-disable-line no-unused-vars
  return rest;
};
const publicShared = (shared) => ({ ...shared, registrations: shared.registrations.map((r) => publicRecord('registrations', r)) });
const publicChanges = (changes) => changes.map((ch) => (ch.op === 'upsert' ? { ...ch, data: publicRecord(ch.collection, ch.data) } : ch));

export async function createApp({ store, dbPath, log = console.log, adminKey = env.ADMIN_KEY || '' } = {}) {
  store = store || storeFromEnv({ log, dbPath });
  if (store.check) {
    const c = await store.check();
    if (!c.ok) throw new Error(`[db] ${store.name}: ${c.error}`);
  }
  if (await store.isEmpty()) await store.seed(); // sample data only when empty — existing data is never replaced
  let { shared, version } = await store.load();
  const clients = new Set();
  let queue = Promise.resolve(); // one action at a time

  const broadcast = (event, payload) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of clients) res.write(msg);
  };

  async function applyNow(name, args, now) {
    const fn = ACTIONS[name];
    if (!fn) return { status: 400, body: { ok: false, error: `Unknown action “${name}”.` } };
    if (args.userId && !shared.users.some((u) => u.id === args.userId)) return { status: 403, body: { ok: false, error: 'Unknown user. Sign in again.' } };
    const full = { ...shared, myRegs: [], drafts: {}, session: { userId: args.userId || null }, saved: { shelters: [], events: [] } };
    let res;
    try { res = fn(full, args, now); } catch (e) { log('[action error]', name, e); return { status: 500, body: { ok: false, error: 'Something went wrong on the server. Nothing was changed.' } }; }
    const { state: nextFull, ...result } = res || {};
    if (result.reg) result.reg = publicRecord('registrations', result.reg);
    if (!res?.ok || !nextFull) return { status: 200, body: { ...result, ok: !!res?.ok, version } };
    const next = Object.fromEntries(COLLECTIONS.map((c) => [c, nextFull[c]]));
    next.nextRef = nextFull.nextRef;
    let saved;
    try { saved = await store.commit(shared, next, now); } catch (e) {
      log('[db error]', e.message);
      return { status: 503, body: { ok: false, error: 'We couldn’t save that right now, so nothing was changed. Please try again.' } };
    }
    shared = next;
    if (saved.version) {
      version = saved.version;
      broadcast('patch', { version, nextRef: shared.nextRef, changes: publicChanges(saved.changes), action: name });
    }
    return { status: 200, body: { ...result, ok: true, version, nextRef: shared.nextRef, changes: publicChanges(saved.changes) } };
  }
  const apply = (name, args = {}, now) => {
    const p = queue.then(() => applyNow(name, args, now ?? Date.now()));
    queue = p.catch(() => {});
    return p;
  };

  // Sample history: sample events' dates that have ended get attendance and volunteers (only dates with none,
  // so real data is never changed). Runs at start-up and hourly, as a normal queued, broadcast change.
  async function fillHistory() {
    const now = Date.now();
    const next = withSampleParticipants(shared, now);
    if (next === shared) return;
    const saved = await store.commit(shared, next, now);
    shared = next;
    if (saved.version) {
      version = saved.version;
      broadcast('patch', { version, nextRef: shared.nextRef, changes: publicChanges(saved.changes), action: 'sampleHistory' });
    }
    log(`[history] filled ${saved.changes.length} past attendance records`);
  }
  const maintain = () => {
    const p = queue.then(fillHistory).catch((e) => log('[history error]', e.message));
    queue = p;
    return p;
  };
  let timer = null;
  if (env.SAMPLE_HISTORY !== 'false') {
    await maintain();
    timer = setInterval(maintain, 3600000);
    timer.unref?.();
  }

  const reset = () => {
    const p = queue.then(async () => { await store.seed(); ({ shared, version } = await store.load()); broadcast('reset', { version }); });
    queue = p.catch(() => {});
    return p;
  };

  const cors = (req, res) => {
    const origin = req.headers.origin;
    const allowed = ALLOW_ORIGINS.includes('*') ? '*' : (origin && ALLOW_ORIGINS.includes(origin) ? origin : ALLOW_ORIGINS[0]);
    res.setHeader('Access-Control-Allow-Origin', allowed || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-admin-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  };
  const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 1_000_000) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      cors(req, res);
      if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
      if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true, version, clients: clients.size, db: store.name });
      if (req.method === 'GET' && url.pathname === '/api/state') return json(res, 200, { version, shared: publicShared(shared) });
      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        res.write(`retry: 3000\nevent: hello\ndata: ${JSON.stringify({ version })}\n\n`);
        clients.add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); });
        return undefined;
      }
      if (req.method === 'POST' && url.pathname === '/api/action') {
        let body;
        try { body = await readBody(req); } catch { return json(res, 400, { ok: false, error: 'Invalid request.' }); }
        const out = await apply(String(body.action || ''), body.args && typeof body.args === 'object' ? body.args : {});
        return json(res, out.status, out.body);
      }
      if (req.method === 'POST' && url.pathname === '/api/admin/reset') {
        if (!adminKey || req.headers['x-admin-key'] !== adminKey) return json(res, 403, { ok: false, error: 'Admin key required.' });
        await reset();
        return json(res, 200, { ok: true, version });
      }
      return json(res, 404, { ok: false, error: 'Not found.' });
    }
    // Optional: serve the built front end from the same origin.
    if (SERVE_DIST && existsSync(DIST) && req.method === 'GET') {
      let file = path.join(DIST, decodeURIComponent(url.pathname));
      if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
      return undefined;
    }
    res.writeHead(404); res.end('Not found');
    return undefined;
  });

  return {
    server, apply, reset, store,
    get version() { return version; },
    get shared() { return shared; },
    close: () => new Promise((r) => { if (timer) clearInterval(timer); for (const c of clients) c.end(); server.close(async () => { await store.close(); r(); }); }),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createApp().then((app) => {
    app.server.listen(PORT, HOST, () => console.log(`[api] Bay Area Together backend on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT} · database: ${app.store.name}`));
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
