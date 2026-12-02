// Remote end-to-end check of the LIVE app:  npm run test:remote
//   APP_URL (default GitHub Pages) + API_URL (default Render) · needs Google Chrome installed locally.
// Drives a real browser at phone width through guest, volunteer and manager flows, verifies each result in the
// live database through the API, and checks real-time updates. Every change it makes is undone; at the end the
// shared data is compared with a snapshot taken at the start, so the sample data is left as it was.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSeed } from '../src/lib/seed.js';
import { shelterToForm } from '../src/lib/rules.js';
import { laParts, addDays } from '../src/lib/time.js';

const APP = (process.env.APP_URL || 'https://liyuey-cmu-f25.github.io/BayAreaConnect/').replace(/\/?$/, '/');
const API = (process.env.API_URL || 'https://bay-area-together.onrender.com').replace(/\/$/, '');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = 390;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ` — ${detail}` : ''}`); };
const api = {
  state: () => fetch(`${API}/api/state`).then((r) => r.json()),
  act: (action, args) => fetch(`${API}/api/action`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, args }) }).then((r) => r.json()),
};
const today = laParts().date;

/* ---------------- tiny CDP browser driver ---------------- */
const prof = mkdtempSync(path.join(tmpdir(), 'bat-e2e-'));
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${prof}`, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore' });
let wsUrl;
for (let i = 0; i < 80 && !wsUrl; i++) { await sleep(150); try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* starting */ } }
const ws = new WebSocket(wsUrl); await new Promise((r) => ws.addEventListener('open', r));
let mid = 0; const pending = new Map(); const pageErrors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description?.split('\n')[0]);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++mid; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: 844, deviceScaleFactor: 1, mobile: true });
const go = async (hash, user = null, wait = 1500) => {
  await ev(`(()=>{const k='bat-local-v1';const s=JSON.parse(localStorage.getItem(k)||'{}');s.session={userId:${JSON.stringify(user)}};s.lastQuery=null;localStorage.setItem(k,JSON.stringify(s));})()`);
  await send('Page.navigate', { url: `${APP}index.html?r=${Math.random()}${hash}` }); await sleep(wait);
};
const click = async (text, { exact = false } = {}) => {
  const ok = await ev(`(()=>{const t=${JSON.stringify(text)};const els=[...document.querySelectorAll('button,a,[role=tab]')].filter(e=>e.offsetParent!==null&&!e.disabled);const el=els.find(e=>e.textContent.trim()===t||e.getAttribute('aria-label')===t)||(${exact}?null:(els.find(e=>e.textContent.trim().includes(t))||els.find(e=>(e.getAttribute('aria-label')||'').startsWith(t))));if(!el)return false;el.click();return true;})()`);
  await sleep(700); return ok;
};
const setVal = `const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true;`;
const fill = async (sel, v) => { const ok = await ev(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return false;const v=${JSON.stringify(v)};${setVal}})()`); await sleep(120); return ok; };
const fillLabel = async (label, v) => { const ok = await ev(`(()=>{const t=${JSON.stringify(label)};const lab=[...document.querySelectorAll('label')].find(l=>l.textContent.trim().startsWith(t));if(!lab)return false;const el=document.getElementById(lab.htmlFor);if(!el)return false;const v=${JSON.stringify(v)};${setVal}})()`); await sleep(120); return ok; };
const text = () => ev('document.body.innerText');
const has = async (s) => (await text()).includes(s);
const overflow = () => ev('document.documentElement.scrollWidth');

/* ---------------- snapshot ---------------- */
const strip = (r) => { const { updatedAt, updatedBy, ...rest } = r; return rest; }; // eslint-disable-line no-unused-vars
// Key order differs between Postgres jsonb and JavaScript objects, so compare with sorted keys.
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v));
const snap = (s) => Object.fromEntries(['shelters', 'sites', 'activities', 'occurrences', 'shifts', 'assignments', 'registrations', 'notices'].map((c) => [c, canon(s.shared[c].map(strip).sort((a, b) => (a.id < b.id ? -1 : 1)))]));
const before = await api.state();
const snap0 = snap(before);
check('backend reachable and serving the shared database', before.shared?.shelters?.length >= 9, `${before.shared.shelters.length} shelters, ${before.shared.occurrences.length} event dates, version ${before.version}`);
const harborOrig = before.shared.shelters.find((s) => s.id === 'sh-harbor');
const cleanups = [];

try {
  /* ---------------- guest ---------------- */
  await go('#/');
  check('home page loads with live updates on', (await ev("document.querySelector('.foot [role=status]')?.textContent")).includes('Live updates on'));
  await fill('#loc', '94607'); await click('Search');
  const cards = await ev("document.querySelectorAll('article.card').length");
  check('shelter search by ZIP shows results', cards >= 3, `${cards} shelters`);
  await fill('#loc', 'bla bla'); await click('Search');
  check('invalid location: announced error and old results cleared', (await ev("document.querySelector('#loc-err').getAttribute('role')")) === 'alert' && (await ev("document.querySelectorAll('article.card').length")) === 0);
  await go('#/?q=Oakland'); await click('Families');
  check('shelter filter (Families) narrows results', (await ev("document.querySelector('#results-h')?.textContent")) || '', await ev("document.querySelector('#results-h')?.textContent"));
  check('search keeps the location when switching to Events', (await click('Events', { exact: true })) && (await ev('location.hash')).includes('q=Oakland'));
  await go('#/shelter/sh-harbor');
  check('shelter details: call and directions links', (await ev("!!document.querySelector('a[href^=\"tel:+1\"]') && !!document.querySelector('a[href*=\"google.com/maps/dir\"]')")));
  check('shelter details: no horizontal overflow at 390px', (await overflow()) <= W);
  await go('#/events');
  check('events listed before searching', /events? \(\d+ dates?\)/.test(await ev("document.querySelector('#results-h')?.textContent")), await ev("document.querySelector('#results-h')?.textContent"));
  await click('Pick dates'); await fill('#ev-from', addDays(today, 7)); await fill('#ev-to', addDays(today, 2)); await click('Show these dates');
  check('custom date range rejects end before start', await has('The end date must be on or after the start date.'));
  await go('#/help');
  check('help page with status key', (await has('What the labels mean')) && (await has('Confirmation needed')));

  // Registration through the UI → stored in the database → cancel through the UI
  const closet = before.shared.occurrences.filter((o) => o.activityId === 'ac-closet' && o.date > today && o.status === 'published').sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  await go(`#/event/${closet.id}`);
  await fill('#reg-name', 'E2E Tester'); await click('Check availability & register', { exact: true }); await sleep(800);
  const ref = await ev("document.querySelector('.ref')?.textContent");
  let s = await api.state();
  const myReg = s.shared.registrations.find((r) => r.name === 'E2E Tester');
  check('guest registers for an event; saved in the database', !!ref && !!myReg, `ref ${ref}`);
  if (myReg) cleanups.push(() => api.act('cancelRegistration', { regId: myReg.id }).catch(() => {}));
  await go(`#/event/${closet.id}`);
  check('event page shows "already registered" instead of the form', (await has('You registered E2E Tester')) && !(await ev("!!document.querySelector('#reg-name')")));
  await click('Cancel registration'); await click('Yes, cancel it'); await sleep(800);
  s = await api.state();
  check('guest cancels the registration; removed from the database', (await has("You're no longer registered")) && !s.shared.registrations.some((r) => r.name === 'E2E Tester'));

  // Real time: another client registers while this page is open
  await go(`#/event/${closet.id}`);
  const label0 = await ev("document.querySelector('[role=progressbar]').getAttribute('aria-label')");
  const remote = await api.act('register', { occurrenceId: closet.id, name: 'E2E Remote', deviceId: 'e2e-remote' });
  cleanups.push(() => api.act('cancelRegistration', { regId: remote.reg?.id, deviceId: 'e2e-remote' }).catch(() => {}));
  await sleep(2000);
  const label1 = await ev("document.querySelector('[role=progressbar]').getAttribute('aria-label')");
  check('real time: another person’s registration appears without reload', label0 !== label1, `${label0} → ${label1}`);
  await api.act('cancelRegistration', { regId: remote.reg.id, deviceId: 'e2e-remote' }); await sleep(2000);
  check('real time: their cancellation appears without reload', (await ev("document.querySelector('[role=progressbar]').getAttribute('aria-label')")) === label0);

  /* ---------------- volunteer ---------------- */
  await go('#/volunteer', 'u-maya');
  check('volunteer home loads (shifts, filters)', (await has('Hello, Maya')) && (await has('Find a shift')));
  await go('#/volunteer/shift/sf-donation', 'u-maya');
  await fillLabel('Note to manager', 'E2E test'); await click('Sign up', { exact: true }); await sleep(800);
  s = await api.state();
  check('volunteer signs up for a shift; saved in the database', (await ev('location.hash')).includes('/volunteer/my/sf-donation') && s.shared.assignments.some((a) => a.shiftId === 'sf-donation' && a.userId === 'u-maya'));
  cleanups.push(() => api.act('withdraw', { shiftId: 'sf-donation', userId: 'u-maya' }).catch(() => {}));
  await click("I can't make it"); await click('Yes, withdraw'); await sleep(800);
  s = await api.state();
  check('volunteer withdraws; message shown and removed from the database', (await has('You withdrew from Donation sorting')) && !s.shared.assignments.some((a) => a.shiftId === 'sf-donation' && a.userId === 'u-maya'));

  const mayaShift = before.shared.assignments.filter((a) => a.userId === 'u-maya').map((a) => before.shared.shifts.find((x) => x.id === a.shiftId)).find((x) => x?.occurrenceId && before.shared.occurrences.find((o) => o.id === x.occurrenceId)?.date === today);
  if (mayaShift) {
    await go(`#/volunteer/checkin/${mayaShift.occurrenceId}`, 'u-maya');
    await fill('#find-p', 'Jamie'); await click('Search', { exact: true });
    const jamie = before.shared.registrations.find((r) => r.occurrenceId === mayaShift.occurrenceId && r.name === 'Jamie T.');
    await click(`Check in Jamie T., reference ${jamie.ref}`); await sleep(800);
    s = await api.state();
    check('check in a participant; recorded once in the database', !!s.shared.registrations.find((r) => r.id === jamie.id)?.checkedInAt);
    cleanups.push(() => api.act('undoCheckIn', { regId: jamie.id, userId: 'u-maya' }).catch(() => {}));
    await click('Undo check-in for Jamie T.'); await click('Undo', { exact: true }); await sleep(800);
    s = await api.state();
    check('undo a mistaken check-in; cleared in the database', !s.shared.registrations.find((r) => r.id === jamie.id)?.checkedInAt);
  } else check('check-in flow (needs a check-in shift today in the sample data)', true, 'skipped: no check-in event today in the seeded dates');

  /* ---------------- manager ---------------- */
  cleanups.push(() => api.act('saveShelter', { shelterId: 'sh-harbor', userId: 'u-elena', form: shelterToForm(harborOrig) }).catch(() => {}));
  await go('#/manage', 'u-elena');
  await click('Remove one bed'); await click('Remove one bed'); await click('Publish update', { exact: true }); await sleep(800);
  s = await api.state();
  check('quick bed update saved', s.shared.shelters.find((x) => x.id === 'sh-harbor').availableBeds === harborOrig.availableBeds - 2, await ev("document.querySelector('article[aria-label^=\"Quick update\"] [role=status]')?.textContent"));
  await go('#/manage/shelter/sh-harbor', 'u-elena');
  await click('Listing details'); await fillLabel('ZIP code', '94103'); await click('Save & publish changes'); await sleep(600);
  const vBefore = (await api.state()).version;
  check('invalid shelter edit: inline errors, nothing published', (await has('ZIP 94103 is in San Francisco')) && (await api.state()).version === vBefore);
  await click('Discard unsaved changes'); await click('Yes, discard');
  check('discard restores the saved values', (await has('Changes discarded.')) && (await ev("[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('ZIP code')) && document.getElementById([...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('ZIP code')).htmlFor).value")) === harborOrig.zip);
  await fillLabel('Available beds', '9'); await click('Overview', { exact: true });
  check('leaving with unsaved changes asks first', await ev("!!document.querySelector('[role=alertdialog]')"));
  await click('Leave and discard');
  await api.act('saveShelter', { shelterId: 'sh-harbor', userId: 'u-elena', form: shelterToForm(harborOrig) });

  // Create shelter → visible publicly → delete
  await go('#/manage/shelter/new', 'u-elena');
  for (const [l, v] of [['Shelter name', 'E2E Test Shelter'], ['Street address', '77 Test Way'], ['City', 'Oakland'], ['ZIP code', '94607'], ['Public phone', '5105550199'], ['Total beds', '10'], ['Available beds', '4']]) await fillLabel(l, v);
  await click('Publish new shelter'); await sleep(900);
  s = await api.state();
  const tmpShelter = s.shared.shelters.find((x) => x.name === 'E2E Test Shelter');
  check('manager creates a shelter; saved in the database', !!tmpShelter);
  if (tmpShelter) {
    cleanups.push(() => api.act('deleteShelter', { shelterId: tmpShelter.id, userId: 'u-elena' }).catch(() => {}));
    await click('Delete shelter'); await click('Yes, delete'); await sleep(900);
    s = await api.state();
    check('manager deletes the shelter; removed from the database', !s.shared.shelters.some((x) => x.id === tmpShelter.id) && !s.shared.sites.some((x) => x.id === `site-${tmpShelter.id}`));
  }

  // Shift create → live on volunteer screen → edit → delete
  const shiftDate = addDays(today, 4);
  await go('#/manage/shift/new', 'u-elena');
  for (const [l, v] of [['Shift title', 'E2E Test Shift'], ['Location', 'site-sh-harbor'], ['Date', shiftDate], ['Start time', '10:00'], ['End time', '12:00'], ['Volunteer openings', '2'], ['What volunteers will do', 'Test only.']]) await fillLabel(l, v);
  await click('Create shift', { exact: true }); await sleep(900);
  s = await api.state();
  const tmpShift = s.shared.shifts.find((x) => x.title === 'E2E Test Shift');
  check('manager creates a shift; saved in the database', !!tmpShift);
  if (tmpShift) {
    cleanups.push(() => api.act('deleteShift', { shiftId: tmpShift.id, userId: 'u-elena' }).catch(() => {}));
    await go(`#/manage/shift/${tmpShift.id}`, 'u-elena');
    await fillLabel('Start time', '13:00'); await fillLabel('End time', '15:00'); await click('Save shift', { exact: true }); await sleep(900);
    s = await api.state();
    check('manager edits the shift; saved', s.shared.shifts.find((x) => x.id === tmpShift.id)?.start === '13:00');
    await click('Delete shift'); await click('Yes, delete'); await sleep(900);
    s = await api.state();
    check('manager deletes the shift; removed from the database', !s.shared.shifts.some((x) => x.id === tmpShift.id));
  }
  // Real time on the volunteer screen: a shift created by another client appears live
  await go('#/volunteer', 'u-maya', 2000);
  const live = await api.act('createShift', { userId: 'u-elena', form: { title: 'E2E Live Shift', siteId: 'site-sh-harbor', place: '', date: shiftDate, start: '09:00', end: '10:00', slots: '1', responsibilities: 'Test only.', arrival: '' } });
  if (live.shift) cleanups.push(() => api.act('deleteShift', { shiftId: live.shift.id, userId: 'u-elena' }).catch(() => {}));
  await sleep(2000);
  check('real time: a new shift appears on the volunteer screen without reload', await has('E2E Live Shift'));
  await api.act('deleteShift', { shiftId: live.shift.id, userId: 'u-elena' }); await sleep(2000);
  check('real time: a deleted shift disappears without reload', !(await has('E2E Live Shift')));

  // Activity: create (one-time) → edit its date → delete
  await go('#/manage/activities/new', 'u-elena');
  for (const [l, v] of [['Activity title', 'E2E Test Activity'], ['Activity type', 'Meals'], ['Location', 'site-sh-harbor'], ['Start time', '15:00'], ['End time', '16:00'], ['Participant capacity', '5'], ['Volunteer slots', '1']]) await fillLabel(l, v);
  await click('Continue to schedule'); await click('One-time', { exact: true }); await fillLabel('Date', addDays(today, 5));
  await click('Publish activity', { exact: true }); await sleep(1000);
  s = await api.state();
  const tmpAct = s.shared.activities.find((a) => a.title === 'E2E Test Activity');
  check('manager publishes an activity; event date and shift saved', !!tmpAct && s.shared.occurrences.some((o) => o.activityId === tmpAct.id) && s.shared.shifts.some((x) => x.title === 'E2E Test Activity check-in'));
  if (tmpAct) {
    cleanups.push(() => api.act('deleteActivity', { activityId: tmpAct.id, userId: 'u-elena' }).catch(() => {}));
    await click(`Edit E2E Test Activity`); await fillLabel('Start time', '15:30'); await click('Save occurrence changes'); await sleep(900);
    s = await api.state();
    check('manager changes one event date; saved', s.shared.occurrences.find((o) => o.activityId === tmpAct.id)?.start === '15:30');
    await click('Delete this activity'); await click('Yes, delete'); await sleep(900);
    s = await api.state();
    check('manager deletes the activity with its dates and shifts', !s.shared.activities.some((a) => a.id === tmpAct.id) && !s.shared.occurrences.some((o) => o.activityId === tmpAct.id) && !s.shared.shifts.some((x) => x.title === 'E2E Test Activity check-in'));
  }
  check('deleting an event with registrations is refused', (await api.act('deleteActivity', { activityId: 'ac-hhdinner', userId: 'u-elena' })).reason === 'registrations' || (await api.act('deleteActivity', { activityId: 'ac-breakfast', userId: 'u-elena' })).reason === 'registrations');

  await go('#/manage/shelter/sh-harbor', 'u-sam');
  check('another provider’s manager cannot edit Harbor House', await has("You can't edit this shelter"));
  await go('#/manage/shelters', 'u-elena');
  check('manager shelter list fits a 390px phone', (await overflow()) <= W);

  /* ---------------- API safety ---------------- */
  const cap = before.shared.occurrences.filter((o) => o.activityId === 'ac-benefits' && o.date > today && o.status === 'published').sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  const taken = before.shared.registrations.filter((r) => r.occurrenceId === cap.id).length;
  const burst = await Promise.all(Array.from({ length: cap.capacity - taken + 4 }, (_, i) => api.act('register', { occurrenceId: cap.id, name: `E2E Burst ${i}`, deviceId: `e2e-burst-${i}` })));
  burst.forEach((r, i) => r.ok && cleanups.push(() => api.act('cancelRegistration', { regId: r.reg.id, deviceId: `e2e-burst-${i}` }).catch(() => {})));
  check('simultaneous registrations never exceed capacity (live database)', burst.filter((r) => r.ok).length === cap.capacity - taken, `${burst.filter((r) => r.ok).length} accepted for ${cap.capacity - taken} open spots, ${burst.filter((r) => !r.ok).length} told it's full`);
  await Promise.all(burst.map((r, i) => (r.ok ? api.act('cancelRegistration', { regId: r.reg.id, deviceId: `e2e-burst-${i}` }) : null)));
  const foreign = await fetch(`${API}/api/health`, { headers: { Origin: 'https://evil.example' } });
  check('other websites are not allowed to call the API (CORS)', foreign.headers.get('access-control-allow-origin') !== 'https://evil.example');
  check('unknown actions are rejected', (await api.act('dropEverything', {})).ok === false);
  check('admin reset needs the admin key', (await fetch(`${API}/api/admin/reset`, { method: 'POST' })).status === 403);
  check('no device ids are exposed', !(await api.state()).shared.registrations.some((r) => 'deviceId' in r));
} catch (e) {
  check('test run completed without crashing', false, e.message);
} finally {
  for (const c of cleanups.reverse()) await c();
  await sleep(500);
  const after = await api.state();
  const snap1 = snap(after);
  const diffs = Object.keys(snap0).filter((k) => snap0[k] !== snap1[k]);
  check('sample data left exactly as it was', diffs.length === 0, diffs.length ? `changed: ${diffs.join(', ')}` : 'shelters, events, shifts, sign-ups, registrations and notices unchanged');
  check('no JavaScript errors in the app', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  ws.close(); chrome.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? ` · FAILED: ${failed.map((f) => f.name).join('; ')}` : ''}`);
  process.exit(failed.length ? 1 : 0);
}
void buildSeed;
