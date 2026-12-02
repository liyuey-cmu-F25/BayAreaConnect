// Stories STY-8 (view shelter details), STY-9 (call shelter), STY-10 (get directions), STY-6 (currency).
// Heuristic evaluation: each fact shown once, actions near the top, clear Save/Remove label.
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, Phone, Navigation, Bookmark, Trash2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { shelterView, closestWithSpace, CONFIRM_WINDOW_DAYS } from '../../lib/rules.js';
import { fmtRange } from '../../lib/time.js';
import { directionsUrl, fullAddress, telUrl } from '../../lib/geo.js';
import { Alert, Bar, Empty, Fresh, ShelterChip } from '../../components/ui.jsx';
import { useGuardedNav } from '../../components/Layout.jsx';
import { intakeToday } from './Find.jsx';

export function BackLink({ fallback, children }) {
  const go = useGuardedNav();
  return (
    <a href={`#${fallback}`} className="back" onClick={(e) => { e.preventDefault(); go(window.history.state?.idx > 0 ? -1 : fallback); }}>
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

/** Save / Remove button whose label names the action, with the status shown as a note (heuristic evaluation: Arthur). */
export function SaveButton({ saved, toggle, name }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <button type="button" className="btn btn-soft" style={{ width: '100%' }} onClick={toggle} aria-label={saved ? `Remove ${name} from saved` : `Save ${name} for later`}>
        {saved ? <Trash2 className="i" aria-hidden="true" /> : <Bookmark className="i" aria-hidden="true" />}{saved ? 'Remove from saved' : 'Save for later'}
      </button>
      {saved && <p className="caption muted" role="status" style={{ margin: 0, textAlign: 'center' }}>Saved on this device · find it under Saved</p>}
    </div>
  );
}

export default function ShelterDetail() {
  const { id } = useParams();
  const { state, now, offline } = useStore();
  const s0 = state.shelters.find((x) => x.id === id);
  const [saved, toggleSaved] = useSaved('shelters', id);
  if (!s0) return <Empty title="We couldn't find this shelter" actions={<Link className="btn btn-primary btn-sm" to="/">Find shelters</Link>}>It may have been removed. Search again to see current listings.</Empty>;
  const s = shelterView(state, s0, now);
  const alt = s.status === 'full' ? closestWithSpace(state, s) : null;
  const taken = s.availableBeds != null ? s.totalBeds - s.availableBeds : null;
  const today = intakeToday(s, now);

  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/">Find shelters</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{s.name}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{s.serviceType} · Public information · No sign-in needed</p>
      </div>

      <div className="split">
        <div className="stack">
          <div className="top">
            <ShelterChip s={{ ...s, availableBeds: null }} />
            <Fresh ms={s.updatedAt} now={now} by={s.updatedBy} />
          </div>
          {s.tags?.length > 0 && <div className="row" style={{ gap: 6 }}>{s.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}

          <div className="big-num">
            <b>{s.availableBeds ?? '–'}</b>
            <div>
              <div style={{ fontWeight: 600 }}>{s.availableBeds != null ? `beds available of ${s.totalBeds}` : `${s.totalBeds} beds total · today's count not posted`}</div>
              {/* One merged notice (heuristic evaluation: Arthur) — still states that viewing does not reserve a bed (STY-8). */}
              <div className="muted caption">Availability can change. Viewing this listing does not reserve a bed — call before traveling.</div>
            </div>
          </div>
          {taken != null && <Bar used={taken} total={s.totalBeds} label="How full" leftText={`${taken} of ${s.totalBeds} beds taken`} />}

          {/* Actions near the top so they're reachable without scrolling (heuristic evaluation: Ivy) */}
          <div className="btn-pair">
            {s.phone
              ? <a className="btn btn-primary" href={telUrl(s.phone)} aria-label={`Call ${s.name}, ${s.phone}`}><Phone className="i" aria-hidden="true" />Call shelter</a>
              : <button className="btn btn-off" disabled>No public phone</button>}
            <a className="btn btn-outline" href={directionsUrl(fullAddress(s))} target="_blank" rel="noreferrer" aria-label={`Directions to ${s.name} (opens maps)`}><Navigation className="i" aria-hidden="true" />Directions</a>
          </div>
          <SaveButton saved={saved} toggle={toggleSaved} name={s.name} />

          {!s.confirmed && (
            <Alert tone="warn" title={`Confirmation needed: not updated in the last ${CONFIRM_WINDOW_DAYS} days.`}>Beds and hours may have changed since the last update. Call before you travel.</Alert>
          )}
          {offline && <Alert tone="warn" title="You're offline.">This page may show saved information. Call to confirm.</Alert>}
          {alt && (
            <Alert tone="error" title={`${s.name} is full tonight.`} action={<a className="btn btn-sm" style={{ background: '#a13924', color: '#fff', alignSelf: 'center' }} href={directionsUrl(fullAddress(alt.x))} target="_blank" rel="noreferrer">Directions</a>}>
              <Link to={`/shelter/${alt.x.id}`} style={{ color: '#7d2b1b', fontWeight: 600 }}>{alt.x.name}</Link> has {alt.x.availableBeds ?? 'some'} beds, {alt.d.toFixed(1)} mi away.
            </Alert>
          )}
        </div>

        <div className="stack">
          <div className="card panel">
            <dl className="dl">
              <dt>Intake</dt><dd>{today.startsWith('No') ? today : `Today ${fmtRange(s.intake.opens, s.intake.closes)}`}<br /><span className="muted caption">{s.intake.days}{s.intake.closes < s.intake.opens ? ' · overnight' : ''}</span></dd>
              <dt>Address</dt><dd>{fullAddress(s)}</dd>
              <dt>Phone</dt><dd>{s.phone || 'No public phone'}</dd>
              <dt>Provider</dt><dd>{s.providerName}</dd>
            </dl>
          </div>
          <section className="card panel">
            <h2 className="t-h5">Access requirements</h2>
            <p className="small" style={{ margin: '6px 0 0' }}>{s.access || 'No special requirements listed. Call to ask.'}</p>
          </section>
          <section className="card panel">
            <h2 className="t-h5">Provider notes</h2>
            <p className="small" style={{ margin: '6px 0 0' }}>{s.notes || 'No notes from the provider.'}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
