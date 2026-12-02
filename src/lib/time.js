// All times are shown in America/Los_Angeles (interaction framework + footer).
// Dates are stored as 'YYYY-MM-DD' and times as 'HH:MM' (local LA wall-clock).
// Update stamps are stored as epoch milliseconds.
export const TZ = 'America/Los_Angeles';

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function laParts(ms = Date.now()) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const time = `${p.hour}:${p.minute}`;
  return { date, time, stamp: `${date}T${time}` };
}

export const todayLA = (ms) => laParts(ms).date;

export function addDays(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  return Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 86400000);
}

export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dow = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(date, { weekday = true, year = true } = {}) {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  const core = `${MON[m - 1]} ${d}${year ? `, ${y}` : ''}`;
  return weekday ? `${DOW[dow(date)]}, ${core}` : core;
}

export function fmtDay(date, now = Date.now()) {
  const t = todayLA(now);
  if (date === t) return `Today, ${fmtDate(date, { weekday: false, year: false })}`;
  if (date === addDays(t, 1)) return `Tomorrow, ${fmtDate(date, { weekday: false, year: false })}`;
  return fmtDate(date, { year: false });
}

export function fmtTime(hhmm) {
  if (!hhmm) return '';
  let [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

export function fmtRange(start, end) {
  const s = fmtTime(start), e = fmtTime(end);
  const [sv, sa] = s.split(' '), [, ea] = e.split(' ');
  return sa === ea ? `${sv}–${e}` : `${s}–${e}`;
}

export function fmtStamp(ms) {
  const { date, time } = laParts(ms);
  return `${fmtDate(date, { weekday: false })} · ${fmtTime(time)}`;
}

export function relAgo(ms, now = Date.now()) {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const d = Math.round(hr / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

// Style Guide §04/§06 freshness: green < 6 h, amber 6–24 h, amber + "stale" > 24 h.
export function freshness(ms, now = Date.now()) {
  const hrs = (now - ms) / 3600000;
  const level = hrs < 6 ? 'fresh' : hrs <= 24 ? 'aging' : 'stale';
  const confirmedToday = todayLA(ms) === todayLA(now);
  return { level, confirmedToday, ago: relAgo(ms, now), stamp: fmtStamp(ms) };
}

export const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const isTime = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v || '');
export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime());

// Time options every 30 minutes for structured-format dropdowns.
export const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const v = `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  return { value: v, label: fmtTime(v) };
});

/** Epoch ms for an LA wall-clock date + time ('YYYY-MM-DD', 'HH:MM'). */
export function laToMs(date, time = '00:00') {
  const [y, mo, d] = date.split('-').map(Number); const [h, mi] = time.split(':').map(Number);
  const want = Date.UTC(y, mo - 1, d, h, mi);
  let guess = want + 8 * 3600000;
  for (let i = 0; i < 2; i += 1) {
    const p = laParts(guess);
    const [py, pmo, pd] = p.date.split('-').map(Number); const [ph, pmi] = p.time.split(':').map(Number);
    guess += want - Date.UTC(py, pmo - 1, pd, ph, pmi);
  }
  return guess;
}
