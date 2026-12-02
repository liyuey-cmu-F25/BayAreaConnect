import { Link, useLocation } from 'react-router-dom';
import { Plus, ArrowRight } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { providerName, siteById } from '../../lib/rules.js';
import { DOW, fmtDay, fmtRange, laParts } from '../../lib/time.js';
import { Alert, Empty } from '../../components/ui.jsx';
import { TypeTag } from '../../components/icons.jsx';

export function scheduleSummary(sch) {
  if (!sch) return '';
  if (sch.mode === 'once') return 'One time';
  if (sch.repeats === 'daily') return 'Every day';
  return `Weekly · ${[1, 2, 3, 4, 5, 6, 0].filter((d) => sch.days.includes(d)).map((d) => DOW[d]).join(', ')}`;
}

export default function Activities() {
  const { state, user, now } = useStore();
  const flash = useLocation().state?.flash;
  const today = laParts(now).date;
  const acts = state.activities.filter((a) => a.providerId === user.providerId);
  return (
    <div className="stack-lg">
      <div className="top">
        <div>
          <h1 className="t-h2">Activities</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>{providerName(state, user.providerId)} · events people can register for</p>
        </div>
        <Link className="btn btn-primary" to="/manage/activities/new"><Plus className="i" aria-hidden="true" />Create an activity</Link>
      </div>
      {flash && <Alert tone="success" title={flash} />}
      {state.drafts?.[user.id] && <Link className="btn btn-soft" to="/manage/activities/new">Continue your unpublished draft: “{state.drafts[user.id].details?.title || 'Untitled'}”</Link>}
      {acts.length ? (
        <div className="cards three">
          {acts.map((a) => {
            const occ = state.occurrences.filter((o) => o.activityId === a.id && o.date >= today && o.status === 'published').sort((x, y) => (x.date < y.date ? -1 : 1));
            return (
              <article key={a.id} className="card svc">
                <div className="row" style={{ gap: 8 }}><TypeTag type={a.type} /><span className="tag">{scheduleSummary(a.schedule)}</span></div>
                <h3>{a.title}</h3>
                <p className="meta muted">{fmtRange(a.start, a.end)} · {siteById(state, a.siteId)?.name}</p>
                <p className="meta muted">{a.capacity} spots · {a.volunteerSlots} volunteer slots per date</p>
                <p className="meta">{occ.length ? `Next: ${fmtDay(occ[0].date, now)} · ${occ.length} upcoming` : 'No upcoming dates'}</p>
                <div className="actions one"><Link className="btn btn-outline" to={`/manage/activity/${a.id}`}>Manage dates<ArrowRight className="i" aria-hidden="true" /></Link></div>
              </article>
            );
          })}
        </div>
      ) : <Empty title="No activities yet" actions={<Link className="btn btn-primary btn-sm" to="/manage/activities/new">Create an activity</Link>}>Create a meal, laundry day or other activity so people can register.</Empty>}
    </div>
  );
}
