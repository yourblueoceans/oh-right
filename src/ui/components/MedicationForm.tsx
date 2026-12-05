import { useState } from 'react';
import { parseExpiry } from '../../domain/ready';
import { DOSE_UNITS, MED_FORMS, type DoseUnit, type MedForm, type Medication, type Patient, type ScheduleKind } from '../../domain/types';
import type { MedicationInput } from '../../data/repo';
import { Field } from './Common';

export const PLAN_GUIDANCE =
  "Enter the dose and schedule exactly as your doctor, pharmacist, or the label tells you. Oh Right! doesn't suggest doses.";

function parseOptNumber(s: string): number | null | 'bad' {
  const t = s.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : 'bad';
}

/**
 * Every field starts empty: the app never proposes a dose, interval or daily maximum (AC6).
 */
export function MedicationForm({
  initial,
  patients,
  fixedPatientId,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Medication;
  patients?: Patient[];
  fixedPatientId?: string;
  submitLabel: string;
  onSubmit: (input: Omit<MedicationInput, 'patient_id'> & { patient_id: string }) => Promise<void>;
  onCancel?: () => void;
}) {
  const [patientId, setPatientId] = useState(initial?.patient_id ?? fixedPatientId ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.dose_amount) : '');
  const [unit, setUnit] = useState<DoseUnit | ''>(initial?.dose_unit ?? '');
  // Older medicines have no kind: they open as "something else" with their unit as it was.
  const [form, setForm] = useState<MedForm | null>(initial ? (initial.form ?? 'other') : null);
  const [strength, setStrength] = useState(initial?.strength ?? '');
  const [emergency, setEmergency] = useState(initial?.emergency ?? false);
  const [expires, setExpires] = useState(initial?.expires ?? '');
  const [place, setPlace] = useState(initial?.place ?? '');
  const kind = MED_FORMS.find((f) => f.form === form);
  const [interval, setInterval] = useState(initial?.interval_hours != null ? String(initial.interval_hours) : '');
  const [maxDay, setMaxDay] = useState(initial?.max_doses_per_day != null ? String(initial.max_doses_per_day) : '');
  const [note, setNote] = useState(initial?.plan_note ?? '');
  const [schedule, setSchedule] = useState<ScheduleKind | null>(initial?.schedule ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    const amt = Number(amount);
    const iv = parseOptNumber(interval);
    const mx = parseOptNumber(maxDay);
    if (!patientId) return setError('Choose who this medicine is for.');
    if (!name.trim()) return setError('Enter the medicine name.');
    if (!form) return setError('Choose what kind of medicine it is.');
    if (!(amt > 0)) return setError('Enter the dose amount.');
    if (!unit) return setError('Choose a unit.');
    if (!schedule) return setError('Choose how the label says to give it.');
    if (iv === 'bad') return setError('"Every __ hours" must be a number, or leave it empty.');
    if (emergency && expires.trim() && !parseExpiry(expires)) return setError('Enter the expiry month as it is printed on the box, or leave it empty.');
    if (mx === 'bad' || (mx != null && !Number.isInteger(mx))) return setError('"Most a day" must be a whole number, or leave it empty.');
    setBusy(true);
    try {
      await onSubmit({
        patient_id: patientId,
        name: name.trim(),
        dose_amount: amt,
        dose_unit: unit,
        interval_hours: iv,
        max_doses_per_day: mx,
        plan_note: note.trim(),
        form,
        strength: strength.trim(),
        emergency,
        // Kept as typed when it isn't an emergency medicine any more, so turning it back on loses nothing.
        expires: expires.trim(),
        place: place.trim(),
        archived: initial?.archived ?? false,
        schedule,
      });
    } catch (e) {
      console.error(e);
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="form" data-testid="med-form">
      <p className="guidance">{PLAN_GUIDANCE}</p>
      {patients && !fixedPatientId && (
        <Field label="For">
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
            <option value="">Choose…</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Medicine name">
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="As written on the label" data-testid="med-name" />
      </Field>
      <fieldset className="seg-field">
        <legend>What kind is it?</legend>
        <div className="kinds" role="radiogroup">
          {MED_FORMS.map((f) => (
            <label key={f.form} className={`kind ${form === f.form ? 'on' : ''}`}>
              <input
                type="radio"
                name="form"
                value={f.form}
                checked={form === f.form}
                onChange={() => {
                  setForm(f.form);
                  setUnit(f.unit);
                  // A new auto-injector is almost always an emergency pen: start it ticked.
                  if (!initial && f.form === 'injector') setEmergency(true);
                }}
                data-testid={`med-kind-${f.form}`}
              />
              {f.label}
            </label>
          ))}
        </div>
        {form !== 'other' && (
          <p className="kind-other">
            Something else?{' '}
            <button type="button" className="link-btn" onClick={() => setForm('other')} data-testid="med-kind-other">
              Choose a unit
            </button>
          </p>
        )}
      </fieldset>
      {form && (
        <Field label="Strength on the label" hint="Optional. Helps the next person check it's the same medicine.">
          <input
            value={strength}
            maxLength={40}
            onChange={(e) => setStrength(e.target.value)}
            placeholder={kind ? `e.g. ${kind.strengthEg}` : 'As printed on the label'}
            data-testid="med-strength"
          />
        </Field>
      )}
      {form && (
        <div className="emergency-field">
          <label className="check">
            <input type="checkbox" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} data-testid="med-emergency" />
            <span>
              Emergency medicine
              <span className="field-hint">Like an EpiPen or rescue inhaler. Home shows its expiry date and where it is kept.</span>
            </span>
          </label>
          {emergency && (
            <div className="row">
              <Field label="Expires" hint="Month on the box or pen">
                <input type="month" value={expires} onChange={(e) => setExpires(e.target.value)} placeholder="2027-03" data-testid="med-expires" />
              </Field>
              <Field label="Kept at" hint="Optional">
                <input value={place} maxLength={30} list="med-places" onChange={(e) => setPlace(e.target.value)} placeholder="School" data-testid="med-place" />
              </Field>
              <datalist id="med-places">
                <option value="Home" />
                <option value="School" />
                <option value="Backpack" />
                <option value="Car" />
              </datalist>
            </div>
          )}
        </div>
      )}
      {form && (
        <div className="row">
          <Field label="Dose" hint={form === 'liquid' ? 'Liquids are logged in mL, the same as the syringe or cup.' : undefined}>
            <span className="dose-entry">
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="med-amount" />
              {kind && (
                <span className="dose-unit" data-testid="med-unit-fixed">
                  {kind.unit}
                </span>
              )}
            </span>
          </Field>
          {form === 'other' && (
            <Field label="Unit">
              <select value={unit} onChange={(e) => setUnit(e.target.value as DoseUnit)} data-testid="med-unit">
                <option value="">Choose…</option>
                {DOSE_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      )}
      <fieldset className="seg-field">
        <legend>How does the label say to give it?</legend>
        <div className="seg" role="radiogroup">
          {(
            [
              ['scheduled', 'At set times', 'e.g. "every 8 hours for 10 days"'],
              ['as_needed', 'Only when needed', 'e.g. "as needed for fever"'],
            ] as const
          ).map(([k, label, eg]) => (
            <label key={k} className={`seg-opt ${schedule === k ? 'on' : ''}`}>
              <input
                type="radio"
                name="schedule"
                value={k}
                checked={schedule === k}
                onChange={() => setSchedule(k)}
                data-testid={`med-schedule-${k}`}
              />
              <span className="seg-label">{label}</span>
              <span className="seg-eg">{eg}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="row">
        <Field label="Every __ hours" hint="Optional">
          <input inputMode="decimal" value={interval} onChange={(e) => setInterval(e.target.value)} data-testid="med-interval" />
        </Field>
        <Field label="Most a day" hint="Optional">
          <input inputMode="numeric" value={maxDay} onChange={(e) => setMaxDay(e.target.value)} data-testid="med-max" />
        </Field>
      </div>
      <Field label="Note" hint='Optional, e.g. "with food, 10 days". The app does not read this.'>
        <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy} onClick={submit} data-testid="med-save">
          {submitLabel}
        </button>
        {onCancel && (
          <button className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
