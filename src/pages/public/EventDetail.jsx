// Stories STY-11 (view event detail) and STY-13 (register a participant).
// Heuristic evaluation: cancel a registration (severity 3), "already registered" state, fewer repeats.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, MapPin, Navigation, CircleCheck, UserPlus, XCircle } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { occView, register, duplicateName, cancelRegistration, myRegForOcc, REGISTRATION_RULES } from '../../lib/rules.js';
import { fmtDate, fmtRange, fmtStamp } from '../../lib/time.js';
import { directionsUrl } from '../../lib/geo.js';
import { Accordion, Alert, Bar, Chip, Empty, Fresh, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { TypeTag } from '../../components/icons.jsx';
import { BackLink, SaveButton, useSaved } from './ShelterDetail.jsx';
import { EventGallery } from '../../components/EventImages.jsx';

export function EventSummary({ o, now }) {
  return (
    <div className="card panel stack" style={{ gap: 10 }}>
      <div className="top">
        <div className="row" style={{ gap: 8 }}><Chip cls={o.avail.cls}>{o.avail.label}</Chip><TypeTag type={o.type} /><span className="tag">Free</span></div>
        <Fresh ms={o.updatedAt} now={now} />
      </div>
      <h2 className="t-h4">{o.title}</h2>
      <p className="meta" style={{ margin: 0, display: 'flex', gap: 8 }}><MapPin className="i" aria-hidden="true" style={{ marginTop: 4 }} />{o.siteName} · {o.address}</p>
      <p className="meta" style={{ margin: 0, display: 'flex', gap: 8 }}><CalendarDays className="i" aria-hidden="true" style={{ marginTop: 4 }} />{fmtDate(o.date)} · {fmtRange(o.start, o.end)}</p>
    </div>
  );
}

/** Cancel with an in-page confirmation step (no browser dialogs). */
export function CancelRegistration({ reg, onDone, compact }) {
  const { run } = useStore();
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState('');
  if (reg.checkedInAt) return null;
  if (!ask) return <button type="button" className={`btn btn-outline ${compact ? 'btn-sm' : ''}`} onClick={() => setAsk(true)} aria-label={`Cancel registration ${reg.ref} for ${reg.name}`}><XCircle className="i" aria-hidden="true" />Cancel registration</button>;
  const confirm = async () => { const res = await run(cancelRegistration, { regId: reg.id }); if (res.ok) onDone?.(res.reg); else setErr(res.error); };
  return (
    <div className="card panel stack" role="group" aria-label="Confirm cancellation" style={{ borderColor: '#efc3b5', gap: 10 }}>
      <p style={{ margin: 0 }}><b>Cancel {reg.name}'s registration ({reg.ref})?</b> The spot goes back to the event for someone else.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="btn-pair">
        <button type="button" className="btn btn-danger btn-sm" onClick={confirm}>Yes, cancel it</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setAsk(false)}>Keep my spot</button>
      </div>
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
  const [another, setAnother] = useState(false);
  const [canceled, setCanceled] = useState(null);
  if (!occ) return <Empty title="We couldn't find this event" actions={<Link className="btn btn-primary btn-sm" to="/events">Community events</Link>}>It may have been removed.</Empty>;
  const o = occView(state, occ, now);
  const others = `/events?q=${encodeURIComponent(o.city || '')}&type=${o.type}`;
  const mine = myRegForOcc(state, o.id);

  const submit = async (e, force = false) => {
    e?.preventDefault();
    setFail(null); setCanceled(null);
    if (!force) {
      const d = name.trim() && duplicateName(state, o.id, name);
      if (d) { setDupe(d); return; }
    }
    setDupe(null);
    const res = await run(register, { occurrenceId: o.id, name, comment });
    if (res.ok) { nav(`/event/${o.id}/registered/${res.reg.id}`); return; }
    if (res.errors) { setErrors(res.errors); focusSoon(res.errors.name ? 'reg-name' : 'reg-comment'); return; }
    setErrors({}); setFail(res); focusSoon('reg-fail');
  };

  const showForm = o.avail.open && (!mine || another);

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/events">Community events</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>Event details</h1>
      </div>
      <div className="split">
        <div className="stack">
          <EventGallery key={o.id} event={o} />
          <EventSummary o={o} now={now} />
          <div className="card panel stack" style={{ gap: 12 }}>
            <p style={{ margin: 0 }}>{o.description}</p>
            {o.comment && <p className="muted small" style={{ margin: 0 }}>{o.comment}</p>}
            <Bar used={o.registered} total={o.capacity} label="Registration" leftText={`${o.registered} of ${o.capacity} spots taken`} />
            <a className="btn btn-outline" href={directionsUrl(o.address)} target="_blank" rel="noreferrer" aria-label={`Directions to ${o.siteName} (opens maps)`}><Navigation className="i" aria-hidden="true" />Directions</a>
            <SaveButton saved={saved} toggle={toggleSaved} name={o.title} />
          </div>
          <section className="card panel">
            <h2 className="t-h5">Access requirements</h2>
            <p className="small" style={{ margin: '6px 0 0' }}>{o.access || 'Everyone welcome. No requirements listed.'}</p>
          </section>
        </div>

        <div className="stack">
          {canceled && <Alert tone="info" title="You're no longer registered.">{canceled.name}'s spot ({canceled.ref}) was released.</Alert>}
          {mine && !another && (
            <div className="stack" style={{ gap: 10 }}>
              <Alert tone="success" title={`You registered ${mine.name} (${mine.ref}).`}>Registered on this device {fmtStamp(mine.createdAt)}. Give staff the name or reference at check-in.</Alert>
              <Link className="btn btn-primary" to={`/event/${o.id}/registered/${mine.id}`}>View confirmation</Link>
              <CancelRegistration reg={mine} onDone={(r) => setCanceled(r)} />
              {o.avail.open && <button type="button" className="btn btn-ghost" onClick={() => setAnother(true)}><UserPlus className="i" aria-hidden="true" />Register another person</button>}
            </div>
          )}
          {showForm && (
            <form className="card panel stack" onSubmit={submit} noValidate aria-labelledby="reg-h">
              <h2 className="t-h4" id="reg-h">{mine ? 'Register another person' : 'Register for this event'}</h2>
              <p className="muted small" style={{ margin: 0 }}>Your spot is only held after confirmation.</p>
              {fail && <Alert tone="error" id="reg-fail" tabIndex={-1} title={fail.error} action={<Link className="btn btn-sm btn-outline" to={others} style={{ alignSelf: 'center' }}>See other events</Link>}>No spot was reserved. Try another {o.type.toLowerCase()} event nearby.</Alert>}
              <TextField id="reg-name" label="Preferred name" required value={name} onChange={(v) => { setName(v); setErrors((x) => ({ ...x, name: undefined })); setDupe(null); }} error={errors.name} hint="First name or chosen name is enough. No ID needed." autoComplete="off" maxLength={60} />
              <TextArea id="reg-comment" label="Accessibility needs or comment" optional value={comment} onChange={setComment} error={errors.comment} hint="For example: a seat near the entrance." maxLength={240} />
              {dupe && (
                <Alert tone="warn" title={`${dupe.name} is already registered (${dupe.ref}).`}
                  action={<button type="button" className="btn btn-sm btn-outline" style={{ alignSelf: 'center' }} onClick={() => submit(null, true)}>Register another person</button>}>
                  Is this a different person with the same name? If it's the same person, they already have a spot.
                </Alert>
              )}
              <button className="btn btn-primary btn-lg" type="submit"><CircleCheck className="i" aria-hidden="true" />Check availability &amp; register</button>
              {mine && <button type="button" className="btn btn-ghost" onClick={() => setAnother(false)}>Close</button>}
            </form>
          )}
          {!o.avail.open && !mine && (
            <Alert tone={o.avail.cls === 'c-full' ? 'error' : 'warn'}
              title={o.canceled ? 'This event was canceled.' : o.past ? 'This event has ended.' : 'This event is full.'}
              action={<Link className="btn btn-sm btn-primary" to={others} style={{ alignSelf: 'center' }}>See other events</Link>}>
              {o.canceled ? `${o.cancelReason ? `Reason: ${o.cancelReason}. ` : ''}Registration is closed.` : o.past ? 'Registration is closed.' : `All ${o.capacity} spots are taken.`} Find another {o.type.toLowerCase()} event nearby.
            </Alert>
          )}
          <Accordion title="How registration works">{REGISTRATION_RULES.map((r) => <p key={r}>• {r}</p>)}</Accordion>
        </div>
      </div>
    </div>
  );
}

export function Registered() {
  const { id, regId } = useParams();
  const { state, now } = useStore();
  const [canceled, setCanceled] = useState(null);
  const reg = state.registrations.find((r) => r.id === regId);
  const occ = state.occurrences.find((x) => x.id === id);
  if (canceled) {
    return (
      <div className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }}>
        <h1 className="t-h2">Registration canceled</h1>
        <Alert tone="info" title="You're no longer registered.">{canceled.name}'s spot ({canceled.ref}) was released for someone else.</Alert>
        <Link className="btn btn-primary btn-lg" to="/events">Back to community events</Link>
      </div>
    );
  }
  if (!reg || !occ) return <Empty title="Registration not found" actions={<Link className="btn btn-primary btn-sm" to="/events">Community events</Link>}>It may have been canceled, or made on another device.</Empty>;
  const o = occView(state, occ, now);
  return (
    <div className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }}>
      <div>
        <BackLink fallback="/events">Community events</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>You're registered</h1>
      </div>
      <Alert tone="success" title="Registration confirmed">{reg.name}, your spot at {o.title} is reserved.</Alert>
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
        <p className="caption muted" style={{ margin: 0 }}>Registered {fmtStamp(reg.createdAt)} · {o.left} spot{o.left === 1 ? '' : 's'} left</p>
      </div>
      <p style={{ margin: 0 }}>No email or phone needed. Save this reference or take a screenshot. It's also kept under <Link to="/saved">Saved</Link> on this device.</p>
      <div className="stack" style={{ gap: 10 }}>
        <Link className="btn btn-primary btn-lg" to="/events">Back to community events</Link>
        <a className="btn btn-outline" href={directionsUrl(o.address)} target="_blank" rel="noreferrer"><Navigation className="i" aria-hidden="true" />Directions</a>
        {state.myRegs.includes(reg.id) && !o.past && <CancelRegistration reg={reg} onDone={(r) => setCanceled(r)} />}
      </div>
    </div>
  );
}
