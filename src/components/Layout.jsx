import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { HeartHandshake, MapPin, CalendarDays, Bookmark, CalendarClock, ClipboardCheck, LayoutGrid, House, CalendarPlus, ChevronDown, LogIn, LogOut, WifiOff, RotateCcw, Briefcase, Wifi } from 'lucide-react';
import { useStore } from '../lib/store.jsx';
import { Alert } from './ui.jsx';

function navFor(area, user) {
  if (area === 'manage') return [
    { to: '/manage', label: 'Overview', Icon: LayoutGrid, end: true },
    { to: '/manage/shelters', label: 'Shelters', Icon: House },
    { to: '/manage/activities', label: 'Activities', Icon: CalendarPlus },
  ];
  if (user?.role === 'volunteer') return [
    { to: '/', label: 'Services', Icon: MapPin, end: true },
    { to: '/events', label: 'Events', Icon: CalendarDays },
    { to: '/volunteer', label: 'Shifts', Icon: CalendarClock, end: true },
    { to: '/volunteer/checkin', label: 'Check-in', Icon: ClipboardCheck },
  ];
  return [
    { to: '/', label: 'Services', Icon: MapPin, end: true },
    { to: '/events', label: 'Events', Icon: CalendarDays },
    { to: '/saved', label: 'Saved', Icon: Bookmark },
  ];
}

function WhoMenu({ pro }) {
  const { user, update, reset, simOffline, setSimOffline } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const nav = useNavigate();
  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, []);
  const go = (to) => { setOpen(false); nav(to); };
  const signOut = () => { update((s) => ({ ...s, session: { userId: null } })); go('/'); };
  const roleLabel = user ? (user.role === 'manager' ? 'Manager' : 'Volunteer') : 'Guest';
  return (
    <div className="who" ref={ref}>
      <button type="button" className={`who-btn ${user ? 'signed' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={user ? `${roleLabel} · ${user.name} · account menu` : 'Guest · account menu'} onClick={() => setOpen(!open)}>
        <span className="who-role">{roleLabel}</span>
        {user ? <span className="avatar" aria-hidden="true">{user.initials}</span> : <ChevronDown className="i" aria-hidden="true" style={{ marginRight: 8 }} />}
      </button>
      {open && (
        <div className="menu" role="menu">
          {user && <div className="menu-label">{user.name}</div>}
          {!user && <button role="menuitem" onClick={() => go('/signin')}><LogIn className="i" aria-hidden="true" />Sign in (volunteers &amp; managers)</button>}
          {user?.role === 'volunteer' && <button role="menuitem" onClick={() => go('/volunteer')}><CalendarClock className="i" aria-hidden="true" />My shifts</button>}
          {user?.role === 'manager' && !pro && <button role="menuitem" onClick={() => go('/manage')}><Briefcase className="i" aria-hidden="true" />Provider workspace</button>}
          {user?.role === 'manager' && pro && <button role="menuitem" onClick={() => go('/')}><MapPin className="i" aria-hidden="true" />View public listings</button>}
          <button role="menuitem" onClick={() => go('/saved')}><Bookmark className="i" aria-hidden="true" />Saved &amp; my registrations</button>
          <hr />
          <div className="menu-label">Demo tools</div>
          <button role="menuitemcheckbox" aria-checked={simOffline} onClick={() => { setSimOffline(!simOffline); setOpen(false); }}>
            {simOffline ? <Wifi className="i" aria-hidden="true" /> : <WifiOff className="i" aria-hidden="true" />}{simOffline ? 'Reconnect' : 'Simulate connection loss'}
          </button>
          <button role="menuitem" onClick={() => { reset(); setOpen(false); }}><RotateCcw className="i" aria-hidden="true" />Reset demo data</button>
          {user && <><hr /><button role="menuitem" onClick={() => go('/signin')}><LogIn className="i" aria-hidden="true" />Switch account</button>
            <button role="menuitem" onClick={signOut}><LogOut className="i" aria-hidden="true" />Sign out</button></>}
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { user, offline } = useStore();
  const { pathname } = useLocation();
  const area = pathname.startsWith('/manage') ? 'manage' : 'public';
  const pro = area === 'manage';
  const items = navFor(area, user);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="app">
      <a href="#main" className="sr-only">Skip to content</a>
      <header className={`nb ${pro ? 'nb-pro' : ''}`}>
        <div className="nb-in">
          <Link to={pro ? '/manage' : '/'} className="brand" aria-label="Bay Area Together home">
            <span className="brand-mark"><HeartHandshake className="i" aria-hidden="true" /></span>
            {pro ? <span>Provider workspace</span> : <span>bay area together<span style={{ color: '#cc7356' }}>.</span></span>}
          </Link>
          <nav className="nb-links" aria-label="Primary">
            {items.map((it) => <NavLink key={it.to} to={it.to} end={it.end} className={pro ? '' : 'navlink'}>{it.label}</NavLink>)}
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
      <footer className="foot">All times America/Los_Angeles · Bay Area Together</footer>
      <div className="bb">
        <nav aria-label="Main">
          {items.map(({ to, label, Icon, end }) => (
            <NavLink key={to} to={to} end={end}><Icon className="i" aria-hidden="true" />{label}</NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
