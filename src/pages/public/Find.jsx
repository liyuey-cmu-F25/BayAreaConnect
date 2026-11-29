// "Find support nearby" — Stories STY-5 (find shelters), STY-7 (compare), STY-6 (currency),
// STY-12 (find community events). Shelter / Events toggle + bottom tabs (Navigation Tabs pattern),
// Search Filters pattern, and inline input feedback.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MapPin, Clock, BedDouble, Phone, LocateFixed, Search as SearchIcon, ArrowRight, TriangleAlert, CalendarDays, Users } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { resolveLocation, milesBetween, nearestPlace, telUrl } from '../../lib/geo.js';
import { shelterView, closestWithSpace, occView, SERVICE_TYPES } from '../../lib/rules.js';
import { fmtRange, fmtDay, laParts, addDays, dow, fmtStamp } from '../../lib/time.js';
import { Alert, Chip, Empty, Fresh, Seg, ShelterChip, Tag, UnconfirmedChip } from '../../components/ui.jsx';
import { TYPE_ICON, TypeTag } from '../../components/icons.jsx';

const RADIUS = 10;

export function intakeToday(s, now) {
  const d = dow(laParts(now).date);
  const open = s.intake.days === 'Every day' || (s.intake.days === 'Weekdays' && d >= 1 && d <= 5) || (s.intake.days === 'Weekends' && (d === 0 || d === 6));
  return open ? `Intake today ${fmtRange(s.intake.opens, s.intake.closes)}` : `No intake today · ${s.intake.days} ${fmtRange(s.intake.opens, s.intake.closes)}`;
}

export function ShelterCard({ s, dist, nearest, now, state }) {
  const v = shelterView(state, s, now);
  const alt = s.status === 'full' ? closestWithSpace(state, s) : null;
  const unconfirmed = !v.confirmedToday;
  return (
    <article className="card svc" aria-label={s.name}>
      <div className="top">
        <div className="row" style={{ gap: 8 }}><ShelterChip s={s} />{unconfirmed && <UnconfirmedChip />}</div>
        <Fresh ms={s.updatedAt} now={now} />
      </div>
      <h3>{s.name} {nearest && <span className="tag" style={{ verticalAlign: 'middle', marginLeft: 4, fontFamily: "'DM Sans', sans-serif" }}>Nearest</span>}</h3>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{dist != null ? `${dist.toFixed(1)} mi · ` : ''}{s.street}, {s.city}</p>
      <p className="meta" style={{ color: '#233e33' }}><BedDouble className="i" aria-hidden="true" />{s.availableBeds != null ? <span><b>{s.availableBeds} beds available</b> · {s.totalBeds} total</span> : <span>{s.totalBeds} beds total · <b>call for today's count</b></span>}</p>
      <p className="meta muted"><Clock className="i" aria-hidden="true" />{intakeToday(s, now)}</p>
      <p className="meta muted caption" style={{ marginTop: 6 }}>Last updated {fmtStamp(s.updatedAt)}</p>
      {unconfirmed && (
        <p className="err" style={{ color: '#7a4f00', marginTop: 10 }}><TriangleAlert className="i" aria-hidden="true" style={{ marginTop: 2 }} />Not confirmed today. Information may have changed. Call before traveling.</p>
      )}
      {alt && (
        <div className="next">
          <p className="eyebrow">Closest with space</p>
          <p style={{ margin: '6px 0 0', fontSize: 15 }}><Link to={`/shelter/${alt.x.id}`}><strong>{alt.x.name}</strong></Link> · {alt.x.availableBeds ?? 'Some'} beds · {alt.d.toFixed(1)} mi</p>
        </div>
      )}
      <div className="actions">
        {unconfirmed
          ? <><a className="btn btn-primary" href={telUrl(s.phone)}><Phone className="i" aria-hidden="true" />Call first</a><Link className="btn btn-outline" to={`/shelter/${s.id}`}>View details</Link></>
          : <><Link className="btn btn-primary" to={`/shelter/${s.id}`}>View details</Link><a className="btn btn-outline" href={telUrl(s.phone)}><Phone className="i" aria-hidden="true" />Call</a></>}
      </div>
    </article>
  );
}

export function EventCard({ o, now, dist }) {
  return (
    <article className="card svc" aria-label={`${o.title}, ${fmtDay(o.date, now)}`}>
      <div className="top">
        <div className="row" style={{ gap: 8 }}>
          <Chip cls={o.avail.cls}>{o.avail.label}</Chip>
          {o.free && <span className="tag">Free</span>}
          <TypeTag type={o.type} />
        </div>
      </div>
      <h3>{o.title}</h3>
      <p className="meta" style={{ color: '#233e33' }}><CalendarDays className="i" aria-hidden="true" />{fmtDay(o.date, now)} · {fmtRange(o.start, o.end)}</p>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{dist != null ? `${dist.toFixed(1)} mi · ` : ''}{o.siteName} · {o.site.street}, {o.city}</p>
      <p className="meta muted"><Users className="i" aria-hidden="true" />{o.registered} registered / {o.capacity} places</p>
      {o.canceled && o.cancelReason && <p className="meta muted caption">Canceled: {o.cancelReason}</p>}
      <div style={{ marginTop: 8 }}><Fresh ms={o.updatedAt} now={now} /></div>
      <div className="actions one"><Link className="btn btn-primary" to={`/event/${o.id}`}>View event</Link></div>
    </article>
  );
}

export default function Find({ mode }) {
  const { state, now, update, offline } = useStore();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [text, setText] = useState(q);
  const [err, setErr] = useState(null);
  const [geoMsg, setGeoMsg] = useState('');
  const hasBeds = params.get('beds') === '1';
  const type = params.get('type') || 'all';
  const when = params.get('when') || 'week';

  const named = useMemo(() => (mode === 'shelter'
    ? state.shelters.map((s) => ({ id: s.id, name: s.name, street: s.street, lat: s.lat, lng: s.lng }))
    : state.sites.map((s) => ({ id: s.id, name: s.name, street: s.street, lat: s.lat, lng: s.lng }))), [state.shelters, state.sites, mode]);

  const loc = q ? resolveLocation(q, named) : null;

  const setParam = (k, v) => { const p = new URLSearchParams(params); if (v == null || v === '') p.delete(k); else p.set(k, v); setParams(p, { replace: true }); };

  const submit = (e) => {
    e.preventDefault();
    const r = resolveLocation(text, named);
    if (!r.ok) { setErr(r); if (offline) return; return; }
    setErr(null);
    setParam('q', text.trim());
  };

  const useGps = () => {
    setGeoMsg('');
    if (!navigator.geolocation) { setGeoMsg('Location is not available on this device. Type a city or ZIP instead.'); return; }
    setGeoMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = nearestPlace(pos.coords.latitude, pos.coords.longitude);
        const far = milesBetween({ lat: pos.coords.latitude, lng: pos.coords.longitude }, p) > 40;
        if (far) { setGeoMsg('You seem to be outside the Bay Area. Type a Bay Area city or ZIP code.'); return; }
        setText(p.city); setErr(null); setParam('q', p.city); setGeoMsg(`Using your approximate location: ${p.city}.`);
      },
      () => setGeoMsg('We couldn’t get your location. That’s okay — type a city, ZIP, or address.'),
      { timeout: 8000 },
    );
  };

  /* ---------- shelters ---------- */
  let shelterResults = null, fromCache = null;
  if (mode === 'shelter' && loc?.ok) {
    if (offline) {
      const c = state.lastSearch;
      if (c && c.q.toLowerCase() === q.toLowerCase()) { fromCache = c; shelterResults = c.items; }
      else fromCache = { missing: true };
    } else {
      const base = loc.matchIds ? state.shelters.filter((s) => loc.matchIds.includes(s.id)) : state.shelters;
      shelterResults = base.map((s) => ({ s, d: milesBetween(loc.center, s) }))
        .filter((x) => loc.matchIds || x.d <= RADIUS)
        .sort((a, b) => a.d - b.d);
    }
    if (shelterResults && hasBeds) shelterResults = shelterResults.filter(({ s }) => (s.status === 'open' || s.status === 'limited') && s.availableBeds !== 0);
  }
  // Save a copy of each successful online search so it can be shown during a connection interruption (STY-6).
  const snapKey = mode === 'shelter' && loc?.ok && !offline ? `${q}|${state.shelters.map((s) => s.updatedAt).join(',')}` : null;
  useEffect(() => {
    if (!snapKey) return;
    const base = loc.matchIds ? state.shelters.filter((s) => loc.matchIds.includes(s.id)) : state.shelters;
    const items = base.map((s) => ({ s, d: milesBetween(loc.center, s) })).filter((x) => loc.matchIds || x.d <= RADIUS).sort((a, b) => a.d - b.d);
    update((st) => ({ ...st, lastSearch: { q, label: loc.label, at: Date.now(), items } }));
  }, [snapKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- events ---------- */
  let eventResults = null;
  if (mode === 'events' && loc?.ok) {
    const today = laParts(now).date;
    const until = when === 'today' ? today : when === 'week' ? addDays(today, 6) : addDays(today, 29);
    eventResults = state.occurrences
      .filter((o) => o.date >= today && o.date <= until)
      .map((o) => occView(state, o, now))
      .filter((o) => !o.past)
      .filter((o) => type === 'all' || o.type === type)
      .map((o) => ({ o, d: milesBetween(loc.center, o) }))
      .filter((x) => (loc.matchIds ? loc.matchIds.includes(x.o.siteId) : x.d <= RADIUS))
      .sort((a, b) => (`${a.o.date}${a.o.start}` < `${b.o.date}${b.o.start}` ? -1 : 1));
  }

  const quick = ['Oakland', '94607', 'San Francisco', 'San Jose'];
  const errorId = 'loc-err';

  return (
    <div className="stack-lg">
      <section className="hero">
        <div className="stack">
          <p className="eyebrow">Shelters · meals · showers · help</p>
          <h1 className="t-h1">Find support nearby</h1>
          <p className="muted" style={{ margin: 0 }}>Browse without an account. Choose where to look.</p>
          <Seg label="What to find" value={mode} onChange={(v) => nav(v === 'shelter' ? `/${q ? `?q=${encodeURIComponent(q)}` : ''}` : `/events${q ? `?q=${encodeURIComponent(q)}` : ''}`)}
            options={[{ value: 'shelter', label: 'Shelter' }, { value: 'events', label: 'Events' }]} />
          <form onSubmit={submit} noValidate role="search" aria-label={mode === 'shelter' ? 'Find shelters' : 'Find community events'}>
            <div className="field">
              <label htmlFor="loc">{mode === 'shelter' ? 'City, ZIP, shelter name or address' : 'City, ZIP or address'}</label>
              <div className="search-row">
                <input id="loc" className="input" value={text} onChange={(e) => { setText(e.target.value); if (err) setErr(null); }}
                  placeholder={mode === 'shelter' ? 'e.g. Oakland, 94607 or Harbor House' : 'e.g. Oakland or 94607'} autoComplete="off"
                  aria-invalid={err ? 'true' : undefined} aria-describedby={`${err ? errorId : ''} loc-hint`.trim()} />
                <button className="btn btn-primary" type="submit"><SearchIcon className="i" aria-hidden="true" />Search</button>
              </div>
              {err && (
                <div id={errorId}>
                  <p className="err"><TriangleAlert className="i" aria-hidden="true" style={{ marginTop: 2 }} />{err.error}</p>
                  {err.suggestions && <div className="row" style={{ gap: 8, marginTop: 8 }}><span className="caption muted">Try:</span>{err.suggestions.map((s) => <button key={s} type="button" className="btn btn-soft btn-sm" onClick={() => { setText(s); setErr(null); setParam('q', s); }}>{s}</button>)}</div>}
                </div>
              )}
              <p className="hint" id="loc-hint">Location stays yours. GPS is optional.</p>
            </div>
          </form>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={useGps}><LocateFixed className="i" aria-hidden="true" />Use my location</button>
            {!q && quick.map((p) => <button key={p} type="button" className="btn btn-soft btn-sm" onClick={() => { setText(p); setParam('q', p); }}>{p}</button>)}
            {mode === 'events' && <Link to="/saved" className="btn btn-ghost btn-sm">My registrations<ArrowRight className="i" aria-hidden="true" /></Link>}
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
              {[['today', 'Today'], ['week', 'Next 7 days'], ['month', 'Next 30 days']].map(([v, l]) => <button key={v} type="button" aria-pressed={when === v} onClick={() => setParam('when', v === 'week' ? null : v)}>{l}</button>)}
            </div>
          </div>
        </section>
      )}

      {mode === 'shelter' && q && loc?.ok && (
        <div className="choice" role="group" aria-label="Filter shelters">
          <button type="button" aria-pressed={hasBeds} onClick={() => setParam('beds', hasBeds ? null : '1')}><BedDouble className="i" aria-hidden="true" />Beds available now</button>
        </div>
      )}

      {/* ---------- results ---------- */}
      <section aria-live="polite" className="stack">
        {q && loc && !loc.ok && <Alert tone="warn" title="We couldn't search that location.">{loc.error}</Alert>}

        {mode === 'shelter' && fromCache && !fromCache.missing && (
          <Alert tone="warn" title="Showing saved results.">Your connection was interrupted. These results were saved {fmtStamp(fromCache.at)}. Beds and hours may have changed — call before traveling.</Alert>
        )}
        {mode === 'shelter' && fromCache?.missing && (
          <Empty title="No saved results for this search" actions={<a className="btn btn-outline btn-sm" href="tel:211">Call 211</a>}>You're offline and this search hasn't been saved on this device yet. Reconnect, or call 211 — they answer 24 hours a day.</Empty>
        )}

        {mode === 'shelter' && shelterResults && (
          shelterResults.length ? (
            <>
              <p className="muted small" style={{ margin: 0 }}><b style={{ color: '#233e33' }}>{shelterResults.length} shelter{shelterResults.length === 1 ? '' : 's'}</b> {loc.matchIds ? `matching ${loc.label}` : `near ${loc.label} · within ${RADIUS} miles`} · nearest first</p>
              <div className="cards three">
                {shelterResults.map(({ s, d }, i) => <ShelterCard key={s.id} s={s} dist={d} nearest={i === 0 && !loc.matchIds} now={now} state={state} />)}
              </div>
              <p className="caption muted" style={{ margin: 0 }}>Viewing a listing does not reserve a bed.</p>
            </>
          ) : (
            <Empty title={`No shelters match ${hasBeds ? 'with beds ' : ''}near ${loc.label}`} actions={<>{hasBeds && <button className="btn btn-soft btn-sm" onClick={() => setParam('beds', null)}>Show all shelters</button>}<a className="btn btn-outline btn-sm" href="tel:211">Call 211</a></>}>
              Try a nearby city or ZIP code, or call 211. They answer 24 hours a day.
            </Empty>
          )
        )}

        {mode === 'events' && eventResults && (
          eventResults.length ? (
            <>
              <p className="muted small" style={{ margin: 0 }}><b style={{ color: '#233e33' }}>{eventResults.length} event{eventResults.length === 1 ? '' : 's'}</b> near {loc.label} · soonest first · all events are free</p>
              <div className="cards three">{eventResults.map(({ o, d }) => <EventCard key={o.id} o={o} dist={d} now={now} />)}</div>
            </>
          ) : (
            <Empty title="No events match" actions={<>{type !== 'all' && <button className="btn btn-soft btn-sm" onClick={() => setParam('type', null)}>Show all types</button>}{when !== 'month' && <button className="btn btn-outline btn-sm" onClick={() => setParam('when', 'month')}>Next 30 days</button>}</>}>
              No {type === 'all' ? '' : `${type.toLowerCase()} `}events near {loc.label} {when === 'today' ? 'today' : when === 'week' ? 'in the next 7 days' : 'in the next 30 days'}.
            </Empty>
          )
        )}

        {!q && (
          <div className="card panel" style={{ background: '#e9eddf', borderColor: '#e9eddf' }}>
            <p style={{ margin: 0 }} className="small">{mode === 'shelter' ? 'Search to see shelter beds, intake hours and when each listing was last updated.' : `Search to see free community events. Service types: ${SERVICE_TYPES.map((t) => t.id).join(', ')}.`}</p>
          </div>
        )}
      </section>
    </div>
  );
}
