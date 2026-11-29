// Stories STY-11 (view event detail) and STY-13 (register a participant).
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, MapPin, Navigation, Bookmark, BookmarkCheck, Users, CircleCheck } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { occView, register, duplicateName, REGISTRATION_RULES } from '../../lib/rules.js';
import { fmtDate, fmtRange, fmtStamp } from '../../lib/time.js';
import { directionsUrl } from '../../lib/geo.js';
import { Accordion, Alert, Bar, Chip, Empty, Fresh, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { TypeTag } from '../../components/icons.jsx';
import { BackLink, useSaved } from './ShelterDetail.jsx';

export function EventSummary({ o, now }) {
  return (
    <div className="card panel stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 8 }}><Chip cls={o.avail.cls}>{o.avail.label}</Chip>{o.free && <span className="tag">Free</span>}<TypeTag type={o.type} /></div>
      <h2 className="t-h4">{o.title}</h2>
      <p className="meta" style={{ margin: 0, display: 'flex', gap: 8 }}><CalendarDays className="i" aria-hidden="true" style={{ marginTop: 4 }} />{fmtDate(o.date)} · {fmtRange(o.start, o.end)}</p>
      <p className="meta" style={{ margin: 0, display: 'flex', gap: 8 }}><MapPin className="i" aria-hidden="true" style={{ marginTop: 4 }} />{o.siteName} · {o.address}</p>
      <Fresh ms={o.updatedAt} now={now} full />
    </div>
  );
}

export default function EventDetail() {
  const { id } = useParams();
  const { state, now, run } = useStore();
  const nav = useNavigate();
  const occ = state.occurrences.find((x) => x.id === id);
  const [saved, toggleSaved] = useSaved('events', id);
  const [name, setName] = useState('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState({});
  const [fail, setFail] = useState(null);
  const [dupe, setDupe] = useState(null);
  if (!occ) return <Empty title="We couldn't find this event" actions={<Link className="btn btn-primary btn-sm" to="/events">Community events</Link>}>It may have been removed.</Empty>;
  const o = occView(state, occ, now);
  const others = `/events?q=${encodeURIComponent(o.city || '')}&type=${o.type}`;

  const submit = (e, force = false) => {
    e?.preventDefault();
    setFail(null);
    if (!force) {
      const d = name.trim() && duplicateName(state, o.id, name);
      if (d) { setDupe(d); return; }
    }
    setDupe(null);
    const res = run(register, { occurrenceId: o.id, name, comment });
    if (res.ok) { nav(`/event/${o.id}/registered/${res.reg.id}`); return; }
    if (res.errors) { setErrors(res.errors); focusSoon(res.errors.name ? 'reg-name' : 'reg-comment'); return; }
    setErrors({}); setFail(res); focusSoon('reg-fail');
  };

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/events">Community events</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>Event details</h1>
      </div>
      <div className="split">
        <div className="stack">
          <EventSummary o={o} now={now} />
          <div className="card panel stack" style={{ gap: 12 }}>
            <p style={{ margin: 0 }}>{o.description}</p>
            {o.comment && <p className="muted small" style={{ margin: 0 }}>{o.comment}</p>}
            <Bar used={o.registered} total={o.capacity} label="Registration" leftText={`${o.registered} of ${o.capacity} registered · ${o.left} left`} />
            <div className="btn-pair">
              <a className="btn btn-outline" href={directionsUrl(o.address)} target="_blank" rel="noreferrer"><Navigation className="i" aria-hidden="true" />Directions</a>
              <button type="button" className="btn btn-soft" aria-pressed={saved} onClick={toggleSaved}>{saved ? <BookmarkCheck className="i" aria-hidden="true" /> : <Bookmark className="i" aria-hidden="true" />}{saved ? 'Saved' : 'Save for later'}</button>
            </div>
          </div>
          <Accordion title="Access requirements" defaultOpen><p>{o.access || 'Everyone welcome. No requirements listed.'}</p></Accordion>
          <Accordion title="How registration works">{REGISTRATION_RULES.map((r) => <p key={r}>• {r}</p>)}</Accordion>
        </div>

        <div className="stack">
          {o.avail.open ? (
            <form className="card panel stack" onSubmit={submit} noValidate aria-labelledby="reg-h">
              <h2 className="t-h4" id="reg-h">Register for this event</h2>
              <p className="muted small" style={{ margin: 0 }}>Your place is only held after confirmation.</p>
              {fail && <Alert tone="error" id="reg-fail" tabIndex={-1} title={fail.error} action={<Link className="btn btn-sm btn-outline" to={others} style={{ alignSelf: 'center' }}>See other events</Link>}>No place was reserved. Try another {o.type.toLowerCase()} event nearby.</Alert>}
              <TextField id="reg-name" label="Preferred name" required value={name} onChange={(v) => { setName(v); setErrors((x) => ({ ...x, name: undefined })); setDupe(null); }} error={errors.name} hint="First name or chosen name is enough. No ID needed." autoComplete="off" maxLength={60} />
              <TextArea id="reg-comment" label="Accessibility needs or comment" optional value={comment} onChange={setComment} error={errors.comment} hint="For example: a seat near the entrance." maxLength={240} />
              {dupe && (
                <Alert tone="warn" title={`${dupe.name} is already registered (${dupe.ref}).`}
                  action={<div className="stack" style={{ gap: 8, alignSelf: 'center' }}><button type="button" className="btn btn-sm btn-outline" onClick={() => submit(null, true)}>Register another person</button></div>}>
                  Is this a different person with the same name? If it's the same person, they already have a place.
                </Alert>
              )}
              <button className="btn btn-primary btn-lg" type="submit"><CircleCheck className="i" aria-hidden="true" />Check availability &amp; register</button>
              <p className="caption muted" style={{ margin: 0 }}><Users className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> {o.left} of {o.capacity} places left right now</p>
            </form>
          ) : (
            <Alert tone={o.avail.cls === 'c-full' ? 'error' : 'warn'}
              title={o.canceled ? 'This event was canceled.' : o.past ? 'This event has ended.' : 'This event is full.'}
              action={<Link className="btn btn-sm btn-primary" to={others} style={{ alignSelf: 'center' }}>See other events</Link>}>
              {o.canceled ? `${o.cancelReason ? `Reason: ${o.cancelReason}. ` : ''}Registration is closed.` : o.past ? 'Registration is closed.' : `All ${o.capacity} places are taken.`} Find another {o.type.toLowerCase()} event nearby.
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}

export function Registered() {
  const { id, regId } = useParams();
  const { state, now } = useStore();
  const reg = state.registrations.find((r) => r.id === regId);
  const occ = state.occurrences.find((x) => x.id === id);
  if (!reg || !occ) return <Empty title="Registration not found" actions={<Link className="btn btn-primary btn-sm" to="/events">Community events</Link>}>It may have been made on another device.</Empty>;
  const o = occView(state, occ, now);
  return (
    <div className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }}>
      <div>
        <BackLink fallback="/events">Community events</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>You're registered</h1>
      </div>
      <Alert tone="success" title="Registration confirmed">{reg.name}, your place at {o.title} is reserved.</Alert>
      <div className="card panel stack" style={{ gap: 12 }}>
        <h2 className="t-h4">{o.title}</h2>
        <p style={{ margin: 0 }}>{fmtDate(o.date)} · {fmtRange(o.start, o.end)}</p>
        <p style={{ margin: 0 }}>{o.siteName} · {o.address}</p>
        <dl className="dl" style={{ marginTop: 6 }}>
          <dt>Reference</dt><dd className="ref">{reg.ref}</dd>
          <dt>Name</dt><dd>{reg.name}</dd>
          {reg.comment && <><dt>Comment</dt><dd>{reg.comment}</dd></>}
          <dt>Check-in</dt><dd>Give staff your name or reference.</dd>
        </dl>
        <p className="caption muted" style={{ margin: 0 }}>Registered {fmtStamp(reg.createdAt)}<br />{o.registered} registered / {o.capacity} places · {o.left} place{o.left === 1 ? '' : 's'} left</p>
      </div>
      <p style={{ margin: 0 }}>No email or phone needed. Save this reference or take a screenshot. It's also kept under <Link to="/saved">Saved</Link> on this device.</p>
      <div className="stack" style={{ gap: 10 }}>
        <Link className="btn btn-primary btn-lg" to="/events">Back to community events</Link>
        <a className="btn btn-outline" href={directionsUrl(o.address)} target="_blank" rel="noreferrer"><Navigation className="i" aria-hidden="true" />Directions</a>
      </div>
    </div>
  );
}
