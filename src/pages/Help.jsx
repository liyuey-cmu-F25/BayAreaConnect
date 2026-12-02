// Help & labels (heuristic evaluation: Arthur sev 3, Jun, Samiyah) — short, task-based answers and a status key.
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { TriangleAlert, Phone } from 'lucide-react';
import { Accordion, Alert, Chip } from '../components/ui.jsx';
import { SERVICE_TYPES, STAFFING_RULES, REGISTRATION_RULES, CONFIRM_WINDOW_DAYS } from '../lib/rules.js';

export default function Help() {
  const [params] = useSearchParams();
  useEffect(() => {
    const t = params.get('topic');
    if (t) setTimeout(() => document.getElementById(`help-${t}`)?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, [params]);
  return (
    <div className="stack-lg narrow help" style={{ margin: '0 auto', width: '100%' }}>
      <div>
        <h1 className="t-h2">Help</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Quick answers. No account needed to find shelters or events.</p>
      </div>
      <Alert tone="info" icon={Phone} title="Need help right now?">For an emergency, call <b>911</b>. For shelter and services help any time, day or night, call <b>211</b>.</Alert>

      <section className="stack" aria-labelledby="help-tasks">
        <h2 className="t-h4" id="help-tasks">How do I…</h2>
        <Accordion title="Find a shelter with a bed tonight" defaultOpen>
          <p>1. Open <Link to="/">Shelters</Link>. 2. Type a city, ZIP code, shelter name or address, or tap a quick pick such as Oakland, or <b>Use my location</b>. 3. Tap <b>Beds available now</b> to hide full shelters. 4. Tap <b>View details</b>, then <b>Call shelter</b> to confirm before you travel. Viewing a listing does not reserve a bed.</p>
        </Accordion>
        <Accordion title="Register for an event, or cancel">
          <p>Open <Link to="/events">Events</Link>, choose an event and tap <b>Check availability &amp; register</b>. Only a preferred name is needed. You'll get a reference such as L-1042.</p>
          <p>Can't go? Open <Link to="/saved">Saved → My registrations</Link> (or the event page) and tap <b>Cancel registration</b>. The spot goes back to someone else.</p>
          {REGISTRATION_RULES.map((r) => <p key={r}>• {r}</p>)}
        </Accordion>
        <Accordion title="Save a shelter or event, or remove it">
          <p>Tap <b>Save for later</b> on its page. Saved items are listed under <Link to="/saved">Saved</Link> on this device. To remove one, tap <b>Remove from saved</b> on its page or on the Saved list.</p>
        </Accordion>
        <Accordion title="Volunteer: sign up for a shift, or withdraw">
          <p>Sign in as a volunteer, open <b>Shifts</b>, filter by location and dates, then <b>View details → Sign up</b>. To withdraw, open the shift and tap <b>I can't make it</b>.</p>
          {STAFFING_RULES.map((r) => <p key={r}>• {r}</p>)}
        </Accordion>
        <Accordion title="Report wrong information">
          <p>Call the shelter using the number on its page — the manager can update the listing right away. You can also call 211.</p>
        </Accordion>
      </section>

      <section className="stack" aria-labelledby="help-labels" id="help-labels">
        <h2 className="t-h4" id="help-labels-h">What the labels mean</h2>
        <ul className="lg">
          <li><Chip cls="c-open">Open</Chip><span style={{ flex: 1 }}>Taking people now and beds are available.</span></li>
          <li><Chip cls="c-limit">Limited</Chip><span style={{ flex: 1 }}>Only a few beds or spots left. Call before you go.</span></li>
          <li><Chip cls="c-full">Full</Chip><span style={{ flex: 1 }}>No beds or spots left. We show the closest place with space.</span></li>
          <li><Chip cls="c-closed">Closed</Chip><span style={{ flex: 1 }}>Not taking people today, or the event has ended or was canceled.</span></li>
          <li><span className="fresh" style={{ color: '#7a4f00', fontWeight: 600 }}><TriangleAlert className="i" aria-hidden="true" />Confirmation needed</span><span style={{ flex: 1 }}>The shelter has not updated its information in the last {CONFIRM_WINDOW_DAYS} days. Call first.</span></li>
          <li><span className="fresh"><span className="dot" style={{ background: '#2f6b45' }} />Updated</span><span style={{ flex: 1 }}>Green dot: updated in the last 6 hours. Amber dot: 6–24 hours ago. <b>Stale</b>: more than a day old.</span></li>
          <li><span className="tag">Call for today's count</span><span style={{ flex: 1 }}>The shelter has not posted today's number of free beds.</span></li>
        </ul>
      </section>

      <section className="stack" aria-labelledby="help-types">
        <h2 className="t-h4" id="help-types">Event types</h2>
        <ul className="lg">
          {SERVICE_TYPES.map((t) => <li key={t.id}><strong>{t.id}</strong><span style={{ flex: 1, textAlign: 'right' }}>{t.blurb}.</span></li>)}
        </ul>
        <p className="hint">Benefits help covers CalFresh (food money, also called SNAP), Medi-Cal (free or low-cost health coverage), getting an ID, and housing applications.</p>
      </section>
    </div>
  );
}
