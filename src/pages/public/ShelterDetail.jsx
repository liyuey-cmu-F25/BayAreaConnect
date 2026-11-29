// Stories STY-8 (view shelter details), STY-9 (call shelter), STY-10 (get directions), STY-6 (currency).
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Phone, Navigation, Bookmark, BookmarkCheck, MapPin, Clock, Building2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { shelterView, closestWithSpace } from '../../lib/rules.js';
import { fmtRange, fmtStamp } from '../../lib/time.js';
import { directionsUrl, fullAddress, telUrl } from '../../lib/geo.js';
import { Accordion, Alert, Bar, Empty, Fresh, ShelterChip, UnconfirmedChip } from '../../components/ui.jsx';
import { intakeToday } from './Find.jsx';

export function BackLink({ fallback, children }) {
  const nav = useNavigate();
  return (
    <a href={`#${fallback}`} className="back" onClick={(e) => { if (window.history.state?.idx > 0) { e.preventDefault(); nav(-1); } }}>
      <ChevronLeft className="i" aria-hidden="true" />{children}
    </a>
  );
}

export function useSaved(kind, id) {
  const { state, update } = useStore();
  const saved = state.saved[kind].includes(id);
  const toggle = () => update((s) => ({ ...s, saved: { ...s.saved, [kind]: saved ? s.saved[kind].filter((x) => x !== id) : [id, ...s.saved[kind]] } }));
  return [saved, toggle];
}

export default function ShelterDetail() {
  const { id } = useParams();
  const { state, now, offline } = useStore();
  const s0 = state.shelters.find((x) => x.id === id);
  const [saved, toggleSaved] = useSaved('shelters', id);
  if (!s0) return <Empty title="We couldn't find this shelter" actions={<Link className="btn btn-primary btn-sm" to="/">Find services</Link>}>It may have been removed. Search again to see current listings.</Empty>;
  const s = shelterView(state, s0, now);
  const alt = s.status === 'full' ? closestWithSpace(state, s) : null;
  const used = s.availableBeds != null ? s.totalBeds - s.availableBeds : null;

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/">Find services</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>Shelter information</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Public information · No sign-in needed</p>
      </div>

      <div className="split">
        <div className="stack">
          <div className="top">
            <div className="row" style={{ gap: 8 }}><ShelterChip s={s} />{!s.confirmedToday && <UnconfirmedChip />}</div>
            <Fresh ms={s.updatedAt} now={now} by={s.updatedBy} />
          </div>
          <h2 className="t-h3">{s.name}</h2>
          <p className="muted small" style={{ margin: 0 }}>{s.serviceType}</p>

          {!s.confirmedToday && (
            <Alert tone="warn" title="Not confirmed today.">Last updated {fmtStamp(s.updatedAt)}. Beds and hours may have changed. Call before you travel: <a href={telUrl(s.phone)} style={{ color: '#5c3c00', fontWeight: 600 }}>{s.phone}</a></Alert>
          )}
          {offline && <Alert tone="warn" title="You're offline.">This page may show saved information. Call to confirm.</Alert>}

          <div className="big-num">
            <b>{s.availableBeds ?? '–'}</b>
            <div>
              <div style={{ fontWeight: 600 }}>{s.availableBeds != null ? `beds available of ${s.totalBeds}` : `${s.totalBeds} beds total · today's count not posted`}</div>
              <div className="muted caption">Availability can change before arrival.</div>
            </div>
          </div>
          {used != null && <Bar used={used} total={s.totalBeds} label="Beds" leftText={`${s.availableBeds} of ${s.totalBeds} left`} />}

          {alt && (
            <Alert tone="error" title={`${s.name} is full tonight.`} action={<a className="btn btn-sm" style={{ background: '#a13924', color: '#fff', alignSelf: 'center' }} href={directionsUrl(fullAddress(alt.x))} target="_blank" rel="noreferrer">Directions</a>}>
              <Link to={`/shelter/${alt.x.id}`} style={{ color: '#7d2b1b', fontWeight: 600 }}>{alt.x.name}</Link> has {alt.x.availableBeds ?? 'some'} beds, {alt.d.toFixed(1)} mi away.
            </Alert>
          )}

          <p style={{ margin: 0, fontWeight: 600 }}>Viewing this listing does not reserve a bed. Call before traveling.</p>
        </div>

        <div className="stack">
          <div className="card panel">
            <dl className="dl">
              <dt><Clock className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Intake</dt><dd>{s.intake.days} · {fmtRange(s.intake.opens, s.intake.closes)}<br /><span className="muted caption">{intakeToday(s, now)}</span></dd>
              <dt><MapPin className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Address</dt><dd>{fullAddress(s)}</dd>
              <dt><Phone className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Phone</dt><dd>{s.phone || 'No public phone'}</dd>
              <dt><Building2 className="i" aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Provider</dt><dd>{s.providerName}</dd>
            </dl>
            <div className="btn-pair" style={{ marginTop: 20 }}>
              {s.phone
                ? <a className="btn btn-primary" href={telUrl(s.phone)}><Phone className="i" aria-hidden="true" />Call shelter</a>
                : <button className="btn btn-off" disabled>No public phone</button>}
              <a className="btn btn-outline" href={directionsUrl(fullAddress(s))} target="_blank" rel="noreferrer"><Navigation className="i" aria-hidden="true" />Directions</a>
            </div>
            <button type="button" className="btn btn-soft" style={{ width: '100%', marginTop: 10 }} aria-pressed={saved} onClick={toggleSaved}>
              {saved ? <BookmarkCheck className="i" aria-hidden="true" /> : <Bookmark className="i" aria-hidden="true" />}{saved ? 'Saved on this device' : 'Save for later'}
            </button>
            <p className="caption muted" style={{ margin: '14px 0 0' }}>Provider: {s.providerName}<br />Updated {fmtStamp(s.updatedAt)} by {s.updatedBy}</p>
          </div>

          <Accordion title="Access requirements" defaultOpen>
            <p>{s.access || 'No special requirements listed. Call to ask.'}</p>
          </Accordion>
          <Accordion title="Provider notes" defaultOpen={!!s.notes}>
            <p>{s.notes || 'No notes from the provider.'}</p>
          </Accordion>
        </div>
      </div>
    </div>
  );
}
