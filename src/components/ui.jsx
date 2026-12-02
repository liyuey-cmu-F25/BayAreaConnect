// Shared UI built 1:1 from the Style Guide components (chips, tags, freshness, alerts, progress, cards, navs).
import { useId, useState } from 'react';
import { Check, CircleAlert, CircleX, Lock, TriangleAlert, Info, ChevronDown, ChevronUp, CircleCheck, Search } from 'lucide-react';
import { freshness, laParts, fmtTime, fmtDate } from '../lib/time.js';
import { SHELTER_STATUS } from '../lib/rules.js';

const STATUS_ICON = { 'c-open': Check, 'c-limit': CircleAlert, 'c-full': CircleX, 'c-closed': Lock, 'c-info': Info };

/** Status chip: color + icon + word (Style Guide principle "Status in three ways"). */
export function Chip({ cls, icon, children, style }) {
  const Icon = icon || STATUS_ICON[cls] || Check;
  return <span className={`chip ${cls}`} style={style}><Icon className="i" aria-hidden="true" />{children}</span>;
}

export function ShelterChip({ s }) {
  const st = SHELTER_STATUS[s.status];
  let label = st.label;
  if ((s.status === 'open' || s.status === 'limited') && s.availableBeds != null) label = `${st.label} · ${s.availableBeds} bed${s.availableBeds === 1 ? '' : 's'}`;
  if (s.status === 'full') label = 'Full tonight';
  if (s.status === 'closed') label = 'Closed today';
  return <Chip cls={st.cls}>{label}</Chip>;
}

export function UnconfirmedChip() {
  return <Chip cls="c-limit" icon={TriangleAlert}>Confirmation needed</Chip>;
}

export const Tag = ({ children }) => <span className="tag">{children}</span>;

/** Freshness label: dot green < 6 h, amber 6–24 h, amber + "stale" > 24 h. */
export function Fresh({ ms, now, prefix = 'Updated', by, full = false }) {
  const f = freshness(ms, now);
  const color = f.level === 'fresh' ? '#2f6b45' : '#d18f1f';
  // One line carries both the clock time and how long ago (heuristic evaluation: freshness shown only once).
  const { date, time } = laParts(ms);
  const when = date === laParts(now).date ? `today ${fmtTime(time)}` : `${fmtDate(date, { weekday: false, year: false })} · ${fmtTime(time)}`;
  const text = full ? `${prefix} ${f.stamp}` : `${prefix} ${when} (${f.ago})`;
  if (f.level === 'stale') {
    return <span className="fresh" style={{ color: '#7a4f00', fontWeight: 600 }}><TriangleAlert className="i" aria-hidden="true" />{text} · stale{by ? ` · ${by}` : ''}</span>;
  }
  return <span className="fresh"><span className="dot" style={{ background: color }} aria-hidden="true" />{text}{by ? ` · ${by}` : ''}</span>;
}

const ALERT = {
  success: { bg: '#e3eedc', fg: '#1f4d31', ic: '#2f6b45', Icon: CircleCheck, role: 'status' },
  info: { bg: '#e2ecf2', fg: '#22465e', ic: '#2b5876', Icon: Info, role: 'status' },
  warn: { bg: '#fbefd5', fg: '#5c3c00', ic: '#7a4f00', Icon: TriangleAlert, role: 'status' },
  error: { bg: '#f8e1da', fg: '#7d2b1b', ic: '#a13924', Icon: CircleX, role: 'alert' },
  soft: { bg: '#e9eddf', fg: '#233e33', ic: '#244e3e', Icon: Info, role: 'status' },
};
/** Alerts always state the next step (Style Guide §10). */
export function Alert({ tone = 'info', title, children, action, icon, id, tabIndex }) {
  const a = ALERT[tone];
  const Icon = icon || a.Icon;
  return (
    <div className="alert" role={a.role} id={id} tabIndex={tabIndex} style={{ background: a.bg, color: a.fg }}>
      <Icon className="i i-lg" aria-hidden="true" style={{ color: a.ic }} />
      <div style={{ flex: 1, minWidth: 0 }}>{title && <strong>{title}</strong>}{children}</div>
      {action}
    </div>
  );
}

/** Capacity bar: turns amber at 80% full; numbers always shown as text (Style Guide §11). */
export function Bar({ used, total, label, leftText }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const amber = pct >= 80;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 15, marginBottom: 8 }}>
        <strong>{label}</strong>
        <span style={amber ? { color: '#7a4f00', fontWeight: 600 } : undefined} className={amber ? '' : 'muted'}>{leftText}</span>
      </div>
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${label}: ${leftText}`}>
        <span style={{ width: `${pct}%`, background: amber ? '#d18f1f' : '#2f6b45' }} />
      </div>
    </div>
  );
}

/** Form field with inline error feedback (interaction framework: Input Feedback). */
export function Field({ label, required, optional, hint, error, children, id: given }) {
  const auto = useId();
  const id = given || auto;
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = (error ? errId : hintId) || undefined;
  return (
    <div className="field">
      {label && <label htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}{optional && <span className="opt"> (optional)</span>}</label>}
      {children({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': describedBy, 'aria-required': required ? 'true' : undefined })}
      {error && <p className="err" id={errId}><CircleX className="i" aria-hidden="true" style={{ marginTop: 2 }} />{error}</p>}
      {hint && !error && <p className="hint" id={hintId}>{hint}</p>}
    </div>
  );
}

export function TextField({ label, required, optional, hint, error, value, onChange, type = 'text', ...rest }) {
  return (
    <Field label={label} required={required} optional={optional} hint={hint} error={error}>
      {(a) => <input className="input" type={type} value={value} onChange={(e) => onChange(e.target.value)} {...a} {...rest} />}
    </Field>
  );
}

export function SelectField({ label, required, optional, hint, error, value, onChange, options, placeholder, ...rest }) {
  return (
    <Field label={label} required={required} optional={optional} hint={hint} error={error}>
      {(a) => (
        <select className="select" value={value} onChange={(e) => onChange(e.target.value)} {...a} {...rest}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
        </select>
      )}
    </Field>
  );
}

export function TextArea({ label, required, optional, hint, error, value, onChange, ...rest }) {
  return (
    <Field label={label} required={required} optional={optional} hint={hint} error={error}>
      {(a) => <textarea className="textarea" value={value} onChange={(e) => onChange(e.target.value)} {...a} {...rest} />}
    </Field>
  );
}

/** Pill segmented toggle (Style Guide §08). */
export function Seg({ options, value, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Accordion / expandable details (interaction framework pattern). */
export function Accordion({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="acc">
      <button type="button" className="acc-h" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {title}{open ? <ChevronUp className="i" aria-hidden="true" /> : <ChevronDown className="i" aria-hidden="true" />}
      </button>
      <div id={id} className="acc-b" hidden={!open}>{children}</div>
    </div>
  );
}

export function Empty({ icon: Icon = Search, title, children, actions }) {
  return (
    <div className="card empty">
      <div className="ico"><Icon className="i i-lg" aria-hidden="true" /></div>
      <h3 className="t-h5" style={{ margin: '16px 0 6px', fontSize: 20 }}>{title}</h3>
      <div className="muted small" style={{ maxWidth: 340, margin: '0 auto' }}>{children}</div>
      {actions && <div className="row" style={{ justifyContent: 'center', marginTop: 18, gap: 10 }}>{actions}</div>}
    </div>
  );
}

export function ErrorSummary({ errors, labels, id = 'error-summary', suffix = 'Nothing was published.' }) {
  const keys = Object.keys(errors || {}).filter((k) => errors[k]);
  if (!keys.length) return null;
  return (
    <Alert tone="error" id={id} tabIndex={-1} title={`Please fix ${keys.length} ${keys.length === 1 ? 'entry' : 'entries'}. ${suffix}`}>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
        {keys.map((k) => <li key={k}>{labels?.[k] ? <b>{labels[k]}: </b> : null}{errors[k]}</li>)}
      </ul>
    </Alert>
  );
}

export const focusSoon = (id) => setTimeout(() => { const el = document.getElementById(id); if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 30);
