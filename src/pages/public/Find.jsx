// "Find support nearby" — Stories STY-5 (find shelters), STY-7 (compare), STY-6 (currency),
// STY-12 (find community events). Shelters / Events toggle + bottom tabs (Navigation Tabs pattern),
// Search Filters pattern, and inline input feedback. Updated after the heuristic evaluation.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MapPin, Clock, BedDouble, Phone, LocateFixed, Search as SearchIcon, ArrowRight, TriangleAlert, CalendarDays, Users, X, CircleHelp, Trash2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { resolveLocation, milesBetween, nearestPlace, telUrl, PLACES } from '../../lib/geo.js';
import { shelterView, closestWithSpace, occView, CONFIRM_WINDOW_DAYS, SERVICE_TYPES, SHELTER_TAGS, validateShiftFilters } from '../../lib/rules.js';
import { fmtRange, fmtDay, fmtDate, laParts, addDays, dow } from '../../lib/time.js';
import { Alert, Chip, Empty, Fresh, Seg, ShelterChip } from '../../components/ui.jsx';
import { TYPE_ICON, TypeTag } from '../../components/icons.jsx';
import { scheduleSummary } from '../manager/Activities.jsx';
import { EventThumbnail } from '../../components/EventImages.jsx';

const RADIUS = 10;

export function intakeToday(s, now) {
  const d = dow(laParts(now).date);
  const open = s.intake.days === 'Every day' || (s.intake.days === 'Weekdays' && d >= 1 && d <= 5) || (s.intake.days === 'Weekends' && (d === 0 || d === 6));
  return open ? `Intake today ${fmtRange(s.intake.opens, s.intake.closes)}` : `No intake today · ${s.intake.days} ${fmtRange(s.intake.opens, s.intake.closes)}`;
}
const hasIntakeToday = (s, now) => !intakeToday(s, now).startsWith('No');

/** Shelter card: Can I go? (status) → Where? → Beds → When? → actions in fixed positions. */
export function ShelterCard({ s, dist, nearest, now, state, onRemove }) {
  const v = shelterView(state, s, now);
  const alt = s.status === 'full' ? closestWithSpace(state, s) : null;
  const unconfirmed = !v.confirmed;
  return (
    <article className="card svc" aria-label={s.name}>
      <div className="top">
        <ShelterChip s={s} />
        <Fresh ms={s.updatedAt} now={now} />
      </div>
      <h3>{s.name} {nearest && <span className="tag" style={{ verticalAlign: 'middle', marginLeft: 4, fontFamily: "'DM Sans', sans-serif" }}>Nearest</span>}</h3>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{dist != null ? `${dist.toFixed(1)} mi · ` : ''}{s.street}, {s.city}</p>
      <p className="meta" style={{ color: '#233e33' }}><BedDouble className="i" aria-hidden="true" />{s.availableBeds != null ? <span><b>{s.availableBeds} beds available</b> · {s.totalBeds} total</span> : <span>{s.totalBeds} beds total · <b>call for today's count</b></span>}</p>
      <p className="meta muted"><Clock className="i" aria-hidden="true" />{intakeToday(s, now)}</p>
      {s.tags?.length > 0 && <div className="row" style={{ gap: 6, marginTop: 10 }}>{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
      {unconfirmed && (
        <p className="err" style={{ color: '#7a4f00', marginTop: 10 }}><TriangleAlert className="i" aria-hidden="true" style={{ marginTop: 2 }} />Confirmation needed: not updated in the last {CONFIRM_WINDOW_DAYS} days. Call before traveling.</p>
      )}
      {alt && (
        <div className="next">
          <p className="eyebrow">Closest with space</p>
          <p style={{ margin: '6px 0 0', fontSize: 15 }}><Link to={`/shelter/${alt.x.id}`}><strong>{alt.x.name}</strong></Link> · {alt.x.availableBeds ?? 'Some'} beds · {alt.d.toFixed(1)} mi</p>
        </div>
      )}
      {/* Fixed positions on every card: View details left, Call right (heuristic evaluation: Ivy, Jun, Kush). */}
      <div className="actions">
        <Link className="btn btn-primary" to={`/shelter/${s.id}`} aria-label={`View details for ${s.name}`}>View details</Link>
        <a className="btn btn-outline" href={telUrl(s.phone)} aria-label={`Call ${s.name}${unconfirmed ? ' first to confirm' : ''}, ${s.phone}`}><Phone className="i" aria-hidden="true" />{unconfirmed ? 'Call first' : 'Call'}</a>
      </div>
      {onRemove && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8, alignSelf: 'center' }} onClick={onRemove} aria-label={`Remove ${s.name} from saved`}><Trash2 className="i" aria-hidden="true" />Remove from saved</button>}
    </article>
  );
}

/** One event date (used in Saved). Order matches shelter cards: status → where → availability → when. */
export function EventCard({ o, now, dist, onRemove }) {
  return (
    <article className="card svc" aria-label={`${o.title}, ${fmtDay(o.date, now)}`}>
      <EventThumbnail event={o} />
      <div className="top">
        <div className="row" style={{ gap: 8 }}><Chip cls={o.avail.cls}>{o.avail.label}</Chip><TypeTag type={o.type} /></div>
        <Fresh ms={o.updatedAt} now={now} />
      </div>
      <h3>{o.title} <span className="tag" style={{ verticalAlign: 'middle', marginLeft: 4, fontFamily: "'DM Sans', sans-serif" }}>Free</span></h3>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{dist != null ? `${dist.toFixed(1)} mi · ` : ''}{o.siteName} · {o.site.street}, {o.city}</p>
      <p className="meta" style={{ color: '#233e33' }}><Users className="i" aria-hidden="true" /><span><b>{o.registered} registered</b> · {o.capacity} spots</span></p>
      <p className="meta muted"><CalendarDays className="i" aria-hidden="true" />{fmtDay(o.date, now)} · {fmtRange(o.start, o.end)}</p>
      {o.canceled && o.cancelReason && <p className="meta muted caption">Canceled: {o.cancelReason}</p>}
      <div className="actions one"><Link className="btn btn-primary" to={`/event/${o.id}`} aria-label={`View event: ${o.title}, ${fmtDay(o.date, now)}`}>View event</Link></div>
      {onRemove && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 8, alignSelf: 'center' }} onClick={onRemove} aria-label={`Remove ${o.title} from saved`}><Trash2 className="i" aria-hidden="true" />Remove from saved</button>}
    </article>
  );
}

/** A recurring event shown once, with its other upcoming dates as chips (heuristic evaluation: Kush). */
function EventGroupCard({ occs, act, now, dist }) {
  const o = occs[0];
  const more = occs.slice(1, 7);
  return (
    <article className="card svc" aria-label={`${o.title}, next on ${fmtDay(o.date, now)}`}>
      <EventThumbnail event={o} />
      <div className="top">
        <div className="row" style={{ gap: 8 }}><Chip cls={o.avail.cls}>{o.avail.label}</Chip><TypeTag type={o.type} /></div>
        <Fresh ms={o.updatedAt} now={now} />
      </div>
      <h3>{o.title} <span className="tag" style={{ verticalAlign: 'middle', marginLeft: 4, fontFamily: "'DM Sans', sans-serif" }}>Free</span></h3>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{dist != null ? `${dist.toFixed(1)} mi · ` : ''}{o.siteName} · {o.site.street}, {o.city}</p>
      <p className="meta" style={{ color: '#233e33' }}><Users className="i" aria-hidden="true" /><span><b>{o.registered} registered</b> · {o.capacity} spots (next date)</span></p>
      <p className="meta muted"><CalendarDays className="i" aria-hidden="true" /><span><b style={{ color: '#233e33' }}>Next: {fmtDay(o.date, now)} · {fmtRange(o.start, o.end)}</b>{act?.schedule && occs.length > 1 ? <><br />{scheduleSummary(act.schedule)}</> : null}</span></p>
      {more.length > 0 && (
        <div>
          <p className="caption muted" style={{ margin: '10px 0 0' }}>Also on ({occs.length - 1} more in this range):</p>
          <div className="dates">
            {more.map((x) => <Link key={x.id} to={`/event/${x.id}`} aria-label={`${o.title} on ${fmtDate(x.date)}, ${x.avail.label}`}>{fmtDate(x.date, { year: false })}{x.avail.open ? '' : ` · ${x.avail.label}`}</Link>)}
            {occs.length > 7 && <span className="caption muted" style={{ alignSelf: 'center' }}>+{occs.length - 7} more</span>}
          </div>
        </div>
      )}
      <div className="actions one"><Link className="btn btn-primary" to={`/event/${o.id}`} aria-label={`View event: ${o.title}, ${fmtDay(o.date, now)}`}>View next date</Link></div>
    </article>
  );
}

export default function Find({ mode }) {
  const { state, now, update, offline, user } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const [err, setErr] = useState(null);
  const [geoMsg, setGeoMsg] = useState('');
  const filters = (params.get('f') || '').split(',').filter(Boolean);
  const type = params.get('type') || 'all';
  const when = params.get('when') || 'week';
  const today = laParts(now).date;
  const [range, setRange] = useState({ from: params.get('from') || today, to: params.get('to') || addDays(today, 13) });
  const [rangeErr, setRangeErr] = useState({});

  // Keep the last location when switching between Shelters and Events (heuristic evaluation: Jun, severity 3).
  useEffect(() => {
    if (!q && state.lastQuery) { const p = new URLSearchParams(params); p.set('q', state.lastQuery); setParams(p, { replace: true }); }
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setText(q);
    if (q && q !== state.lastQuery) update((s) => ({ ...s, lastQuery: q }));
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const named = useMemo(() => (mode === 'shelter'
    ? state.shelters.map((s) => ({ id: s.id, name: s.name, street: s.street, lat: s.lat, lng: s.lng }))
    : state.sites.map((s) => ({ id: s.id, name: s.name, street: s.street, lat: s.lat, lng: s.lng }))), [state.shelters, state.sites, mode]);

  const loc = q ? resolveLocation(q, named) : null;

  const setParam = (k, v) => { const p = new URLSearchParams(params); if (v == null || v === '') p.delete(k); else p.set(k, v); setParams(p, { replace: true }); };
  const setQuery = (v) => {
    setParam('q', v || null);
    update((s) => ({ ...s, lastQuery: v || null }));
  };

  const submit = (e) => {
    e.preventDefault();
    const r = resolveLocation(text, named);
    if (!r.ok) { setErr(r); setQuery(null); return; } // a failed search clears old results (heuristic evaluation: Arthur)
    setErr(null);
    setQuery(text.trim());
  };
  const pick = (v) => { setText(v); setErr(null); setQuery(v); };

  const useGps = () => {
    setGeoMsg('');
    if (!navigator.geolocation) { setGeoMsg('Location is not available on this device. Type a city or ZIP instead.'); return; }
    setGeoMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = nearestPlace(pos.coords.latitude, pos.coords.longitude);
        if (milesBetween({ lat: pos.coords.latitude, lng: pos.coords.longitude }, p) > 40) { setGeoMsg('You seem to be outside the Bay Area. Type a Bay Area city or ZIP code.'); return; }
        pick(p.city); setGeoMsg(`Using your approximate location: ${p.city}.`);
      },
      () => setGeoMsg('We couldn’t get your location. That’s okay — type a city, ZIP, or address.'),
      { timeout: 8000 },
    );
  };

  const toggleFilter = (f) => setParam('f', (filters.includes(f) ? filters.filter((x) => x !== f) : [...filters, f]).join(',') || null);

  /* ---------- shelters ---------- */
  let shelterResults = null, fromCache = null;
  const matchShelters = () => {
    const base = loc.matchIds ? state.shelters.filter((s) => loc.matchIds.includes(s.id)) : state.shelters;
    return base.map((s) => ({ s, d: milesBetween(loc.center, s) })).filter((x) => loc.matchIds || x.d <= RADIUS).sort((a, b) => a.d - b.d);
  };
  if (mode === 'shelter' && loc?.ok) {
    if (offline) {
      const c = state.lastSearch;
      if (c && c.q.toLowerCase() === q.toLowerCase()) { fromCache = c; shelterResults = c.items; } else fromCache = { missing: true };
    } else shelterResults = matchShelters();
    if (shelterResults) {
      shelterResults = shelterResults.filter(({ s }) => filters.every((f) => {
        if (f === 'beds') return (s.status === 'open' || s.status === 'limited') && s.availableBeds !== 0;
        if (f === 'today') return hasIntakeToday(s, now) && s.status !== 'closed';
        return (s.tags || []).includes(f);
      }));
    }
  }
  const snapKey = mode === 'shelter' && loc?.ok && !offline ? `${q}|${state.shelters.map((s) => s.updatedAt).join(',')}` : null;
  useEffect(() => {
    if (!snapKey) return;
    update((st) => ({ ...st, lastSearch: { q, label: loc.label, at: Date.now(), items: matchShelters() } }));
  }, [snapKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- events (grouped per activity) ---------- */
  let groups = null, dateCount = 0;
  const applied = when === 'custom' ? { from: params.get('from') || today, to: params.get('to') || addDays(today, 13) } : null;
  if (mode === 'events' && (!q || loc?.ok)) {
    const until = when === 'today' ? today : when === 'week' ? addDays(today, 6) : when === 'month' ? addDays(today, 29) : applied.to;
    const from = when === 'custom' ? applied.from : today;
    const list = state.occurrences
      .filter((o) => o.date >= from && o.date <= until)
      .map((o) => occView(state, o, now))
      .filter((o) => !o.past)
      .filter((o) => type === 'all' || o.type === type)
      .map((o) => ({ o, d: loc?.ok ? milesBetween(loc.center, o) : null }))
      .filter((x) => !loc?.ok || (loc.matchIds ? loc.matchIds.includes(x.o.siteId) : x.d <= RADIUS))
      .sort((a, b) => (`${a.o.date}${a.o.start}` < `${b.o.date}${b.o.start}` ? -1 : 1));
    dateCount = list.length;
    const by = new Map();
    list.forEach((x) => { if (!by.has(x.o.activityId)) by.set(x.o.activityId, { occs: [], d: x.d }); by.get(x.o.activityId).occs.push(x.o); });
    groups = [...by.entries()].map(([aid, g]) => ({ aid, ...g, act: state.activities.find((a) => a.id === aid) }));
  }

  const applyRange = (e) => {
    e.preventDefault();
    const er = validateShiftFilters(range);
    if (!er.from && range.from < today) er.from = 'Choose today or a later date.';
    setRangeErr(er);
    if (Object.keys(er).length) return;
    const p = new URLSearchParams(params); p.set('when', 'custom'); p.set('from', range.from); p.set('to', range.to); setParams(p, { replace: true });
  };

  const quick = ['Oakland', '94607', 'San Francisco', 'San Jose'];
  const subtitle = user?.role === 'volunteer' ? 'Look up shelters and events for the people you are helping.'
    : user?.role === 'manager' ? 'This is the public view that people see. Manage your listings in the Provider workspace.'
      : 'Browse without an account. Choose where to look.';
  const whenLabel = when === 'today' ? 'today' : when === 'week' ? 'in the next 7 days' : when === 'month' ? 'in the next 30 days' : `from ${fmtDay(applied.from, now)} to ${fmtDay(applied.to, now)}`;

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">{mode === 'shelter' ? 'Shelters · beds and intake hours' : 'Free community events'}</p>
          <h1 className="t-h1">Find support nearby</h1>
          <p className="muted" style={{ margin: 0 }}>{subtitle}</p>
          <Seg label="What to find" value={mode} onChange={(v) => nav(v === 'shelter' ? `/${q ? `?q=${encodeURIComponent(q)}` : ''}` : `/events${q ? `?q=${encodeURIComponent(q)}` : ''}`)}
            options={[{ value: 'shelter', label: 'Shelters' }, { value: 'events', label: 'Events' }]} />
          <form onSubmit={submit} noValidate role="search" aria-label={mode === 'shelter' ? 'Find shelters' : 'Find community events'}>
            <div className="field">
              <label htmlFor="loc">{mode === 'shelter' ? 'City, ZIP, shelter name or address' : 'City, ZIP or address'}</label>
              <div className="search-row">
                <input id="loc" className="input" value={text} list="loc-suggest" onChange={(e) => { setText(e.target.value); if (err) setErr(null); }}
                  placeholder={mode === 'shelter' ? 'e.g. Oakland, 94607 or Harbor House' : 'e.g. Oakland or 94607'} autoComplete="off"
                  aria-invalid={err ? 'true' : undefined} aria-describedby={err ? 'loc-err' : 'loc-hint'} />
                <button className="btn btn-primary" type="submit"><SearchIcon className="i" aria-hidden="true" />Search</button>
              </div>
              <datalist id="loc-suggest">
                {PLACES.map((p) => <option key={p.city} value={p.city} />)}
                {PLACES.flatMap((p) => p.zips.slice(0, 2).map((z) => <option key={z} value={z}>{p.city}</option>))}
                {mode === 'shelter' && state.shelters.map((s) => <option key={s.id} value={s.name} />)}
              </datalist>
              {/* Announced to screen readers (heuristic evaluation: Arthur, severity 3) */}
              <div id="loc-err" role="alert" aria-live="assertive">
                {err && (
                  <>
                    <p className="err"><TriangleAlert className="i" aria-hidden="true" style={{ marginTop: 2 }} />{err.error}</p>
                    {err.suggestions && <div className="row" style={{ gap: 8, marginTop: 8 }}><span className="caption muted">Try:</span>{err.suggestions.map((s) => <button key={s} type="button" className="btn btn-soft btn-sm" onClick={() => pick(s)}>{s}</button>)}</div>}
                  </>
                )}
              </div>
              {!err && <p className="hint" id="loc-hint">Location stays yours. GPS is optional.</p>}
            </div>
          </form>
          {/* Compact, consistent quick row: location + quick picks always visible (heuristic evaluation: Michael, Samiyah, Kush) */}
          <div className="quick-row" aria-label="Quick picks">
            <button type="button" className="btn btn-soft btn-sm" onClick={useGps}><LocateFixed className="i" aria-hidden="true" />Use my location</button>
            {quick.map((p) => <button key={p} type="button" className="btn btn-soft btn-sm" aria-pressed={q === p} onClick={() => pick(p)}>{p}</button>)}
            {q && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setText(''); setErr(null); setQuery(null); }}><X className="i" aria-hidden="true" />Clear</button>}
          </div>
          {geoMsg && <p className="hint" role="status">{geoMsg}</p>}
        </div>
        <div className="hero-art">
          <div className="arch" style={{ aspectRatio: '4 / 4.4', maxWidth: 380, marginLeft: 'auto' }}>
            <img src={mode === 'shelter' ? './images/shelter-welcome-hero.jpg' : './images/community-hero-v2.jpg'} alt={mode === 'shelter' ? 'Illustration of a volunteer welcoming a guest at a shelter door' : 'Flat lay of fresh produce, bread and a tote bag on green'} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: mode === 'shelter' ? '86% 60%' : '0% 50%', display: 'block' }} />
          </div>
        </div>
      </section>

      {mode === 'events' && (
        <section aria-label="Filters" className="stack">
          <div>
            <p className="sub" id="type-lbl">Service type</p>
            <div className="choice" role="group" aria-labelledby="type-lbl">
              <button type="button" aria-pressed={type === 'all'} onClick={() => setParam('type', null)}>All types</button>
              {SERVICE_TYPES.map((t) => { const I = TYPE_ICON[t.id]; return <button key={t.id} type="button" aria-pressed={type === t.id} title={t.blurb} onClick={() => setParam('type', t.id)}><I className="i" aria-hidden="true" />{t.id}</button>; })}
            </div>
            {type !== 'all' && <p className="hint" style={{ marginTop: 8 }}>{SERVICE_TYPES.find((t) => t.id === type)?.blurb}.</p>}
          </div>
          <div>
            <p className="sub" id="when-lbl">When</p>
            <div className="choice" role="group" aria-labelledby="when-lbl">
              {[['today', 'Today'], ['week', 'Next 7 days'], ['month', 'Next 30 days'], ['custom', 'Pick dates']].map(([v, l]) => (
                <button key={v} type="button" aria-pressed={when === v} onClick={() => (v === 'custom' ? setParam('when', 'custom') : setParam('when', v === 'week' ? null : v))}>{v === 'custom' && <CalendarDays className="i" aria-hidden="true" />}{l}</button>
              ))}
            </div>
            {/* Custom date range (heuristic evaluation: Michael, severity 4) */}
            {when === 'custom' && (
              <form className="card panel stack" style={{ marginTop: 12 }} onSubmit={applyRange} noValidate aria-label="Date range">
                <div className="fgrid wrap-sm">
                  <div className="field"><label htmlFor="ev-from">From</label><input id="ev-from" className="input" type="date" min={today} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-invalid={rangeErr.from ? 'true' : undefined} />{rangeErr.from && <p className="err" role="alert">{rangeErr.from}</p>}</div>
                  <div className="field"><label htmlFor="ev-to">To</label><input id="ev-to" className="input" type="date" min={range.from || today} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-invalid={rangeErr.to ? 'true' : undefined} />{rangeErr.to && <p className="err" role="alert">{rangeErr.to}</p>}</div>
                </div>
                <button type="submit" className="btn btn-outline">Show these dates</button>
              </form>
            )}
          </div>
        </section>
      )}

      {mode === 'shelter' && q && loc?.ok && (
        <section aria-label="Filter shelters" className="stack" style={{ gap: 8 }}>
          <p className="sub" style={{ margin: 0 }}>Filter shelters</p>
          <div className="choice" role="group" aria-label="Filter shelters">
            <button type="button" aria-pressed={filters.includes('beds')} onClick={() => toggleFilter('beds')}><BedDouble className="i" aria-hidden="true" />Beds available now</button>
            <button type="button" aria-pressed={filters.includes('today')} onClick={() => toggleFilter('today')}><Clock className="i" aria-hidden="true" />Intake today</button>
            {SHELTER_TAGS.map((t) => <button key={t} type="button" aria-pressed={filters.includes(t)} onClick={() => toggleFilter(t)}>{t}</button>)}
            {filters.length > 0 && <button type="button" className="btn-ghost" style={{ border: 0, background: 'none' }} onClick={() => setParam('f', null)}>Clear all</button>}
          </div>
        </section>
      )}

      {/* ---------- results ---------- */}
      <section aria-live="polite" aria-labelledby="results-h" className="stack">
        {q && loc && !loc.ok && <Alert tone="warn" title="We couldn't search that location.">{loc.error}</Alert>}
        {mode === 'shelter' && fromCache && !fromCache.missing && (
          <Alert tone="warn" title="Showing saved results.">Your connection was interrupted. These results were saved {fmtDay(laParts(fromCache.at).date, now)} at {new Date(fromCache.at).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' })}. Beds and hours may have changed — call before traveling.</Alert>
        )}
        {mode === 'shelter' && fromCache?.missing && (
          <Empty title="No saved results for this search" actions={<a className="btn btn-outline btn-sm" href="tel:211">Call 211</a>}>You're offline and this search hasn't been saved on this device yet. Reconnect, or call 211 — they answer 24 hours a day.</Empty>
        )}

        {mode === 'shelter' && shelterResults && (
          shelterResults.length ? (
            <>
              <h2 className="results-h" id="results-h">{shelterResults.length} shelter{shelterResults.length === 1 ? '' : 's'} {loc.matchIds ? `matching ${loc.label}` : `near ${loc.label}`} <span className="sort-note">{loc.matchIds ? 'Name match' : `Within ${RADIUS} mi · nearest first`}</span></h2>
              <p className="caption muted" style={{ margin: 0 }}>Viewing a listing does not reserve a bed. <Link to="/help?topic=labels"><CircleHelp className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> What do the labels mean?</Link></p>
              <div className="cards three">
                {shelterResults.map(({ s, d }, i) => <ShelterCard key={s.id} s={s} dist={d} nearest={i === 0 && !loc.matchIds} now={now} state={state} />)}
              </div>
            </>
          ) : (
            <Empty title={`No shelters match${filters.length ? ' these filters' : ''} near ${loc.label}`} actions={<>{filters.length > 0 && <button className="btn btn-soft btn-sm" onClick={() => setParam('f', null)}>Clear filters</button>}<a className="btn btn-outline btn-sm" href="tel:211">Call 211</a></>}>
              Try a nearby city or ZIP code, or call 211. They answer 24 hours a day.
            </Empty>
          )
        )}

        {mode === 'events' && groups && (
          groups.length ? (
            <>
              <h2 className="results-h" id="results-h">{groups.length} event{groups.length === 1 ? '' : 's'} ({dateCount} date{dateCount === 1 ? '' : 's'}) {loc?.ok ? `near ${loc.label}` : 'across the Bay Area'} {whenLabel} <span className="sort-note">{loc?.ok ? 'Soonest first' : 'Soonest first · add a location for nearby'}</span></h2>
              <p className="caption muted" style={{ margin: 0 }}>All events are free. Recurring events are shown once with their other dates.</p>
              <div className="cards three">{groups.map((g) => <EventGroupCard key={g.aid} occs={g.occs} act={g.act} dist={g.d} now={now} />)}</div>
            </>
          ) : (
            <Empty title="No events match" actions={<>{type !== 'all' && <button className="btn btn-soft btn-sm" onClick={() => setParam('type', null)}>Show all types</button>}{when !== 'month' && <button className="btn btn-outline btn-sm" onClick={() => setParam('when', 'month')}>Next 30 days</button>}</>}>
              No {type === 'all' ? '' : `${type.toLowerCase()} `}events {loc?.ok ? `near ${loc.label} ` : ''}{whenLabel}.
            </Empty>
          )
        )}

        {mode === 'shelter' && !q && (
          <div className="card panel" style={{ background: '#e9eddf', borderColor: '#e9eddf' }}>
            <p style={{ margin: 0 }} className="small">Search to see shelter beds, intake hours and when each listing was last updated. <Link to="/help">How it works <ArrowRight className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /></Link></p>
          </div>
        )}
      </section>
    </div>
  );
}
