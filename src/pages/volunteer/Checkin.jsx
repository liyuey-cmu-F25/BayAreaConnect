// STY-25 (view participants), STY-26 (find participant by preferred name), STY-27 (check in exactly once).
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ClipboardCheck, Search as SearchIcon, UserCheck, Lock } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { checkIn, undoCheckIn, checkinAuthorized, occView, shiftView } from '../../lib/rules.js';
import { fmtDate, fmtDay, fmtRange, fmtStamp, fmtTime, laParts } from '../../lib/time.js';
import { Alert, Chip, Empty, Seg } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';

export default function CheckinList() {
  const { state, user, now } = useStore();
  const today = laParts(now).date;
  const mine = state.assignments.filter((a) => a.userId === user.id)
    .map((a) => shiftView(state, state.shifts.find((s) => s.id === a.shiftId), now))
    .filter((v) => v.checkin && v.date >= today)
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1));
  return (
    <div className="stack-lg">
      <div>
        <h1 className="t-h2">Event check-in</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Events where you're assigned to check people in.</p>
      </div>
      {mine.length ? (
        <div className="cards three">
          {mine.map((v) => { const o = occView(state, v.occurrence, now); const isToday = v.date === today; return (
            <article key={v.id} className="card svc">
              <div className="row" style={{ gap: 8 }}>{isToday ? <Chip cls="c-open">Today</Chip> : <span className="tag">{fmtDay(v.date, now)}</span>}{o.canceled && <Chip cls="c-closed">Canceled</Chip>}</div>
              <h3>{o.title}</h3>
              <p className="meta">{fmtDate(o.date)} · {fmtRange(o.start, o.end)}</p>
              <p className="meta muted">{o.siteName} · {o.address}</p>
              <p className="meta muted">{o.registered} registered · {o.checkedIn} checked in · {o.expected} still expected</p>
              <div className="actions one"><Link className={`btn ${isToday ? 'btn-primary' : 'btn-outline'}`} to={`/volunteer/checkin/${o.id}`}>{isToday ? 'Open check-in' : 'Preview list'}</Link></div>
            </article>); })}
        </div>
      ) : (
        <Empty icon={ClipboardCheck} title="No check-in assignments" actions={<Link className="btn btn-primary btn-sm" to="/volunteer">Find a shift</Link>}>Sign up for an event check-in shift to see its participant list here.</Empty>
      )}
    </div>
  );
}

export function CheckinEvent() {
  const { occId } = useParams();
  const { state, user, now, run } = useStore();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [msg, setMsg] = useState(null);
  const [undoAsk, setUndoAsk] = useState(null);
  const occ = state.occurrences.find((o) => o.id === occId);
  if (!occ) return <Empty title="We couldn't find this event" actions={<Link className="btn btn-primary btn-sm" to="/volunteer/checkin">Check-in</Link>}>It may have been removed.</Empty>;
  if (!checkinAuthorized(state, occId, user.id)) {
    return <Empty icon={Lock} title="Only assigned volunteers can see this list" actions={<Link className="btn btn-primary btn-sm" to="/volunteer">Find a shift</Link>}>To protect participants' privacy, the check-in list is visible only to volunteers assigned to this event's check-in.</Empty>;
  }
  const o = occView(state, occ, now);
  const isToday = o.date === laParts(now).date;
  const regs = state.registrations.filter((r) => r.occurrenceId === occId).sort((a, b) => a.name.localeCompare(b.name));
  const q = query.trim().toLowerCase();
  const matched = q ? regs.filter((r) => r.name.toLowerCase().includes(q) || r.ref.toLowerCase() === q) : regs;
  const shown = filter === 'waiting' ? matched.filter((r) => !r.checkedInAt) : matched;
  const lastCheck = Math.max(o.updatedAt, ...regs.map((r) => r.checkedInAt || 0));

  const doCheck = async (r) => {
    const res = await run(checkIn, { regId: r.id, userId: user.id });
    setMsg(res.ok ? { tone: 'success', title: `${r.name} is checked in.`, text: `Ref ${r.ref} · ${fmtTime(laParts(res.reg.checkedInAt).time)}` } : { tone: res.already ? 'warn' : 'error', title: res.error, text: '' });
  };
  const doUndo = async (r) => {
    const res = await run(undoCheckIn, { regId: r.id, userId: user.id });
    setUndoAsk(null);
    setMsg(res.ok ? { tone: 'info', title: `${r.name}'s check-in was undone.`, text: `Ref ${r.ref} is back to Registered.` } : { tone: 'error', title: res.error, text: '' });
  };
  const search = (e) => { e.preventDefault(); setQuery(text); setMsg(null); };

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/volunteer/checkin">Check-in</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{o.title} check-in</h1>
      </div>
      <div className="split">
        <div className="stack">
          <div className="card panel stack" style={{ gap: 8 }}>
            <h2 className="t-h4">{o.title}</h2>
            <p style={{ margin: 0 }}>{fmtDate(o.date)} · {fmtRange(o.start, o.end)}</p>
            <p style={{ margin: 0 }}>{o.siteName} · {o.address}</p>
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <span className="tag">{o.registered} registered</span>
              <Chip cls="c-open" icon={UserCheck}>{o.checkedIn} checked in</Chip>
            </div>
            <p className="muted small" style={{ margin: 0 }}><b style={{ color: '#233e33' }}>{o.expected}</b> still expected</p>
          </div>
          {!isToday && <Alert tone="info" title="Preview only.">Check-in opens on the day of the event ({fmtDate(o.date)}).</Alert>}
          {o.canceled && <Alert tone="warn" title="This event was canceled.">No check-in is needed.</Alert>}
          <form onSubmit={search} role="search" aria-label="Find participant" className="field">
            <label htmlFor="find-p">Find participant</label>
            <div className="search-row">
              <input id="find-p" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Preferred name or reference" aria-describedby="find-hint" autoComplete="off" />
              <button className="btn btn-primary" type="submit"><SearchIcon className="i" aria-hidden="true" />Search</button>
            </div>
            <p className="hint" id="find-hint">Use a preferred name; no ID required.</p>
          </form>
          <Seg label="Show participants" value={filter} onChange={setFilter} options={[{ value: 'all', label: `All participants (${regs.length})` }, { value: 'waiting', label: `Not checked in (${o.expected})` }]} />
        </div>

        <div className="stack" aria-live="polite">
          {msg && <Alert tone={msg.tone} title={msg.title}>{msg.text}</Alert>}
          {q && <p className="muted small" style={{ margin: 0 }}>{matched.length ? `${matched.length} registration${matched.length === 1 ? '' : 's'} match “${query}”` : ''} {q && <button className="btn btn-ghost btn-sm" onClick={() => { setQuery(''); setText(''); }}>Clear search</button>}</p>}
          {q && !matched.length ? (
            <Empty title={`No registration matches “${query}”`}>Check the spelling or try part of the name. If the person isn't registered, ask the manager for help.</Empty>
          ) : shown.length ? (
            <ul className="lg">
              {shown.map((r) => (
                <li key={r.id} style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 160px' }}>
                    <strong style={{ fontSize: 17 }}>{r.name}</strong>
                    <div className="muted caption">Reference {r.ref}</div>
                    <div className="muted caption">{r.checkedInAt ? `Checked in · ${fmtTime(laParts(r.checkedInAt).time)}` : 'Not checked in'}</div>
                    {r.comment && <div className="caption" style={{ marginTop: 4 }}>Note: {r.comment}</div>}
                  </div>
                  <div className="stack" style={{ gap: 8, alignItems: 'flex-end', flex: '1 1 180px' }}>
                    {r.checkedInAt ? <Chip cls="c-open">Checked in</Chip> : <span className="tag">Registered</span>}
                    {r.checkedInAt
                      ? <button className="btn btn-off btn-sm" disabled style={{ width: '100%' }}>Already checked in</button>
                      : <button className="btn btn-primary btn-sm" style={{ width: '100%' }} disabled={!isToday || o.canceled} onClick={() => doCheck(r)} aria-label={`Check in ${r.name}, reference ${r.ref}`}>Check in participant</button>}
                    {/* Correct a mistaken check-in (heuristic evaluation: Ivy) */}
                    {r.checkedInAt && isToday && (undoAsk === r.id ? (
                      <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }} role="group" aria-label={`Confirm undo for ${r.name}`}>
                        <span className="caption">Undo {r.name}'s check-in?</span>
                        <button className="btn btn-danger btn-sm" onClick={() => doUndo(r)}>Undo</button>
                        <button className="btn btn-outline btn-sm" onClick={() => setUndoAsk(null)}>Keep</button>
                      </span>
                    ) : <button className="btn btn-ghost btn-sm" onClick={() => setUndoAsk(r.id)} aria-label={`Undo check-in for ${r.name}`}>Undo check-in</button>)}
                  </div>
                </li>
              ))}
            </ul>
          ) : <Empty icon={UserCheck} title="Everyone is checked in">All registered participants have arrived.</Empty>}
          <p className="caption muted" style={{ margin: 0 }}>Attendance updated {fmtStamp(lastCheck)}. Checked-in participants cannot be checked in twice; a mistaken check-in can be undone on the event day. This list is visible only to assigned volunteers and managers.</p>
        </div>
      </div>
    </div>
  );
}
