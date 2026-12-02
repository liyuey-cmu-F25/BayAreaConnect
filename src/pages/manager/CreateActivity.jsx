// STY-21 (enter recurring activity details → Continue to schedule, retained without publishing)
// STY-22 (review schedule → Publish recurring activity; invalid data cannot be published).
// Think-aloud fixes: dates only on step 2 (P2), working Repeats dropdown + One-time option (P4),
// stays inside the manager workspace (P5).
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Send, Pencil } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { generateOccurrences, providerName, publishActivity, saveDraft, siteById, validateActivity, validateSchedule, SERVICE_TYPES, DOW_ORDER } from '../../lib/rules.js';
import { DOW, addDays, fmtDate, fmtRange, laParts, TIME_OPTIONS } from '../../lib/time.js';
import { Alert, Chip, ErrorSummary, Seg, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';
import { EventGallery } from '../../components/EventImages.jsx';
import { parseImageUrls } from '../../lib/eventImages.js';

const DLABELS = { title: 'Activity title', type: 'Activity type', siteId: 'Location', start: 'Start time', end: 'End time', capacity: 'Participant capacity', volunteerSlots: 'Volunteer slots', access: 'Access requirements', comment: 'Comment', imageUrls: 'Event image links' };
const SLABELS = { date: 'Date', repeats: 'Repeats', days: 'Days of the week', startDate: 'Start date', endDate: 'End date', schedule: 'Schedule' };
const EMPTY = { title: '', type: '', siteId: '', start: '', end: '', capacity: '', volunteerSlots: '', access: '', comment: '', imageUrls: '' };

export default function CreateActivity() {
  const { state, user, now, run, update } = useStore();
  const nav = useNavigate();
  const today = laParts(now).date;
  const draft = state.drafts?.[user.id];
  const [step, setStep] = useState(draft?.retained ? 2 : 1);
  const [d, setD] = useState({ ...EMPTY, ...(draft?.details || {}) });
  const [sch, setSch] = useState({ mode: 'recurring', repeats: 'weekly', days: [], startDate: today, endDate: addDays(today, 27), date: today, skipped: [] });
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState(null);
  const sites = state.sites.filter((s) => s.providerId === user.providerId);
  const site = siteById(state, d.siteId);

  const setF = (k) => (v) => { const n = { ...d, [k]: v }; setD(n); update((s) => saveDraft(s, { userId: user.id, details: n })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); };
  const setS = (patch) => { setSch((s) => ({ ...s, ...patch })); setErrors((e) => { const n = { ...e }; Object.keys(patch).forEach((k) => delete n[k]); delete n.schedule; return n; }); };

  const toSchedule = (e) => {
    e.preventDefault();
    const er = validateActivity(d);
    setErrors(er);
    if (Object.keys(er).length) { setFlash(null); focusSoon('error-summary'); return; }
    update((s) => ({ ...s, drafts: { ...s.drafts, [user.id]: { details: d, retained: true } } }));
    setStep(2); setFlash({ tone: 'success', title: 'Activity details saved', text: 'Not published yet. Set the schedule, review the dates, then publish.' });
    window.scrollTo(0, 0);
  };

  const occs = useMemo(() => generateOccurrences(d, sch, now), [d, sch, now]);
  const future = occs.filter((o) => !o.past && !sch.skipped.includes(o.date));

  const publish = async (e) => {
    e.preventDefault();
    const res = await run(publishActivity, { details: d, schedule: sch, userId: user.id });
    if (res.ok) { nav(`/manage/activity/${res.activity.id}?published=${res.published}&canceled=${res.canceled}`); return; }
    if (res.step === 'details') { setStep(1); setErrors(res.errors); setFlash({ tone: 'error', title: res.error, text: '' }); focusSoon('error-summary'); return; }
    setErrors(res.errors || {}); setFlash({ tone: 'error', title: res.error, text: '' }); focusSoon('error-summary');
  };

  const toggleDay = (i) => setS({ days: sch.days.includes(i) ? sch.days.filter((x) => x !== i) : [...sch.days, i] });
  const toggleSkip = (date) => setS({ skipped: sch.skipped.includes(date) ? sch.skipped.filter((x) => x !== date) : [...sch.skipped, date] });

  return (
    <div className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }}>
      <div>
        <BackLink fallback="/manage/activities">Activities</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>Create an activity</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{providerName(state, user.providerId)} · Provider workspace</p>
        <p className="eyebrow" style={{ marginTop: 14 }}>Step {step} of 2 · {step === 1 ? 'Activity details' : 'Schedule & publish'}</p>
      </div>
      {flash && <Alert tone={flash.tone} title={flash.title}>{flash.text}</Alert>}

      {step === 1 && (
        <form className="stack-lg" onSubmit={toSchedule} noValidate>
          <ErrorSummary errors={errors} labels={DLABELS} suffix="Then continue to the schedule." />
          <p className="hint" style={{ margin: 0 }}>Fields marked <span className="req">*</span> are required. Dates are set on the next step.</p>
          <div className="card panel stack">
            <TextField label="Activity title" required value={d.title} onChange={setF('title')} error={errors.title} placeholder="Community breakfast" maxLength={70} />
            <SelectField label="Activity type" required value={d.type} onChange={setF('type')} error={errors.type} placeholder="Choose a type" options={SERVICE_TYPES.map((t) => ({ value: t.id, label: `${t.id} — ${t.blurb}` }))} />
            <SelectField label="Location" required value={d.siteId} onChange={setF('siteId')} error={errors.siteId} placeholder="Choose a location" options={sites.map((s) => ({ value: s.id, label: `${s.name} · ${s.street}` }))} hint="Your provider's locations. Add a new address by adding a shelter." />
            <div className="fgrid">
              <SelectField label="Start time" required value={d.start} onChange={setF('start')} error={errors.start} placeholder="Choose" options={TIME_OPTIONS} />
              <SelectField label="End time" required value={d.end} onChange={setF('end')} error={errors.end} placeholder="Choose" options={TIME_OPTIONS} />
            </div>
            <p className="hint">Timezone: America/Los_Angeles</p>
            <div className="fgrid">
              <TextField label="Participant capacity" required type="number" min={1} inputMode="numeric" value={d.capacity} onChange={setF('capacity')} error={errors.capacity} hint="Spots per date" />
              <TextField label="Volunteer slots" required type="number" min={0} inputMode="numeric" value={d.volunteerSlots} onChange={setF('volunteerSlots')} error={errors.volunteerSlots} hint="Per date · 0 if none" />
            </div>
            <TextArea label="Access requirements" optional value={d.access} onChange={setF('access')} error={errors.access} placeholder="Everyone welcome. Step-free entry." />
            <TextArea label="Comment" optional value={d.comment} onChange={setF('comment')} error={errors.comment} hint="Shown to the public as the event description." placeholder="Hot breakfast, coffee and fruit." />
            <TextArea id="event-image-urls" label="Event image links" optional value={d.imageUrls} onChange={setF('imageUrls')} error={errors.imageUrls} hint="Up to 5 HTTPS image links, one per line. Add photos or flyers; the first image is the thumbnail. Leave blank to use a service illustration." placeholder="https://example.org/event-flyer.jpg" maxLength={10000} />
          </div>
          <button type="submit" className="btn btn-primary btn-lg">Continue to schedule<ArrowRight className="i" aria-hidden="true" /></button>
          <p className="hint" style={{ margin: 0, textAlign: 'center' }}>Nothing is published until you review the schedule.</p>
        </form>
      )}

      {step === 2 && (
        <form className="stack-lg" onSubmit={publish} noValidate>
          <EventGallery event={{ id: 'preview', title: d.title, type: d.type, images: parseImageUrls(d.imageUrls) }} />
          <div className="card panel stack" style={{ gap: 6 }}>
            <div className="top"><h2 className="t-h4">{d.title}</h2><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setStep(1); setFlash(null); }}><Pencil className="i" aria-hidden="true" />Edit details</button></div>
            <p className="small" style={{ margin: 0 }}>{d.type} · {fmtRange(d.start, d.end)} · {site?.name}, {site?.street}</p>
            <p className="small muted" style={{ margin: 0 }}>{d.capacity} participant spots · {d.volunteerSlots} volunteer slots per date</p>
            {d.access && <p className="small muted" style={{ margin: 0 }}>Access: {d.access}</p>}
          </div>
          <ErrorSummary errors={errors} labels={SLABELS} />
          <Seg label="How often" value={sch.mode} onChange={(v) => setS({ mode: v })} options={[{ value: 'once', label: 'One-time' }, { value: 'recurring', label: 'Recurring' }]} />
          <div className="card panel stack">
            {sch.mode === 'once' ? (
              <TextField label="Date" required type="date" min={today} value={sch.date} onChange={(v) => setS({ date: v })} error={errors.date} />
            ) : (
              <>
                <SelectField label="Repeats" required value={sch.repeats} onChange={(v) => setS({ repeats: v })} error={errors.repeats} options={[{ value: 'weekly', label: 'Weekly' }, { value: 'daily', label: 'Every day' }]} />
                {sch.repeats === 'weekly' && (
                  <div className="field">
                    <span className="lbl" id="days-lbl">Days of the week<span className="req" aria-hidden="true"> *</span></span>
                    <div className="days" role="group" aria-labelledby="days-lbl" aria-describedby={errors.days ? 'days-err' : 'days-hint'}>
                      {DOW_ORDER.map((i) => <button key={i} type="button" aria-pressed={sch.days.includes(i)} onClick={() => toggleDay(i)}>{DOW[i]}{sch.days.includes(i) ? ' ✓' : ''}</button>)}
                    </div>
                    {errors.days && <p className="err" id="days-err">{errors.days}</p>}
                    <p className="hint" id="days-hint">{sch.days.length ? `Selected: ${DOW_ORDER.filter((i) => sch.days.includes(i)).map((i) => DOW[i]).join(', ')}` : 'Weekly · selected days are highlighted'}</p>
                  </div>
                )}
                <div className="fgrid wrap-sm">
                  <TextField label="Start date" required type="date" value={sch.startDate} onChange={(v) => setS({ startDate: v })} error={errors.startDate} />
                  <TextField label="End date" required type="date" min={sch.startDate} value={sch.endDate} onChange={(v) => setS({ endDate: v })} error={errors.endDate} />
                </div>
              </>
            )}
            <div className="field"><span className="lbl">Timezone</span><input className="input" value="America/Los_Angeles" readOnly aria-readonly="true" /><p className="hint">Local clock times are kept for every date in the schedule.</p></div>
          </div>

          <section className="stack" aria-labelledby="prev-h">
            <h2 className="t-h4" id="prev-h">Occurrence preview</h2>
            <p className="muted small" style={{ margin: 0 }}><b style={{ color: '#233e33' }}>{future.length}</b> date{future.length === 1 ? '' : 's'} will be published{sch.skipped.length ? ` · ${sch.skipped.length} skipped (shown as canceled)` : ''}{occs.some((o) => o.past) ? ' · past dates are never opened' : ''}.</p>
            {errors.schedule && <p className="err">{errors.schedule}</p>}
            {occs.length ? (
              <div className="lg" style={{ maxHeight: 420, overflowY: 'auto' }}>
                {occs.slice(0, 90).map((o) => {
                  const skipped = sch.skipped.includes(o.date);
                  return (
                    <div key={o.date} className="occ" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{fmtDate(o.date, { year: false })} · {fmtRange(o.start, o.end)}</div>
                        {o.past ? <Chip cls="c-closed">Past · won't open</Chip> : skipped ? <Chip cls="c-closed">Skipped · canceled</Chip> : <Chip cls="c-open">Will publish · {d.capacity} spots</Chip>}
                      </div>
                      {!o.past && <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleSkip(o.date)}>{skipped ? 'Include date' : 'Skip date'}</button>}
                    </div>
                  );
                })}
              </div>
            ) : <p className="muted small" style={{ margin: 0 }}>Choose {sch.mode === 'once' ? 'a date' : 'days and a date range'} to preview dates.</p>}
          </section>

          <button type="submit" className="btn btn-primary btn-lg"><Send className="i" aria-hidden="true" />{sch.mode === 'once' ? 'Publish activity' : 'Publish recurring activity'}</button>
          <Link to="/manage/activities" className="btn btn-ghost">Save draft and leave</Link>
        </form>
      )}
    </div>
  );
}
