// "Saved" tab (Navigation Tabs pattern: Services / Events / Saved) — device-only bookmarks and registrations.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Ticket } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { occView } from '../../lib/rules.js';
import { fmtDate, fmtRange } from '../../lib/time.js';
import { Chip, Empty } from '../../components/ui.jsx';
import { ShelterCard, EventCard } from './Find.jsx';

export default function Saved() {
  const { state, now } = useStore();
  const [tab, setTab] = useState('regs');
  const regs = state.myRegs.map((id) => state.registrations.find((r) => r.id === id)).filter(Boolean);
  const shelters = state.saved.shelters.map((id) => state.shelters.find((s) => s.id === id)).filter(Boolean);
  const events = state.saved.events.map((id) => state.occurrences.find((o) => o.id === id)).filter(Boolean).map((o) => occView(state, o, now));
  const tabs = [['regs', `My registrations (${regs.length})`], ['shelters', `Shelters (${shelters.length})`], ['events', `Events (${events.length})`]];
  return (
    <div className="stack-lg">
      <div>
        <h1 className="t-h2">Saved</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Kept on this device only. No account needed.</p>
      </div>
      <div className="tabs" role="tablist" aria-label="Saved items">
        {tabs.map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}>{l}</button>)}
      </div>
      {tab === 'regs' && (regs.length ? (
        <ul className="lg">
          {regs.map((r) => { const o = occView(state, state.occurrences.find((x) => x.id === r.occurrenceId), now); return (
            <li key={r.id}>
              <span><Chip cls={o.avail.cls === 'c-closed' ? 'c-closed' : 'c-open'}>{o.canceled ? 'Canceled' : o.past ? 'Ended' : r.checkedInAt ? 'Checked in' : 'Registered'}</Chip><br />
                <strong>{o.title}</strong> · {r.name}<br /><span className="muted caption">{fmtDate(o.date)} · {fmtRange(o.start, o.end)} · Ref {r.ref}</span></span>
              <Link className="btn btn-outline btn-sm" to={`/event/${o.id}/registered/${r.id}`}>View</Link>
            </li>); })}
        </ul>
      ) : <Empty icon={Ticket} title="No registrations yet" actions={<Link className="btn btn-primary btn-sm" to="/events">Find community events</Link>}>When you register for an event on this device, the confirmation and reference appear here.</Empty>)}
      {tab === 'shelters' && (shelters.length
        ? <div className="cards three">{shelters.map((s) => <ShelterCard key={s.id} s={s} now={now} state={state} />)}</div>
        : <Empty icon={Bookmark} title="No saved shelters" actions={<Link className="btn btn-primary btn-sm" to="/">Find shelters</Link>}>Tap “Save for later” on a shelter to keep it here.</Empty>)}
      {tab === 'events' && (events.length
        ? <div className="cards three">{events.map((o) => <EventCard key={o.id} o={o} now={now} />)}</div>
        : <Empty icon={Bookmark} title="No saved events" actions={<Link className="btn btn-primary btn-sm" to="/events">Find events</Link>}>Tap “Save for later” on an event to keep it here.</Empty>)}
    </div>
  );
}
