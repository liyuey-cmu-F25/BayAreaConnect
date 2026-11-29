// STY-22 result (published occurrences), STY-23 (change one occurrence), STY-24 (volunteers get notices).
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Save, Lock } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { canManage, futureSiblings, occView, providerName, shiftView, siteById, updateOccurrence } from '../../lib/rules.js';
import { fmtDate, fmtRange, fmtStamp, TIME_OPTIONS } from '../../lib/time.js';
import { Alert, Chip, Empty, ErrorSummary, Seg, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { TypeTag } from '../../components/icons.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { scheduleSummary } from './Activities.jsx';

const LABELS = { date: 'Date', start: 'Start time', end: 'End time', siteId: 'Location', capacity: 'Participant capacity', volunteerSlots: 'Volunteer slots', status: 'Status', comment: 'Comment' };

function occChip(o, sv) {
  if (o.canceled) return <Chip cls="c-closed">Canceled{o.cancelReason ? ` · ${o.cancelReason}` : ''}</Chip>;
  if (o.past) return <Chip cls="c-closed">Completed · {o.checkedIn} attended</Chip>;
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

  const select = (oid) => { const p = new URLSearchParams(params); p.set('occ', oid); p.delete('published'); p.delete('canceled'); setParams(p, { replace: true }); setFlash(null); setTimeout(() => focusSoon('edit-h'), 50); };
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };

  const save = (e) => {
    e.preventDefault();
    const res = run(updateOccurrence, { occurrenceId: sel.id, scope, changes: form, userId: user.id });
    if (res.ok) {
      setErrors({});
      setFlash({ tone: 'success', title: `Saved. ${res.changed} date${res.changed === 1 ? '' : 's'} updated${scope === 'this' ? '; all other dates are unchanged' : ''}.`, text: res.notified ? `${res.notified} assigned volunteer${res.notified === 1 ? ' was' : 's were'} sent a schedule-change notice.` : 'No assigned volunteers needed a notice.' });
      focusSoon('edit-flash');
    } else if (res.errors) { setErrors(res.errors); focusSoon('error-summary'); } else setFlash({ tone: 'error', title: res.error, text: '' });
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
        <p className="small muted" style={{ margin: 0 }}>{act.capacity} places · {act.volunteerSlots} volunteer slots per date (each date can be changed)</p>
        {act.access && <p className="small muted" style={{ margin: 0 }}>Access: {act.access}</p>}
      </div>

      <div className="split">
        <section className="stack" aria-labelledby="occ-h">
          <h2 className="t-h4" id="occ-h">Dates</h2>
          <p className="muted small" style={{ margin: 0 }}>Select an upcoming date to change it. Started and completed dates can't be changed.</p>
          <div className="lg">
            {occs.map((o) => {
              const sh = state.shifts.find((s) => s.occurrenceId === o.id); const sv = sh && shiftView(state, sh, now);
              return (
                <div key={o.id} className={`occ ${o.id === selId ? 'sel' : ''}`}>
                  <div className="top">
                    <strong>{fmtDate(o.date, { year: false })} · {fmtRange(o.start, o.end)}</strong>
                    {!o.started ? <button type="button" className="btn btn-outline btn-sm" aria-pressed={o.id === selId} onClick={() => select(o.id)}>{o.id === selId ? 'Editing' : 'Edit'}</button> : <span className="caption muted">Locked</span>}
                  </div>
                  <div>{occChip(o, sv)}</div>
                  <span className="caption muted">{sv ? `${sv.assignedCount} of ${sv.slots} volunteers staffed · ` : ''}{o.siteName}{o.siteId !== act.siteId ? ' (changed location)' : ''} · Updated {fmtStamp(o.updatedAt)}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="stack" aria-labelledby="edit-h">
          {sel && form && editable ? (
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
              <button type="button" className="btn btn-ghost" onClick={() => { const p = new URLSearchParams(params); p.delete('occ'); setParams(p, { replace: true }); }}>Close without saving</button>
            </form>
          ) : sel && !editable ? (
            <Alert tone="info" title="This date can't be changed.">It has already started or ended.</Alert>
          ) : (
            <div className="card panel" style={{ background: '#e9eddf', borderColor: '#e9eddf' }}><p className="small" style={{ margin: 0 }}>Choose <b>Edit</b> next to an upcoming date to change its time, location, capacity or status. Use <b>This occurrence</b> for a one-off exception.</p></div>
          )}
        </section>
      </div>
    </div>
  );
}
