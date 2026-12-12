import { Icon, MedIcon, type IconName } from './Icon';
import { purposeText } from '../../domain/use';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { prefersReducedMotion } from '../router';
import type { DoseSource, Medication } from '../../domain/types';
import { computeNotices, isDaily, lastDose } from '../../domain/notices';
import { formatAgo, formatClock } from '../../domain/time';
import { clock } from '../../data/clock';
import { DOSE_NOTE_MAX, isPermissionDenied, recordDose, undoDose } from '../../data/repo';
import type { AppCtx } from '../App';
import { useDialog, useExit, useNow, useSheetDismiss } from '../hooks';
import { PersonChip, childIndex, personIndex } from './Common';
import type { NoticeKind } from '../../domain/types';
import { haptic } from '../haptics';
import { WhenPicker, whenMs, whenValid, type When } from './WhenPicker';

const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Each notice leads with a picture of what it compares, so it reads before the words do. */
const noticeIcon: Record<NoticeKind, IconName> = {
  too_soon: 'tooSoon',
  over_daily: 'countLimit',
  dose_differs: 'amount',
  also_logged: 'team',
  same_ingredient: 'ingredient',
};

const noticeTitle: Record<NoticeKind, string> = {
  too_soon: 'Earlier than your plan',
  over_daily: 'More than your 24-hour plan',
  dose_differs: 'Different dose',
  also_logged: 'Already logged',
  same_ingredient: 'Same ingredient',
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
  const marked = useRef(false);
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
    () => computeNotices({ medication: med, events: ctx.snap.doses, nowMs: now, myId, enteredAmount: amount, givenAtMs: givenAt, medications: ctx.snap.medications }),
    [med, ctx.snap.doses, now, myId, amount, givenAt, ctx.snap.medications],
  );
  const last = lastDose(ctx.snap.doses, med.id);

  function mark() {
    // One tap records once, even while the sheet is sliding away.
    if (!(amount > 0) || closing || marked.current) return;
    const tapMs = clock.now();
    if (!whenValid(when, tapMs)) return;
    marked.current = true;
    const at = when.kind === 'now' ? undefined : whenMs(when, tapMs)!;
    // A short tap of the motor, so the record is felt in the dark (Android, and iPhone Safari 18+).
    haptic(12);
    // Re-check at the exact moment of the tap so the saved notices match what was on screen.
    const shown = computeNotices({ medication: med, events: ctx.snap.doses, nowMs: tapMs, myId, enteredAmount: amount, givenAtMs: at, medications: ctx.snap.medications });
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
          text: isPermissionDenied(e) ? "That record wasn't accepted. You may no longer be on this care team." : "That record couldn't be saved.",
        });
      },
    );
    ctx.showToast({
      key: Date.now(),
      text: `${at == null ? 'Recorded' : `Recorded for ${formatClock(at)}`}\u00a0· ${med.name} ${amount}\u00a0${med.dose_unit}`,
      // Spec [guess]: helpers can't undo, not even their own record.
      onUndo: ctx.isManager ? () => undoDose(gid, id, ctx.me.display_name, console.error) : undefined,
    });
    if (!landOnCard(sheetRef.current, med.id, onDone)) close();
  }

  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label="Confirm dose">
      <div
        className="sheet"
        ref={sheetRef}
        tabIndex={-1}
        data-testid="confirm"
        data-via={source === 'button' ? undefined : 'sticker'}
        style={{ ['--kid' as string]: `var(--p${childIndex(ctx.snap.patients, med.patient_id)})` }}
      >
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
              <span className="sheet-name">
                <MedIcon med={med} />
                <span className="sheet-name-text">{med.name}</span>
              </span>
              <span className="vh"> · </span>
              <span className="sheet-dose">{`${amountText} ${med.dose_unit}`}</span>
              {(med.strength || med.purpose) && (
                <span className="sheet-strength">{[med.strength, purposeText(med.purpose)].filter(Boolean).join(' · ')}</span>
              )}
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
              <span className="fact sheet-last-ago">
                <Icon name="given" />
                <span className="nw">{capitalize(formatAgo(last.givenAtMs, now))}</span>
              </span>
              <span className="fact">
                <PersonChip name={last.caregiver_name} index={personIndex(ctx.snap.members, last.caregiver_id)} />
                <span>
                  <span className="who-name">{last.caregiver_name}</span> · <span className="nw">{formatClock(last.givenAtMs)}</span>
                </span>
              </span>
            </>
          ) : (
            <span className="fact">
              <Icon name="pending" />
              Not yet logged
            </span>
          )}
        </p>
        {pickingTime ? (
          <WhenPicker value={when} onChange={setWhen} nowMs={now} />
        ) : (
          <p className="sheet-when" data-testid="confirm-when">
            <span className="fact">
              <Icon name="today" />
              <span>
                Given <b>now</b>
              </span>
            </span>
            <button type="button" className="link-btn" onClick={() => setPickingTime(true)} data-testid="change-time">
              <Icon name="earlier" />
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
              <Icon name="addNote" />
              Add a note
            </button>
          </p>
        )}
        {med.interval_hours == null && med.max_doses_per_day == null && !isDaily(med) && (
          <p className="facts-row">
            <span className="fact"><Icon name="pending" />No schedule set</span>
          </p>
        )}

        {notices.length > 0 && (
          <div className="notices" data-testid="notices">
            <div className="notice-list">
              {notices.map((n) => (
                <p key={n.kind} className="notice" data-kind={n.kind}>
                  <span className="notice-title">
                    <Icon name={noticeIcon[n.kind]} draw />
                    {noticeTitle[n.kind]}
                  </span>
                  {n.text}
                </p>
              ))}
            </div>
            <p className="notice-foot">Not sure? Ask your doctor or pharmacist.</p>
          </div>
        )}
        {med.plan_note && (
          <p className="facts-row">
            <span className="fact"><Icon name="note" />{med.plan_note}</span>
          </p>
        )}

        <div className={`sheet-actions${overflowing ? ' is-floating' : ''}`}>
          <button className="btn btn-primary btn-xl" onClick={mark} disabled={!(amount > 0) || !timeOk || closing} data-testid="mark-given">
            <Icon name="given" />
            Mark as given
          </button>
          <div className="sheet-row">
            {!editing && (
              <button className="btn btn-ghost" onClick={() => setEditing(true)} data-testid="change-dose">
                <Icon name="edit" />
                Change dose
              </button>
            )}
            <button className="btn btn-ghost btn-quiet" onClick={close} data-testid="not-now">
              <Icon name="close" />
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

type ViewTransitionDoc = Document & { startViewTransition?: (cb: () => void) => { finished: Promise<void> } };

/**
 * "The dose lands": the sheet drops away while the medicine's name moves down into the card it
 * belongs to, so the eye follows the record to where it now lives. Uses a same-page view
 * transition; returns false (and the sheet closes the usual way) where there isn't one, when
 * the phone asks for less motion, or when that card isn't on screen.
 */
function landOnCard(sheet: HTMLElement | null, medId: string, remove: () => void): boolean {
  const doc = document as ViewTransitionDoc;
  if (!sheet || !doc.startViewTransition || prefersReducedMotion()) return false;
  const cardName = () => document.querySelector<HTMLElement>(`[data-med="${CSS.escape(medId)}"] .label-name .hl`);
  const name = sheet.querySelector<HTMLElement>('.sheet-name-text');
  const target = cardName();
  // A name that wraps onto two lines can't be moved as one piece; close the usual way then.
  if (!name || !target || !onScreen(target) || !oneLine(name) || !oneLine(target)) return false;
  const root = document.documentElement;
  name.style.viewTransitionName = 'dose-land';
  sheet.style.viewTransitionName = 'dose-sheet';
  root.dataset.nav = 'land';
  let landed: HTMLElement | null = null;
  try {
    const vt = doc.startViewTransition(() => {
      flushSync(remove);
      landed = cardName();
      if (landed && oneLine(landed)) landed.style.viewTransitionName = 'dose-land';
    });
    vt.finished.finally(() => {
      if (landed) landed.style.viewTransitionName = '';
      if (root.dataset.nav === 'land') delete root.dataset.nav;
    });
    return true;
  } catch {
    name.style.viewTransitionName = '';
    sheet.style.viewTransitionName = '';
    delete root.dataset.nav;
    return false;
  }
}

function oneLine(el: HTMLElement): boolean {
  return el.getClientRects().length === 1;
}

function onScreen(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}
