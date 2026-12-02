// Live check against the Supabase project in .env:  npm run test:supabase
// Verifies schema, seeding, saving, real-time push and persistence — then UNDOES its test changes so the
// sample data is left as it was (only the registration-number counter moves forward).
import assert from 'node:assert/strict';
import { createApp, storeFromEnv } from './index.js';
import { shelterToForm } from '../src/lib/rules.js';

const step = (m) => console.log(`✔ ${m}`);
const quiet = () => {};

const app = await createApp({ log: (...a) => console.log('  ', ...a) });
assert.match(app.store.name, /^Supabase/, 'SUPABASE_URL / SUPABASE_SECRET_KEY are not set — this check needs Supabase.');
step(`connected to ${app.store.name}; schema present; ${app.shared.shelters.length} shelters, ${app.shared.occurrences.length} occurrences, ${app.shared.registrations.length} registrations`);

await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
const post = (action, args) => fetch(`${base}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, args }) }).then((r) => r.json());

// Listen for live patches like a browser would
const ctrl = new AbortController();
const es = await fetch(`${base}/api/events`, { signal: ctrl.signal });
const reader = es.body.getReader(); const dec = new TextDecoder(); let buf = ''; const patches = [];
(async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value); let m; while ((m = buf.match(/event: patch\ndata: (.+)\n\n/))) { patches.push(JSON.parse(m[1])); buf = buf.slice(m.index + m[0].length); } } } catch { /* aborted */ } })();
await new Promise((r) => setTimeout(r, 150));

const harbor = app.shared.shelters.find((s) => s.id === 'sh-harbor');
const before = harbor.availableBeds;
const target = before === 3 ? 4 : 3;
let r = await post('quickUpdateBeds', { shelterId: 'sh-harbor', availableBeds: target, userId: 'u-elena' });
assert.equal(r.ok, true, r.error);
await new Promise((res) => setTimeout(res, 200));
assert.ok(patches.some((p) => p.action === 'quickUpdateBeds'), 'no real-time patch received');
step(`update saved and pushed live (Harbor House beds ${before} → ${target})`);

const fresh = storeFromEnv({ log: quiet });
let loaded = await fresh.load();
assert.equal(loaded.shared.shelters.find((s) => s.id === 'sh-harbor').availableBeds, target);
step('update is persisted in Supabase (read back by a separate connection)');

const occ = app.shared.occurrences.find((o) => o.status === 'published' && `${o.date}T${o.end}` > new Date().toISOString().slice(0, 16) && o.capacity > app.shared.registrations.filter((x) => x.occurrenceId === o.id).length);
r = await post('register', { occurrenceId: occ.id, name: 'Supabase check', deviceId: 'supabase-check' });
assert.equal(r.ok, true, r.error);
loaded = await fresh.load();
assert.ok(loaded.shared.registrations.some((x) => x.id === r.reg.id), 'registration not persisted');
step(`registration created and persisted (${r.reg.ref})`);

const c = await post('cancelRegistration', { regId: r.reg.id, deviceId: 'supabase-check' });
assert.equal(c.ok, true, c.error);
// Restore the full original record (status included), not just the count — a quick update would re-derive status.
r = await post('saveShelter', { shelterId: 'sh-harbor', userId: 'u-elena', form: shelterToForm(harbor) });
assert.equal(r.ok, true, r.error);
loaded = await fresh.load();
assert.ok(!loaded.shared.registrations.some((x) => x.name === 'Supabase check'));
const h2 = loaded.shared.shelters.find((x) => x.id === 'sh-harbor');
assert.deepEqual([h2.availableBeds, h2.status], [harbor.availableBeds, harbor.status], 'Harbor House not restored exactly');
step('test changes undone — sample data left as it was');

ctrl.abort();
await app.close();
console.log('\nSupabase backend works ✔');
