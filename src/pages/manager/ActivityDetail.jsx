// STY-22 result (published occurrences), STY-23 (change one occurrence), STY-24 (volunteers get notices).
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Save, Lock, Trash2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { canManage, deleteActivity, futureSiblings, occView, providerName, shiftView, siteById, updateOccurrence } from '../../lib/rules.js';
import { fmtDate, fmtRange, fmtStamp, TIME_OPTIONS } from '../../lib/time.js';
import { Accordion, Alert, Chip, Empty, ErrorSummary, Seg, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { TypeTag } from '../../components/icons.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { scheduleSummary } from './Activities.jsx';

const LABELS = { date: 'Date', start: 'Start time', end: 'End time', siteId: 'Location', capacity: 'Participant capacity', volunteerSlots: 'Volunteer slots', status: 'Status', comment: 'Comment' };

function occChip(o, sv) {
  if (o.canceled) return <Chip cls="c-closed">Canceled{o.cancelReason ? ` · ${o.cancelReason}` : ''}</Chip>;
  if (o.past) return <Chip cls="c-closed">Completed · {o.checkedIn} of {o.registered} registered attended</Chip>;
  return <Chip cls={o.avail.cls}>Published · {o.registered}/{o.capacity} registered</Chip>;
}

export default function ActivityDetail() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, user, now, run } = useStore();
  const act = state.activities.find((a) => a.id === id);
  const selId = params.get('occ');
  const [scope, setScope] = useState('this');
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState(null);
  const [askDelete, setAskDelete] = useState(false);
  const [delErr, setDelErr] = useState('');
  const nav = useNavigate();
  const sel = selId ? state.occurrences.find((o) => o.id === selId) : null;

  useEffect(() => {
    if (!sel) { setForm(null); return; }
    setForm({ date: sel.date, start: sel.start, end: sel.end, siteId: sel.siteId, capacity: String(sel.capacity), volunteerSlots: String(sel.volunteerSlots), status: sel.status, comment: sel.comment || '' });
    setErrors({}); setScope('this');
  }, [selId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!act) return <Empty title="We couldn't find this activity" actions={<Link className="btn btn-primary btn-sm" to="/manage/activities">Activities</Link>}>It may have been removed.</Empty>;
  if (!canManage(user, act.providerId)) return <Empty icon={Lock} title="You can't edit this activity" actions={<Link className="btn btn-primary btn-sm" to="/manage">Overview</Link>}>Only approved managers for {providerName(state, act.providerId)} can change it.</Empty>;

  const occs = state.occurrences.filter((o) => o.activityId === id).sort((a, b) => (`${a.date}${a.start}` < `${b.date}${b.start}` ? -1 : 1)).map((o) => occView(state, o, now));
  const site = siteById(state, act.siteId);
  const sites = state.sites.filter((s) => s.providerId === act.providerId);
  const published = params.get('published');
  const selView = sel && occView(state, sel, now);
  const editable = selView && !selView.started;
  const siblings = sel ? futureSiblings(state, sel, now).length : 0;

  const closeEditor = () => { const p = new URLSearchParams(params); p.delete('occ'); setParams(p, { replace: true }); };
  const select = (oid) => { const p = new URLSearchParams(params); p.set('occ', oid); p.delete('published'); p.delete('canceled'); setParams(p, { replace: true }); setFlash(null); setTimeout(() => focusSoon('edit-h'), 50); };
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };

  const save = async (e) => {
    e.preventDefault();
    const res = await run(updateOccurrence, { occurrenceId: sel.id, scope, changes: form, userId: user.id });
    if (res.ok) {
      setErrors({});
      setFlash({ tone: 'success', title: `Saved. ${res.changed} date${res.changed === 1 ? '' : 's'} updated${scope === 'this' ? '; all other dates are unchanged' : ''}.`, text: res.notified ? `${res.notified} assigned volunteer${res.notified === 1 ? ' was' : 's were'} sent a schedule-change notice.` : 'No assigned volunteers needed a notice.' });
      focusSoon('edit-flash');
    } else if (res.errors) { setErrors(res.errors); focusSoon('error-summary'); } else setFlash({ tone: 'error', title: res.error, text: '' });
  };

  const upcoming = occs.filter((o) => !o.started);
  const past = occs.filter((o) => o.started).reverse();
  const editor = sel && form && editable ? (
      <form className="card panel stack" onSubmit={save} noValidate>
        <h2 className="t-h4" id="edit-h" tabIndex={-1}>Edit {fmtDate(sel.date, { year: false })} occurrence</h2>
        {flash && <div id="edit-flash" tabIndex={-1}><Alert tone={flash.tone} title={flash.title}>{flash.text}</Alert></div>}
        <ErrorSummary errors={errors} labels={LABELS} suffix="Nothing was changed." />
        <Seg label="Apply changes to" value={scope} onChange={(v) => { setScope(v); setErrors({}); }} options={[{ value: 'this', label: 'This occurrence' }, { value: 'future', label: 'This and future' }]} />
        <p className="hint">{scope === 'this' ? `Only ${fmtDate(sel.date, { year: false })} changes. Other dates stay the same.` : `Applies to ${siblings} date${siblings === 1 ? '' : 's'} from ${fmtDate(sel.date, { year: false })} on. Each keeps its own date.`} Assigned volunteers receive the schedule update.</p>
        {scope === 'this' && <TextField label="Date" required type="date" value={form.date} onChange={set('date')} error={errors.date} />}
        <div className="fgrid">
          <SelectField label="Start time" required value={form.start} onChange={set('start')} options={TIME_OPTIONS} error={errors.start} />
          <SelectField label="End time" required value={form.end} onChange={set('end')} options={TIME_OPTIONS} error={errors.end} />
        </div>
        <SelectField label="Location" required value={form.siteId} onChange={set('siteId')} options={sites.map((s) => ({ value: s.id, label: `${s.name} · ${s.street}` }))} error={errors.siteId} />
        <div className="fgrid">
          <TextField label="Participant capacity" required type="number" min={1} value={form.capacity} onChange={set('capacity')} error={errors.capacity} />
          <TextField label="Volunteer slots" required type="number" min={0} value={form.volunteerSlots} onChange={set('volunteerSlots')} error={errors.volunteerSlots} />
        </div>
        <SelectField label="Status" required value={form.status} onChange={set('status')} options={[{ value: 'published', label: 'Published · open for registration' }, { value: 'canceled', label: 'Canceled · registration closed' }]} error={errors.status} />
        <TextArea label="Comment" optional={form.status !== 'canceled'} required={form.status === 'canceled'} value={form.comment} onChange={set('comment')} error={errors.comment} hint={form.status === 'canceled' ? 'Required when canceling — shown to the public.' : 'For example: side entrance during kitchen repairs.'} />
        <button type="submit" className="btn btn-primary btn-lg"><Save className="i" aria-hidden="true" />Save occurrence changes</button>
        <button type="button" className="btn btn-ghost" onClick={closeEditor}>Close without saving</button>
      </form>
  ) : null;
  const renderOcc = (o) => {
    const sh = state.shifts.find((x) => x.occurrenceId === o.id); const sv = sh && shiftView(state, sh, now);
    return (
      <div key={o.id}>
        <div className={`occ ${o.id === selId ? 'sel' : ''}`}>
          <div className="top">
            <strong>{fmtDate(o.date, { year: false })} · {fmtRange(o.start, o.end)}</strong>
            {!o.started ? <button type="button" className="btn btn-outline btn-sm" aria-pressed={o.id === selId} aria-label={`Edit ${act.title} on ${fmtDate(o.date)}`} onClick={() => (o.id === selId ? closeEditor() : select(o.id))}>{o.id === selId ? 'Close' : 'Edit'}</button> : <span className="caption muted">Locked</span>}
          </div>
          <div>{occChip(o, sv)}</div>
          <span className="caption muted">{sv ? `${sv.assignedCount} of ${sv.slots} volunteers staffed · ` : ''}{o.siteName}{o.siteId !== act.siteId ? ' (changed location)' : ''} · Updated {fmtStamp(o.updatedAt)}</span>
        </div>
        {o.id === selId && editor && <div style={{ padding: '0 12px 12px', background: '#f1f3ea' }}>{editor}</div>}
      </div>
    );
  };
  return (
    <div className="stack-lg">
      <div>
        <BackLink fallback="/manage/activities">Activities</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{act.title}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{act.schedule?.mode === 'once' ? 'One-time activity' : 'Recurring schedule'} · Provider workspace</p>
      </div>
      {published != null && (
        <Alert tone="success" title={act.schedule?.mode === 'once' ? 'Activity published' : 'Recurring activity published'}>
          Saved {fmtStamp(act.publishedAt)} · {act.createdBy}. {published} upcoming date{published === '1' ? ' is' : 's are'} open for registration{+params.get('canceled') ? `; ${params.get('canceled')} skipped date${params.get('canceled') === '1' ? ' remains' : 's remain'} canceled` : ''}. Past dates are excluded.
        </Alert>
      )}
      <div className="card panel stack" style={{ gap: 6 }}>
        <div className="row" style={{ gap: 8 }}><TypeTag type={act.type} /><span className="tag">{scheduleSummary(act.schedule)}</span></div>
        <p className="small" style={{ margin: 0 }}>{fmtRange(act.start, act.end)} · {site?.name}, {site?.street}</p>
        <p className="small muted" style={{ margin: 0 }}>{act.capacity} spots · {act.volunteerSlots} volunteer slots per date (each date can be changed)</p>
        {act.access && <p className="small muted" style={{ margin: 0 }}>Access: {act.access}</p>}
      </div>

      {/* Upcoming dates first; past dates folded away; the editor opens right under the chosen date
          (heuristic evaluation: Ivy, Samiyah). */}
      <section className="stack narrow" aria-labelledby="occ-h">
        <h2 className="t-h4" id="occ-h">Upcoming dates ({upcoming.length})</h2>
        <p className="muted small" style={{ margin: 0 }}>Tap <b>Edit</b> to change one date's time, location, capacity or status. Use <b>This occurrence</b> for a one-off exception.</p>
        <div className="lg">
          {upcoming.map((o) => renderOcc(o))}
          {!upcoming.length && <div className="occ">No upcoming dates.</div>}
        </div>
        {past.length > 0 && (
          <Accordion title={`Past and started dates (${past.length})`}>
            <div className="lg">{past.map((o) => renderOcc(o))}</div>
          </Accordion>
        )}
      </section>

      <section className="stack narrow" aria-label="Delete activity">
        {delErr && <Alert tone="warn" title={delErr} />}
        {!askDelete ? <button type="button" className="btn btn-ghost" style={{ color: '#a13924', alignSelf: 'flex-start' }} onClick={() => { setAskDelete(true); setDelErr(''); }}><Trash2 className="i" aria-hidden="true" />Delete this activity</button> : (
          <div className="card panel stack" role="group" aria-label="Confirm delete" style={{ borderColor: '#efc3b5', gap: 10 }}>
            <p style={{ margin: 0 }}><b>Delete {act.title} and all its dates?</b> It disappears from Events for everyone. Volunteers signed up for upcoming dates are notified. If people are registered, cancel those dates instead.</p>
            <div className="btn-pair">
              <button type="button" className="btn btn-danger btn-sm" onClick={async () => { const res = await run(deleteActivity, { activityId: act.id, userId: user.id }); if (res.ok) nav('/manage/activities', { state: { flash: `${act.title} was deleted (${res.removedDates} dates).${res.notified ? ` ${res.notified} volunteer${res.notified === 1 ? ' was' : 's were'} notified.` : ''}` } }); else { setAskDelete(false); setDelErr(res.error); } }}>Yes, delete</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAskDelete(false)}>Keep it</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
