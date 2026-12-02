// Manager: volunteer shifts — list, create, edit and delete standalone shifts.
// (Event check-in shifts are created with each event date and change with it.)
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Plus, Save, Trash2, Lock } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { canManage, createShift, deleteShift, providerName, shiftToForm, shiftView, updateShift } from '../../lib/rules.js';
import { fmtDay, fmtRange, fmtStamp, laParts, TIME_OPTIONS } from '../../lib/time.js';
import { Alert, Chip, Empty, ErrorSummary, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { openingsChip } from '../volunteer/VolunteerHome.jsx';

const LABELS = { title: 'Shift title', siteId: 'Location', place: 'Room or area', date: 'Date', start: 'Start time', end: 'End time', slots: 'Volunteer openings', responsibilities: "What volunteers will do", arrival: 'Before they arrive' };

export default function ManageShifts() {
  const { state, user, now } = useStore();
  const loc = useLocation();
  const flash = loc.state?.flash;
  const all = state.shifts.filter((s) => s.providerId === user.providerId).map((s) => shiftView(state, s, now)).filter((v) => !v.past)
    .sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1));
  const own = all.filter((v) => !v.occurrenceId);
  const eventShifts = all.filter((v) => v.occurrenceId).slice(0, 8);
  const row = (v) => {
    const c = openingsChip(v);
    return (
      <li key={v.id} style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <span style={{ flex: '1 1 220px' }}><strong>{v.title}</strong><br />
          <span className="muted caption">{fmtDay(v.date, now)} · {fmtRange(v.start, v.end)} · {v.siteName}{v.place ? ` · ${v.place}` : ''}</span><br />
          <span className="caption">{v.assignedCount} of {v.slots} volunteers staffed</span></span>
        <span className="stack" style={{ gap: 6, alignItems: 'flex-end' }}>
          <Chip cls={c.cls}>{c.label}</Chip>
          {v.occurrenceId
            ? <Link className="btn btn-outline btn-sm" to={`/manage/activity/${v.occurrence.activityId}?occ=${v.occurrenceId}`} aria-label={`Change event date for ${v.title}`}>Change event date</Link>
            : <Link className="btn btn-outline btn-sm" to={`/manage/shift/${v.id}`} aria-label={`Edit ${v.title}`}>Edit</Link>}
        </span>
      </li>
    );
  };
  return (
    <div className="stack-lg">
      <div className="top">
        <div>
          <h1 className="t-h2">Volunteer shifts</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>{providerName(state, user.providerId)} · changes reach volunteers right away</p>
        </div>
        <Link className="btn btn-primary" to="/manage/shift/new"><Plus className="i" aria-hidden="true" />Create a shift</Link>
      </div>
      {flash && <Alert tone="success" title={flash} />}
      <section className="stack">
        <h2 className="t-h4">Your shifts ({own.length})</h2>
        {own.length ? <ul className="lg">{own.map(row)}</ul> : <Empty title="No upcoming shifts" actions={<Link className="btn btn-primary btn-sm" to="/manage/shift/new">Create a shift</Link>}>Create a shift for tasks like donation sorting or the intake desk.</Empty>}
      </section>
      <section className="stack">
        <h2 className="t-h4">Event check-in shifts (next {eventShifts.length})</h2>
        <p className="hint" style={{ margin: 0 }}>These come from your activities. Change their time or volunteer slots on the event date.</p>
        {eventShifts.length > 0 && <ul className="lg">{eventShifts.map(row)}</ul>}
      </section>
    </div>
  );
}

export function EditShift() {
  const { id } = useParams();
  const { state, user, now, run, setGuard } = useStore();
  const nav = useNavigate();
  const shift = id ? state.shifts.find((s) => s.id === id) : null;
  const key = shift ? `${shift.id}:${shift.updatedAt}` : 'new';
  const saved = useMemo(() => shiftToForm(shift), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState(null);
  const [askDelete, setAskDelete] = useState(false);
  useEffect(() => { setForm(saved); }, [saved]);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useEffect(() => { setGuard(dirty ? 'Your shift changes are not saved yet.' : null); return () => setGuard(null); }, [dirty, setGuard]);

  if (id && !shift) return <Empty title="This shift was deleted" actions={<Link className="btn btn-primary btn-sm" to="/manage/shifts">Volunteer shifts</Link>}>It may have been removed by another manager.</Empty>;
  if (shift && (!canManage(user, shift.providerId) || shift.occurrenceId)) {
    return <Empty icon={Lock} title="You can't edit this shift here" actions={<Link className="btn btn-primary btn-sm" to="/manage/shifts">Volunteer shifts</Link>}>{shift.occurrenceId ? 'It belongs to an event date. Change the event date instead.' : `Only managers for ${providerName(state, shift.providerId)} can edit it.`}</Empty>;
  }
  const v = shift && shiftView(state, shift, now);
  const sites = state.sites.filter((s) => s.providerId === user.providerId);
  const set = (k) => (val) => { setForm((f) => ({ ...f, [k]: val })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); setFlash(null); };

  const submit = async (e) => {
    e.preventDefault();
    const res = shift ? await run(updateShift, { shiftId: shift.id, form, userId: user.id }) : await run(createShift, { form, userId: user.id });
    if (res.ok) {
      setErrors({}); setGuard(null);
      if (!shift) { nav('/manage/shifts', { state: { flash: `“${res.shift.title}” was created. Volunteers can sign up now.` } }); return; }
      setFlash({ tone: 'success', title: 'Shift saved.', text: res.notified ? `${res.notified} signed-up volunteer${res.notified === 1 ? ' was' : 's were'} sent a schedule-change notice.` : 'Volunteers see the change right away.' });
      focusSoon('shift-flash');
    } else if (res.errors) { setErrors(res.errors); focusSoon('error-summary'); } else setFlash({ tone: 'error', title: res.error, text: '' });
  };
  const doDelete = async () => {
    const res = await run(deleteShift, { shiftId: shift.id, userId: user.id });
    if (res.ok) { setGuard(null); nav('/manage/shifts', { state: { flash: `“${shift.title}” was deleted.${res.notified ? ` ${res.notified} volunteer${res.notified === 1 ? ' was' : 's were'} notified.` : ''}` } }); } else { setAskDelete(false); setFlash({ tone: 'error', title: res.error, text: '' }); }
  };

  return (
    <form className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }} onSubmit={submit} noValidate>
      <div>
        <BackLink fallback="/manage/shifts">Volunteer shifts</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{shift ? 'Edit shift' : 'Create a shift'}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{providerName(state, user.providerId)} · Provider workspace</p>
      </div>
      {v && <p className="caption muted" style={{ margin: 0 }}>{v.assignedCount} of {v.slots} volunteers signed up · Last updated {fmtStamp(v.updatedAt)}</p>}
      {flash && <div id="shift-flash" tabIndex={-1}><Alert tone={flash.tone} title={flash.title}>{flash.text}</Alert></div>}
      <ErrorSummary errors={errors} labels={LABELS} suffix="Nothing was saved." />
      <div className="card panel stack">
        <TextField label="Shift title" required value={form.title} onChange={set('title')} error={errors.title} placeholder="Donation sorting" maxLength={70} />
        <SelectField label="Location" required value={form.siteId} onChange={set('siteId')} error={errors.siteId} placeholder="Choose a location" options={sites.map((s) => ({ value: s.id, label: `${s.name} · ${s.street}` }))} />
        <TextField label="Room or area" optional value={form.place} onChange={set('place')} error={errors.place} placeholder="Supply room" />
        <TextField label="Date" required type="date" min={laParts(now).date} value={form.date} onChange={set('date')} error={errors.date} />
        <div className="fgrid">
          <SelectField label="Start time" required value={form.start} onChange={set('start')} error={errors.start} placeholder="Choose" options={TIME_OPTIONS} />
          <SelectField label="End time" required value={form.end} onChange={set('end')} error={errors.end} placeholder="Choose" options={TIME_OPTIONS} />
        </div>
        <TextField label="Volunteer openings" required type="number" min={1} inputMode="numeric" value={form.slots} onChange={set('slots')} error={errors.slots} hint={v ? `Can't be lower than the ${v.assignedCount} already signed up.` : 'How many volunteers you need.'} />
        <TextArea label="What volunteers will do" required value={form.responsibilities} onChange={set('responsibilities')} error={errors.responsibilities} />
        <TextArea label="Before they arrive" optional value={form.arrival} onChange={set('arrival')} error={errors.arrival} hint="Arrival time, what to wear, where to go." />
      </div>
      <div className="stack" style={{ gap: 10 }}>
        <button type="submit" className="btn btn-primary btn-lg"><Save className="i" aria-hidden="true" />{shift ? 'Save shift' : 'Create shift'}</button>
        {shift && !askDelete && <button type="button" className="btn btn-ghost" onClick={() => setAskDelete(true)} style={{ color: '#a13924' }}><Trash2 className="i" aria-hidden="true" />Delete shift</button>}
        {shift && askDelete && (
          <div className="card panel stack" role="group" aria-label="Confirm delete" style={{ borderColor: '#efc3b5', gap: 10 }}>
            <p style={{ margin: 0 }}><b>Delete “{shift.title}”?</b> {v.assignedCount ? `${v.assignedCount} signed-up volunteer${v.assignedCount === 1 ? '' : 's'} will be told it's canceled.` : 'No one has signed up yet.'}</p>
            <div className="btn-pair">
              <button type="button" className="btn btn-danger btn-sm" onClick={doDelete}>Yes, delete</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAskDelete(false)}>Keep it</button>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
