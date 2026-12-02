// STY-15 (review a volunteer shift) and STY-16 (sign up). Sign up lives on the details screen
// (think-aloud P6 fix) and every staffing outcome has its own message and next step.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CircleCheck } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { shiftView, signUp, STAFFING_RULES } from '../../lib/rules.js';
import { fmtDate, fmtRange, fmtStamp } from '../../lib/time.js';
import { Accordion, Alert, Bar, Chip, Empty, TextArea, focusSoon } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { openingsChip } from './VolunteerHome.jsx';

export function ShiftFacts({ v }) {
  return (
    <div className="card panel">
      <dl className="dl">
        <dt>When</dt><dd>{fmtDate(v.date)}<br />{fmtRange(v.start, v.end)}</dd>
        <dt>Where</dt><dd>{v.siteName}{v.place ? ` · ${v.place}` : ''}<br />{v.address}</dd>
        <dt>Manager</dt><dd>{v.managerName}</dd>
        <dt>Provider</dt><dd>{v.providerName}</dd>
      </dl>
      <p className="caption muted" style={{ margin: '14px 0 0' }}>Shift updated {fmtStamp(v.updatedAt)}</p>
    </div>
  );
}

export default function ShiftDetail() {
  const { id } = useParams();
  const { state, user, now, run } = useStore();
  const nav = useNavigate();
  const [note, setNote] = useState('');
  const [fail, setFail] = useState(null);
  const [errors, setErrors] = useState({});
  const sh = state.shifts.find((s) => s.id === id);
  if (!sh) return <Empty title="We couldn't find this shift" actions={<Link className="btn btn-primary btn-sm" to="/volunteer">My shifts</Link>}>It may have been removed.</Empty>;
  const v = shiftView(state, sh, now);
  const mine = v.assignedIds.includes(user.id);
  const c = openingsChip(v);

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(signUp, { shiftId: id, userId: user.id, note });
    if (res.ok) { nav(`/volunteer/my/${id}?new=1`); return; }
    if (res.errors) { setErrors(res.errors); return; }
    setFail(res); focusSoon('su-fail');
  };

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/volunteer">My shifts</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{v.title}</h1>
        <div className="row" style={{ gap: 8, marginTop: 10 }}><Chip cls={c.cls}>{c.label}</Chip>{v.checkin && <span className="tag">Event check-in</span>}</div>
      </div>
      <div className="split">
        <div className="stack">
          <ShiftFacts v={v} />
          <section><h2 className="t-h4">What you'll do</h2><p style={{ margin: '6px 0 0' }}>{v.responsibilities}</p></section>
          <section><h2 className="t-h4">Before you arrive</h2><p style={{ margin: '6px 0 0' }}>{v.arrival}</p></section>
        </div>
        <div className="stack">
          <div className="card panel stack">
            <Bar used={v.assignedCount} total={v.slots} label="Volunteers" leftText={`${v.assignedCount} of ${v.slots} staffed · ${v.left} remaining`} />
            {mine ? (
              <>
                <Alert tone="success" title="You're signed up for this shift.">See arrival details and updates on your shift page.</Alert>
                <Link className="btn btn-primary btn-lg" to={`/volunteer/my/${id}`}>View my shift</Link>
              </>
            ) : (
              <form className="stack" onSubmit={submit} noValidate>
                {fail && (
                  <Alert tone={fail.reason === 'full' ? 'error' : 'warn'} id="su-fail" tabIndex={-1} title={fail.error}
                    action={fail.reason === 'overlap' || fail.reason === 'duplicate'
                      ? <Link className="btn btn-sm btn-outline" style={{ alignSelf: 'center' }} to="/volunteer">My shifts</Link>
                      : <Link className="btn btn-sm btn-outline" style={{ alignSelf: 'center' }} to="/volunteer">Other shifts</Link>}>
                    You were not signed up. {fail.reason === 'full' ? 'Pick another shift below — new openings are added often.' : ''}
                  </Alert>
                )}
                <TextArea label="Note to manager" optional value={note} onChange={setNote} error={errors.note} hint={`Only ${v.managerName} sees this.`} placeholder="I can help sort supplies." maxLength={240} />
                {v.canceled || v.started || v.left === 0
                  ? <button type="button" className="btn btn-off btn-lg" disabled>{v.canceled ? 'Shift canceled' : v.started ? 'Sign-up closed' : 'Shift full'}</button>
                  : <button type="submit" className="btn btn-primary btn-lg"><CircleCheck className="i" aria-hidden="true" />Sign up</button>}
                {v.left === 0 && !v.canceled && <Link to="/volunteer" className="btn btn-outline">See other shifts</Link>}
                <ul className="hint" style={{ margin: 0, paddingLeft: 18 }} aria-label="Sign-up rules">
                  <li>Confirmed only while an opening remains.</li>
                  <li>You can't sign up twice or for overlapping shifts.</li>
                </ul>
              </form>
            )}
          </div>
          <Accordion title="How shift sign-up works">{STAFFING_RULES.map((r) => <p key={r}>• {r}</p>)}</Accordion>
        </div>
      </div>
    </div>
  );
}
