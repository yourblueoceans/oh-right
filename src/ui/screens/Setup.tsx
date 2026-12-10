import { useState } from 'react';
import { accountInfo, addPatient, renameGroup, saveMedication } from '../../data/repo';
import { SaveAccountStep } from '../components/Account';
import type { AppCtx } from '../App';
import { Field, Header, KidColorPicker, nextKidColor } from '../components/Common';
import { MedicationForm } from '../components/MedicationForm';
import { navigate } from '../router';
import { Icon } from '../components/Icon';

/** First-time setup: one child + one medicine. More can be added later in Settings. */
export function Setup({ ctx }: { ctx: AppCtx }) {
  const existing = ctx.snap.patients[0];
  const [childName, setChildName] = useState('');
  const [color, setColor] = useState(() => nextKidColor(ctx.snap.patients));
  const [patientId, setPatientId] = useState<string | null>(existing?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [askSave, setAskSave] = useState(false);
  // A manager who hasn't saved an account gets one more step: if this phone is lost, the team goes with it.
  const steps = accountInfo().saved ? 2 : 3;

  if (!ctx.isManager) {
    navigate('/home', { replace: true });
    return null;
  }

  async function saveChild() {
    setError(null);
    const n = childName.trim();
    if (!n) return setError("Enter your child's first name or a nickname.");
    try {
      const id = await addPatient(ctx.snap.group!.id, n, color);
      if (ctx.snap.group!.name === 'Our care team') {
        await renameGroup(ctx.snap.group!, `${n}'s care team`);
      }
      setPatientId(id);
    } catch (e) {
      console.error(e);
      setError("Couldn't save. Check your connection and try again.");
    }
  }

  return (
    <main className="page">
      <Header title="Set up" conn={ctx.conn} />
      {askSave ? (
        <section>
          <p className="kicker">Step 3 of 3</p>
          <h1>Save your account</h1>
          <SaveAccountStep onDone={() => navigate('/home', { replace: true })} />
        </section>
      ) : !patientId ? (
        <section className="form">
          <p className="kicker">Step 1 of {steps}</p>
          <h1>Who are you caring for?</h1>
          <Field label="Child's name" hint="A first name or nickname is enough. No full names or birthdays.">
            <input value={childName} maxLength={30} onChange={(e) => setChildName(e.target.value)} placeholder="Name" data-testid="child-name" />
          </Field>
          <div className="field">
            <span className="field-label" id="kid-color-label">Color</span>
            <KidColorPicker name={childName} value={color} onChange={setColor} />
            <span className="field-hint">Their badge and medicine cards wear it, so you can tell whose medicine it is at a glance.</span>
          </div>
          {error && <p className="error">{error}</p>}
          <button className="btn btn-primary btn-lg" onClick={saveChild} data-testid="child-save">
            <Icon name="next" />
            Next
          </button>
        </section>
      ) : (
        <section>
          <p className="kicker">Step 2 of {steps}</p>
          <h1>Add a medicine</h1>
          <MedicationForm
            fixedPatientId={patientId}
            submitLabel="Save"
            onSubmit={async (input) => {
              await saveMedication(ctx.snap.group!.id, input);
              if (steps === 3) setAskSave(true);
              else navigate('/home', { replace: true });
            }}
            onCancel={() => navigate('/home', { replace: true })}
          />
        </section>
      )}
    </main>
  );
}
