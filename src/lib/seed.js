// Demo data (hard-coded, see README "Limitations"). Every date is relative to *today* in
// America/Los_Angeles so freshness labels, upcoming events and check-in always work.
import { laParts, addDays, dow, laToMs } from './time.js';

const H = 3600000, M = 60000;
export const SEED_VERSION = 12;

export function buildSeed(now = Date.now()) {
  const today = laParts(now).date;
  const d = (n) => addDays(today, n);
  // "earlier today" stamp that never crosses midnight (for providers who confirmed today)
  const minsSinceMidnight = (() => { const [h, m] = laParts(now).time.split(':').map(Number); return h * 60 + m; })();
  const todayAgo = (mins) => now - Math.min(mins, Math.max(minsSinceMidnight - 5, 1)) * M;

  const users = [
    { id: 'u-maya', name: 'Emma Chen', first: 'Emma', initials: 'EC', role: 'volunteer' },
    { id: 'u-elena', name: 'Sophia Ruiz', first: 'Sophia', initials: 'SR', role: 'manager', providerId: 'p-harbor' },
    { id: 'u-sam', name: 'Sam Okafor', first: 'Sam', initials: 'SO', role: 'manager', providerId: 'p-southbay' },
    // other volunteers (already staffed shifts)
    { id: 'u-v2', name: 'Jordan Lee', first: 'Jordan', initials: 'JL', role: 'volunteer' },
    { id: 'u-v3', name: 'Priya N.', first: 'Priya', initials: 'PN', role: 'volunteer' },
    { id: 'u-v4', name: 'Tom W.', first: 'Tom', initials: 'TW', role: 'volunteer' },
  ];
  const providers = [
    { id: 'p-harbor', name: 'Harbor House Outreach' },
    { id: 'p-eastbay', name: 'East Bay Shelter Network' },
    { id: 'p-sf', name: 'Mission Street Services' },
    { id: 'p-southbay', name: 'South Bay Family Services' },
  ];

  const sh = (o) => ({ serviceType: 'Emergency shelter', access: '', notes: '', ...o });
  const shelters = [
    sh({ id: 'sh-harbor', providerId: 'p-harbor', name: 'Harbor House Shelter', street: '240 Harbor Way', city: 'Oakland', zip: '94607', lat: 37.7990, lng: -122.2790, phone: '(510) 555-0142', intake: { days: 'Every day', opens: '08:00', closes: '20:00' }, totalBeds: 40, availableBeds: 8, status: 'open', updatedAt: todayAgo(130), updatedBy: 'Sophia Ruiz', access: 'Adults 18+. No ID needed. Step-free entry. Pets under 30 lb welcome.', notes: 'Side gate sticks—please ring the bell. We can store one bag. Ask staff about a lower bunk if stairs are difficult.' }),
    sh({ id: 'sh-stmary', providerId: 'p-eastbay', name: "St. Mary's Haven", street: '925 Brush St', city: 'Oakland', zip: '94607', lat: 37.8060, lng: -122.2760, phone: '(510) 555-0177', intake: { days: 'Every day', opens: '17:00', closes: '22:00' }, totalBeds: 30, availableBeds: 3, status: 'limited', updatedAt: now - 20 * H, updatedBy: 'Front desk', access: 'Adults 50+ given priority. ID helpful but not required.', notes: 'Hot dinner at 6:30 PM for guests.' }),
    sh({ id: 'sh-lakeside', providerId: 'p-eastbay', serviceType: "Women's shelter", name: "Lakeside Women's Shelter", street: '1520 Lakeshore Ave', city: 'Oakland', zip: '94606', lat: 37.8010, lng: -122.2470, phone: '(510) 555-0119', intake: { days: 'Every day', opens: '16:00', closes: '21:00' }, totalBeds: 24, availableBeds: 0, status: 'full', updatedAt: todayAgo(40), updatedBy: 'Front desk', access: 'Women and children. Confidential location support available.', notes: 'Waitlist opens at 4:00 PM. Call for a callback.' }),
    sh({ id: 'sh-westoak', providerId: 'p-eastbay', serviceType: 'Navigation center', name: 'West Oakland Navigation Center', street: '3050 Mandela Pkwy', city: 'Oakland', zip: '94608', lat: 37.8230, lng: -122.2870, phone: '(510) 555-0160', intake: { days: 'Weekdays', opens: '09:00', closes: '17:00' }, totalBeds: 60, availableBeds: null, status: 'open', updatedAt: todayAgo(200), updatedBy: 'Case manager', access: 'Referral helpful. Couples and partners welcome.', notes: 'Bed count changes during the day. Call for current beds.' }),
    sh({ id: 'sh-berkeley', providerId: 'p-eastbay', name: 'Berkeley Hope Center', street: '2140 Shattuck Ave', city: 'Berkeley', zip: '94704', lat: 37.8700, lng: -122.2680, phone: '(510) 555-0133', intake: { days: 'Every day', opens: '18:00', closes: '07:00' }, totalBeds: 50, availableBeds: 12, status: 'open', updatedAt: todayAgo(75), updatedBy: 'Night staff', access: 'Adults 18+. Wheelchair accessible.', notes: 'Lockers available.' }),
    sh({ id: 'sh-mission', providerId: 'p-sf', name: 'Mission Street Shelter', street: '1001 Mission St', city: 'San Francisco', zip: '94103', lat: 37.7800, lng: -122.4100, phone: '(415) 555-0188', intake: { days: 'Every day', opens: '16:00', closes: '23:00' }, totalBeds: 60, availableBeds: 2, status: 'limited', updatedAt: todayAgo(25), updatedBy: 'Intake desk', access: 'Adults 18+. Se habla español.', notes: '' }),
    sh({ id: 'sh-riverside', providerId: 'p-southbay', serviceType: 'Family shelter', name: 'Riverside Family Shelter', street: '245 River St', city: 'San Jose', zip: '95110', lat: 37.3400, lng: -121.8950, phone: '(408) 555-0142', intake: { days: 'Every day', opens: '18:00', closes: '22:00' }, totalBeds: 40, availableBeds: 8, status: 'open', updatedAt: todayAgo(12), updatedBy: 'Sam Okafor', access: 'Families with children. Pets OK.', notes: 'Family rooms available.' }),
    sh({ id: 'sh-sunny', providerId: 'p-southbay', name: 'Sunnyvale Safe Harbor', street: '420 S Mathilda Ave', city: 'Sunnyvale', zip: '94086', lat: 37.3720, lng: -122.0300, phone: '(408) 555-0101', intake: { days: 'Weekends', opens: '18:00', closes: '21:00' }, totalBeds: 20, availableBeds: null, status: 'closed', updatedAt: now - 8 * 24 * H, updatedBy: 'Volunteer lead', access: '', notes: 'Weekend-only site.' }),
    sh({ id: 'sh-fremont', providerId: 'p-southbay', serviceType: 'Family shelter', name: 'Fremont Family Haven', street: '39155 Liberty St', city: 'Fremont', zip: '94538', lat: 37.5500, lng: -121.9800, phone: '(510) 555-0155', intake: { days: 'Every day', opens: '15:00', closes: '20:00' }, totalBeds: 20, availableBeds: 5, status: 'open', updatedAt: todayAgo(180), updatedBy: 'Front desk', access: 'Families only.', notes: '' }),
  ];

  const TAGS = { 'sh-harbor': ['Pets OK', 'Wheelchair access'], 'sh-lakeside': ['Women', 'Families'], 'sh-berkeley': ['Wheelchair access'], 'sh-riverside': ['Families', 'Pets OK'], 'sh-fremont': ['Families'], 'sh-sunny': ['Youth'], 'sh-mission': ['Wheelchair access'] };
  shelters.forEach((s) => { s.tags = TAGS[s.id] || []; });

  const sites = [
    ...shelters.map((s) => ({ id: `site-${s.id}`, providerId: s.providerId, name: s.name.replace(' Shelter', ''), street: s.street, city: s.city, zip: s.zip, lat: s.lat, lng: s.lng })),
    { id: 'site-library', providerId: 'p-harbor', name: 'Oakland Main Library', street: '125 14th St', city: 'Oakland', zip: '94612', lat: 37.8020, lng: -122.2690 },
    { id: 'site-laundro', providerId: 'p-eastbay', name: 'Wash & Fold Co-op', street: '1712 7th St', city: 'Oakland', zip: '94607', lat: 37.8050, lng: -122.2950 },
  ];

  // Activities (recurring) and their occurrences
  const acts = [
    { id: 'ac-lunch', providerId: 'p-harbor', title: 'Community lunch', type: 'Meals', siteId: 'site-sh-harbor', start: '12:00', end: '13:00', capacity: 20, volunteerSlots: 3, days: [0, 1, 2, 3, 4, 5, 6], from: -6, to: 20, access: 'Adults 18+. Step-free entry. No ID needed.', description: 'Warm lunch and a welcoming place to sit. Vegetarian meals available.' },
    { id: 'ac-hhdinner', providerId: 'p-harbor', title: 'Community dinner', type: 'Meals', siteId: 'site-sh-harbor', start: '18:00', end: '19:30', capacity: 20, volunteerSlots: 3, days: [0, 1, 2, 3, 4, 5, 6], from: -6, to: 20, access: 'Adults 18+. Step-free entry. No ID needed.', description: 'Hot dinner and a warm place to sit. Vegetarian meals available.' },
    { id: 'ac-breakfast', providerId: 'p-harbor', title: 'Community breakfast', type: 'Meals', siteId: 'site-sh-harbor', start: '08:00', end: '09:00', capacity: 30, volunteerSlots: 4, days: [6], from: -7, to: 27, access: 'Everyone welcome. Step-free entry.', description: 'Hot breakfast, coffee and fruit.' },
    { id: 'ac-closet', providerId: 'p-harbor', title: 'Clothing closet', type: 'Clothing', siteId: 'site-sh-harbor', start: '14:00', end: '16:00', capacity: 25, volunteerSlots: 3, days: [4], from: -7, to: 27, access: 'Everyone welcome. Take up to 5 items per visit.', description: 'Free warm clothes, shoes and blankets. Sizes for adults and kids.' },
    { id: 'ac-benefits', providerId: 'p-harbor', title: 'Benefits help desk', type: 'Benefits', siteId: 'site-library', start: '13:00', end: '15:00', capacity: 10, volunteerSlots: 2, days: [3], from: -7, to: 27, access: 'Bring any papers you have. No ID required to get started.', description: 'One-on-one help with CalFresh, Medi-Cal, ID and housing applications.' },
    { id: 'ac-laundry', providerId: 'p-eastbay', title: 'Free laundry day', type: 'Laundry', siteId: 'site-laundro', start: '10:00', end: '14:00', capacity: 12, volunteerSlots: 2, days: [2, 4, 6], from: -7, to: 27, access: 'Soap provided. One load per person.', description: 'Free washing and drying while you wait. Coffee available.' },
    { id: 'ac-showers', providerId: 'p-eastbay', title: 'Shower van', type: 'Showers', siteId: 'site-sh-berkeley', start: '09:00', end: '13:00', capacity: 16, volunteerSlots: 2, days: [1, 3, 5, 0], from: -7, to: 27, access: 'Towels and hygiene kits provided. Wheelchair-accessible stall.', description: 'Private hot showers. 15 minutes per person.' },
    { id: 'ac-dinner', providerId: 'p-southbay', title: 'Riverside family dinner', type: 'Meals', siteId: 'site-sh-riverside', start: '17:00', end: '18:30', capacity: 40, volunteerSlots: 4, days: [0, 1, 2, 3, 4, 5, 6], from: -3, to: 20, access: 'Families welcome. Kids eat first.', description: 'Hot family-style dinner.' },
  ];

  const activities = [];
  const occurrences = [];
  const shifts = [];
  acts.forEach((a) => {
    activities.push({
      id: a.id, providerId: a.providerId, title: a.title, type: a.type, siteId: a.siteId, start: a.start, end: a.end,
      capacity: a.capacity, volunteerSlots: a.volunteerSlots, access: a.access, comment: '', description: a.description, free: true,
      schedule: { mode: 'recurring', repeats: a.days.length === 7 ? 'daily' : 'weekly', days: a.days, startDate: d(a.from), endDate: d(a.to) },
      createdBy: 'Staff', publishedAt: now - 30 * 24 * H,
      responsibilities: `Welcome guests, find their registration and manually check them in for ${a.title}. Ask the manager for help with walk-ins.`,
    });
    for (let i = a.from; i <= a.to; i += 1) {
      const date = d(i);
      if (!a.days.includes(dow(date))) continue;
      const id = `oc-${a.id.slice(3)}-${i < 0 ? 'm' : ''}${Math.abs(i)}`;
      occurrences.push({ id, activityId: a.id, date, start: a.start, end: a.end, siteId: a.siteId, capacity: a.capacity, volunteerSlots: a.volunteerSlots, status: 'published', cancelReason: '', comment: '', updatedAt: todayAgo(240), updatedBy: a.providerId === 'p-harbor' ? 'Sophia Ruiz' : 'Staff' });
      shifts.push({ id: `sf-${id.slice(3)}`, occurrenceId: id, providerId: a.providerId, title: `${a.title} check-in`, managerName: a.providerId === 'p-harbor' ? 'Sophia Ruiz' : a.providerId === 'p-southbay' ? 'Sam Okafor' : 'Dana Brooks', responsibilities: `Welcome guests, find their registration and manually check them in for ${a.title}. Ask the manager for help with walk-ins.`, arrival: 'Arrive 10 minutes early. Brief orientation provided; no prior experience needed. Keep attendee names private. A seated check-in station is available.', checkin: true, updatedAt: now - 3 * 24 * H });
    }
  });

  // Featured event for the demo = today's lunch before 1 PM, otherwise today's dinner, so Emma's
  // check-in work is always on a live event. It was changed this morning (schedule-change notice) and is nearly full.
  const featuredAct = minsSinceMidnight < 13 * 60 ? 'ac-lunch' : 'ac-hhdinner';
  const lunchToday = occurrences.find((o) => o.activityId === featuredAct && o.date === today);
  const featuredTitle = featuredAct === 'ac-lunch' ? 'Community lunch' : 'Community dinner';
  const [fh, fm] = lunchToday.start.split(':').map(Number);
  const was = `${((fh % 12) || 12)}:${String(fm + 30).padStart(2, '0')} ${fh >= 12 ? 'PM' : 'AM'}`;
  const is = `${((fh % 12) || 12)}:${String(fm).padStart(2, '0')} ${fh >= 12 ? 'PM' : 'AM'}`;
  lunchToday.updatedAt = todayAgo(150); lunchToday.updatedBy = 'Sophia Ruiz';
  // One canceled breakfast in the future (shows "Canceled" and registration closed)
  const nextBreakfasts = occurrences.filter((o) => o.activityId === 'ac-breakfast' && o.date > today);
  if (nextBreakfasts[1]) Object.assign(nextBreakfasts[1], { status: 'canceled', cancelReason: 'Kitchen maintenance', comment: 'Kitchen maintenance', updatedBy: 'Sophia Ruiz' });

  // Standalone volunteer shifts (not tied to an event)
  const nextDow = (target) => { for (let i = 1; i <= 7; i += 1) if (dow(d(i)) === target) return d(i); return d(1); };
  shifts.push(
    { id: 'sf-donation', occurrenceId: null, providerId: 'p-harbor', title: 'Donation sorting', date: nextDow(4), start: '14:00', end: '16:00', siteId: 'site-sh-harbor', slots: 4, managerName: 'Sophia Ruiz', responsibilities: 'Sort donated supplies and prepare items for distribution. Ask Sophia where each category belongs.', arrival: 'Arrive 10 minutes early. Brief orientation provided; no prior experience needed. Ask Sophia about seating or other accessibility needs.', place: 'Supply room', checkin: false, status: 'published', updatedAt: now - 2 * 24 * H },
    { id: 'sf-intake', occurrenceId: null, providerId: 'p-harbor', title: 'Evening intake desk', date: nextDow(5), start: '18:00', end: '21:00', siteId: 'site-sh-harbor', slots: 2, managerName: 'Sophia Ruiz', responsibilities: 'Greet guests arriving for the night, explain house rules and hand out bedding.', arrival: 'Arrive 15 minutes early for a handoff from the day team.', place: 'Front desk', checkin: false, status: 'published', updatedAt: now - 2 * 24 * H },
    { id: 'sf-pantry', occurrenceId: null, providerId: 'p-eastbay', title: 'Pantry restock', date: d(2), start: '09:00', end: '11:00', siteId: 'site-sh-stmary', slots: 3, managerName: 'Dana Brooks', responsibilities: 'Unload the food delivery and restock shelves. Some lifting (up to 20 lb).', arrival: 'Wear closed-toe shoes. Enter by the side door.', place: 'Pantry', checkin: false, status: 'published', updatedAt: now - 30 * H },
    { id: 'sf-inventory', occurrenceId: null, providerId: 'p-southbay', title: 'Warehouse inventory', date: d(3), start: '10:00', end: '13:00', siteId: 'site-sh-riverside', slots: 5, managerName: 'Sam Okafor', responsibilities: 'Count and label donated items using a simple checklist.', arrival: 'Check in with Sam at the loading dock.', place: 'Warehouse', checkin: false, status: 'published', updatedAt: now - 30 * H },
  );

  // Assignments: Emma on today's lunch check-in (3 of 3 staffed). Intake desk is full.
  const lunchShift = shifts.find((s) => s.occurrenceId === lunchToday.id);
  const assignments = [
    { id: 'as-1', shiftId: lunchShift.id, userId: 'u-maya', note: '', createdAt: now - 4 * 24 * H },
    { id: 'as-2', shiftId: lunchShift.id, userId: 'u-v2', note: '', createdAt: now - 4 * 24 * H },
    { id: 'as-3', shiftId: lunchShift.id, userId: 'u-v3', note: '', createdAt: now - 4 * 24 * H },
    { id: 'as-4', shiftId: 'sf-intake', userId: 'u-v2', note: '', createdAt: now - 2 * 24 * H },
    { id: 'as-5', shiftId: 'sf-intake', userId: 'u-v4', note: '', createdAt: now - 2 * 24 * H },
    { id: 'as-6', shiftId: 'sf-donation', userId: 'u-v3', note: '', createdAt: now - 2 * 24 * H },
  ];

  // Registrations: today's lunch 18 / 20 (8 checked in). Refs L-1025 … L-1042.
  const names = ['Alex R.', 'Bea M.', 'Carlos D.', 'Dee W.', 'Eli K.', 'Fatima S.', 'Gus P.', 'Hana L.', 'Ivan T.', 'Jamie T.', 'Kim O.', 'Luis F.', 'Marcus J.', 'Nora B.', 'Omar H.', 'Pat Q.', 'Rosa V.', 'Sid G.'];
  const registrations = [];
  let ref = 1025;
  names.slice().reverse().forEach((n, i) => {
    const checked = ['Alex R.', 'Bea M.', 'Carlos D.', 'Dee W.', 'Eli K.', 'Fatima S.', 'Gus P.', 'Hana L.'].includes(n);
    registrations.push({ id: `rg-l${i}`, ref: `L-${ref++}`, occurrenceId: lunchToday.id, name: n, comment: n === 'Alex R.' ? 'A seat near the entrance would help. Thank you.' : '', createdAt: now - (30 - i) * H, checkedInAt: checked ? todayAgo(20 + i) : null, checkedInBy: checked ? 'Jordan Lee' : null });
  });
  // Fill one laundry day completely (shows "Full" + next step)
  const fullLaundry = occurrences.find((o) => o.activityId === 'ac-laundry' && o.date > today);
  for (let i = 0; i < 12; i += 1) registrations.push({ id: `rg-w${i}`, ref: `L-${ref++}`, occurrenceId: fullLaundry.id, name: `Guest ${i + 1}`, comment: '', createdAt: now - 10 * H, checkedInAt: null });
  // A few registrations on the next breakfast
  if (nextBreakfasts[0]) for (let i = 0; i < 6; i += 1) registrations.push({ id: `rg-b${i}`, ref: `L-${ref++}`, occurrenceId: nextBreakfasts[0].id, name: names[i + 3], comment: '', createdAt: now - 8 * H, checkedInAt: null });

  const notices = [{
    id: 'nt-seed', userId: 'u-maya', occurrenceId: lunchToday.id, title: 'Schedule change · Please review',
    text: `${featuredTitle} check-in today now starts at ${is}, not ${was}. Same place: Harbor House, 240 Harbor Way.`,
    by: 'Sophia Ruiz', createdAt: todayAgo(150), read: false,
  }];

  const base = {
    version: SEED_VERSION, session: { userId: null }, users, providers, shelters, sites, activities, occurrences, shifts,
    assignments, registrations, notices, nextRef: 1043 + Math.max(0, ref - 1043), myRegs: [], saved: { shelters: [], events: [] },
    drafts: {}, lastSearch: null,
  };
  return withSampleParticipants(base, now);
}

/* ---------- Sample participants for every sample event date ----------
 * • Upcoming dates with no registrations get some (25–70 % of capacity, so spots stay open), not checked in.
 * • Ended dates: no registrations → registrations, most checked in; only sample upcoming registrations and none
 *   checked in → most of them are checked in (attendance). A check-in shift with no volunteers gets volunteers.
 * Real registrations are never changed, and running it again changes nothing (ids come from the date's id).
 * The backend runs this at start-up and every hour, so dates that end later also get attendance. */
export const SAMPLE_ACTIVITY_IDS = ['ac-lunch', 'ac-hhdinner', 'ac-breakfast', 'ac-closet', 'ac-benefits', 'ac-laundry', 'ac-showers', 'ac-dinner'];
const GUESTS = ['Alex R.', 'Bea M.', 'Carlos D.', 'Dee W.', 'Eli K.', 'Fatima S.', 'Gus P.', 'Hana L.', 'Ivan T.', 'Jamie T.', 'Kim O.', 'Luis F.', 'Marcus J.', 'Nora B.', 'Omar H.', 'Pat Q.', 'Rosa V.', 'Sid G.', 'Tasha C.', 'Uma R.', 'Victor A.', 'Wen L.', 'Xavier P.', 'Yara N.', 'Zane K.', 'Ana G.', 'Ben S.', 'Cleo F.', 'Dmitri V.', 'Esme H.', 'Femi O.', 'Grace Y.', 'Hector M.', 'Isla D.', 'Jae P.', 'Kofi A.', 'Lena W.', 'Malik T.', 'Nia B.', 'Oscar E.'];
const FIRSTS = ['Ada', 'Bo', 'Cy', 'Dani', 'Ezra', 'Flo', 'Gil', 'Hal', 'Ines', 'Jo', 'Kai', 'Lou', 'Mo', 'Ned', 'Ola', 'Pia', 'Quinn', 'Ray', 'Sol', 'Tess', 'Ugo', 'Val', 'Wes', 'Xia', 'Yuri', 'Zoe', 'Abe', 'Bree', 'Cal', 'Dot'];
const VOLUNTEERS = ['u-maya', 'u-v2', 'u-v3', 'u-v4'];
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export function withSampleParticipants(state, now = Date.now()) {
  const { stamp: ns, date: today } = laParts(now);
  const sample = new Set(SAMPLE_ACTIVITY_IDS);
  const regCount = new Map(); state.registrations.forEach((r) => regCount.set(r.occurrenceId, (regCount.get(r.occurrenceId) || 0) + 1));
  const asgCount = new Map(); state.assignments.forEach((a) => asgCount.set(a.shiftId, (asgCount.get(a.shiftId) || 0) + 1));
  const userName = (id) => state.users.find((u) => u.id === id)?.name || 'Staff';
  const regs = []; const asgs = []; let nextRef = state.nextRef;
  const updated = new Map(); // registration id → checked-in copy
  for (const o of state.occurrences) {
    if (!sample.has(o.activityId) || o.status !== 'published') continue;
    const h = hash(o.id);
    const start = laToMs(o.date, o.start);
    const shift = state.shifts.find((s) => s.occurrenceId === o.id);
    if (`${o.date}T${o.start}` > ns) { // upcoming
      if (regCount.get(o.id)) continue;
      const n = Math.max(1, Math.round(o.capacity * (0.25 + ((h >>> 4) % 46) / 100)));
      const used = new Set();
      for (let i = 0; i < n; i += 1) {
        let k = h + i * 11; let name;
        do { name = `${FIRSTS[k % FIRSTS.length]} ${String.fromCharCode(65 + ((k >>> 5) % 26))}.`; k += 1; } while (used.has(name));
        used.add(name);
        regs.push({ id: `rg-u-${o.id.slice(3)}-${i}`, ref: `L-${nextRef++}`, occurrenceId: o.id, name, comment: '', createdAt: Math.min(now, start) - (2 + ((h + i) % 90)) * H, checkedInAt: null, checkedInBy: null });
      }
      continue;
    }
    if (`${o.date}T${o.end}` > ns) continue; // in progress: leave it to the volunteers
    const own = state.registrations.filter((r) => r.occurrenceId === o.id);
    const needVols = shift && !asgCount.get(shift.id);
    const needRegs = own.length === 0;
    const needAttendance = own.length > 0 && own.every((r) => r.id.startsWith('rg-u-') && !r.checkedInAt);
    if (!needVols && !needRegs && !needAttendance) continue;
    // Volunteers: all slots filled on most days, one short on some (max 4 sample volunteers)
    // (Emma, the demo volunteer, isn't put on today's ended dates so her check-in list stays focused.)
    const pool = o.date === today ? VOLUNTEERS.filter((u) => u !== 'u-maya') : VOLUNTEERS;
    const wantVol = Math.min(pool.length, Math.max(1, o.volunteerSlots - (h % 4 === 0 ? 1 : 0)));
    const vols = [];
    if (needVols) for (let j = 0; j < wantVol; j += 1) {
      const userId = pool[(h + j) % pool.length];
      vols.push(userId);
      asgs.push({ id: `as-h-${o.id.slice(3)}-${j}`, shiftId: shift.id, userId, note: '', createdAt: start - (3 + (h % 4)) * 24 * H });
    }
    const checker = vols.length ? userName(vols[0]) : (shift && userName(state.assignments.find((a) => a.shiftId === shift.id)?.userId)) || 'Staff';
    if (needAttendance) { // the upcoming sample registrations now become attendance
      const attendedN = Math.round(own.length * (0.7 + ((h >>> 9) % 26) / 100));
      own.forEach((r, i) => { if (i < attendedN) updated.set(r.id, { ...r, checkedInAt: start + ((i * 3 + (h % 7)) % 50) * M, checkedInBy: checker }); });
    }
    if (!needRegs) continue;
    // Participants: 55–95 % of capacity registered, 70–95 % of them attended
    const registered = Math.max(1, Math.round(o.capacity * (0.55 + ((h >>> 3) % 41) / 100)));
    const attended = Math.round(registered * (0.7 + ((h >>> 9) % 26) / 100));
    for (let i = 0; i < registered; i += 1) {
      const name = GUESTS[(h + i * 7) % GUESTS.length];
      const checked = i < attended;
      regs.push({
        id: `rg-h-${o.id.slice(3)}-${i}`, ref: `L-${nextRef++}`, occurrenceId: o.id, name, comment: '',
        createdAt: start - (2 + ((h + i) % 70)) * H, checkedInAt: checked ? start + ((i * 3 + (h % 7)) % 50) * M : null, checkedInBy: checked ? checker : null,
      });
    }
  }
  if (!regs.length && !asgs.length && !updated.size) return state;
  const kept = updated.size ? state.registrations.map((r) => updated.get(r.id) || r) : state.registrations;
  return { ...state, registrations: [...kept, ...regs], assignments: [...state.assignments, ...asgs], nextRef };
}
