import { Icon } from './Icon';
import { useState } from 'react';
import type { Medication } from '../../domain/types';
import { planDiffs } from '../../domain/plan';
import { onHandLeft } from '../../domain/ready';
import { medInput, saveMedication, setMedicationHidden, type MedicationInput } from '../../data/repo';
import type { AppCtx } from '../App';
import { MedicationForm } from './MedicationForm';
import { useDialog, useExit, useSheetDismiss } from '../hooks';

/**
 * Edit a medicine from its card. A change to the dose or schedule is shown back before it is
 * saved ("read back", as pharmacists do), because both phones and every sticker use it.
 */
export function EditMedicine({ ctx, med, onDone }: { ctx: AppCtx; med: Medication; onDone: () => void }) {
  const gid = ctx.snap.group!.id;
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const [pending, setPending] = useState<MedicationInput | null>(null);
  // What was typed, kept when going Back from the check step.
  const [draft, setDraft] = useState<MedicationInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patient = ctx.snap.patients.find((p) => p.id === med.patient_id);

  async function save(input: MedicationInput) {
    await saveMedication(gid, input, med.id, { previous: med, byName: ctx.me.display_name });
    // Undo puts every field back. Missed it? A plan change can still be changed back from the card.
    const before = medInput(med);
    const now = { ...med, ...input };
    ctx.showToast({
      key: Date.now(),
      text: `Saved · ${input.name}`,
      onUndo: () => {
        saveMedication(gid, before, med.id, { previous: now, byName: ctx.me.display_name }).catch(console.error);
      },
    });
    close();
  }

  const diffs = pending ? planDiffs(med, pending) : [];

  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label={`Edit ${med.name}`}>
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="edit-sheet">
        <p className="sheet-kicker">{patient?.display_name ?? ''}</p>
        {!pending ? (
          <>
            <h2 className="sheet-title">Edit {med.name}</h2>
            <MedicationForm
              // The count shown is what's left now, so saving without touching it keeps the right number.
              initial={draft ? { ...med, ...draft } : { ...med, on_hand: onHandLeft(med, ctx.snap.countedUses) }}
              fixedPatientId={med.patient_id}
              submitLabel="Next"
              onSubmit={async (input) => {
                setDraft(input);
                if (planDiffs(med, input).length === 0) await save(input);
                else setPending(input);
              }}
              onCancel={close}
            />
            <div className="sheet-foot">
              <button
                className="btn btn-ghost btn-sm danger-text"
                onClick={async () => {
                  await setMedicationHidden(gid, med.id, true);
                  ctx.showToast({
                    key: Date.now(),
                    text: `${med.name} hidden. Show it again in Medicines.`,
                    onUndo: () => {
                      setMedicationHidden(gid, med.id, false).catch(console.error);
                    },
                  });
                  close();
                }}
                data-testid="hide-med"
              >
                <Icon name="hide" />
                Stop showing this medicine
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="sheet-title sheet-step">Check the change</h2>
            <ul className="diff-list sheet-step" data-testid="plan-diff">
              {diffs.map((d) => (
                <li key={d.what}>
                  <span className="diff-what">{d.what}</span>
                  <span className="diff-from">
                    <span className="vh">was </span>
                    {d.from}
                  </span>
                  <span className="diff-arrow" aria-hidden>
                    →
                  </span>
                  <span className="diff-to">
                    <span className="vh">now </span>
                    {d.to}
                  </span>
                </li>
              ))}
            </ul>
            <p className="muted">
              Both phones and every sticker for this medicine will use the new plan. Doses already logged stay as they
              were. The others will see that you changed it.
            </p>
            {error && <p className="error">{error}</p>}
            <button
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await save(pending);
                } catch (e) {
                  console.error(e);
                  setError("Couldn't save. Check your connection and try again.");
                  setBusy(false);
                }
              }}
              data-testid="confirm-plan-change"
            >
              <Icon name="check" />
              Save change
            </button>
            <div className="sheet-row">
              <button className="btn btn-ghost" onClick={() => setPending(null)}>
                <Icon name="back" />
                Back
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
