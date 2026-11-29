// Demo sign-in (no back-end): choose a demo account. Guests never need to sign in.
import { useNavigate, useSearchParams } from 'react-router-dom';
import { HandHelping, Briefcase } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { providerName } from '../lib/rules.js';
import { Alert } from '../components/ui.jsx';

export default function SignIn() {
  const { state, update } = useStore();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const reason = params.get('reason');
  const go = (u) => {
    update((s) => ({ ...s, session: { userId: u.id } }));
    nav(next || (u.role === 'manager' ? '/manage' : '/volunteer'));
  };
  const accounts = state.users.filter((u) => ['u-maya', 'u-elena', 'u-sam'].includes(u.id));
  return (
    <div className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }}>
      <div>
        <h1 className="t-h2">Sign in</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Volunteers sign in to find shifts and check people in. Managers sign in to update their shelters and activities. Anyone can browse services without signing in.</p>
      </div>
      {reason && <Alert tone="info" title={reason}>Choose an account below to continue.</Alert>}
      <div className="stack">
        {accounts.map((u) => (
          <div key={u.id} className="card panel" style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ width: 64, height: 64, borderRadius: '50%', background: u.role === 'manager' ? '#244e3e' : '#e3eedc', color: u.role === 'manager' ? '#f3e7c9' : '#2f6b45', display: 'grid', placeItems: 'center', fontFamily: 'Manrope', fontWeight: 700, flexShrink: 0 }}>{u.initials}</div>
            <div style={{ flex: '1 1 180px' }}>
              <strong style={{ fontSize: 18 }}>{u.name}</strong>
              <div className="muted small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {u.role === 'manager' ? <Briefcase className="i" aria-hidden="true" /> : <HandHelping className="i" aria-hidden="true" />}
                {u.role === 'manager' ? `Manager · ${providerName(state, u.providerId)}` : 'Volunteer'}
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => go(u)}>Continue as {u.first}</button>
          </div>
        ))}
      </div>
      <p className="demo-note" style={{ margin: 0 }}>Demo accounts only: there are no passwords in this prototype. Sam manages a different provider, so Sam can't edit Harbor House — this shows the “approved managers only” rule.</p>
    </div>
  );
}
