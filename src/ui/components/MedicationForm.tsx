import { useState } from 'react';
import { parseExpiry } from '../../domain/ready';
import { parseDailyTime } from '../../domain/time';
import { Icon } from './Icon';
import { DOSE_UNITS, INGREDIENTS, MED_FORMS, type DoseUnit, type Ingredient, type MedForm, type Medication, type Patient } from '../../domain/types';
import { fieldsFor, MED_USES, PURPOSE_MAX, PURPOSES, useOf, type MedUse } from '../../domain/use';
import type { MedicationInput } from '../../data/repo';
import { Field } from './Common';

export const PLAN_GUIDANCE =
  "Enter the dose and schedule exactly as your doctor, pharmacist, or the label tells you. Oh Right! doesn't suggest doses.";

const OFTEN: Array<{ key: 'hours' | 'daily'; label: string; eg: string; icon: 'interval' | 'today' }> = [
  { key: 'hours', label: 'Every few hours', eg: 'Like an antibiotic, 3 times a day.', icon: 'interval' },
  { key: 'daily', label: 'Once a day', eg: 'Like a daily allergy or asthma medicine.', icon: 'today' },
];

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
  const [expires, setExpires] = useState(initial?.expires ?? '');
  const [place, setPlace] = useState(initial?.place ?? '');
  const [onHand, setOnHand] = useState(initial?.on_hand != null ? String(initial.on_hand) : '');
  const kind = MED_FORMS.find((f) => f.form === form);
  const [interval, setInterval] = useState(initial?.interval_hours != null ? String(initial.interval_hours) : '');
  const [maxDay, setMaxDay] = useState(initial?.max_doses_per_day != null ? String(initial.max_doses_per_day) : '');
  const [note, setNote] = useState(initial?.plan_note ?? '');
  // On a schedule: every few hours (an antibiotic), or once a day at a set time (a daily medicine).
  const [often, setOften] = useState<'hours' | 'daily'>(initial?.daily_at ? 'daily' : 'hours');
  const [dailyAt, setDailyAt] = useState(initial?.daily_at ?? '');
  // First question: how is it given? It decides which of the fields below are asked.
  const [use, setUse] = useState<MedUse | null>(initial ? useOf(initial) : null);
  const emergency = use === 'emergency';
  const daily = use === 'scheduled' && often === 'daily';
  const [purpose, setPurpose] = useState(initial?.purpose ?? '');
  const [ingredient, setIngredient] = useState<Ingredient | null>(initial?.ingredient ?? null);
  // A purpose that isn't one of the chips was typed: open the box with it in.
  const [purposeTyped, setPurposeTyped] = useState(
    !!initial?.purpose && !Object.values(PURPOSES).some((l) => l.includes(initial.purpose)),
  );
  const chips = PURPOSES[use ?? 'scheduled'];
  // "Every 8 hours" on a schedule; "at least 4 hours apart" for fever medicine.
  const gapLabel = use === 'as_needed' ? 'At least __ hours apart' : 'Every __ hours';
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    const amt = Number(amount);
    const iv = parseOptNumber(interval);
    const mx = parseOptNumber(maxDay);
    if (!patientId) return setError('Choose who this medicine is for.');
    if (!use) return setError('Choose how it is given: on a schedule, only when needed, or for emergencies.');
    if (!name.trim()) return setError('Enter the medicine name.');
    if (!form) return setError('Choose what kind of medicine it is.');
    if (!(amt > 0)) return setError('Enter the dose amount.');
    if (!unit) return setError('Choose a unit.');
    if (daily && !parseDailyTime(dailyAt)) return setError('Enter the time it is given each day.');
    if (!emergency && !daily && iv === 'bad') return setError(`"${gapLabel}" must be a number, or leave it empty.`);
    if (expires.trim() && !parseExpiry(expires)) return setError('Enter the expiry month as it is printed on the box, or leave it empty.');
    const count = onHand.trim() === '' ? null : Number(onHand);
    if (emergency && count != null && !(Number.isInteger(count) && count >= 0 && count <= 50)) return setError('"How many are there" must be a whole number, or leave it empty.');
    if (!emergency && !daily && (mx === 'bad' || (mx != null && !Number.isInteger(mx)))) return setError('"Most in 24 hours" must be a whole number, or leave it empty.');
    setBusy(true);
    try {
      await onSubmit({
        patient_id: patientId,
        name: name.trim(),
        dose_amount: amt,
        dose_unit: unit,
        // An emergency medicine has no schedule, so nothing warns "too soon" on a second pen.
        // Once a day goes by the clock, not by hours since: no interval or 24-hour count with it.
        interval_hours: emergency || daily || iv === 'bad' ? null : iv,
        max_doses_per_day: emergency || daily || mx === 'bad' ? null : mx,
        daily_at: daily ? dailyAt : null,
        plan_note: note.trim(),
        form,
        strength: strength.trim(),
        purpose: purpose.trim(),
        // An emergency pen or inhaler is never acetaminophen or ibuprofen.
        ingredient: emergency ? null : ingredient,
        ...fieldsFor(use),
        // Kept as typed when it isn't an emergency medicine any more, so turning it back on loses nothing.
        expires: expires.trim(),
        place: place.trim(),
        // Counted only for emergency medicines; an everyday one keeps whatever it had.
        on_hand: emergency ? count : (initial?.on_hand ?? null),
        archived: initial?.archived ?? false,
      });
    } catch (e) {
      console.error(e);
      setError("Couldn't save. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  // Every medicine can carry its date and place, so the Medicines tab can say what's in date.
  // An emergency medicine asks for them up front (it's the point); others near the end, optional.
  const dateAndPlace = (
    <div className="emergency-field">
      {/* Stacked, not side by side: iPhone's month picker is wider than half a phone and ran into "Kept at" (tester 12-08). */}
      <div className="row row-stack">
        <Field label="Expires" hint={emergency ? 'Month on the box or pen' : 'Optional. Month on the bottle or box'}>
          <input type="month" value={expires} onChange={(e) => setExpires(e.target.value)} placeholder="2027-03" data-testid="med-expires" />
        </Field>
        <Field label="Kept at" hint="Optional">
          <input value={place} maxLength={30} list="med-places" onChange={(e) => setPlace(e.target.value)} placeholder={emergency ? 'School' : 'Home'} data-testid="med-place" />
        </Field>
        {emergency && (
          <Field label="How many are there" hint="Optional. Pens or inhalers in that place now. Each use you log counts one down.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={50}
              value={onHand}
              onChange={(e) => setOnHand(e.target.value)}
              placeholder="2"
              data-testid="med-on-hand"
            />
          </Field>
        )}
        <datalist id="med-places">
          <option value="Home" />
          <option value="School" />
          <option value="Backpack" />
          <option value="Car" />
        </datalist>
      </div>
    </div>
  );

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
      <fieldset className="seg-field">
        <legend>How is it given?</legend>
        <div className="uses" role="radiogroup">
          {MED_USES.map((u) => (
            <label key={u.use} className={`seg-opt ${use === u.use ? 'on' : ''}`}>
              <input
                type="radio"
                name="use"
                value={u.use}
                checked={use === u.use}
                onChange={() => {
                  setUse(u.use);
                  // A chip from the other list doesn't fit any more; typed text stays.
                  if (!purposeTyped && purpose && !PURPOSES[u.use].includes(purpose)) setPurpose('');
                }}
                data-testid={`med-schedule-${u.use}`}
              />
              <span className="seg-label">
                <Icon name={u.icon} />
                {u.label}
              </span>
              <span className="seg-eg">{u.eg}</span>
            </label>
          ))}
        </div>
      </fieldset>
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
                  // A new auto-injector is almost always an emergency pen.
                  if (!initial && !use && f.form === 'injector') setUse('emergency');
                }}
                data-testid={`med-kind-${f.form}`}
              />
              <Icon name={f.form} />
              <span>{f.label}</span>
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
      <fieldset className="seg-field">
        <legend>What is it for?</legend>
        <div className="purposes">
          {chips.map((c) => {
            const on = !purposeTyped && purpose === c;
            return (
              <button
                key={c}
                type="button"
                className="purpose"
                aria-pressed={on}
                onClick={() => {
                  setPurposeTyped(false);
                  setPurpose(on ? '' : c);
                }}
                data-testid={`med-purpose-${c}`}
              >
                {c}
              </button>
            );
          })}
          <button
            type="button"
            className="purpose"
            aria-pressed={purposeTyped}
            onClick={() => {
              setPurposeTyped(!purposeTyped);
              setPurpose('');
            }}
            data-testid="med-purpose-other"
          >
            Something else
          </button>
        </div>
        {purposeTyped && (
          <input
            className="purpose-text"
            value={purpose}
            maxLength={PURPOSE_MAX}
            autoFocus
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="e.g. Ear infection"
            aria-label="What it's for"
            data-testid="med-purpose-text"
          />
        )}
        <p className="field-hint">Optional. Shown under the name so two medicines don’t get mixed up.</p>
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
      {form && emergency && dateAndPlace}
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
      {use === 'scheduled' && (
        <fieldset className="seg-field">
          <legend>How often?</legend>
          <div className="uses" role="radiogroup">
            {OFTEN.map((o) => (
              <label key={o.key} className={`seg-opt ${often === o.key ? 'on' : ''}`}>
                <input
                  type="radio"
                  name="often"
                  value={o.key}
                  checked={often === o.key}
                  onChange={() => setOften(o.key)}
                  data-testid={`med-often-${o.key}`}
                />
                <span className="seg-label">
                  <Icon name={o.icon} />
                  {o.label}
                </span>
                <span className="seg-eg">{o.eg}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {daily && (
        <Field label="Time each day" hint="The time it is usually given. The card shows if it was given today.">
          <input type="time" value={dailyAt} onChange={(e) => setDailyAt(e.target.value)} data-testid="med-daily-at" />
        </Field>
      )}
      {!emergency && !daily && (
        <div className="row">
          <Field label={gapLabel} hint="Optional">
            <input inputMode="decimal" value={interval} onChange={(e) => setInterval(e.target.value)} data-testid="med-interval" />
          </Field>
          <Field label="Most in 24 hours" hint="Optional">
            <input inputMode="numeric" value={maxDay} onChange={(e) => setMaxDay(e.target.value)} data-testid="med-max" />
          </Field>
        </div>
      )}
      {!emergency && form && (
        <fieldset className="seg-field">
          <legend>Does it have one of these?</legend>
          <div className="purposes">
            {INGREDIENTS.map((i) => {
              const on = ingredient === i.key;
              return (
                <button
                  key={i.key}
                  type="button"
                  className="purpose ingredient"
                  aria-pressed={on}
                  onClick={() => setIngredient(on ? null : i.key)}
                  data-testid={`med-ingredient-${i.key}`}
                >
                  <span>{i.label}</span>
                  <span className="ingredient-eg">{i.eg}</span>
                </button>
              );
            })}
          </div>
          <p className="field-hint">
            Optional. Look under “Active ingredients” on the box. If two medicines share one, you’ll see it before you log.
          </p>
        </fieldset>
      )}
      {!emergency && form && dateAndPlace}
      <Field label="Note" hint='Optional, e.g. "with food, 10 days". The app does not read this.'>
        <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn btn-primary" disabled={busy} onClick={submit} data-testid="med-save">
          <Icon name="check" />
          {submitLabel}
        </button>
        {onCancel && (
          <button className="btn btn-ghost" onClick={onCancel}>
            <Icon name="close" />
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
