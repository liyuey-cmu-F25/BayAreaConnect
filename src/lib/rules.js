// Business rules for Bay Area Together (pure functions; no React).
// Each action returns { ok, state, ... } or { ok:false, errors|error } and never mutates its input.
// Rules come from F26SHS-TXT-28 (Other Requirements) and the user-story review comments.
import { laParts, addDays, dow, isDate, isTime, toMin, fmtDate, fmtRange, daysBetween, DOW } from './time.js';
import { PLACES, milesBetween } from './geo.js';
import { isImageUrl, parseImageUrls } from './eventImages.js';

/* ------------------------------------------------------------------ constants */

// Story F26SHS-STY-12 comment: "What are the service types available? Be specific."
// The complete, fixed list of community-event service types:
export const SERVICE_TYPES = [
  { id: 'Meals', blurb: 'Free hot meals, breakfasts and groceries' },
  { id: 'Laundry', blurb: 'Free washing and drying' },
  { id: 'Showers', blurb: 'Hot showers, towels and hygiene kits' },
  { id: 'Clothing', blurb: 'Free clothes, shoes and blankets' },
  { id: 'Benefits', blurb: 'Help with CalFresh, Medi-Cal, ID and housing forms' },
];
export const SERVICE_TYPE_IDS = SERVICE_TYPES.map((t) => t.id);

export const SHELTER_TYPES = ['Emergency shelter', 'Family shelter', "Women's shelter", 'Youth shelter', 'Navigation center'];
export const SHELTER_STATUS = {
  open: { label: 'Open', cls: 'c-open' },
  limited: { label: 'Limited', cls: 'c-limit' },
  full: { label: 'Full', cls: 'c-full' },
  closed: { label: 'Closed', cls: 'c-closed' },
};
export const INTAKE_DAYS = ['Every day', 'Weekdays', 'Weekends'];
// "Who it serves" — structured so shelters can be filtered (heuristic evaluation: Jun, Kush).
export const SHELTER_TAGS = ['Families', 'Women', 'Youth', 'Pets OK', 'Wheelchair access'];

/** Status from a bed count (used by the quick update): 0 → Full, ≤20% (min 2) → Limited, else Open. */
export function statusFromBeds(available, total, current) {
  if (current === 'closed' && available === 0) return 'closed';
  if (available === 0) return 'full';
  if (available <= Math.max(2, Math.floor(total * 0.2))) return 'limited';
  return 'open';
}

/** Quick bed update from the manager Overview (heuristic evaluation: Samiyah, Jun). */
export function quickUpdateBeds(state, { shelterId, availableBeds, userId }, now = Date.now()) {
  const s = state.shelters.find((x) => x.id === shelterId);
  if (!s) return { ok: false, error: 'We couldn’t find this shelter.' };
  const user = userById(state, userId);
  if (!canManage(user, s.providerId)) return { ok: false, error: 'Only approved managers for this provider can update beds.' };
  const n = Number(availableBeds);
  if (!Number.isInteger(n) || n < 0) return { ok: false, error: 'Beds must be 0 or more.' };
  if (n > s.totalBeds) return { ok: false, error: `Available beds can't be more than total beds (${s.totalBeds}).` };
  const updated = { ...s, availableBeds: n, status: statusFromBeds(n, s.totalBeds, s.status), updatedAt: now, updatedBy: user.name };
  return { ok: true, shelter: updated, state: { ...state, shelters: state.shelters.map((x) => (x.id === s.id ? updated : x)) } };
}

// Story F26SHS-STY-16 comment: "What does checking current staffing mean? What are the rules?"
export const STAFFING_RULES = [
  'Each shift has a set number of volunteer openings. A sign-up is confirmed only while an opening remains.',
  'You can sign up for a shift only once.',
  'You cannot sign up for two shifts that overlap in time.',
  'Sign-up closes when the shift starts. Canceled shifts cannot be signed up for.',
];
// Story F26SHS-STY-13: registration rules
export const REGISTRATION_RULES = [
  'Only a preferred name is needed. No ID, email or phone.',
  'A spot is reserved only while the event has space left.',
  'Can’t go? Cancel your registration so someone else can have the spot.',
  'Ended and canceled events cannot be registered for.',
];

const DEFAULT_ARRIVAL = 'Arrive 15 minutes early. A short orientation is provided; no experience needed. Tell the manager about any accessibility needs.';

/* ------------------------------------------------------------------ helpers */

const uid = (p) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
const clean = (s) => (s ?? '').toString().trim();
const isInt = (v) => /^\d+$/.test(clean(v));
export const nowStamp = (now) => laParts(now).stamp;
export const userById = (state, id) => state.users.find((u) => u.id === id);
export const currentUser = (state) => (state.session?.userId ? userById(state, state.session.userId) : null);
export const providerName = (state, id) => state.providers.find((p) => p.id === id)?.name || '';
export const siteById = (state, id) => state.sites.find((s) => s.id === id);
export const canManage = (user, providerId) => !!user && user.role === 'manager' && user.providerId === providerId;

export function formatPhone(v) {
  const d = clean(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : clean(v);
}

/* ------------------------------------------------------------------ shelters */

/** STY-6 (team decision): shelter info needs confirmation when it hasn't been updated within a rolling window. */
export const CONFIRM_WINDOW_DAYS = 7;
export const isConfirmed = (s, now = Date.now()) => now - s.updatedAt <= CONFIRM_WINDOW_DAYS * 24 * 3600000;

export function shelterView(state, s, now = Date.now()) {
  return { ...s, providerName: providerName(state, s.providerId), confirmed: isConfirmed(s, now) };
}

export function closestWithSpace(state, shelter) {
  return state.shelters
    .filter((x) => x.id !== shelter.id && (x.status === 'open' || x.status === 'limited') && (x.availableBeds ?? 1) > 0)
    .map((x) => ({ x, d: milesBetween(shelter, x) }))
    .sort((a, b) => a.d - b.d)[0];
}

/** Story STY-19 validation. Returns a map of field -> message (empty when valid). */
export function validateShelter(f) {
  const e = {};
  if (!SHELTER_TYPES.includes(f.serviceType)) e.serviceType = 'Choose a service type.';
  const name = clean(f.name);
  if (!name) e.name = 'Enter the shelter name.';
  else if (name.length < 3 || name.length > 80) e.name = 'Use 3 to 80 characters.';
  const street = clean(f.street);
  if (!street) e.street = 'Enter the street address.';
  else if (!/^\d+[A-Za-z]?\s+\S+/.test(street)) e.street = 'Start with the street number, like “240 Harbor Way”.';
  const place = PLACES.find((p) => p.city.toLowerCase() === clean(f.city).toLowerCase());
  if (!clean(f.city)) e.city = 'Enter the city.';
  else if (!place) e.city = 'Enter a Bay Area city, like Oakland or San Jose.';
  const zip = clean(f.zip);
  if (!/^\d{5}$/.test(zip)) e.zip = 'ZIP codes have 5 digits.';
  else if (place && !place.zips.includes(zip)) {
    const owner = PLACES.find((p) => p.zips.includes(zip));
    e.zip = owner ? `ZIP ${zip} is in ${owner.city}, not ${place.city}.` : `ZIP ${zip} is not in ${place.city}.`;
  }
  const digits = clean(f.phone).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  if (!clean(f.phone)) e.phone = 'Enter a public phone number so people can call before traveling.';
  else if (digits.length !== 10) e.phone = 'Enter a 10-digit phone number, like (510) 555-0142.';
  if (!INTAKE_DAYS.includes(f.intakeDays)) e.intakeDays = 'Choose intake days.';
  if (!isTime(f.opens)) e.opens = 'Choose an opening time.';
  if (!isTime(f.closes)) e.closes = 'Choose a closing time.';
  if (isTime(f.opens) && isTime(f.closes) && f.opens === f.closes) e.closes = 'Closing time must be different from opening time.';
  else if (isTime(f.opens) && isTime(f.closes) && f.closes < f.opens && !f.overnightOk) e.closes = 'Closing time is earlier than opening time, so intake would run overnight into the next day. Check AM/PM, or confirm overnight intake below.';
  if (!isInt(f.totalBeds)) e.totalBeds = 'Enter total beds as a whole number (0 or more).';
  else if (+f.totalBeds > 1000) e.totalBeds = 'Enter 1,000 beds or fewer.';
  const availBlank = clean(f.availableBeds) === '';
  if (!availBlank && !isInt(f.availableBeds)) e.availableBeds = 'Enter a whole number, or leave blank if unknown.';
  else if (!availBlank && isInt(f.totalBeds) && +f.availableBeds > +f.totalBeds) e.availableBeds = `Available beds can't be more than total beds (${f.totalBeds}).`;
  if (!SHELTER_STATUS[f.status]) e.status = 'Choose a service status.';
  else if (!availBlank && isInt(f.availableBeds)) {
    if (f.status === 'full' && +f.availableBeds > 0) e.status = 'Status is Full but beds are available. Set available beds to 0 or choose Open or Limited.';
    if ((f.status === 'open' || f.status === 'limited') && +f.availableBeds === 0) e.status = 'No beds are available. Choose Full, or update available beds.';
  }
  if (clean(f.notes).length > 300) e.notes = 'Keep the comment under 300 characters.';
  if (clean(f.access).length > 200) e.access = 'Keep access requirements under 200 characters.';
  return e;
}

export const shelterToForm = (s) => ({
  serviceType: s?.serviceType || 'Emergency shelter', name: s?.name || '', street: s?.street || '', city: s?.city || '', zip: s?.zip || '',
  phone: s?.phone || '', intakeDays: s?.intake?.days || 'Every day', opens: s?.intake?.opens || '08:00', closes: s?.intake?.closes || '20:00',
  totalBeds: s ? String(s.totalBeds) : '', availableBeds: s?.availableBeds == null ? '' : String(s.availableBeds),
  status: s?.status || 'open', notes: s?.notes || '', access: s?.access || '',
  tags: s?.tags ? [...s.tags] : [], overnightOk: !!s && s.intake.closes < s.intake.opens,
});

/** Story STY-19 (update) and the new "Add a shelter" story (comment on STY-18). */
export function saveShelter(state, { shelterId, form, userId }, now = Date.now()) {
  const user = userById(state, userId);
  const existing = shelterId ? state.shelters.find((s) => s.id === shelterId) : null;
  if (shelterId && !existing) return { ok: false, error: 'This shelter no longer exists.' };
  const providerId = existing ? existing.providerId : user?.providerId;
  if (!canManage(user, providerId)) return { ok: false, error: 'Only approved managers for this provider can edit this shelter.' };
  const errors = validateShelter(form);
  if (Object.keys(errors).length) return { ok: false, errors };
  const place = PLACES.find((p) => p.city.toLowerCase() === clean(form.city).toLowerCase());
  const record = {
    ...(existing || { id: uid('sh'), providerId, lat: place.lat + 0.004, lng: place.lng - 0.004 }),
    serviceType: form.serviceType, name: clean(form.name), street: clean(form.street), city: place.city, zip: clean(form.zip),
    phone: formatPhone(form.phone), intake: { days: form.intakeDays, opens: form.opens, closes: form.closes },
    totalBeds: +form.totalBeds, availableBeds: clean(form.availableBeds) === '' ? null : +form.availableBeds,
    status: form.status, notes: clean(form.notes), access: clean(form.access), tags: (form.tags || []).filter((t) => SHELTER_TAGS.includes(t)), updatedAt: now, updatedBy: user.name,
  };
  if (existing && (existing.city !== record.city || existing.zip !== record.zip)) { record.lat = place.lat + 0.004; record.lng = place.lng - 0.004; }
  const shelters = existing ? state.shelters.map((s) => (s.id === existing.id ? record : s)) : [...state.shelters, record];
  // A shelter's address is also a location where its provider can hold activities.
  const oldSite = state.sites.find((x) => x.id === `site-${record.id}`);
  // Keep the location's display name (e.g. "Harbor House") unless the shelter itself was renamed.
  const siteName = oldSite && existing && existing.name === record.name ? oldSite.name : record.name;
  const site = { id: `site-${record.id}`, providerId, name: siteName, street: record.street, city: record.city, zip: record.zip, lat: record.lat, lng: record.lng };
  const sites = state.sites.some((x) => x.id === site.id) ? state.sites.map((x) => (x.id === site.id ? site : x)) : existing ? state.sites : [...state.sites, site];
  return { ok: true, state: { ...state, shelters, sites }, shelter: record, created: !existing };
}

/* ------------------------------------------------------------------ events / occurrences */

export function occView(state, occ, now = Date.now()) {
  const act = state.activities.find((a) => a.id === occ.activityId) || {};
  const site = siteById(state, occ.siteId) || {};
  const regs = state.registrations.filter((r) => r.occurrenceId === occ.id);
  const registered = regs.length;
  const checkedIn = regs.filter((r) => r.checkedInAt).length;
  const left = Math.max(0, occ.capacity - registered);
  const ns = nowStamp(now);
  const past = `${occ.date}T${occ.end}` <= ns;
  const started = `${occ.date}T${occ.start}` <= ns;
  const canceled = occ.status === 'canceled';
  let avail;
  if (canceled) avail = { cls: 'c-closed', label: 'Canceled', open: false };
  else if (past) avail = { cls: 'c-closed', label: 'Ended', open: false };
  else if (left === 0) avail = { cls: 'c-full', label: 'Full', open: false };
  else if (left <= Math.max(2, Math.floor(occ.capacity * 0.2))) avail = { cls: 'c-limit', label: `${left} spot${left === 1 ? '' : 's'} left`, open: true };
  else avail = { cls: 'c-open', label: `${left} spots left`, open: true };
  return {
    ...occ, title: act.title, type: act.type, description: act.description, access: act.access, comment: act.comment, images: act.images,
    free: act.free !== false, providerId: act.providerId, providerName: providerName(state, act.providerId),
    site, siteName: site.name, address: site.street ? `${site.street}, ${site.city}, CA ${site.zip}` : '', city: site.city, lat: site.lat, lng: site.lng,
    registered, checkedIn, expected: registered - checkedIn, left, past, started, canceled, avail,
  };
}

/** Story STY-13 register a participant. */
export function register(state, { occurrenceId, name, comment, deviceId }, now = Date.now()) {
  const errors = {};
  const n = clean(name);
  if (!n) errors.name = 'Enter the participant’s preferred name. A first name or chosen name is enough.';
  else if (n.length > 40) errors.name = 'Use 40 characters or fewer.';
  if (clean(comment).length > 200) errors.comment = 'Keep the comment under 200 characters.';
  if (Object.keys(errors).length) return { ok: false, errors };
  const occ = state.occurrences.find((o) => o.id === occurrenceId);
  if (!occ) return { ok: false, reason: 'missing', error: 'We couldn’t find this event. It may have been removed.' };
  const v = occView(state, occ, now);
  if (v.canceled) return { ok: false, reason: 'canceled', error: 'Registration was not completed. This event was canceled.' };
  if (v.past) return { ok: false, reason: 'past', error: 'Registration was not completed. This event has already ended.' };
  if (v.left <= 0) return { ok: false, reason: 'full', error: `Registration was not completed. All ${occ.capacity} spots are taken.` };
  const ref = `L-${state.nextRef}`;
  const reg = { id: uid('rg'), ref, occurrenceId, name: n, comment: clean(comment), createdAt: now, checkedInAt: null };
  if (deviceId) reg.deviceId = String(deviceId).slice(0, 64); // lets the same device cancel it later (server mode)
  return {
    ok: true, reg,
    state: { ...state, nextRef: state.nextRef + 1, registrations: [...state.registrations, reg], myRegs: [reg.id, ...state.myRegs] },
  };
}

/** Cancel a registration made on this device, freeing the spot (heuristic evaluation: severity 3). */
export function cancelRegistration(state, { regId, deviceId }, now = Date.now()) {
  const reg = state.registrations.find((r) => r.id === regId);
  if (!reg) return { ok: false, error: 'This registration was already canceled.' };
  const owned = (state.myRegs || []).includes(regId) || (!!deviceId && reg.deviceId === deviceId);
  if (!owned) return { ok: false, error: 'Only registrations made on this device can be canceled here. Ask staff at the event.' };
  if (reg.checkedInAt) return { ok: false, error: 'You’re already checked in, so this registration can’t be canceled.' };
  const occ = state.occurrences.find((o) => o.id === reg.occurrenceId);
  if (occ && `${occ.date}T${occ.end}` <= nowStamp(now)) return { ok: false, error: 'This event has ended.' };
  return {
    ok: true, reg,
    state: { ...state, registrations: state.registrations.filter((r) => r.id !== regId), myRegs: (state.myRegs || []).filter((x) => x !== regId) },
  };
}

/** Mark a schedule-change notice as read (shared data, so it is an action in server mode). */
export function dismissNotice(state, { noticeId, userId }) {
  const n = state.notices.find((x) => x.id === noticeId);
  if (!n || n.userId !== userId) return { ok: false, error: 'Notice not found.' };
  return { ok: true, state: { ...state, notices: state.notices.map((x) => (x.id === noticeId ? { ...x, read: true } : x)) } };
}

export const myRegForOcc = (state, occurrenceId) => state.myRegs.map((id) => state.registrations.find((r) => r.id === id)).find((r) => r && r.occurrenceId === occurrenceId);

export const duplicateName = (state, occurrenceId, name) =>
  state.registrations.find((r) => r.occurrenceId === occurrenceId && r.name.toLowerCase() === clean(name).toLowerCase());

/* ------------------------------------------------------------------ shifts */

export function shiftView(state, sh, now = Date.now()) {
  const occ = sh.occurrenceId ? state.occurrences.find((o) => o.id === sh.occurrenceId) : null;
  const base = occ
    ? { date: occ.date, start: occ.start, end: occ.end, siteId: occ.siteId, slots: occ.volunteerSlots, canceled: occ.status === 'canceled', updatedAt: Math.max(occ.updatedAt, sh.updatedAt) }
    : { date: sh.date, start: sh.start, end: sh.end, siteId: sh.siteId, slots: sh.slots, canceled: sh.status === 'canceled', updatedAt: sh.updatedAt };
  const site = siteById(state, base.siteId) || {};
  const assigned = state.assignments.filter((a) => a.shiftId === sh.id);
  const ns = nowStamp(now);
  const started = `${base.date}T${base.start}` <= ns;
  const past = `${base.date}T${base.end}` <= ns;
  const left = Math.max(0, base.slots - assigned.length);
  return {
    ...sh, ...base, site, siteName: site.name, address: site.street ? `${site.street}, ${site.city}` : '', city: site.city,
    assignedCount: assigned.length, assignedIds: assigned.map((a) => a.userId), left, started, past,
    providerName: providerName(state, sh.providerId), occurrence: occ,
  };
}

/** Story STY-16 sign up. Scenarios: success, full, already assigned, overlap, closed, not signed in. */
export function signUp(state, { shiftId, userId, note }, now = Date.now()) {
  const user = userById(state, userId);
  if (!user || user.role !== 'volunteer') return { ok: false, reason: 'auth', error: 'Sign in as a volunteer to sign up for shifts.' };
  const sh = state.shifts.find((s) => s.id === shiftId);
  if (!sh) return { ok: false, reason: 'missing', error: 'We couldn’t find this shift.' };
  const v = shiftView(state, sh, now);
  if (clean(note).length > 200) return { ok: false, errors: { note: 'Keep the note under 200 characters.' } };
  if (v.assignedIds.includes(userId)) return { ok: false, reason: 'duplicate', error: 'You’re already signed up for this shift.' };
  if (v.canceled) return { ok: false, reason: 'canceled', error: 'This shift was canceled, so sign-up is closed.' };
  if (v.started) return { ok: false, reason: 'started', error: 'This shift has already started, so sign-up is closed.' };
  if (v.left <= 0) return { ok: false, reason: 'full', error: `This shift is full. All ${v.slots} volunteer openings are taken.` };
  const clash = state.assignments.filter((a) => a.userId === userId)
    .map((a) => shiftView(state, state.shifts.find((s) => s.id === a.shiftId), now))
    .find((o) => !o.canceled && o.date === v.date && toMin(o.start) < toMin(v.end) && toMin(v.start) < toMin(o.end));
  if (clash) return { ok: false, reason: 'overlap', error: `This overlaps with your shift “${clash.title}” (${fmtRange(clash.start, clash.end)}). You can't be in two places at once.` };
  const asg = { id: uid('as'), shiftId, userId, note: clean(note), createdAt: now };
  return { ok: true, assignment: asg, state: { ...state, assignments: [...state.assignments, asg] } };
}

export function withdraw(state, { shiftId, userId }, now = Date.now()) {
  const sh = state.shifts.find((s) => s.id === shiftId);
  if (!sh) return { ok: false, error: 'We couldn’t find this shift.' };
  if (shiftView(state, sh, now).started) return { ok: false, error: 'This shift has started. Please tell the manager in person.' };
  return { ok: true, state: { ...state, assignments: state.assignments.filter((a) => !(a.shiftId === shiftId && a.userId === userId)) } };
}

/** Story STY-14 filters. */
export function validateShiftFilters({ from, to }) {
  const e = {};
  if (!isDate(from)) e.from = 'Choose a start date.';
  if (!isDate(to)) e.to = 'Choose an end date.';
  if (isDate(from) && isDate(to) && to < from) e.to = 'The end date must be on or after the start date.';
  if (isDate(from) && isDate(to) && daysBetween(from, to) > 90) e.to = 'Choose a range of 90 days or less.';
  return e;
}

export function findShifts(state, { location, from, to }, now = Date.now()) {
  const q = clean(location).toLowerCase();
  return state.shifts.map((s) => shiftView(state, s, now))
    .filter((v) => !v.past && v.date >= from && v.date <= to)
    .filter((v) => !q || [v.siteName, v.site.street, v.city, v.site.zip, v.providerName].join(' ').toLowerCase().includes(q))
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1));
}

/* ------------------------------------------------------------------ check-in */

export function checkinAuthorized(state, occurrenceId, userId) {
  return state.shifts.some((s) => s.occurrenceId === occurrenceId && s.checkin && state.assignments.some((a) => a.shiftId === s.id && a.userId === userId));
}

/** Story STY-27: record arrival exactly once. */
export function checkIn(state, { regId, userId }, now = Date.now()) {
  const reg = state.registrations.find((r) => r.id === regId);
  if (!reg) return { ok: false, error: 'We couldn’t find this registration.' };
  if (!checkinAuthorized(state, reg.occurrenceId, userId)) return { ok: false, error: 'Only volunteers assigned to this event’s check-in can check people in.' };
  const occ = state.occurrences.find((o) => o.id === reg.occurrenceId);
  if (occ.status === 'canceled') return { ok: false, error: 'This event was canceled.' };
  if (occ.date !== laParts(now).date) return { ok: false, error: `Check-in opens on the day of the event (${fmtDate(occ.date)}).` };
  if (reg.checkedInAt) return { ok: false, already: true, error: `${reg.name} is already checked in.` };
  const user = userById(state, userId);
  const updated = { ...reg, checkedInAt: now, checkedInBy: user.name };
  return { ok: true, reg: updated, state: { ...state, registrations: state.registrations.map((r) => (r.id === regId ? updated : r)) } };
}

/** Undo a mistaken check-in on the event day (heuristic evaluation: Ivy). */
export function undoCheckIn(state, { regId, userId }, now = Date.now()) {
  const reg = state.registrations.find((r) => r.id === regId);
  if (!reg || !reg.checkedInAt) return { ok: false, error: 'This person is not checked in.' };
  if (!checkinAuthorized(state, reg.occurrenceId, userId)) return { ok: false, error: 'Only volunteers assigned to this event’s check-in can change check-ins.' };
  const occ = state.occurrences.find((o) => o.id === reg.occurrenceId);
  if (occ.date !== laParts(now).date) return { ok: false, error: 'Check-ins can only be changed on the day of the event.' };
  const updated = { ...reg, checkedInAt: null, checkedInBy: null };
  return { ok: true, reg: updated, state: { ...state, registrations: state.registrations.map((r) => (r.id === regId ? updated : r)) } };
}

/* ------------------------------------------------------------------ recurring activities */

/**
 * Story STY-21 comment: "Are they all mandatory? What happens with invalid information?"
 * Required: title, activity type, location, start time, end time, participant capacity, volunteer slots.
 * Optional: access requirements, comment. Invalid fields are flagged next to the field and the
 * Manager stays on the details step (nothing is retained as valid, nothing is published).
 */
export function validateActivity(d) {
  const e = {};
  const t = clean(d.title);
  if (!t) e.title = 'Enter an activity title.';
  else if (t.length < 3 || t.length > 60) e.title = 'Use 3 to 60 characters.';
  if (!SERVICE_TYPE_IDS.includes(d.type)) e.type = 'Choose an activity type.';
  if (!clean(d.siteId)) e.siteId = 'Choose where the activity happens.';
  if (!isTime(d.start)) e.start = 'Choose a start time.';
  if (!isTime(d.end)) e.end = 'Choose an end time.';
  if (isTime(d.start) && isTime(d.end)) {
    if (toMin(d.end) <= toMin(d.start)) e.end = 'End time must be after the start time.';
    else if (toMin(d.end) - toMin(d.start) > 12 * 60) e.end = 'Activities can last up to 12 hours.';
  }
  if (!isInt(d.capacity) || +d.capacity < 1) e.capacity = 'Enter how many participants can attend (1 or more).';
  else if (+d.capacity > 500) e.capacity = 'Enter 500 or fewer.';
  if (!isInt(d.volunteerSlots)) e.volunteerSlots = 'Enter volunteer slots as a whole number (0 if none).';
  else if (+d.volunteerSlots > 50) e.volunteerSlots = 'Enter 50 or fewer.';
  if (clean(d.access).length > 200) e.access = 'Keep access requirements under 200 characters.';
  if (clean(d.comment).length > 300) e.comment = 'Keep the comment under 300 characters.';
  const imageUrls = parseImageUrls(d.imageUrls);
  if (d.imageUrls != null && typeof d.imageUrls !== 'string') e.imageUrls = 'Enter image links as text, one per line.';
  else if (imageUrls.length > 5) e.imageUrls = 'Add up to 5 image links.';
  else if (imageUrls.some((url) => !isImageUrl(url))) e.imageUrls = 'Use a full HTTPS image link on each line.';
  return e;
}

export function generateOccurrences(details, sch, now = Date.now()) {
  const ns = nowStamp(now);
  const mk = (date) => ({ date, start: details.start, end: details.end, past: `${date}T${details.start}` <= ns });
  if (sch.mode === 'once') return isDate(sch.date) ? [mk(sch.date)] : [];
  if (!isDate(sch.startDate) || !isDate(sch.endDate) || sch.endDate < sch.startDate) return [];
  const out = [];
  for (let d = sch.startDate, i = 0; d <= sch.endDate && i < 400; d = addDays(d, 1), i += 1) {
    if (sch.repeats === 'daily' || (sch.repeats === 'weekly' && sch.days.includes(dow(d)))) out.push(mk(d));
  }
  return out;
}

export function validateSchedule(details, sch, now = Date.now()) {
  const e = {};
  const today = laParts(now).date;
  if (sch.mode === 'once') {
    if (!isDate(sch.date)) e.date = 'Choose a date.';
    else if (sch.date < today) e.date = 'Choose today or a future date.';
  } else {
    if (!['weekly', 'daily'].includes(sch.repeats)) e.repeats = 'Choose how often it repeats.';
    if (sch.repeats === 'weekly' && !sch.days.length) e.days = 'Choose at least one day of the week.';
    if (!isDate(sch.startDate)) e.startDate = 'Choose a start date.';
    if (!isDate(sch.endDate)) e.endDate = 'Choose an end date.';
    if (isDate(sch.startDate) && isDate(sch.endDate)) {
      if (sch.endDate < sch.startDate) e.endDate = 'The end date must be on or after the start date.';
      else if (daysBetween(sch.startDate, sch.endDate) > 180) e.endDate = 'Schedules can cover up to 6 months.';
      if (sch.endDate < today) e.endDate = 'The schedule has already ended. Choose a future end date.';
    }
  }
  if (!Object.keys(e).length) {
    const occs = generateOccurrences(details, sch, now).filter((o) => !o.past && !(sch.skipped || []).includes(o.date));
    if (!occs.length) e.schedule = 'This schedule has no upcoming dates to publish. Change the dates or days.';
  }
  return e;
}

export function saveDraft(state, { userId, details }) {
  return { ...state, drafts: { ...state.drafts, [userId]: { ...(state.drafts?.[userId] || {}), details } } };
}

/** Story STY-22 publish; refuses invalid details or schedules (story comment). */
export function publishActivity(state, { details, schedule, userId }, now = Date.now()) {
  const user = userById(state, userId);
  if (!user || user.role !== 'manager') return { ok: false, error: 'Only approved managers can publish activities.' };
  const site = siteById(state, details.siteId);
  if (site && site.providerId !== user.providerId) return { ok: false, error: 'You can only publish activities at your provider’s locations.' };
  const de = validateActivity(details);
  if (Object.keys(de).length) return { ok: false, step: 'details', errors: de, error: 'Some activity details are missing or invalid. Nothing was published.' };
  const se = validateSchedule(details, schedule, now);
  if (Object.keys(se).length) return { ok: false, step: 'schedule', errors: se, error: 'The schedule has a problem. Nothing was published.' };
  const act = {
    id: uid('ac'), providerId: user.providerId, title: clean(details.title), type: details.type, siteId: details.siteId,
    start: details.start, end: details.end, capacity: +details.capacity, volunteerSlots: +details.volunteerSlots,
    access: clean(details.access), comment: clean(details.comment), description: clean(details.comment) || SERVICE_TYPES.find((t) => t.id === details.type).blurb + '.',
    images: parseImageUrls(details.imageUrls),
    free: true, schedule: { ...schedule }, createdBy: user.name, publishedAt: now,
    responsibilities: `Welcome guests, find their registration and check them in for ${clean(details.title)}. Help set up and tidy up.`,
  };
  const skipped = schedule.skipped || [];
  const all = generateOccurrences(details, schedule, now).filter((o) => !o.past); // past dates are never opened
  const occurrences = all.map((o) => ({
    id: uid('oc'), activityId: act.id, date: o.date, start: o.start, end: o.end, siteId: details.siteId,
    capacity: +details.capacity, volunteerSlots: +details.volunteerSlots,
    status: skipped.includes(o.date) ? 'canceled' : 'published', cancelReason: skipped.includes(o.date) ? 'Not scheduled' : '',
    comment: '', updatedAt: now, updatedBy: user.name,
  }));
  const shifts = +details.volunteerSlots > 0 ? occurrences.map((o) => ({
    id: uid('sf'), occurrenceId: o.id, providerId: user.providerId, title: `${act.title} check-in`, managerName: user.name,
    responsibilities: act.responsibilities, arrival: DEFAULT_ARRIVAL, checkin: true, updatedAt: now,
  })) : [];
  const drafts = { ...state.drafts }; delete drafts[userId];
  return {
    ok: true, activity: act, published: occurrences.filter((o) => o.status === 'published').length, canceled: skipped.length,
    state: { ...state, activities: [...state.activities, act], occurrences: [...state.occurrences, ...occurrences], shifts: [...state.shifts, ...shifts], drafts },
  };
}

/* ------------------------------------------------------------------ change one occurrence (STY-23/24) */

export function validateOccurrenceChange(state, occ, ch, scope, now = Date.now()) {
  const e = {};
  const today = laParts(now).date;
  if (scope === 'this') {
    if (!isDate(ch.date)) e.date = 'Choose a date.';
    else if (ch.date < today) e.date = 'Choose today or a future date.';
  }
  if (!isTime(ch.start)) e.start = 'Choose a start time.';
  if (!isTime(ch.end)) e.end = 'Choose an end time.';
  if (isTime(ch.start) && isTime(ch.end) && toMin(ch.end) <= toMin(ch.start)) e.end = 'End time must be after the start time.';
  if (scope === 'this' && isDate(ch.date) && isTime(ch.start) && `${ch.date}T${ch.start}` <= nowStamp(now)) e.start = 'This time has already passed.';
  if (!clean(ch.siteId)) e.siteId = 'Choose a location.';
  const targets = scope === 'this' ? [occ] : futureSiblings(state, occ, now);
  const maxReg = Math.max(...targets.map((o) => state.registrations.filter((r) => r.occurrenceId === o.id).length));
  const maxAsg = Math.max(...targets.map((o) => {
    const sh = state.shifts.find((s) => s.occurrenceId === o.id);
    return sh ? state.assignments.filter((a) => a.shiftId === sh.id).length : 0;
  }));
  if (!isInt(ch.capacity) || +ch.capacity < 1) e.capacity = 'Enter 1 or more participants.';
  else if (+ch.capacity < maxReg) e.capacity = `${maxReg} people are already registered. Capacity can't be lower than that.`;
  if (!isInt(ch.volunteerSlots)) e.volunteerSlots = 'Enter a whole number (0 or more).';
  else if (+ch.volunteerSlots < maxAsg) e.volunteerSlots = `${maxAsg} volunteers already signed up. Slots can't be lower than that.`;
  if (!['published', 'canceled'].includes(ch.status)) e.status = 'Choose a status.';
  if (ch.status === 'canceled' && !clean(ch.comment)) e.comment = 'Add a short reason so people know why it was canceled.';
  if (clean(ch.comment).length > 200) e.comment = 'Keep the comment under 200 characters.';
  return e;
}

export function futureSiblings(state, occ, now = Date.now()) {
  const ns = nowStamp(now);
  return state.occurrences.filter((o) => o.activityId === occ.activityId && o.date >= occ.date && `${o.date}T${o.start}` > ns);
}

export function updateOccurrence(state, { occurrenceId, scope, changes, userId }, now = Date.now()) {
  const occ = state.occurrences.find((o) => o.id === occurrenceId);
  if (!occ) return { ok: false, error: 'We couldn’t find this occurrence.' };
  const act = state.activities.find((a) => a.id === occ.activityId);
  const user = userById(state, userId);
  if (!canManage(user, act.providerId)) return { ok: false, error: 'Only approved managers for this provider can change this activity.' };
  if (`${occ.date}T${occ.start}` <= nowStamp(now)) return { ok: false, error: 'This occurrence has already started or ended, so it can’t be changed.' };
  const errors = validateOccurrenceChange(state, occ, changes, scope, now);
  if (Object.keys(errors).length) return { ok: false, errors };
  const targets = new Set((scope === 'this' ? [occ] : futureSiblings(state, occ, now)).map((o) => o.id));
  const notices = [];
  const occurrences = state.occurrences.map((o) => {
    if (!targets.has(o.id)) return o;
    const next = {
      ...o, date: scope === 'this' ? changes.date : o.date, start: changes.start, end: changes.end, siteId: changes.siteId,
      capacity: +changes.capacity, volunteerSlots: +changes.volunteerSlots, status: changes.status,
      cancelReason: changes.status === 'canceled' ? clean(changes.comment) : '', comment: clean(changes.comment), updatedAt: now, updatedBy: user.name,
    };
    const moved = next.date !== o.date || next.start !== o.start || next.end !== o.end || next.siteId !== o.siteId;
    const statusChanged = next.status !== o.status;
    if (moved || statusChanged) {
      const sh = state.shifts.find((s) => s.occurrenceId === o.id);
      const vols = sh ? state.assignments.filter((a) => a.shiftId === sh.id).map((a) => a.userId) : [];
      const site = siteById(state, next.siteId);
      const was = `${fmtDate(o.date)} · ${fmtRange(o.start, o.end)}`;
      const text = next.status === 'canceled'
        ? `${act.title} on ${fmtDate(o.date)} is canceled. ${next.cancelReason ? `Reason: ${next.cancelReason}.` : ''} You don't need to come.`
        : `${act.title} is now ${fmtDate(next.date)} · ${fmtRange(next.start, next.end)} at ${site?.name}, ${site?.street}. It was ${was}.`;
      vols.forEach((uidV) => notices.push({ id: uid('nt'), userId: uidV, occurrenceId: o.id, title: next.status === 'canceled' ? 'Shift canceled · Please review' : 'Schedule change · Please review', text, by: user.name, createdAt: now, read: false }));
    }
    return next;
  });
  return { ok: true, changed: targets.size, notified: notices.length, state: { ...state, occurrences, notices: [...notices, ...state.notices] } };
}


/* ------------------------------------------------------------------ deletes & manager shift management */

const noticeFor = (state, userIds, { title, text, by, occurrenceId = null, shiftId = null }, now) =>
  userIds.map((u) => ({ id: uid('nt'), userId: u, occurrenceId, shiftId, title, text, by, createdAt: now, read: false }));

/** Delete a shelter (approved managers only). Its address stays available for existing activities. */
export function deleteShelter(state, { shelterId, userId }) {
  const s = state.shelters.find((x) => x.id === shelterId);
  if (!s) return { ok: false, error: 'This shelter was already deleted.' };
  if (!canManage(userById(state, userId), s.providerId)) return { ok: false, error: 'Only approved managers for this provider can delete this shelter.' };
  // Remove its location too, unless an activity or shift still uses it.
  const siteId = `site-${shelterId}`;
  const inUse = state.activities.some((x) => x.siteId === siteId) || state.occurrences.some((x) => x.siteId === siteId) || state.shifts.some((x) => x.siteId === siteId);
  return { ok: true, shelter: s, state: { ...state, shelters: state.shelters.filter((x) => x.id !== shelterId), sites: inUse ? state.sites : state.sites.filter((x) => x.id !== siteId) } };
}

/**
 * Delete an activity (event) with all its dates and their volunteer shifts.
 * Refused while people are registered for an upcoming date: cancel those dates instead so registrants see it.
 * Volunteers signed up for upcoming dates get a notice.
 */
export function deleteActivity(state, { activityId, userId }, now = Date.now()) {
  const act = state.activities.find((a) => a.id === activityId);
  if (!act) return { ok: false, error: 'This activity was already deleted.' };
  const user = userById(state, userId);
  if (!canManage(user, act.providerId)) return { ok: false, error: 'Only approved managers for this provider can delete this activity.' };
  const ns = nowStamp(now);
  const occs = state.occurrences.filter((o) => o.activityId === activityId);
  const occIds = new Set(occs.map((o) => o.id));
  const upcomingRegs = state.registrations.filter((r) => occIds.has(r.occurrenceId) && (() => { const o = occs.find((x) => x.id === r.occurrenceId); return o.status === 'published' && `${o.date}T${o.end}` > ns; })());
  if (upcomingRegs.length) return { ok: false, reason: 'registrations', error: `${upcomingRegs.length} ${upcomingRegs.length === 1 ? 'person is' : 'people are'} registered for upcoming dates. Cancel those dates instead, so they can see the change.` };
  const shiftIds = new Set(state.shifts.filter((sh) => occIds.has(sh.occurrenceId)).map((sh) => sh.id));
  const upcomingShiftIds = new Set(state.shifts.filter((sh) => shiftIds.has(sh.id) && (() => { const o = occs.find((x) => x.id === sh.occurrenceId); return `${o.date}T${o.start}` > ns; })()).map((sh) => sh.id));
  const vols = [...new Set(state.assignments.filter((a) => upcomingShiftIds.has(a.shiftId)).map((a) => a.userId))];
  const notices = noticeFor(state, vols, { title: 'Shift removed · Please review', text: `${act.title} was removed from the schedule, so your upcoming check-in shift for it is canceled. You don't need to come.`, by: user.name }, now);
  return {
    ok: true, removedDates: occs.length, notified: notices.length,
    state: {
      ...state,
      activities: state.activities.filter((a) => a.id !== activityId),
      occurrences: state.occurrences.filter((o) => !occIds.has(o.id)),
      shifts: state.shifts.filter((sh) => !shiftIds.has(sh.id)),
      assignments: state.assignments.filter((a) => !shiftIds.has(a.shiftId)),
      registrations: state.registrations.filter((r) => !occIds.has(r.occurrenceId)),
      notices: [...notices, ...state.notices.filter((n) => !occIds.has(n.occurrenceId))],
    },
  };
}

export const shiftToForm = (sh) => ({
  title: sh?.title || '', siteId: sh?.siteId || '', place: sh?.place || '', date: sh?.date || '', start: sh?.start || '', end: sh?.end || '',
  slots: sh ? String(sh.slots) : '', responsibilities: sh?.responsibilities || '', arrival: sh?.arrival || '',
});

/** Validation for manager-created (standalone) shifts. */
export function validateShift(state, f, now = Date.now(), { assigned = 0, providerId } = {}) {
  const e = {};
  const t = clean(f.title);
  if (!t) e.title = 'Enter a shift title.'; else if (t.length < 3 || t.length > 60) e.title = 'Use 3 to 60 characters.';
  const site = siteById(state, f.siteId);
  if (!site) e.siteId = 'Choose where the shift happens.'; else if (providerId && site.providerId !== providerId) e.siteId = 'Choose one of your provider’s locations.';
  if (clean(f.place).length > 40) e.place = 'Keep this under 40 characters.';
  if (!isDate(f.date)) e.date = 'Choose a date.'; else if (f.date < laParts(now).date) e.date = 'Choose today or a future date.';
  if (!isTime(f.start)) e.start = 'Choose a start time.';
  if (!isTime(f.end)) e.end = 'Choose an end time.';
  if (isTime(f.start) && isTime(f.end) && toMin(f.end) <= toMin(f.start)) e.end = 'End time must be after the start time.';
  if (!e.date && isTime(f.start) && `${f.date}T${f.start}` <= nowStamp(now)) e.start = 'This time has already passed.';
  if (!isInt(f.slots) || +f.slots < 1) e.slots = 'Enter how many volunteers you need (1 or more).';
  else if (+f.slots > 50) e.slots = 'Enter 50 or fewer.';
  else if (+f.slots < assigned) e.slots = `${assigned} volunteers already signed up. Openings can't be lower than that.`;
  const r = clean(f.responsibilities);
  if (!r) e.responsibilities = 'Describe what volunteers will do.'; else if (r.length > 400) e.responsibilities = 'Keep this under 400 characters.';
  if (clean(f.arrival).length > 300) e.arrival = 'Keep this under 300 characters.';
  return e;
}

/** Create a standalone volunteer shift (story comment on STY-15: the creation of new shifts must be specified). */
export function createShift(state, { form, userId }, now = Date.now()) {
  const user = userById(state, userId);
  if (!user || user.role !== 'manager') return { ok: false, error: 'Only approved managers can create shifts.' };
  const errors = validateShift(state, form, now, { providerId: user.providerId });
  if (Object.keys(errors).length) return { ok: false, errors };
  const sh = {
    id: uid('sf'), occurrenceId: null, providerId: user.providerId, title: clean(form.title), siteId: form.siteId, place: clean(form.place),
    date: form.date, start: form.start, end: form.end, slots: +form.slots, managerName: user.name,
    responsibilities: clean(form.responsibilities), arrival: clean(form.arrival) || DEFAULT_ARRIVAL, checkin: false, status: 'published', updatedAt: now,
  };
  return { ok: true, shift: sh, state: { ...state, shifts: [...state.shifts, sh] } };
}

/** Edit a standalone shift; assigned volunteers are notified when the date, time or place changes. */
export function updateShift(state, { shiftId, form, userId }, now = Date.now()) {
  const sh = state.shifts.find((x) => x.id === shiftId);
  if (!sh) return { ok: false, error: 'This shift was deleted.' };
  if (sh.occurrenceId) return { ok: false, error: 'This shift belongs to an event date. Change the event date instead.' };
  const user = userById(state, userId);
  if (!canManage(user, sh.providerId)) return { ok: false, error: 'Only approved managers for this provider can change this shift.' };
  if (`${sh.date}T${sh.start}` <= nowStamp(now)) return { ok: false, error: 'This shift has already started, so it can’t be changed.' };
  const assignedIds = state.assignments.filter((a) => a.shiftId === shiftId).map((a) => a.userId);
  const errors = validateShift(state, form, now, { assigned: assignedIds.length, providerId: sh.providerId });
  if (Object.keys(errors).length) return { ok: false, errors };
  const next = { ...sh, title: clean(form.title), siteId: form.siteId, place: clean(form.place), date: form.date, start: form.start, end: form.end, slots: +form.slots, responsibilities: clean(form.responsibilities), arrival: clean(form.arrival) || DEFAULT_ARRIVAL, updatedAt: now, managerName: sh.managerName };
  const moved = next.date !== sh.date || next.start !== sh.start || next.end !== sh.end || next.siteId !== sh.siteId || next.place !== sh.place;
  const site = siteById(state, next.siteId);
  const notices = moved ? noticeFor(state, assignedIds, { shiftId, title: 'Schedule change · Please review', text: `${next.title} is now ${fmtDate(next.date)} · ${fmtRange(next.start, next.end)} at ${site?.name}${next.place ? ` · ${next.place}` : ''}. It was ${fmtDate(sh.date)} · ${fmtRange(sh.start, sh.end)}.`, by: user.name }, now) : [];
  return { ok: true, shift: next, notified: notices.length, state: { ...state, shifts: state.shifts.map((x) => (x.id === shiftId ? next : x)), notices: [...notices, ...state.notices] } };
}

/** Delete a standalone shift; its sign-ups are removed and those volunteers are notified. */
export function deleteShift(state, { shiftId, userId }, now = Date.now()) {
  const sh = state.shifts.find((x) => x.id === shiftId);
  if (!sh) return { ok: false, error: 'This shift was already deleted.' };
  if (sh.occurrenceId) return { ok: false, error: 'This shift belongs to an event date. Change the event date’s volunteer slots instead.' };
  const user = userById(state, userId);
  if (!canManage(user, sh.providerId)) return { ok: false, error: 'Only approved managers for this provider can delete this shift.' };
  const vols = state.assignments.filter((a) => a.shiftId === shiftId).map((a) => a.userId);
  const upcoming = `${sh.date}T${sh.start}` > nowStamp(now);
  const notices = upcoming ? noticeFor(state, vols, { title: 'Shift canceled · Please review', text: `${sh.title} on ${fmtDate(sh.date)} · ${fmtRange(sh.start, sh.end)} was canceled. You don't need to come.`, by: user.name }, now) : [];
  return {
    ok: true, notified: notices.length,
    state: { ...state, shifts: state.shifts.filter((x) => x.id !== shiftId), assignments: state.assignments.filter((a) => a.shiftId !== shiftId), notices: [...notices, ...state.notices] },
  };
}

export const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const dowLabel = (i) => DOW[i];
