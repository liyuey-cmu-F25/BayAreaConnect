// STY-18 (view saved info for editing), STY-19 (update + validate + publish), STY-20 (discard unsaved changes),
// and "Add a shelter" (story comment on STY-18: creation of new shelters must be specified).
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Lock, Save, Undo2 } from 'lucide-react';
import { useStore } from '../../lib/store.jsx';
import { canManage, providerName, saveShelter, shelterToForm, INTAKE_DAYS, SHELTER_STATUS, SHELTER_TYPES } from '../../lib/rules.js';
import { fmtStamp, TIME_OPTIONS } from '../../lib/time.js';
import { PLACES } from '../../lib/geo.js';
import { Alert, Empty, ErrorSummary, Field, SelectField, TextArea, TextField, focusSoon } from '../../components/ui.jsx';
import { BackLink } from '../public/ShelterDetail.jsx';

const LABELS = { serviceType: 'Service type', name: 'Service name', street: 'Street address', city: 'City', zip: 'ZIP code', phone: 'Public phone', intakeDays: 'Intake days', opens: 'Opens', closes: 'Closes', totalBeds: 'Total beds', availableBeds: 'Available beds', status: 'Service status', notes: 'Operational comment', access: 'Access requirements' };

export default function EditShelter() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, user, run } = useStore();
  const nav = useNavigate();
  const shelter = id ? state.shelters.find((s) => s.id === id) : null;
  const saved = useMemo(() => shelterToForm(shelter), [shelter]);
  const [form, setForm] = useState(saved);
  const [errors, setErrors] = useState({});
  const [flash, setFlash] = useState(params.get('created') ? { tone: 'success', title: 'Shelter published.', text: 'It now appears in Find services.' } : null);
  useEffect(() => { setForm(saved); }, [saved]);

  if (id && !shelter) return <Empty title="We couldn't find this shelter" actions={<Link className="btn btn-primary btn-sm" to="/manage/shelters">Shelters</Link>}>It may have been removed.</Empty>;
  if (shelter && !canManage(user, shelter.providerId)) {
    return <Empty icon={Lock} title="You can't edit this shelter" actions={<Link className="btn btn-primary btn-sm" to="/manage">Back to overview</Link>}>Only approved managers for {providerName(state, shelter.providerId)} can edit {shelter.name}.</Empty>;
  }
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined })); setFlash(null); };
  const err = (k) => errors[k];

  const submit = (e) => {
    e.preventDefault();
    const res = run(saveShelter, { shelterId: shelter?.id, form, userId: user.id });
    if (res.ok) {
      setErrors({});
      if (res.created) { nav(`/manage/shelter/${res.shelter.id}?created=1`, { replace: true }); return; }
      setFlash({ tone: 'success', title: 'Changes published.', text: `Find services now shows the update. Saved by ${user.name} · ${fmtStamp(res.shelter.updatedAt)}.` });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (res.errors) {
      setErrors(res.errors);
      setFlash({ tone: 'warn', title: 'Published information was not changed.', text: 'Fix the highlighted entries, then save again.' });
      focusSoon('error-summary');
    } else setFlash({ tone: 'error', title: res.error, text: '' });
  };

  const discard = () => {
    setForm(saved); setErrors({});
    setFlash({ tone: 'info', title: 'Unsaved changes discarded.', text: 'The form shows the published information again. The public listing did not change.' });
    if (params.get('created')) setParams({}, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <form className="stack-lg narrow" style={{ margin: '0 auto', width: '100%' }} onSubmit={submit} noValidate>
      <div>
        <BackLink fallback="/manage">Overview</BackLink>
        <h1 className="t-h2" style={{ marginTop: 8 }}>{shelter ? 'Edit shelter information' : 'Add a shelter'}</h1>
        <p className="muted" style={{ margin: '4px 0 0' }}>{user.name} · Authorized for {providerName(state, user.providerId)}</p>
      </div>
      <Alert tone="soft" title="Public listing · Staff-only editing">Changes publish to Find services. Only approved managers for this provider can edit.</Alert>
      {shelter && (
        <p className="caption muted" style={{ margin: 0 }}>Last saved by <b style={{ color: '#233e33' }}>{shelter.updatedBy}</b><br />{fmtStamp(shelter.updatedAt)} · {shelter.availableBeds ?? 'unknown'} beds available</p>
      )}
      {flash && <Alert tone={flash.tone} title={flash.title}>{flash.text}</Alert>}
      <ErrorSummary errors={Object.fromEntries(Object.entries(errors).filter(([, v]) => v))} labels={LABELS} />

      <fieldset className="card panel stack" style={{ margin: 0 }}>
        <legend className="sub" style={{ padding: '0 6px' }}>Listing</legend>
        <SelectField label="Service type" required value={form.serviceType} onChange={set('serviceType')} options={SHELTER_TYPES} error={err('serviceType')} />
        <TextField label="Service name" required value={form.name} onChange={set('name')} error={err('name')} maxLength={90} />
        <TextField label="Street address" required value={form.street} onChange={set('street')} error={err('street')} hint="Number and street, like 240 Harbor Way." autoComplete="street-address" />
        <div className="fgrid wrap-sm">
          <Field label="City" required error={err('city')}>
            {(a) => <input className="input" list="bay-cities" value={form.city} onChange={(e) => set('city')(e.target.value)} autoComplete="address-level2" {...a} />}
          </Field>
          <TextField label="ZIP code" required value={form.zip} onChange={set('zip')} error={err('zip')} inputMode="numeric" maxLength={5} />
        </div>
        <datalist id="bay-cities">{PLACES.map((p) => <option key={p.city} value={p.city} />)}</datalist>
        <TextField label="Public phone" required type="tel" value={form.phone} onChange={set('phone')} error={err('phone')} hint="People tap this to call before traveling." inputMode="tel" />
      </fieldset>

      <fieldset className="card panel stack" style={{ margin: 0 }}>
        <legend className="sub" style={{ padding: '0 6px' }}>Intake schedule</legend>
        <SelectField label="Intake days" required value={form.intakeDays} onChange={set('intakeDays')} options={INTAKE_DAYS} error={err('intakeDays')} />
        <div className="fgrid">
          <SelectField label="Opens" required value={form.opens} onChange={set('opens')} options={TIME_OPTIONS} error={err('opens')} />
          <SelectField label="Closes" required value={form.closes} onChange={set('closes')} options={TIME_OPTIONS} error={err('closes')} hint={form.closes < form.opens ? 'Overnight (closes next morning)' : undefined} />
        </div>
        <p className="hint">America/Los_Angeles</p>
      </fieldset>

      <fieldset className="card panel stack" style={{ margin: 0 }}>
        <legend className="sub" style={{ padding: '0 6px' }}>Availability</legend>
        <div className="fgrid">
          <TextField label="Total beds" required type="number" min={0} inputMode="numeric" value={form.totalBeds} onChange={set('totalBeds')} error={err('totalBeds')} />
          <TextField label="Available beds" type="number" min={0} inputMode="numeric" value={form.availableBeds} onChange={set('availableBeds')} error={err('availableBeds')} hint="Leave blank if unknown." />
        </div>
        <SelectField label="Service status" required value={form.status} onChange={set('status')} options={Object.entries(SHELTER_STATUS).map(([value, s]) => ({ value, label: s.label }))} error={err('status')} />
        <TextArea label="Access requirements" optional value={form.access} onChange={set('access')} error={err('access')} hint="Who can stay, ID needs, pets, accessibility." />
        <TextArea label="Operational comment (public)" optional value={form.notes} onChange={set('notes')} error={err('notes')} />
      </fieldset>

      <div className="stack" style={{ gap: 10 }}>
        <button type="submit" className="btn btn-primary btn-lg"><Save className="i" aria-hidden="true" />{shelter ? 'Save & publish changes' : 'Publish new shelter'}</button>
        {shelter
          ? <button type="button" className={`btn ${dirty ? 'btn-outline' : 'btn-off'}`} disabled={!dirty} onClick={discard}><Undo2 className="i" aria-hidden="true" />Discard unsaved changes</button>
          : <Link className="btn btn-outline" to="/manage/shelters">Cancel</Link>}
        {dirty && <p className="hint" role="status" style={{ textAlign: 'center' }}>You have unsaved changes. The public listing shows the last published version.</p>}
      </div>
    </form>
  );
}
