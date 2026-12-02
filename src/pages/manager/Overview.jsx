// Manager dashboard (sovereign posture): shelters, upcoming events, staffing at a glance.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight, Pencil } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { occView, providerName, shiftView, quickUpdateBeds, statusFromBeds, SHELTER_STATUS } from '../../lib/rules.js';
import { fmtDay, fmtRange, fmtStamp, laParts, addDays } from '../../lib/time.js';
import { Empty } from '../../components/ui.jsx';


/** Quick bed update — the style guide's "Quick update · provider" card (heuristic evaluation: Samiyah, Jun). */
function QuickUpdate({ s }) {
  const { run, user } = useStore();
  const [n, setN] = useState(s.availableBeds ?? 0);
  const [msg, setMsg] = useState(null);
  const changed = n !== (s.availableBeds ?? -1);
  const next = statusFromBeds(n, s.totalBeds, s.status);
  const publish = async () => {
    const res = await run(quickUpdateBeds, { shelterId: s.id, availableBeds: n, userId: user.id });
    setMsg(res.ok ? { ok: true, text: `Published: ${n} beds · ${SHELTER_STATUS[res.shelter.status].label}.` } : { ok: false, text: res.error });
  };
  return (
    <article className="card panel" style={{ background: '#244e3e', borderColor: '#244e3e', color: '#fffaf0' }} aria-label={`Quick update for ${s.name}`}>
      <p className="eyebrow" style={{ color: '#cbd7bc' }}>Quick update · beds open tonight</p>
      <h3 style={{ margin: '10px 0 4px', fontSize: 22, letterSpacing: '-.5px', color: '#fffaf0' }}>{s.name}</h3>
      <p style={{ margin: 0, fontSize: 15, color: '#d0dacb' }}>{s.totalBeds} beds total · status will be <b>{SHELTER_STATUS[next].label}</b></p>
      <div className="stepper">
        <button className="btn btn-icon" type="button" aria-label="Remove one bed" disabled={n <= 0} style={{ background: '#fbf7ec', color: '#244e3e', fontSize: 22 }} onClick={() => { setN(Math.max(0, n - 1)); setMsg(null); }}>−</button>
        <output aria-live="polite" aria-label="Available beds">{n}</output>
        <button className="btn btn-icon" type="button" aria-label="Add one bed" disabled={n >= s.totalBeds} style={{ background: '#fbf7ec', color: '#244e3e', fontSize: 22 }} onClick={() => { setN(Math.min(s.totalBeds, n + 1)); setMsg(null); }}>+</button>
      </div>
      <button className="btn btn-warm" type="button" style={{ width: '100%', marginTop: 14 }} disabled={!changed} onClick={publish}>{changed ? 'Publish update' : 'No change to publish'}</button>
      <p role="status" style={{ margin: '12px 0 0', fontSize: 14, color: msg && !msg.ok ? '#ffd0b6' : '#cbd7bc' }}>{msg ? msg.text : `Last update: ${fmtStamp(s.updatedAt)} by ${s.updatedBy}`}</p>
      <Link to={`/manage/shelter/${s.id}`} style={{ color: '#fffaf0', fontSize: 14, fontWeight: 600, display: 'inline-flex', minHeight: 44, alignItems: 'center' }}>Change hours, address or details →</Link>
    </article>
  );
}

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
            {shelters.map((s) => <QuickUpdate key={s.id} s={s} />)}
          </div>
        ) : <Empty title="No shelters yet" actions={<Link className="btn btn-primary btn-sm" to="/manage/shelter/new">Add a shelter</Link>}>Add your first shelter so people can find it.</Empty>}
      </section>

      <section className="stack" aria-labelledby="ev-h">
        <div className="top"><h2 className="t-h3" id="ev-h">Shelter activities</h2><Link className="btn btn-outline btn-sm" to="/manage/activities">All activities<ArrowRight className="i" aria-hidden="true" /></Link></div>
        <Link className="btn btn-primary btn-lg" to="/manage/activities/new"><Plus className="i" aria-hidden="true" />Create new activity</Link>
        <p className="sub" style={{ margin: '6px 0 0' }}>Next 7 days</p>
        {upcoming.length ? (
          <div className="lg">
            {upcoming.map((o) => { const sh = state.shifts.find((x) => x.occurrenceId === o.id); const sv = sh && shiftView(state, sh, now); return (
              <Link key={o.id} to={`/manage/activity/${o.activityId}?occ=${o.id}`}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}><strong>{o.title}</strong><span style={{ fontSize: 14, fontWeight: 600, whiteSpace: 'nowrap' }}>Edit activity →</span></span>
                <span className="muted" style={{ fontSize: 14, display: 'block' }}>{fmtDay(o.date, now)} · {fmtRange(o.start, o.end)} · {o.siteName}</span>
                <span className="muted" style={{ fontSize: 14 }}>{o.canceled ? `Canceled · ${o.cancelReason}` : `${o.registered} / ${o.capacity} registered`}{sv ? ` · ${sv.assignedCount} of ${sv.slots} volunteers` : ''}</span>
              </Link>); })}
          </div>
        ) : <Empty title="No activities in the next 7 days" actions={<Link className="btn btn-primary btn-sm" to="/manage/activities/new">Create new activity</Link>}>Create an activity so people can register.</Empty>}
      </section>
    </div>
  );
}
