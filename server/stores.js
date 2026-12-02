// Storage adapters for the backend. Both expose the same async interface:
//   isEmpty() · seed(now) · load() → { shared, version, seededAt } · commit(prev, next, now) → { changes, version } · close()
// • Supabase (Postgres) — used when SUPABASE_URL and SUPABASE_SECRET_KEY are set. Run server/supabase/schema.sql once.
// • SQLite (node:sqlite) — the default for local development and tests.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildSeed } from '../src/lib/seed.js';

export const COLLECTIONS = ['users', 'providers', 'shelters', 'sites', 'activities', 'occurrences', 'shifts', 'assignments', 'registrations', 'notices'];

/** Row-level difference between two shared states. */
export function diffShared(prev, next) {
  const changes = [];
  for (const c of COLLECTIONS) {
    const before = new Map(prev[c].map((r) => [r.id, r]));
    const after = new Map(next[c].map((r) => [r.id, r]));
    for (const [id, rec] of after) {
      const old = before.get(id);
      if (!old || (old !== rec && JSON.stringify(old) !== JSON.stringify(rec))) changes.push({ op: 'upsert', collection: c, id, data: rec });
    }
    for (const id of before.keys()) if (!after.has(id)) changes.push({ op: 'delete', collection: c, id });
  }
  return changes;
}

const emptyShared = () => Object.fromEntries(COLLECTIONS.map((c) => [c, []]));
const finish = (shared, meta) => {
  shared.notices.sort((a, b) => b.createdAt - a.createdAt);
  shared.nextRef = Number(meta.nextRef ?? 1043);
  return { shared, version: Number(meta.version ?? 1), seededAt: meta.seededAt ?? null };
};
const seedSummary = (s) => COLLECTIONS.map((c) => `${s[c].length} ${c}`).join(', ');

/* ------------------------------------------------------------------ SQLite */

export function sqliteStore(dbPath, { log = console.log } = {}) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS records (
      collection TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, updated_at INTEGER NOT NULL,
      PRIMARY KEY (collection, id));
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  const getMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
  const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  const upsert = db.prepare(`INSERT INTO records (collection, id, pos, data, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`);
  const del = db.prepare('DELETE FROM records WHERE collection = ? AND id = ?');
  const meta = (k, d) => { const r = getMeta.get(k); return r ? JSON.parse(r.value) : d; };
  const tx = (fn) => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  let pos = Number(meta('pos', 0));

  return {
    name: `SQLite (${path.basename(dbPath)})`,
    async isEmpty() { return db.prepare('SELECT COUNT(*) AS n FROM records').get().n === 0; },
    async seed(now = Date.now()) {
      const s = buildSeed(now);
      tx(() => {
        db.exec('DELETE FROM records');
        COLLECTIONS.forEach((c) => s[c].forEach((rec) => upsert.run(c, rec.id, ++pos, JSON.stringify(rec), now)));
        setMeta.run('pos', JSON.stringify(pos)); setMeta.run('nextRef', JSON.stringify(s.nextRef));
        setMeta.run('version', JSON.stringify(Number(meta('version', 0)) + 1)); setMeta.run('seededAt', JSON.stringify(now));
      });
      log(`[db] seeded sample data (${seedSummary(s)})`);
    },
    async load() {
      const shared = emptyShared();
      for (const row of db.prepare('SELECT collection, data FROM records ORDER BY pos').all()) shared[row.collection]?.push(JSON.parse(row.data));
      return finish(shared, { nextRef: meta('nextRef'), version: meta('version'), seededAt: meta('seededAt') });
    },
    async commit(prev, next, now = Date.now()) {
      const changes = diffShared(prev, next);
      if (!changes.length && prev.nextRef === next.nextRef) return { changes, version: null };
      const version = tx(() => {
        for (const ch of changes) { if (ch.op === 'upsert') upsert.run(ch.collection, ch.id, ++pos, JSON.stringify(ch.data), now); else del.run(ch.collection, ch.id); }
        const v = Number(meta('version', 1)) + 1;
        setMeta.run('version', JSON.stringify(v)); setMeta.run('nextRef', JSON.stringify(next.nextRef)); setMeta.run('pos', JSON.stringify(pos));
        return v;
      });
      return { changes, version };
    },
    async close() { db.close(); },
  };
}

/* ------------------------------------------------------------------ Supabase (Postgres via PostgREST) */

export function supabaseStore({ url, key, log = console.log, fetchImpl = fetch }) {
  const base = url.replace(/\/$/, '');
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  const call = async (p, opts = {}) => {
    const r = await fetchImpl(`${base}${p}`, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
    const text = await r.text();
    if (!r.ok) {
      let msg = text; try { msg = JSON.parse(text).message || text; } catch { /* plain text */ }
      const err = new Error(`Supabase ${r.status}: ${msg}`); err.status = r.status; throw err;
    }
    return text ? JSON.parse(text) : null;
  };
  const rpc = (args) => call('/rest/v1/rpc/bat_apply', { method: 'POST', body: JSON.stringify(args) });
  let pos = 0; let version = 0;

  return {
    name: `Supabase (${new URL(base).host})`,
    async check() {
      try { await call('/rest/v1/bat_records?select=id&limit=1'); await call('/rest/v1/bat_meta?select=key&limit=1'); return { ok: true }; } catch (e) {
        return { ok: false, error: e.status === 404 ? 'Tables not found. Run server/supabase/schema.sql once in the Supabase SQL Editor.' : e.message };
      }
    },
    async isEmpty() { return (await call('/rest/v1/bat_records?select=id&limit=1')).length === 0; },
    async seed(now = Date.now()) {
      const s = buildSeed(now);
      const metaRows = await call('/rest/v1/bat_meta?select=key,value');
      const v = Number(metaRows.find((m) => m.key === 'version')?.value ?? 0) + 1;
      pos = 0;
      const upserts = COLLECTIONS.flatMap((c) => s[c].map((rec) => ({ collection: c, id: rec.id, pos: ++pos, data: rec })));
      const empty = (await call('/rest/v1/bat_records?select=id&limit=1')).length === 0;
      // Only clear the table for a deliberate reset; a first-time seed on an empty table needs no delete.
      await rpc({ p_upserts: upserts, p_deletes: [], p_meta: { pos, version: v, nextRef: s.nextRef, seededAt: now }, p_reset: !empty });
      version = v;
      log(`[db] seeded sample data into Supabase (${seedSummary(s)})`);
    },
    async load() {
      const shared = emptyShared();
      for (let from = 0; ; from += 1000) { // PostgREST returns at most 1000 rows per request
        const rows = await call(`/rest/v1/bat_records?select=collection,data&order=pos.asc&offset=${from}&limit=1000`);
        rows.forEach((row) => shared[row.collection]?.push(row.data));
        if (rows.length < 1000) break;
      }
      const meta = Object.fromEntries((await call('/rest/v1/bat_meta?select=key,value')).map((m) => [m.key, m.value]));
      pos = Number(meta.pos ?? 0); version = Number(meta.version ?? 1);
      return finish(shared, meta);
    },
    async commit(prev, next) {
      const changes = diffShared(prev, next);
      if (!changes.length && prev.nextRef === next.nextRef) return { changes, version: null };
      let p = pos;
      const upserts = changes.filter((c) => c.op === 'upsert').map((c) => ({ collection: c.collection, id: c.id, pos: ++p, data: c.data }));
      const deletes = changes.filter((c) => c.op === 'delete').map((c) => ({ collection: c.collection, id: c.id }));
      const v = version + 1;
      await rpc({ p_upserts: upserts, p_deletes: deletes, p_meta: { pos: p, version: v, nextRef: next.nextRef } }); // one transaction
      pos = p; version = v; // only advance after the database confirmed the write
      return { changes, version: v };
    },
    async close() {},
  };
}
