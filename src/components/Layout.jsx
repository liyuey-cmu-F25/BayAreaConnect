import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HeartHandshake, House, CalendarDays, Bookmark, CalendarClock, ClipboardCheck, LayoutGrid, CalendarPlus, ChevronDown, LogIn, LogOut, WifiOff, RotateCcw, Briefcase, Wifi, CircleHelp, MapPin } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { Alert } from './ui.jsx';

// Each tab stays highlighted on its child pages (heuristic evaluation: Kush) — e.g. Shelters on /shelter/:id.
const isUnder = (path, prefixes) => prefixes.some((p) => (p.endsWith('$') ? path === p.slice(0, -1) : path === p || path.startsWith(`${p}/`)));

function navFor(area, user) {
  if (area === 'manage') return [
    { to: '/manage', label: 'Overview', Icon: LayoutGrid, match: ['/manage$'] },
    { to: '/manage/shelters', label: 'Shelters', Icon: House, match: ['/manage/shelters', '/manage/shelter'] },
    { to: '/manage/activities', label: 'Activities', Icon: CalendarPlus, match: ['/manage/activities', '/manage/activity'] },
    { to: '/manage/shifts', label: 'Shifts', Icon: CalendarClock, match: ['/manage/shifts', '/manage/shift'] },
  ];
  // A stable core for everyone (Shelters · Events · Saved); volunteers add their own tabs (heuristic evaluation: Jun).
  const core = [
    { to: '/', label: 'Shelters', Icon: House, match: ['/$', '/shelter'] },
    { to: '/events', label: 'Events', Icon: CalendarDays, match: ['/events', '/event'] },
    { to: '/saved', label: 'Saved', Icon: Bookmark, match: ['/saved'] },
  ];
  if (user?.role === 'volunteer') return [
    ...core,
    { to: '/volunteer', label: 'Shifts', Icon: CalendarClock, match: ['/volunteer$', '/volunteer/shift', '/volunteer/my'] },
    { to: '/volunteer/checkin', label: 'Check-in', Icon: ClipboardCheck, match: ['/volunteer/checkin'] },
  ];
  return core;
}

/** Navigate, but ask first when a form has unpublished changes. */
export function useGuardedNav() {
  const { guard, setPendingNav } = useStore();
  const nav = useNavigate();
  return (to, e) => {
    if (guard) { e?.preventDefault(); setPendingNav(to); return; }
    if (e) return; // let the <Link> handle it
    nav(to);
  };
}

export function GLink({ to, children, ...rest }) {
  const go = useGuardedNav();
  return <Link to={to} onClick={(e) => go(to, e)} {...rest}>{children}</Link>;
}

function LeaveDialog() {
  const { guard, pendingNav, setPendingNav, setGuard } = useStore();
  const nav = useNavigate();
  const stayRef = useRef(null);
  useEffect(() => { if (pendingNav) stayRef.current?.focus(); }, [pendingNav]);
  if (!pendingNav) return null;
  const leave = () => { const to = pendingNav; setPendingNav(null); setGuard(null); if (to === -1) nav(-1); else nav(to); };
  return (
    <div className="overlay" role="presentation" onKeyDown={(e) => { if (e.key === 'Escape') setPendingNav(null); }}>
      <div className="card dialog stack" role="alertdialog" aria-modal="true" aria-labelledby="leave-h" aria-describedby="leave-d">
        <h2 className="t-h4" id="leave-h">Leave without publishing?</h2>
        <p id="leave-d" style={{ margin: 0 }}>{guard || 'Your changes will be lost.'} The public listing keeps the last published version.</p>
        <div className="btn-pair">
          <button ref={stayRef} type="button" className="btn btn-primary" onClick={() => setPendingNav(null)}>Stay and keep editing</button>
          <button type="button" className="btn btn-outline" onClick={leave}>Leave and discard</button>
        </div>
      </div>
    </div>
  );
}

function WhoMenu({ pro }) {
  const { user, update, reset, simOffline, setSimOffline, serverMode } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const go = useGuardedNav();
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, []);
  const to = (path) => { setOpen(false); go(path); };
  const signOut = () => { setOpen(false); update((s) => ({ ...s, session: { userId: null } })); go('/'); };
  const roleLabel = user ? (user.role === 'manager' ? 'Manager' : 'Volunteer') : 'Guest';
  return (
    <div className="who" ref={ref}>
      <button type="button" className={`who-btn ${user ? 'signed' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={user ? `Signed in as ${roleLabel}, ${user.name}. Account menu` : 'Guest. Account menu'} onClick={() => setOpen(!open)}>
        <span className="who-role">{roleLabel}</span>
        {user ? <span className="avatar" aria-hidden="true">{user.initials}</span> : <ChevronDown className="i" aria-hidden="true" style={{ marginRight: 8 }} />}
      </button>
      {open && (
        <div className="menu" role="menu">
          {user && <div className="menu-label">{user.name}</div>}
          {!user && <button role="menuitem" onClick={() => to('/signin')}><LogIn className="i" aria-hidden="true" />Sign in (volunteers &amp; managers)</button>}
          {user?.role === 'volunteer' && <button role="menuitem" onClick={() => to('/volunteer')}><CalendarClock className="i" aria-hidden="true" />My shifts</button>}
          {user?.role === 'manager' && !pro && <button role="menuitem" onClick={() => to('/manage')}><Briefcase className="i" aria-hidden="true" />Provider workspace</button>}
          {user?.role === 'manager' && pro && <button role="menuitem" onClick={() => to('/')}><MapPin className="i" aria-hidden="true" />View public listings</button>}
          <button role="menuitem" onClick={() => to('/saved')}><Bookmark className="i" aria-hidden="true" />Saved &amp; my registrations</button>
          <button role="menuitem" onClick={() => to('/help')}><CircleHelp className="i" aria-hidden="true" />Help &amp; what labels mean</button>
          <hr />
          <div className="menu-label">Demo tools</div>
          <button role="menuitemcheckbox" aria-checked={simOffline} onClick={() => { setSimOffline(!simOffline); setOpen(false); }}>
            {simOffline ? <Wifi className="i" aria-hidden="true" /> : <WifiOff className="i" aria-hidden="true" />}{simOffline ? 'Reconnect' : 'Simulate connection loss'}
          </button>
          <button role="menuitem" onClick={() => { reset(); setOpen(false); }}><RotateCcw className="i" aria-hidden="true" />{serverMode ? 'Clear this device (saved items, sign-in)' : 'Reset demo data'}</button>
          {user && <><hr /><button role="menuitem" onClick={() => to('/signin')}><LogIn className="i" aria-hidden="true" />Switch account</button>
            <button role="menuitem" onClick={signOut}><LogOut className="i" aria-hidden="true" />Sign out</button></>}
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { user, offline, serverMode, sync } = useStore();
  const { pathname } = useLocation();
  const area = pathname.startsWith('/manage') ? 'manage' : 'public';
  const pro = area === 'manage';
  const items = navFor(area, user);
  const go = useGuardedNav();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const cur = (it) => (isUnder(pathname, it.match) ? 'page' : undefined);
  return (
    <div className={`app ${user ? 'signed-in' : ''}`}>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className={`nb ${pro ? 'nb-pro' : ''}`}>
        <div className="nb-in">
          <Link to={pro ? '/manage' : '/'} onClick={(e) => go(pro ? '/manage' : '/', e)} className="brand" aria-label="Bay Area Together home">
            <span className="brand-mark"><HeartHandshake className="i" aria-hidden="true" /></span>
            {pro ? <span className="brand-text">Provider workspace</span> : <span className="brand-text">bay area together<span style={{ color: '#cc7356' }}>.</span></span>}
          </Link>
          <nav className="nb-links" aria-label="Primary">
            {items.map((it) => <Link key={it.to} to={it.to} aria-current={cur(it)} className={pro ? '' : 'navlink'} onClick={(e) => go(it.to, e)}>{it.label}</Link>)}
            {!pro && <Link to="/help" aria-current={pathname === '/help' ? 'page' : undefined} className="navlink" onClick={(e) => go('/help', e)}>Help</Link>}
          </nav>
          <WhoMenu pro={pro} />
        </div>
      </header>
      {offline && (
        <div style={{ maxWidth: 1100, margin: '12px auto 0', padding: '0 20px', width: '100%' }}>
          <Alert tone="warn" icon={WifiOff} title="You're offline.">Saved results are shown where available and may have changed. Call before traveling.</Alert>
        </div>
      )}
      <main id="main" className="main">{children}</main>
      <footer className="foot">
        <span role="status" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginRight: 6 }}>
          <span className="dot" aria-hidden="true" style={{ background: serverMode ? (sync === 'live' ? '#2f6b45' : '#d18f1f') : '#8a918b' }} />
          {serverMode ? (sync === 'live' ? 'Live updates on' : sync === 'offline' ? 'Server unreachable · showing saved data' : 'Connecting to live updates…') : 'Demo mode · data stays on this device'}
        </span>
        · All times America/Los_Angeles · <Link to="/help" onClick={(e) => go('/help', e)}>Help &amp; what labels mean</Link> · Urgent help: call 911 · Shelter help: call 211</footer>
      <div className="bb">
        <nav aria-label="Main" className={items.length > 4 ? 'five' : ''}>
          {items.map((it) => (
            <Link key={it.to} to={it.to} aria-current={cur(it)} onClick={(e) => go(it.to, e)}><it.Icon className="i" aria-hidden="true" />{it.label}</Link>
          ))}
        </nav>
      </div>
      <LeaveDialog />
    </div>
  );
}
