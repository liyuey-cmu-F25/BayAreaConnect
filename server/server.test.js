// Backend integration tests — run with: node --test server/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from './index.js';
import { laParts } from '../src/lib/time.js';

const quiet = () => {};
async function start(dbPath) {
  const app = await createApp({ dbPath, log: quiet });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = (action, args) => fetch(`${base}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, args }) }).then((r) => r.json());
  const state = () => fetch(`${base}/api/state`).then((r) => r.json());
  return { app, base, post, state };
}
const tmp = () => { const d = mkdtempSync(path.join(tmpdir(), 'bat-')); return { dir: d, db: path.join(d, 'test.sqlite') }; };
const today = laParts().date;

test('seeds sample data once and serves it', async () => {
  const t = tmp(); const s = await start(t.db);
  const { shared, version } = await s.state();
  assert.ok(version >= 1);
  assert.equal(shared.shelters.length, 9);
  assert.ok(shared.occurrences.length > 100);
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('pushes a real-time patch to connected browsers', async () => {
  const t = tmp(); const s = await start(t.db);
  const ctrl = new AbortController();
  const res = await fetch(`${s.base}/api/events`, { signal: ctrl.signal });
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  const gotPatch = (async () => {
    for (;;) { const { value, done } = await reader.read(); if (done) return null; buf += dec.decode(value); const m = buf.match(/event: patch\ndata: (.+)\n/); if (m) return JSON.parse(m[1]); }
  })();
  await new Promise((r) => setTimeout(r, 100));
  const out = await s.post('quickUpdateBeds', { shelterId: 'sh-harbor', availableBeds: 5, userId: 'u-elena' });
  assert.equal(out.ok, true);
  const patch = await gotPatch;
  assert.equal(patch.action, 'quickUpdateBeds');
  assert.equal(patch.changes[0].collection, 'shelters');
  assert.equal(patch.changes[0].data.availableBeds, 5);
  ctrl.abort();
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('simultaneous registrations never exceed capacity', async () => {
  const t = tmp(); const s = await start(t.db);
  const { shared } = await s.state();
  const occ = shared.occurrences.find((o) => o.activityId === 'ac-closet' && o.date > today && o.status === 'published');
  const taken = shared.registrations.filter((r) => r.occurrenceId === occ.id).length; // sample participants
  assert.ok(taken < occ.capacity);
  const results = await Promise.all(Array.from({ length: occ.capacity - taken + 5 }, (_, i) => s.post('register', { occurrenceId: occ.id, name: `Person ${i}`, deviceId: `dev-${i}` })));
  assert.equal(results.filter((r) => r.ok).length, occ.capacity - taken);
  assert.ok(results.filter((r) => !r.ok).every((r) => r.reason === 'full'));
  const after = await s.state();
  assert.equal(after.shared.registrations.filter((r) => r.occurrenceId === occ.id).length, occ.capacity);
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('only the registering device can cancel, and device ids stay private', async () => {
  const t = tmp(); const s = await start(t.db);
  const { shared } = await s.state();
  const occ = shared.occurrences.find((o) => o.activityId === 'ac-breakfast' && o.date > today && o.status === 'published');
  const reg = await s.post('register', { occurrenceId: occ.id, name: 'Alex R.', deviceId: 'phone-A' });
  assert.equal(reg.ok, true);
  assert.equal(reg.reg.deviceId, undefined);
  const pub = (await s.state()).shared.registrations.find((r) => r.id === reg.reg.id);
  assert.equal(pub.deviceId, undefined);
  assert.equal((await s.post('cancelRegistration', { regId: reg.reg.id, deviceId: 'phone-B' })).ok, false);
  assert.equal((await s.post('cancelRegistration', { regId: reg.reg.id, deviceId: 'phone-A' })).ok, true);
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('data survives a restart and sample data is not re-seeded over it', async () => {
  const t = tmp();
  let s = await start(t.db);
  await s.post('saveShelter', { shelterId: null, userId: 'u-elena', form: { serviceType: 'Emergency shelter', name: 'Harbor Annex', street: '12 Pier St', city: 'Oakland', zip: '94607', phone: '5105550000', intakeDays: 'Every day', opens: '08:00', closes: '20:00', totalBeds: '10', availableBeds: '4', status: 'open', notes: '', access: '', tags: [] } });
  const v1 = (await s.state()).version;
  await s.app.close();
  s = await start(t.db);
  const { shared, version } = await s.state();
  assert.equal(version, v1);
  assert.equal(shared.shelters.length, 10);
  assert.ok(shared.shelters.some((x) => x.name === 'Harbor Annex'));
  assert.ok(shared.shelters.some((x) => x.id === 'sh-harbor'));
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('rejects unknown actions and unknown users; admin reset needs the key', async () => {
  const t = tmp(); const s = await start(t.db);
  assert.equal((await s.post('dropTables', {})).ok, false);
  assert.equal((await s.post('quickUpdateBeds', { shelterId: 'sh-harbor', availableBeds: 1, userId: 'u-nobody' })).ok, false);
  const r = await fetch(`${s.base}/api/admin/reset`, { method: 'POST', headers: { 'x-admin-key': 'wrong' } });
  assert.equal(r.status, 403);
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});

test('deletes are saved and broadcast like any other change', async () => {
  const t = tmp(); const s = await start(t.db);
  const created = await s.post('createShift', { userId: 'u-elena', form: { title: 'Blanket drive', siteId: 'site-sh-harbor', place: '', date: laParts(Date.now() + 3 * 864e5).date, start: '10:00', end: '12:00', slots: '2', responsibilities: 'Hand out blankets.', arrival: '' } });
  assert.equal(created.ok, true, created.error || JSON.stringify(created.errors));
  const del = await s.post('deleteShift', { shiftId: created.shift.id, userId: 'u-elena' });
  assert.equal(del.ok, true);
  assert.deepEqual(del.changes.filter((c) => c.collection === 'shifts').map((c) => c.op), ['delete']);
  const gone = await s.post('deleteShelter', { shelterId: 'sh-sunny', userId: 'u-sam' });
  assert.equal(gone.ok, true);
  assert.ok(!(await s.state()).shared.shelters.some((x) => x.id === 'sh-sunny'));
  await s.app.close(); rmSync(t.dir, { recursive: true, force: true });
});
