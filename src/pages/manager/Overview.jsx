// Manager dashboard (sovereign posture): shelters, upcoming events, staffing at a glance.
import { Link } from 'react-router-dom';
import { Plus, ArrowRight, Pencil } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { occView, providerName, shiftView } from '../../lib/rules.js';
import { fmtDay, fmtRange, fmtStamp, laParts, addDays } from '../../lib/time.js';
import { Bar, Empty, Fresh, ShelterChip } from '../../components/ui.jsx';
import { intakeToday } from '../public/Find.jsx';

export default function Overview() {
  const { state, user, now } = useStore();
  const pName = providerName(state, user.providerId);
  const shelters = state.shelters.filter((s) => s.providerId === user.providerId);
  const today = laParts(now).date;
  const upcoming = state.occurrences
    .filter((o) => o.date >= today && o.date <= addDays(today, 6))
    .map((o) => occView(state, o, now))
    .filter((o) => o.providerId === user.providerId && !o.past)
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1))
    .slice(0, 8);
  return (
    <div className="stack-lg">
      <div>
        <h1 className="t-h1">Today at {pName}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{user.name} · Authorized manager</p>
        <p className="caption muted" style={{ margin: '2px 0 0' }}>Private workspace · {fmtStamp(now)}</p>
      </div>

      <section className="stack" aria-labelledby="sh-h">
        <div className="top"><h2 className="t-h3" id="sh-h">Shelter information</h2><Link className="btn btn-outline btn-sm" to="/manage/shelter/new"><Plus className="i" aria-hidden="true" />Add a shelter</Link></div>
        {shelters.length ? (
          <div className="cards">
            {shelters.map((s) => (
              <article key={s.id} className="card svc">
                <div className="top"><ShelterChip s={s} /><Fresh ms={s.updatedAt} now={now} by={s.updatedBy} /></div>
                <h3 style={{ fontSize: 26 }}>{s.availableBeds ?? '–'} / {s.totalBeds} beds available</h3>
                <p className="meta"><b>{s.name}</b></p>
                <p className="meta muted">{s.intake.days} · {fmtRange(s.intake.opens, s.intake.closes)} · {intakeToday(s, now).startsWith('No') ? 'no intake today' : 'intake today'}</p>
                <p className="meta muted caption">Updated {fmtStamp(s.updatedAt)}</p>
                {s.availableBeds != null && <div style={{ marginTop: 12 }}><Bar used={s.totalBeds - s.availableBeds} total={s.totalBeds} label="Beds" leftText={`${s.availableBeds} of ${s.totalBeds} left`} /></div>}
                <div className="actions one"><Link className="btn btn-primary" to={`/manage/shelter/${s.id}`}><Pencil className="i" aria-hidden="true" />Edit shelter information</Link></div>
              </article>
            ))}
          </div>
        ) : <Empty title="No shelters yet" actions={<Link className="btn btn-primary btn-sm" to="/manage/shelter/new">Add a shelter</Link>}>Add your first shelter so people can find it.</Empty>}
      </section>

      <section className="stack" aria-labelledby="ev-h">
        <div className="top"><h2 className="t-h3" id="ev-h">Shelter events</h2><Link className="btn btn-outline btn-sm" to="/manage/activities">All activities<ArrowRight className="i" aria-hidden="true" /></Link></div>
        <Link className="btn btn-primary btn-lg" to="/manage/activities/new"><Plus className="i" aria-hidden="true" />Create new event</Link>
        <p className="sub" style={{ margin: '6px 0 0' }}>Next 7 days</p>
        {upcoming.length ? (
          <div className="lg">
            {upcoming.map((o) => { const sh = state.shifts.find((x) => x.occurrenceId === o.id); const sv = sh && shiftView(state, sh, now); return (
              <Link key={o.id} to={`/manage/activity/${o.activityId}?occ=${o.id}`}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong>{o.title}</strong><span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>Edit event →</span></span>
                <span className="muted" style={{ fontSize: 14, display: 'block' }}>{fmtDay(o.date, now)} · {fmtRange(o.start, o.end)} · {o.siteName}</span>
                <span className="muted" style={{ fontSize: 14 }}>{o.canceled ? `Canceled · ${o.cancelReason}` : `${o.registered} / ${o.capacity} registered`}{sv ? ` · ${sv.assignedCount} of ${sv.slots} volunteers` : ''}</span>
              </Link>); })}
          </div>
        ) : <Empty title="No events in the next 7 days" actions={<Link className="btn btn-primary btn-sm" to="/manage/activities/new">Create new event</Link>}>Create an activity so people can register.</Empty>}
      </section>
    </div>
  );
}
