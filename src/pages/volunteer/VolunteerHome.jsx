// Volunteer workspace: STY-24 (schedule-change notices), STY-17 entry (View my shift), STY-14 (find shifts).
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, MapPin, Users, Filter, CalendarClock } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { findShifts, shiftView, signUp, dismissNotice, validateShiftFilters, STAFFING_RULES } from '../../lib/rules.js';
import { laParts, addDays, fmtDay, fmtRange, fmtStamp } from '../../lib/time.js';
import { Accordion, Alert, Chip, Empty, Fresh, TextField } from '../../components/ui.jsx';

export function openingsChip(v) {
  if (v.canceled) return { cls: 'c-closed', label: 'Canceled' };
  if (v.left === 0) return { cls: 'c-full', label: 'Full' };
  if (v.left <= 1) return { cls: 'c-limit', label: `${v.left} opening left` };
  return { cls: 'c-open', label: `${v.left} openings` };
}

export function Notices() {
  const { state, user, run } = useStore();
  const mine = state.notices.filter((n) => n.userId === user.id && !n.read);
  if (!mine.length) return null;
  const dismiss = (id) => run(dismissNotice, { noticeId: id, userId: user.id });
  return (
    <div className="stack" style={{ gap: 10 }} aria-label="Schedule updates">
      {mine.map((n) => {
        const sh = n.shiftId ? state.shifts.find((s) => s.id === n.shiftId) : n.occurrenceId ? state.shifts.find((s) => s.occurrenceId === n.occurrenceId) : null;
        return (
          <Alert key={n.id} tone="soft" icon={CalendarClock} title={n.title}>
            {n.text} {n.by} updated it {fmtStamp(n.createdAt)}.
            <div className="row notice-actions" style={{ gap: 8 }}>
              {sh && <Link className="btn btn-sm btn-primary" to={`/volunteer/my/${sh.id}`}>View my shift</Link>}
              <button type="button" className="btn btn-sm btn-outline" onClick={() => dismiss(n.id)}>Got it</button>
            </div>
          </Alert>
        );
      })}
    </div>
  );
}

export function ShiftCard({ v, now, mine }) {
  const c = openingsChip(v);
  return (
    <article className="card svc">
      <div className="top">
        <div className="row" style={{ gap: 8 }}>{mine ? <Chip cls="c-open">Confirmed · you're signed up</Chip> : <Chip cls={c.cls}>{c.label}</Chip>}{v.checkin && <span className="tag">Event check-in</span>}</div>
      </div>
      <h3>{v.title}</h3>
      <p className="meta" style={{ color: '#233e33' }}><CalendarDays className="i" aria-hidden="true" />{fmtDay(v.date, now)} · {fmtRange(v.start, v.end)}</p>
      <p className="meta muted"><MapPin className="i" aria-hidden="true" />{v.siteName} · {v.address}</p>
      <p className="meta muted"><Users className="i" aria-hidden="true" />{v.assignedCount} of {v.slots} volunteers staffed · {v.left} remaining</p>
      <div style={{ marginTop: 8 }}><Fresh ms={v.updatedAt} now={now} prefix="Shift updated" /></div>
      <div className="actions one">
        {mine ? <Link className="btn btn-primary" to={`/volunteer/my/${v.id}`}>View my shift</Link> : <Link className="btn btn-outline" to={`/volunteer/shift/${v.id}`}>View details</Link>}
      </div>
    </article>
  );
}

export default function VolunteerHome() {
  const { state, user, now, run } = useStore();
  const loc = useLocation();
  const navTo = useNavigate();
  const [flash, setFlash] = useState(loc.state?.withdrew || null);
  const today = laParts(now).date;
  // Undo a withdrawal (heuristic evaluation: Jun)
  const undoWithdraw = async () => {
    const res = await run(signUp, { shiftId: flash.shiftId, userId: user.id, note: flash.note });
    setFlash(res.ok ? { done: true, title: flash.title } : { ...flash, error: res.error });
    navTo('.', { replace: true, state: null });
  };
  const blank = { location: '', from: today, to: addDays(today, 13) };
  const [form, setForm] = useState(blank);
  const [applied, setApplied] = useState(blank);
  const [errors, setErrors] = useState({});

  const myShifts = state.assignments.filter((a) => a.userId === user.id)
    .map((a) => shiftView(state, state.shifts.find((s) => s.id === a.shiftId), now))
    .filter((v) => !v.past)
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1));
  const results = findShifts(state, applied, now);

  const apply = (e) => {
    e.preventDefault();
    const er = validateShiftFilters(form);
    setErrors(er);
    if (!Object.keys(er).length) setApplied(form);
  };

  return (
    <div className="stack-lg">
      <div>
        <h1 className="t-h1">Hello, {user.first}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>Your time makes a difference.</p>
      </div>
      {flash && !flash.done && (
        <Alert tone="info" title={`You withdrew from ${flash.title}.`}
          action={<button type="button" className="btn btn-sm btn-outline" style={{ alignSelf: 'center' }} onClick={undoWithdraw}>Undo</button>}>
          {flash.error ? flash.error : `${flash.when}. Your opening was released for another volunteer.`}
        </Alert>
      )}
      {flash?.done && <Alert tone="success" title={`You're signed up again for ${flash.title}.`} />}
      <Notices />

      <section className="stack" aria-labelledby="next-h">
        <h2 className="t-h3" id="next-h">{myShifts.length > 1 ? 'Your upcoming shifts' : 'Your next shift'}</h2>
        {myShifts.length
          ? <div className="cards three">{myShifts.map((v) => <ShiftCard key={v.id} v={v} now={now} mine />)}</div>
          : <Empty icon={CalendarClock} title="No upcoming shifts">Find a shift below that fits your schedule.</Empty>}
      </section>

      <section className="stack" aria-labelledby="find-h">
        <h2 className="t-h3" id="find-h">Find a shift</h2>
        <Accordion title="How shift sign-up works">{STAFFING_RULES.map((r) => <p key={r}>• {r}</p>)}</Accordion>
        <form className="card panel stack" onSubmit={apply} noValidate aria-label="Shift filters">
          <TextField label="Location" optional value={form.location} onChange={(v) => setForm({ ...form, location: v })} hint="City, ZIP, site or provider. Leave blank for all locations." placeholder="e.g. Oakland" />
          <div className="fgrid wrap-sm">
            <TextField label="From" type="date" required value={form.from} min={today} onChange={(v) => setForm({ ...form, from: v })} error={errors.from} />
            <TextField label="To" type="date" required value={form.to} min={form.from || today} onChange={(v) => setForm({ ...form, to: v })} error={errors.to} />
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button className="btn btn-primary" type="submit"><Filter className="i" aria-hidden="true" />Apply shift filters</button>
            <button className="btn btn-ghost" type="button" onClick={() => { setForm(blank); setApplied(blank); setErrors({}); }}>Clear filters</button>
          </div>
        </form>
        <p className="muted small" style={{ margin: 0 }} aria-live="polite">
          <b style={{ color: '#233e33' }}>{results.length} shift{results.length === 1 ? '' : 's'}</b> {applied.location ? `near “${applied.location}” ` : ''}from {fmtDay(applied.from, now)} to {fmtDay(applied.to, now)}
        </p>
        {results.length
          ? <div className="cards three">{results.map((v) => <ShiftCard key={v.id} v={v} now={now} mine={v.assignedIds.includes(user.id)} />)}</div>
          : <Empty title="No shifts match" actions={<button className="btn btn-soft btn-sm" onClick={() => { setForm(blank); setApplied(blank); }}>Clear filters</button>}>Try a wider date range or a different location.</Empty>}
      </section>
    </div>
  );
}
