// STY-18 (view saved info for editing), STY-19 (update + validate + publish), STY-20 (discard unsaved changes),
// and "Add a shelter" (story comment on STY-18).
// Heuristic evaluation: daily fields first, collapsible secondary sections, same names as the public page,
// overnight confirmation, confirmed discard with visible feedback, and a leave-without-saving prompt.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Lock, Save, Undo2, ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { canManage, deleteShelter, providerName, saveShelter, shelterToForm, INTAKE_DAYS, SHELTER_STATUS, SHELTER_TYPES, SHELTER_TAGS } from '../../lib/rules.js';
import { fmtStamp, fmtTime, TIME_OPTIONS } from '../../lib/time.js';
import { PLACES } from '../../lib/geo.js';
import { Alert, Empty, ErrorSummary, Field, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';

const LABELS = { serviceType: 'Shelter type', name: 'Shelter name', street: 'Street address', city: 'City', zip: 'ZIP code', phone: 'Public phone', intakeDays: 'Intake days', opens: 'Opens', closes: 'Closes', totalBeds: 'Total beds', availableBeds: 'Available beds', status: 'Service status', notes: 'Provider notes', access: 'Access requirements' };
const SECTION = { listing: ['serviceType', 'name', 'street', 'city', 'zip', 'phone', 'access', 'notes'], intake: ['intakeDays', 'opens', 'closes'] };

function Section({ id, title, summary, open, onToggle, children }) {
  return (
    <fieldset className="card" style={{ margin: 0, padding: 0 }}>
      <legend className="sr-only">{title}</legend>
      <button type="button" className="acc-h" style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 56, padding: '12px 20px', background: 'none', border: 0, cursor: 'pointer', textAlign: 'left' }} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span><span style={{ font: '700 16px Manrope, sans-serif', color: '#233e33' }}>{title}</span>{!open && summary && <span className="caption muted" style={{ display: 'block' }}>{summary}</span>}</span>
        {open ? <ChevronUp className="i" aria-hidden="true" /> : <ChevronDown className="i" aria-hidden="true" />}
      </button>
      <div id={id} className="stack" style={{ padding: '0 20px 20px' }} hidden={!open}>{children}</div>
    </fieldset>
  );
}

export default function EditShelter() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, user, run, setGuard } = useStore();
  const nav = useNavigate();
  const shelter = id ? state.shelters.find((s) => s.id === id) : null;
  const savedKey = shelter ? `${shelter.id}:${shelter.updatedAt}` : 'new';
  const saved = useMemo(() => shelterToForm(shelter), [savedKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState(params.get('created') ? { tone: 'success', title: 'Shelter published.', text: 'It now appears in Find shelters.' } : null);
  const [open, setOpen] = useState({ listing: !shelter, intake: !shelter });
  const [askDiscard, setAskDiscard] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  useEffect(() => { setForm(saved); }, [saved]);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useEffect(() => { setGuard(dirty ? 'You have changes that are not published yet.' : null); return () => setGuard(null); }, [dirty, setGuard]);

  if (id && !shelter) return <Empty title="We couldn't find this shelter" actions={<Link className="btn btn-primary btn-sm" to="/manage/shelters">Shelters</Link>}>It may have been removed.</Empty>;
  if (shelter && !canManage(user, shelter.providerId)) {
    return <Empty icon={Lock} title="You can't edit this shelter" actions={<Link className="btn btn-primary btn-sm" to="/manage">Back to overview</Link>}>Only approved managers for {providerName(state, shelter.providerId)} can edit {shelter.name}.</Empty>;
  }
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); setFlash(null); setAskDiscard(false); };
  const err = (k) => errors[k];
  const overnight = form.closes < form.opens;

  const submit = async (e) => {
    e.preventDefault();
    const res = await run(saveShelter, { shelterId: shelter?.id, form, userId: user.id });
    if (res.ok) {
      setErrors({}); setGuard(null);
      if (res.created) { nav(`/manage/shelter/${res.shelter.id}?created=1`, { replace: true }); return; }
      setFlash({ tone: 'success', title: 'Changes published.', text: `Find shelters now shows the update. Saved by ${user.name} · ${fmtStamp(res.shelter.updatedAt)}.` });
      focusSoon('form-flash');
      return;
    }
    if (res.errors) {
      setErrors(res.errors);
      const keys = Object.keys(res.errors);
      setOpen((o) => ({ listing: o.listing || keys.some((k) => SECTION.listing.includes(k)), intake: o.intake || keys.some((k) => SECTION.intake.includes(k)) }));
      setFlash({ tone: 'warn', title: 'Published information was not changed.', text: 'Fix the highlighted entries, then save again.' });
      focusSoon('error-summary');
    } else setFlash({ tone: 'error', title: res.error, text: '' });
  };

  const discard = () => {
    setForm({ ...saved, tags: [...saved.tags] }); setErrors({}); setAskDiscard(false); setGuard(null);
    setFlash({ tone: 'info', title: 'Changes discarded.', text: 'The form shows the published information again. The public listing did not change.' });
    if (params.get('created')) setParams({}, { replace: true });
    focusSoon('form-flash');
  };
  const toggleTag = (t) => set('tags')(form.tags.includes(t) ? form.tags.filter((x) => x !== t) : [...form.tags, t]);

  return (
    <form className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }} onSubmit={submit} noValidate>
      <div>
        <BackLink fallback="/manage">Overview</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{shelter ? 'Edit shelter information' : 'Add a shelter'}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{user.name} · Authorized for {providerName(state, user.providerId)}</p>
      </div>
      <Alert tone="soft" title="Public listing · Staff-only editing">Changes publish to Find shelters. Only approved managers for this provider can edit.</Alert>
      {shelter && (
        <p className="caption muted" style={{ margin: 0 }}>Last saved by <b style={{ color: '#233e33' }}>{shelter.updatedBy}</b><br />{fmtStamp(shelter.updatedAt)} · {shelter.availableBeds ?? 'unknown'} beds available</p>
      )}
      {flash && <div id="form-flash" tabIndex={-1}><Alert tone={flash.tone} title={flash.title}>{flash.text}</Alert></div>}
      <ErrorSummary errors={errors} labels={LABELS} />

      {/* Daily fields first (heuristic evaluation: Samiyah, Jun) */}
      <fieldset className="card panel stack" style={{ margin: 0 }}>
        <legend className="sub" style={{ padding: '0 6px' }}>Availability · update daily</legend>
        <div className="fgrid">
          <TextField label="Available beds" type="number" min={0} inputMode="numeric" value={form.availableBeds} onChange={set('availableBeds')} error={err('availableBeds')} hint="Leave blank if unknown." />
          <TextField label="Total beds" required type="number" min={0} inputMode="numeric" value={form.totalBeds} onChange={set('totalBeds')} error={err('totalBeds')} />
        </div>
        <SelectField label="Service status" required value={form.status} onChange={set('status')} options={Object.entries(SHELTER_STATUS).map(([value, s]) => ({ value, label: s.label }))} error={err('status')} />
      </fieldset>

      <Section id="sec-intake" title="Intake schedule" summary={`${form.intakeDays} · ${fmtTime(form.opens)}–${fmtTime(form.closes)}${overnight ? ' (overnight)' : ''}`} open={open.intake} onToggle={() => setOpen((o) => ({ ...o, intake: !o.intake }))}>
        <SelectField label="Intake days" required value={form.intakeDays} onChange={set('intakeDays')} options={INTAKE_DAYS} error={err('intakeDays')} />
        <div className="fgrid">
          <SelectField label="Opens" required value={form.opens} onChange={set('opens')} options={TIME_OPTIONS} error={err('opens')} />
          <SelectField label="Closes" required value={form.closes} onChange={(v) => { set('closes')(v); if (!(v < form.opens)) set('overnightOk')(false); }} options={TIME_OPTIONS} error={err('closes')} />
        </div>
        {/* Overnight schedules must be confirmed (heuristic evaluation: Ivy) */}
        {overnight && (
          <label className="check" style={{ background: '#fbefd5', color: '#5c3c00', padding: '10px 12px', borderRadius: 12 }}>
            <input type="checkbox" checked={!!form.overnightOk} onChange={(e) => set('overnightOk')(e.target.checked)} />
            <span>Yes, intake runs overnight: opens {fmtTime(form.opens)} and closes {fmtTime(form.closes)} the next morning.</span>
          </label>
        )}
        <p className="hint">America/Los_Angeles</p>
      </Section>

      <Section id="sec-listing" title="Listing details" summary={`${form.name || 'No name'} · ${form.street || 'No address'}${form.city ? `, ${form.city}` : ''} · ${form.phone || 'no phone'}`} open={open.listing} onToggle={() => setOpen((o) => ({ ...o, listing: !o.listing }))}>
        <SelectField label="Shelter type" required value={form.serviceType} onChange={set('serviceType')} options={SHELTER_TYPES} error={err('serviceType')} />
        <TextField label="Shelter name" required value={form.name} onChange={set('name')} error={err('name')} maxLength={90} />
        <TextField label="Street address" required value={form.street} onChange={set('street')} error={err('street')} hint="Number and street, like 240 Harbor Way." autoComplete="street-address" />
        <div className="fgrid wrap-sm">
          <Field label="City" required error={err('city')}>
            {(a) => <input className="input" list="bay-cities" value={form.city} onChange={(e) => set('city')(e.target.value)} autoComplete="address-level2" {...a} />}
          </Field>
          <TextField label="ZIP code" required value={form.zip} onChange={set('zip')} error={err('zip')} inputMode="numeric" maxLength={5} />
        </div>
        <datalist id="bay-cities">{PLACES.map((p) => <option key={p.city} value={p.city} />)}</datalist>
        <TextField label="Public phone" required type="tel" value={form.phone} onChange={set('phone')} error={err('phone')} hint="People tap this to call before traveling." inputMode="tel" />
        <div className="field">
          <span className="lbl" id="tags-lbl">Who it serves <span className="opt">(optional · used by the shelter filters)</span></span>
          <div className="choice" role="group" aria-labelledby="tags-lbl">
            {SHELTER_TAGS.map((t) => <button key={t} type="button" aria-pressed={form.tags.includes(t)} onClick={() => toggleTag(t)}>{t}</button>)}
          </div>
        </div>
        <TextArea label="Access requirements" optional value={form.access} onChange={set('access')} error={err('access')} hint="Who can stay, ID needs, pets, accessibility." />
        <TextArea label="Provider notes" optional value={form.notes} onChange={set('notes')} error={err('notes')} hint="Shown on the public page under “Provider notes”." />
      </Section>

      <div className="stack" style={{ gap: 10 }}>
        <button type="submit" className="btn btn-primary btn-lg"><Save className="i" aria-hidden="true" />{shelter ? 'Save & publish changes' : 'Publish new shelter'}</button>
        {shelter && !askDiscard && <button type="button" className={`btn ${dirty ? 'btn-outline' : 'btn-off'}`} disabled={!dirty} onClick={() => setAskDiscard(true)}><Undo2 className="i" aria-hidden="true" />Discard unsaved changes</button>}
        {shelter && askDiscard && (
          <div className="card panel stack" role="group" aria-label="Confirm discard" style={{ borderColor: '#efc3b5', gap: 10 }}>
            <p style={{ margin: 0 }}><b>Discard your unsaved changes?</b> The form goes back to the published information.</p>
            <div className="btn-pair">
              <button type="button" className="btn btn-danger btn-sm" onClick={discard}>Yes, discard</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAskDiscard(false)}>Keep editing</button>
            </div>
          </div>
        )}
        {!shelter && <Link className="btn btn-outline" to="/manage/shelters">Cancel</Link>}
        {shelter && !askDelete && <button type="button" className="btn btn-ghost" style={{ color: '#a13924' }} onClick={() => setAskDelete(true)}><Trash2 className="i" aria-hidden="true" />Delete shelter</button>}
        {shelter && askDelete && (
          <div className="card panel stack" role="group" aria-label="Confirm delete" style={{ borderColor: '#efc3b5', gap: 10 }}>
            <p style={{ margin: 0 }}><b>Delete {shelter.name}?</b> It disappears from Find shelters for everyone right away. This can't be undone.</p>
            <div className="btn-pair">
              <button type="button" className="btn btn-danger btn-sm" onClick={async () => { const res = await run(deleteShelter, { shelterId: shelter.id, userId: user.id }); if (res.ok) { setGuard(null); nav('/manage/shelters', { state: { flash: `${shelter.name} was deleted.` } }); } else { setAskDelete(false); setFlash({ tone: 'error', title: res.error, text: '' }); } }}>Yes, delete</button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setAskDelete(false)}>Keep it</button>
            </div>
          </div>
        )}
        {dirty && <p className="hint" role="status" style={{ textAlign: 'center' }}>You have unsaved changes. The public listing shows the last published version.</p>}
        {flash && (flash.title === 'Changes discarded.' || flash.title === 'Changes published.') && <p className="hint" role="status" style={{ textAlign: 'center', color: '#2f6b45', fontWeight: 600 }}>{flash.title}</p>}
      </div>
    </form>
  );
}
