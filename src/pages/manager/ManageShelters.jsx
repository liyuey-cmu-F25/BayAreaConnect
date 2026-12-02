// Provider shelters table (Style Guide §04 table: striped, required "Last updated" column, scrolls in its own box).
import { Link, useLocation } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { providerName } from '../../lib/rules.js';
import { fmtRange } from '../../lib/time.js';
import { Alert, Empty, Fresh, ShelterChip } from '../../components/ui.jsx';

export default function ManageShelters() {
  const { state, user, now } = useStore();
  const flash = useLocation().state?.flash;
  const shelters = state.shelters.filter((s) => s.providerId === user.providerId);
  return (
    <div className="stack-lg">
      <div className="top">
        <div>
          <h1 className="t-h2">Shelters</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>{providerName(state, user.providerId)} · only you and other approved managers can edit these.</p>
        </div>
        <Link className="btn btn-primary" to="/manage/shelter/new"><Plus className="i" aria-hidden="true" />Add a shelter</Link>
      </div>
      {flash && <Alert tone="success" title={flash} />}
      {shelters.length ? (<>
        {/* Phones: stacked cards, nothing hidden off-screen (heuristic evaluation: Samiyah, severity 3) */}
        <ul className="lg mobile-only" aria-label="Your shelters">
          {shelters.map((s) => (
            <li key={s.id} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div className="top"><strong style={{ fontSize: 17 }}>{s.name}</strong><ShelterChip s={s} /></div>
              <span className="muted caption">{s.street} · {s.city} · {s.serviceType}</span>
              <span className="small">{s.availableBeds ?? '–'} of {s.totalBeds} beds · {s.intake.days} {fmtRange(s.intake.opens, s.intake.closes)}</span>
              <Fresh ms={s.updatedAt} now={now} by={s.updatedBy} />
              <Link className="btn btn-outline btn-sm" to={`/manage/shelter/${s.id}`} aria-label={`Edit ${s.name}`}>Edit</Link>
            </li>
          ))}
        </ul>
        <div className="tbl-box desktop-only">
          <table className="tbl">
            <thead><tr><th>Service</th><th>Type</th><th>Status</th><th>Hours</th><th>Last updated</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {shelters.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong><br /><span className="muted" style={{ fontSize: 14 }}>{s.street} · {s.city}</span></td>
                  <td><span className="tag">{s.serviceType}</span></td>
                  <td><ShelterChip s={s} /><br /><span className="muted" style={{ fontSize: 14 }}>{s.availableBeds ?? '–'} of {s.totalBeds} beds</span></td>
                  <td>{s.intake.days}<br /><span className="muted" style={{ fontSize: 14 }}>{fmtRange(s.intake.opens, s.intake.closes)}</span></td>
                  <td><Fresh ms={s.updatedAt} now={now} /><br /><span className="muted" style={{ fontSize: 14 }}>by {s.updatedBy}</span></td>
                  <td><Link to={`/manage/shelter/${s.id}`} style={{ fontSize: 14, fontWeight: 600 }} aria-label={`Edit ${s.name}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>) : <Empty title="No shelters yet" actions={<Link className="btn btn-primary btn-sm" to="/manage/shelter/new">Add a shelter</Link>}>Add your first shelter so people can find it.</Empty>}
    </div>
  );
}
