import { describe, it, expect } from 'vitest';
import { buildSeed, checkinShift } from './seed.js';
import { resolveLocation } from './geo.js';
import { laParts, addDays, laToMs } from './time.js';
const laToMsEnd = (o) => laToMs(o.date, o.end);
import {
  register, signUp, checkIn, saveShelter, shelterToForm, validateActivity, validateSchedule, publishActivity,
  updateOccurrence, occView, shiftView, findShifts, generateOccurrences,
  cancelRegistration, undoCheckIn, quickUpdateBeds, validateShelter,
  deleteShelter, deleteActivity, createShift, updateShift, deleteShift,
} from './rules.js';

// Fixed "now": 10:00 AM Los Angeles today-ish; tests use the seed built at the same instant.
const NOW = Date.now();
const fresh = () => buildSeed(NOW);
const today = laParts(NOW).date;
// Emma assigned to check-in for today's Riverside family dinner, with one participant (Jamie T.) not yet checked in.
const withCheckin = () => {
  const s = fresh();
  const occ = s.occurrences.find((o) => o.activityId === 'ac-dinner' && o.date === today);
  const existing = s.shifts.find((x) => x.occurrenceId === occ.id);
  const sh = existing || checkinShift(s.activities.find((a) => a.id === 'ac-dinner'), occ, NOW);
  const jamie = { id: 'rg-jamie', ref: 'L-9001', occurrenceId: occ.id, name: 'Jamie T.', comment: '', createdAt: NOW, checkedInAt: null };
  return { ...s, shifts: existing ? s.shifts : [...s.shifts, sh], assignments: [...s.assignments, { id: 'as-t', shiftId: sh.id, userId: 'u-maya', note: '', createdAt: NOW }], registrations: [...s.registrations, jamie] };
};
const named = (s) => s.shelters.map((x) => ({ id: x.id, name: x.name, street: x.street, lat: x.lat, lng: x.lng }));

describe('STY-5 find shelters · address verification', () => {
  const s = fresh();
  it('rejects empty input', () => expect(resolveLocation('', named(s)).ok).toBe(false));
  it('accepts a known ZIP', () => expect(resolveLocation('94607', named(s))).toMatchObject({ ok: true, kind: 'zip' }));
  it('rejects an unknown 5-digit ZIP', () => expect(resolveLocation('10001', named(s)).error).toMatch(/don't recognize ZIP/));
  it('rejects a malformed ZIP', () => expect(resolveLocation('9460', named(s)).error).toMatch(/5 digits/));
  it('matches a shelter by name', () => expect(resolveLocation('harbor house', named(s)).matchIds).toContain('sh-harbor'));
  it('resolves an address with a city', () => expect(resolveLocation('500 Broadway, Oakland', named(s))).toMatchObject({ ok: true, kind: 'address' }));
  it('rejects gibberish with suggestions', () => { const r = resolveLocation('Qwertyville', named(s)); expect(r.ok).toBe(false); expect(r.suggestions.length).toBeGreaterThan(0); });
});

describe('STY-13 register a participant', () => {
  it('requires a preferred name', () => {
    const s = fresh(); const o = s.occurrences.find((x) => x.activityId === 'ac-closet' && x.date > today && x.status === 'published');
    expect(register(s, { occurrenceId: o.id, name: '  ' }, NOW).errors.name).toBeTruthy();
  });
  it('reserves one place with a reference', () => {
    const s = fresh(); const o = s.occurrences.find((x) => x.activityId === 'ac-closet' && x.date > today);
    const before = occView(s, o, NOW).left;
    const r = register(s, { occurrenceId: o.id, name: 'Alex R.', comment: 'Seat near entrance' }, NOW);
    expect(r.ok).toBe(true); expect(r.reg.ref).toMatch(/^L-\d+$/);
    expect(occView(r.state, o, NOW).left).toBe(before - 1);
    expect(r.state.myRegs[0]).toBe(r.reg.id);
  });
  it('never exceeds capacity', () => {
    const s = fresh(); const o = s.occurrences.find((x) => x.activityId === 'ac-laundry' && x.date > today);
    expect(occView(s, o, NOW).left).toBe(0);
    const r = register(s, { occurrenceId: o.id, name: 'Late' }, NOW);
    expect(r).toMatchObject({ ok: false, reason: 'full' });
  });
  it('refuses canceled and past events', () => {
    const s = fresh();
    const c = s.occurrences.find((x) => x.status === 'canceled');
    expect(register(s, { occurrenceId: c.id, name: 'A' }, NOW).reason).toBe('canceled');
    const p = s.occurrences.find((x) => x.date < today);
    expect(register(s, { occurrenceId: p.id, name: 'A' }, NOW).reason).toBe('past');
  });
});

describe('STY-14/16 shifts and staffing rules', () => {
  it('filters by location and date range', () => {
    const s = fresh();
    const all = findShifts(s, { location: '', from: today, to: addDays(today, 13) }, NOW);
    const sj = findShifts(s, { location: 'San Jose', from: today, to: addDays(today, 13) }, NOW);
    expect(sj.length).toBeGreaterThan(0); expect(sj.length).toBeLessThan(all.length);
    expect(sj.every((v) => v.city === 'San Jose')).toBe(true);
  });
  it('records one assignment', () => {
    const s = fresh(); const r = signUp(s, { shiftId: 'sf-donation', userId: 'u-maya', note: 'Happy to help' }, NOW);
    expect(r.ok).toBe(true); expect(shiftView(r.state, r.state.shifts.find((x) => x.id === 'sf-donation'), NOW).assignedCount).toBe(2);
    expect(signUp(r.state, { shiftId: 'sf-donation', userId: 'u-maya' }, NOW).reason).toBe('duplicate');
  });
  it('reports a full shift without exceeding capacity', () => {
    const s = fresh(); expect(signUp(s, { shiftId: 'sf-intake', userId: 'u-maya' }, NOW).reason).toBe('full');
  });
  it('blocks overlapping shifts', () => {
    const s = fresh(); const a = signUp(s, { shiftId: 'sf-donation', userId: 'u-maya' }, NOW);
    const sh = a.state.shifts.find((x) => x.title === 'Clothing closet check-in' && shiftView(a.state, x, NOW).date === shiftView(a.state, a.state.shifts.find((y) => y.id === 'sf-donation'), NOW).date);
    if (sh) expect(signUp(a.state, { shiftId: sh.id, userId: 'u-maya' }, NOW).reason).toBe('overlap');
  });
  it('requires a signed-in volunteer', () => expect(signUp(fresh(), { shiftId: 'sf-donation', userId: null }, NOW).reason).toBe('auth'));
});

describe('STY-25/27 check-in', () => {
  it('checks in exactly once and updates totals', () => {
    const s = withCheckin(); const jamie = s.registrations.find((r) => r.id === 'rg-jamie');
    const o = s.occurrences.find((x) => x.id === jamie.occurrenceId);
    const before = occView(s, o, NOW);
    const r = checkIn(s, { regId: jamie.id, userId: 'u-maya' }, NOW);
    expect(r.ok).toBe(true);
    const after = occView(r.state, o, NOW);
    expect(after.checkedIn).toBe(before.checkedIn + 1); expect(after.expected).toBe(before.expected - 1);
    expect(checkIn(r.state, { regId: jamie.id, userId: 'u-maya' }, NOW)).toMatchObject({ ok: false, already: true });
  });
  it('refuses volunteers not assigned to check-in', () => {
    const s = withCheckin(); const jamie = s.registrations.find((r) => r.id === 'rg-jamie');
    expect(checkIn(s, { regId: jamie.id, userId: 'u-v4' }, NOW).ok).toBe(false);
  });
});

describe('STY-18/19 shelters', () => {
  it('publishes valid changes with manager name and time', () => {
    const s = fresh(); const sh = s.shelters.find((x) => x.id === 'sh-harbor');
    const r = saveShelter(s, { shelterId: sh.id, form: { ...shelterToForm(sh), availableBeds: '12', closes: '22:00' }, userId: 'u-elena' }, NOW);
    expect(r.ok).toBe(true); expect(r.shelter).toMatchObject({ availableBeds: 12, updatedBy: 'Sophia Ruiz', updatedAt: NOW });
    expect(r.shelter.intake.closes).toBe('22:00');
  });
  it('rejects invalid entries and leaves the listing unchanged', () => {
    const s = fresh(); const sh = s.shelters.find((x) => x.id === 'sh-harbor');
    const r = saveShelter(s, { shelterId: sh.id, form: { ...shelterToForm(sh), availableBeds: '99', zip: '94103', phone: '123' }, userId: 'u-elena' }, NOW);
    expect(r.ok).toBe(false); expect(Object.keys(r.errors)).toEqual(expect.arrayContaining(['availableBeds', 'zip', 'phone']));
    expect(r.state).toBeUndefined();
  });
  it('saving a shelter keeps its event location name', () => {
    const s = fresh(); const sh = s.shelters.find((x) => x.id === 'sh-harbor');
    const r = saveShelter(s, { shelterId: sh.id, form: { ...shelterToForm(sh), availableBeds: '7' }, userId: 'u-elena' }, NOW);
    expect(r.state.sites.find((x) => x.id === 'site-sh-harbor').name).toBe('Harbor House');
  });
  it('only approved managers can edit', () => {
    const s = fresh(); const sh = s.shelters.find((x) => x.id === 'sh-harbor');
    expect(saveShelter(s, { shelterId: sh.id, form: shelterToForm(sh), userId: 'u-sam' }, NOW).ok).toBe(false);
  });
  it('creates a new shelter for the manager’s provider', () => {
    const s = fresh();
    const form = { ...shelterToForm(null), name: 'Harbor Annex', street: '12 Pier St', city: 'Oakland', zip: '94607', phone: '5105550000', totalBeds: '10', availableBeds: '4' };
    const r = saveShelter(s, { shelterId: null, form, userId: 'u-elena' }, NOW);
    expect(r.ok).toBe(true); expect(r.shelter.providerId).toBe('p-harbor'); expect(r.state.sites.some((x) => x.id === `site-${r.shelter.id}`)).toBe(true);
  });
});

describe('STY-21/22 recurring activities', () => {
  const details = { title: 'Community breakfast', type: 'Meals', siteId: 'site-sh-harbor', start: '08:00', end: '09:00', capacity: '30', volunteerSlots: '4', access: '', comment: '' };
  it('validates required fields', () => {
    const e = validateActivity({ ...details, title: '', capacity: '0', end: '07:00' });
    expect(Object.keys(e)).toEqual(expect.arrayContaining(['title', 'capacity', 'end']));
  });
  it('requires days for weekly schedules', () => {
    expect(validateSchedule(details, { mode: 'recurring', repeats: 'weekly', days: [], startDate: today, endDate: addDays(today, 14) }, NOW).days).toBeTruthy();
  });
  it('publishes future occurrences only, with individual capacities, skipped dates canceled', () => {
    const s = fresh();
    const sch = { mode: 'recurring', repeats: 'daily', days: [], startDate: addDays(today, -3), endDate: addDays(today, 6), skipped: [addDays(today, 2)] };
    const r = publishActivity(s, { details, schedule: sch, userId: 'u-elena' }, NOW);
    expect(r.ok).toBe(true);
    const occ = r.state.occurrences.filter((o) => o.activityId === r.activity.id);
    expect(occ.every((o) => o.date >= today)).toBe(true);
    expect(occ.find((o) => o.date === addDays(today, 2)).status).toBe('canceled');
    expect(occ.every((o) => o.capacity === 30 && o.volunteerSlots === 4)).toBe(true);
    expect(r.state.shifts.filter((x) => occ.some((o) => o.id === x.occurrenceId)).length).toBe(occ.length);
  });
  it('refuses to publish invalid data', () => {
    const r = publishActivity(fresh(), { details: { ...details, type: '' }, schedule: { mode: 'once', date: today }, userId: 'u-elena' }, NOW);
    expect(r).toMatchObject({ ok: false, step: 'details' });
  });
  it('generates weekly dates on selected days', () => {
    const occ = generateOccurrences(details, { mode: 'recurring', repeats: 'weekly', days: [6], startDate: today, endDate: addDays(today, 13) }, NOW);
    expect(occ.length).toBe(2);
  });
});

describe('STY-23/24 change one occurrence', () => {
  it('updates only the selected occurrence and notifies assigned volunteers', () => {
    const s0 = fresh();
    const sh = s0.shifts.find((x) => x.checkin && x.occurrenceId && !shiftView(s0, x, NOW).past);
    const target = s0.occurrences.find((o) => o.id === sh.occurrenceId);
    const s = signUp(s0, { shiftId: sh.id, userId: 'u-maya' }, NOW).state;
    const others = s.occurrences.filter((o) => o.activityId === target.activityId && o.id !== target.id);
    const r = updateOccurrence(s, { occurrenceId: target.id, scope: 'this', userId: 'u-sam', changes: { date: target.date, start: '20:00', end: '21:30', siteId: target.siteId, capacity: String(target.capacity), volunteerSlots: '4', status: 'published', comment: '' } }, NOW);
    expect(r.ok).toBe(true);
    expect(r.state.occurrences.find((o) => o.id === target.id).start).toBe('20:00');
    others.forEach((o) => expect(r.state.occurrences.find((x) => x.id === o.id)).toEqual(o));
    expect(r.state.notices.find((n) => n.userId === 'u-maya' && n.occurrenceId === target.id)).toBeTruthy();
  });
  it('cannot lower capacity below current registrations', () => {
    const s = fresh(); const b = s.occurrences.find((o) => o.activityId === 'ac-closet' && o.date > today && o.status === 'published');
    const r = updateOccurrence(s, { occurrenceId: b.id, scope: 'this', userId: 'u-elena', changes: { date: b.date, start: b.start, end: b.end, siteId: b.siteId, capacity: '2', volunteerSlots: '4', status: 'published', comment: '' } }, NOW);
    expect(r.ok).toBe(false); expect(r.errors.capacity).toBeTruthy();
  });
});

describe('Heuristic-evaluation fixes', () => {
  it('cancels a registration made on this device and frees the spot', () => {
    const s = fresh(); const o = s.occurrences.find((x) => x.activityId === 'ac-closet' && x.date > today);
    const r = register(s, { occurrenceId: o.id, name: 'Alex R.' }, NOW);
    const c = cancelRegistration(r.state, { regId: r.reg.id }, NOW);
    expect(c.ok).toBe(true);
    expect(occView(c.state, o, NOW).left).toBe(occView(s, o, NOW).left);
    expect(c.state.myRegs).not.toContain(r.reg.id);
  });
  it('will not cancel someone else’s registration', () => {
    const s = fresh(); const other = s.registrations[0];
    expect(cancelRegistration(s, { regId: other.id }, NOW).ok).toBe(false);
  });
  it('undoes a mistaken check-in', () => {
    const s = withCheckin(); const jamie = s.registrations.find((r) => r.id === 'rg-jamie');
    const a = checkIn(s, { regId: jamie.id, userId: 'u-maya' }, NOW);
    const u = undoCheckIn(a.state, { regId: jamie.id, userId: 'u-maya' }, NOW);
    expect(u.ok).toBe(true); expect(u.reg.checkedInAt).toBeNull();
    expect(undoCheckIn(a.state, { regId: jamie.id, userId: 'u-v4' }, NOW).ok).toBe(false);
  });
  it('quick bed update sets status from the count', () => {
    const s = fresh();
    expect(quickUpdateBeds(s, { shelterId: 'sh-harbor', availableBeds: 0, userId: 'u-elena' }, NOW).shelter.status).toBe('full');
    expect(quickUpdateBeds(s, { shelterId: 'sh-harbor', availableBeds: 3, userId: 'u-elena' }, NOW).shelter.status).toBe('limited');
    expect(quickUpdateBeds(s, { shelterId: 'sh-harbor', availableBeds: 20, userId: 'u-elena' }, NOW).shelter.status).toBe('open');
    expect(quickUpdateBeds(s, { shelterId: 'sh-harbor', availableBeds: 41, userId: 'u-elena' }, NOW).ok).toBe(false);
    expect(quickUpdateBeds(s, { shelterId: 'sh-harbor', availableBeds: 5, userId: 'u-sam' }, NOW).ok).toBe(false);
  });
  it('requires confirmation for overnight intake', () => {
    const s = fresh(); const f = shelterToForm(s.shelters.find((x) => x.id === 'sh-harbor'));
    expect(validateShelter({ ...f, opens: '08:00', closes: '07:00', overnightOk: false }).closes).toMatch(/overnight/);
    expect(validateShelter({ ...f, opens: '08:00', closes: '07:00', overnightOk: true }).closes).toBeUndefined();
  });
});

describe('Create / update / delete for shelters, events and shifts', () => {
  const shiftForm = (o = {}) => ({ title: 'Blanket drive', siteId: 'site-sh-harbor', place: 'Lobby', date: addDays(today, 3), start: '10:00', end: '12:00', slots: '3', responsibilities: 'Fold and hand out blankets.', arrival: '', ...o });
  it('deletes a shelter (approved managers only)', () => {
    const s = fresh();
    expect(deleteShelter(s, { shelterId: 'sh-harbor', userId: 'u-sam' }).ok).toBe(false);
    const r = deleteShelter(s, { shelterId: 'sh-harbor', userId: 'u-elena' });
    expect(r.ok).toBe(true); expect(r.state.shelters.some((x) => x.id === 'sh-harbor')).toBe(false);
    expect(r.state.sites.some((x) => x.id === 'site-sh-harbor')).toBe(true); // activities keep their location
  });
  it('removes an unused location together with a deleted shelter', () => {
    const s = fresh();
    const c = saveShelter(s, { shelterId: null, userId: 'u-elena', form: { ...shelterToForm(null), name: 'Temp Shelter', street: '1 Test St', city: 'Oakland', zip: '94607', phone: '5105550000', totalBeds: '5', availableBeds: '1' } }, NOW);
    const d = deleteShelter(c.state, { shelterId: c.shelter.id, userId: 'u-elena' });
    expect(d.state.sites.some((x) => x.id === `site-${c.shelter.id}`)).toBe(false);
    expect(d.state.sites.length).toBe(s.sites.length);
  });
  it('refuses to delete an event while people are registered for upcoming dates', () => {
    const r = deleteActivity(fresh(), { activityId: 'ac-closet', userId: 'u-elena' });
    expect(r).toMatchObject({ ok: false, reason: 'registrations' });
  });
  it('deletes an event with its dates and shifts, notifying signed-up volunteers', () => {
    const f = fresh();
    const dinnerDates = new Set(f.occurrences.filter((o) => o.activityId === 'ac-dinner').map((o) => o.id));
    const s0 = { ...f, registrations: f.registrations.filter((r) => !dinnerDates.has(r.occurrenceId)) }; // no one registered
    expect(deleteActivity(f, { activityId: 'ac-dinner', userId: 'u-sam' }, NOW).ok).toBe(false); // registered → refused
    const sh = s0.shifts.find((x) => x.checkin && dinnerDates.has(x.occurrenceId) && !shiftView(s0, x, NOW).past);
    const s = signUp(s0, { shiftId: sh.id, userId: 'u-maya' }, NOW).state;
    const r = deleteActivity(s, { activityId: 'ac-dinner', userId: 'u-sam' }, NOW);
    expect(r.ok).toBe(true);
    expect(r.state.occurrences.some((o) => o.activityId === 'ac-dinner')).toBe(false);
    expect(r.state.shifts.some((x) => x.id === sh.id)).toBe(false);
    expect(r.state.assignments.some((a) => a.shiftId === sh.id)).toBe(false);
    expect(r.state.notices.find((n) => n.userId === 'u-maya' && /removed/.test(n.text))).toBeTruthy();
  });
  it('creates, edits (with a notice) and deletes a shift (with a notice)', () => {
    const s = fresh();
    expect(createShift(s, { form: shiftForm({ title: '' }), userId: 'u-elena' }, NOW).errors.title).toBeTruthy();
    expect(createShift(s, { form: shiftForm({ siteId: 'site-sh-riverside' }), userId: 'u-elena' }, NOW).errors.siteId).toBeTruthy();
    const c = createShift(s, { form: shiftForm(), userId: 'u-elena' }, NOW);
    expect(c.ok).toBe(true);
    const s2 = signUp(c.state, { shiftId: c.shift.id, userId: 'u-maya' }, NOW).state;
    expect(updateShift(s2, { shiftId: c.shift.id, form: shiftForm({ slots: '0' }), userId: 'u-elena' }, NOW).errors.slots).toBeTruthy();
    const u = updateShift(s2, { shiftId: c.shift.id, form: shiftForm({ start: '13:00', end: '15:00' }), userId: 'u-elena' }, NOW);
    expect(u.ok).toBe(true); expect(u.notified).toBe(1);
    expect(updateShift(s2, { shiftId: c.shift.id, form: shiftForm(), userId: 'u-sam' }, NOW).ok).toBe(false);
    const d = deleteShift(u.state, { shiftId: c.shift.id, userId: 'u-elena' }, NOW);
    expect(d.ok).toBe(true); expect(d.notified).toBe(1);
    expect(d.state.assignments.some((a) => a.shiftId === c.shift.id)).toBe(false);
  });
  it('does not let the Shifts section edit an event’s own check-in shift', () => {
    const s = fresh(); const sh = s.shifts.find((x) => x.occurrenceId);
    expect(deleteShift(s, { shiftId: sh.id, userId: 'u-elena' }).ok).toBe(false);
  });
});

describe('sample participants on every sample event date', () => {
  it('every ended sample date has participants (most checked in) and volunteers', async () => {
    const { buildSeed, withSampleParticipants } = await import('./seed.js');
    const now = Date.now();
    const s = buildSeed(now);
    const ended = s.occurrences.filter((o) => o.status === 'published' && occView(s, o, now).past);
    expect(ended.length).toBeGreaterThan(10);
    for (const o of ended) {
      const v = occView(s, o, now);
      expect(v.registered).toBeGreaterThan(0);
      expect(v.registered).toBeLessThanOrEqual(o.capacity);
      expect(v.checkedIn).toBeGreaterThan(0);
      const sh = s.shifts.find((x) => x.occurrenceId === o.id);
      const sv = shiftView(s, sh, now);
      expect(sv.assignedCount).toBeGreaterThan(0);
      expect(sv.assignedCount).toBeLessThanOrEqual(sv.slots);
    }
    expect(new Set(s.registrations.map((r) => r.ref)).size).toBe(s.registrations.length);
    expect(withSampleParticipants(s, now)).toBe(s); // running again changes nothing
  });
  it('never changes dates that have real registrations', async () => {
    const { withSampleParticipants } = await import('./seed.js');
    const now = Date.now();
    const s = buildSeed(now);
    const o = s.occurrences.find((x) => x.status === 'published' && !occView(s, x, now).started && x.activityId === 'ac-closet');
    const real = { ...s, registrations: [...s.registrations.filter((r) => r.occurrenceId !== o.id), { id: 'rg-real1', ref: 'L-9', occurrenceId: o.id, name: 'Real Person', comment: '', createdAt: now, checkedInAt: null }] };
    const later = laToMsEnd(o) + 60000;
    const n = withSampleParticipants(real, later);
    expect(n.registrations.filter((r) => r.occurrenceId === o.id)).toEqual([real.registrations.at(-1)]);
  });
  it('every upcoming sample date has participants but still has open spots (except the one shown as full)', async () => {
    const now = Date.now();
    const s = buildSeed(now);
    const up = s.occurrences.filter((o) => o.status === 'published' && !occView(s, o, now).started);
    for (const o of up) {
      const v = occView(s, o, now);
      expect(v.registered).toBeGreaterThan(0);
      expect(s.registrations.filter((r) => r.occurrenceId === o.id && r.id.startsWith('rg-u-') && r.checkedInAt).length).toBe(0);
    }
    expect(up.filter((o) => occView(s, o, now).left === 0).length).toBe(1);
  });
  it('when a filled upcoming date ends, most of its sample participants are checked in', async () => {
    const { withSampleParticipants } = await import('./seed.js');
    const now = Date.now();
    const s = buildSeed(now);
    const o = s.occurrences.find((x) => x.status === 'published' && !occView(s, x, now).started && s.registrations.some((r) => r.occurrenceId === x.id && r.id.startsWith('rg-u-')));
    const after = withSampleParticipants(s, laToMsEnd(o) + 60000);
    const v = occView(after, o, laToMsEnd(o) + 60000);
    expect(v.registered).toBe(occView(s, o, now).registered);
    expect(v.checkedIn).toBeGreaterThan(v.registered / 2);
  });
});

describe('STY-6 rolling confirmation window', () => {
  it('needs confirmation only after 7 days without an update, even across midnight', async () => {
    const { isConfirmed, CONFIRM_WINDOW_DAYS } = await import('./rules.js');
    const now = Date.now();
    expect(CONFIRM_WINDOW_DAYS).toBe(7);
    expect(isConfirmed({ updatedAt: now - 11 * 3600000 }, now)).toBe(true);
    expect(isConfirmed({ updatedAt: now - 6.9 * 24 * 3600000 }, now)).toBe(true);
    expect(isConfirmed({ updatedAt: now - 7.1 * 24 * 3600000 }, now)).toBe(false);
    const s = buildSeed(now);
    expect(s.shelters.filter((x) => !isConfirmed(x, now)).map((x) => x.id)).toEqual(['sh-sunny']);
  });
});
