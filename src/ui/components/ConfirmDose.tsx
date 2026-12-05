import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { DoseSource, Medication } from '../../domain/types';
import { computeNotices, lastDose } from '../../domain/notices';
import { formatAgo, formatClock } from '../../domain/time';
import { clock } from '../../data/clock';
import { DOSE_NOTE_MAX, isPermissionDenied, recordDose, undoDose } from '../../data/repo';
import type { AppCtx } from '../App';
import { useDialog, useExit, useNow, useSheetDismiss } from '../hooks';
import { PersonChip, personIndex } from './Common';
import type { NoticeKind } from '../../domain/types';
import { WhenPicker, whenMs, whenValid, type When } from './WhenPicker';

const noticeTitle: Record<NoticeKind, string> = {
  too_soon: 'Earlier than your plan',
  over_daily: 'More than your daily plan',
  dose_differs: 'Different dose',
  also_logged: 'Someone else logged this too',
};

/**
 * Screen 5 (Confirm). Shared by the home "Log a dose" button and sticker taps.
 * Notices are soft: the "Mark as given" button is always there and one tap records.
 */
export function ConfirmDose({
  ctx,
  medication: med,
  source,
  stickerId,
  onDone,
}: {
  ctx: AppCtx;
  medication: Medication;
  source: DoseSource;
  stickerId: string | null;
  onDone: () => void;
}) {
  const now = useNow(5_000);
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const overflowing = useOverflow(sheetRef);
  const [editing, setEditing] = useState(false);
  const [amountText, setAmountText] = useState(String(med.dose_amount));
  const amount = Number(amountText);
  // Default is the moment of the tap; "Earlier?" is for a dose given before it was logged.
  const [when, setWhen] = useState<When>({ kind: 'now' });
  const [pickingTime, setPickingTime] = useState(false);
  // A note for whoever gives the next dose. Folded away so the usual log stays one tap.
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const givenAt = whenMs(when, now) ?? now;
  const timeOk = whenValid(when, now);
  const patient = ctx.snap.patients.find((p) => p.id === med.patient_id);
  const myId = ctx.user.uid;
  const manyChildren = new Set(ctx.snap.medications.filter((m) => !m.archived).map((m) => m.patient_id)).size > 1;

  const notices = useMemo(
    () => computeNotices({ medication: med, events: ctx.snap.doses, nowMs: now, myId, enteredAmount: amount, givenAtMs: givenAt }),
    [med, ctx.snap.doses, now, myId, amount, givenAt],
  );
  const last = lastDose(ctx.snap.doses, med.id);

  function mark() {
    // One tap records once, even while the sheet is sliding away.
    if (!(amount > 0) || closing) return;
    const tapMs = clock.now();
    if (!whenValid(when, tapMs)) return;
    const at = when.kind === 'now' ? undefined : whenMs(when, tapMs)!;
    // A short tap of the motor where the phone supports it (Android); iPhone browsers ignore it.
    navigator.vibrate?.(12);
    // Re-check at the exact moment of the tap so the saved notices match what was on screen.
    const shown = computeNotices({ medication: med, events: ctx.snap.doses, nowMs: tapMs, myId, enteredAmount: amount, givenAtMs: at });
    const gid = ctx.snap.group!.id;
    const id = recordDose(
      {
        gid,
        medication: med,
        caregiverName: ctx.me.display_name,
        doseAmount: amount,
        source,
        stickerId,
        notices: shown.map((n) => n.kind),
        givenAtMs: at,
        note,
      },
      (e) => {
        console.error(e);
        ctx.showToast({
          key: Date.now(),
          text: isPermissionDenied(e) ? "That record wasn't accepted. You may no longer be in this group." : "That record couldn't be saved.",
        });
      },
    );
    ctx.showToast({
      key: Date.now(),
      text: `${at == null ? 'Recorded' : `Recorded for ${formatClock(at)}`}\u00a0· ${med.name} ${amount}\u00a0${med.dose_unit}`,
      // Spec [guess]: helpers can't undo, not even their own record.
      onUndo: ctx.isManager ? () => undoDose(gid, id, ctx.me.display_name, console.error) : undefined,
    });
    close();
  }

  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label="Confirm dose">
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="confirm">
        {manyChildren ? (
          <p className="sheet-for" data-testid="confirm-for">
            For {patient?.display_name ?? ''}
          </p>
        ) : (
          <p className="sheet-kicker">{patient?.display_name ?? ''}</p>
        )}
        <h2 className="sheet-title" data-testid="confirm-title">
          {editing ? (
            med.name
          ) : (
            <>
              <span className="sheet-name">{med.name}</span>
              <span className="vh"> · </span>
              <span className="sheet-dose">{`${amountText} ${med.dose_unit}`}</span>
              {med.strength && <span className="sheet-strength">{med.strength}</span>}
            </>
          )}
        </h2>
        {editing && (
          <label className="dose-edit">
            <input
              inputMode="decimal"
              autoFocus
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              aria-label={`Dose in ${med.dose_unit}`}
              data-testid="dose-input"
            />
            <span>{med.dose_unit}</span>
          </label>
        )}
        <p className="sheet-last" data-testid="confirm-last">
          {last ? (
            <>
              <PersonChip name={last.caregiver_name} index={personIndex(ctx.snap.members, last.caregiver_id)} />
              <span>
                Last: {last.caregiver_name} at <span className="nw">{formatClock(last.givenAtMs)}</span> (<span className="nw">{formatAgo(last.givenAtMs, now)}</span>)
              </span>
            </>
          ) : (
            'No doses logged yet.'
          )}
        </p>
        {pickingTime ? (
          <WhenPicker value={when} onChange={setWhen} nowMs={now} />
        ) : (
          <p className="sheet-when" data-testid="confirm-when">
            <span>
              Given <b>now</b>
            </span>
            <button type="button" className="link-btn" onClick={() => setPickingTime(true)} data-testid="change-time">
              Earlier?
            </button>
          </p>
        )}
        {noteOpen ? (
          <label className="field dose-note">
            <span className="field-label">Note for the care team</span>
            <textarea
              rows={2}
              autoFocus
              maxLength={DOSE_NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Spat out half, gave with food…"
              data-testid="dose-note"
            />
          </label>
        ) : (
          <p className="sheet-note-row">
            <button type="button" className="link-btn" onClick={() => setNoteOpen(true)} data-testid="add-note">
              Add a note
            </button>
          </p>
        )}
        {med.interval_hours == null && med.max_doses_per_day == null && <p className="muted small">No schedule set</p>}

        {notices.length > 0 && (
          <div className="notices" data-testid="notices">
            <div className="notice-list">
              {notices.map((n) => (
                <p key={n.kind} className="notice" data-kind={n.kind}>
                  <span className="notice-title">{noticeTitle[n.kind]}</span>
                  {n.text}
                </p>
              ))}
            </div>
            <p className="notice-foot">Not sure? Ask your doctor or pharmacist.</p>
          </div>
        )}
        {med.plan_note && <p className="muted small">Note: {med.plan_note}</p>}

        <div className={`sheet-actions${overflowing ? ' is-floating' : ''}`}>
          <button className="btn btn-primary btn-xl" onClick={mark} disabled={!(amount > 0) || !timeOk || closing} data-testid="mark-given">
            Mark as given
          </button>
          <div className="sheet-row">
            {!editing && (
              <button className="btn btn-ghost" onClick={() => setEditing(true)} data-testid="change-dose">
                Change dose
              </button>
            )}
            <button className="btn btn-ghost btn-quiet" onClick={close} data-testid="not-now">
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** True while the sheet's content is taller than the sheet, so the pinned buttons need a fade above them. */
function useOverflow(ref: RefObject<HTMLElement | null>): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const check = () => setOver(el.scrollHeight > el.clientHeight + 1);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    check();
    return () => ro.disconnect();
  }, [ref]);
  return over;
}
