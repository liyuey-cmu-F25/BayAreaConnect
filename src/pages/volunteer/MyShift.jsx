// STY-17: View my confirmed shift (confirmation, current date/time, location, manager, responsibilities, arrival).
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Navigation, ClipboardCheck } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { shiftView, withdraw } from '../../lib/rules.js';
import { fmtStamp, laParts, fmtDate, fmtRange } from '../../lib/time.js';
import { directionsUrl } from '../../lib/geo.js';
import { Alert, Empty } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { ShiftFacts } from './ShiftDetail.jsx';
import { Notices } from './VolunteerHome.jsx';

export default function MyShift() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { state, user, now, run } = useStore();
  const nav = useNavigate();
  const [confirmOut, setConfirmOut] = useState(false);
  const [err, setErr] = useState('');
  const sh = state.shifts.find((s) => s.id === id);
  if (!sh) return <Empty title="We couldn't find this shift" actions={<Link className="btn btn-primary btn-sm" to="/volunteer">My shifts</Link>}>It may have been removed.</Empty>;
  const asg = state.assignments.find((a) => a.shiftId === id && a.userId === user.id);
  if (!asg) return <Navigate to={`/volunteer/shift/${id}`} replace />;
  const v = shiftView(state, sh, now);
  const isNew = params.get('new') === '1';
  const others = v.assignedCount - 1;

  const doWithdraw = async () => {
    const res = await run(withdraw, { shiftId: id, userId: user.id });
    if (res.ok) nav('/volunteer', { state: { withdrew: { shiftId: id, title: v.title, note: asg.note, when: `${fmtDate(v.date)} · ${fmtRange(v.start, v.end)}` } } });
    else setErr(res.error);
  };

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/volunteer">My shifts</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{v.title}</h1>
      </div>
      <Notices />
      {v.canceled
        ? <Alert tone="warn" title="This shift was canceled.">{v.occurrence?.cancelReason ? `Reason: ${v.occurrence.cancelReason}. ` : ''}You don't need to come. Find another shift on your home page.</Alert>
        : <Alert tone="success" title={isNew ? "You're signed up" : 'Confirmed'}>Confirmed {fmtStamp(asg.createdAt)}. You are one of {v.assignedCount} confirmed volunteer{v.assignedCount === 1 ? '' : 's'}{others > 0 ? '' : ''}.</Alert>}
      <div className="split">
        <div className="stack">
          <ShiftFacts v={v} />
          <section><h2 className="t-h4">What you'll do</h2><p style={{ margin: '6px 0 0' }}>{v.responsibilities}</p></section>
          <section><h2 className="t-h4">Before you arrive</h2><p style={{ margin: '6px 0 0' }}>{v.arrival}</p></section>
          {asg.note && <section><h2 className="t-h5">Your note to {v.managerName}</h2><p className="muted" style={{ margin: '4px 0 0' }}>{asg.note}</p></section>}
        </div>
        <div className="stack">
          {v.checkin && !v.canceled && (
            <Link className="btn btn-primary btn-lg" to={`/volunteer/checkin/${v.occurrenceId}`}><ClipboardCheck className="i" aria-hidden="true" />{v.date === laParts(now).date ? 'Open event check-in' : 'Preview event check-in'}</Link>
          )}
          <a className="btn btn-outline" href={directionsUrl(v.address)} target="_blank" rel="noreferrer"><Navigation className="i" aria-hidden="true" />Directions</a>
          {!v.started && !v.canceled && (confirmOut ? (
            <div className="card panel stack" style={{ borderColor: '#efc3b5' }} role="group" aria-label="Confirm withdrawal">
              <p style={{ margin: 0 }}><b>Withdraw from this shift?</b> Your opening will be given to another volunteer.</p>
              <div className="row" style={{ gap: 10 }}>
                <button className="btn btn-danger btn-sm" onClick={doWithdraw}>Yes, withdraw</button>
                <button className="btn btn-outline btn-sm" onClick={() => setConfirmOut(false)}>Keep my shift</button>
              </div>
            </div>
          ) : <button className="btn btn-ghost" onClick={() => setConfirmOut(true)}>I can't make it</button>)}
          {err && <Alert tone="error" title={err} />}
        </div>
      </div>
    </div>
  );
}
