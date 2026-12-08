import { useState } from 'react';
import type { DoseEvent } from '../../domain/types';
import { formatClock } from '../../domain/time';
import { clock } from '../../data/clock';
import { changeDoseTime, isPermissionDenied } from '../../data/repo';
import type { AppCtx } from '../App';
import { useDialog, useExit, useNow, useSheetDismiss } from '../hooks';
import { WhenPicker, whenMs, whenText, whenValid, type When } from './WhenPicker';
import { Icon } from './Icon';

/**
 * Move a record to the time it was really given (it was logged late, or by the wrong tap).
 * Managers only, records from the last 24 hours. The other phone sees who moved it and from when.
 */
export function ChangeDoseTime({ ctx, dose, onDone }: { ctx: AppCtx; dose: DoseEvent; onDone: () => void }) {
  const now = useNow(5_000);
  const [closing, close] = useExit(onDone);
  const sheetRef = useDialog<HTMLDivElement>(close);
  useSheetDismiss(sheetRef, close);
  const [when, setWhen] = useState<When>({ kind: 'at', ms: dose.givenAtMs });
  const to = whenMs(when, now);
  const same = to != null && Math.abs(to - dose.givenAtMs) < 60_000;
  const ok = whenValid(when, now) && !same;

  function save() {
    if (closing) return;
    const tapMs = clock.now();
    if (!whenValid(when, tapMs)) return;
    const ms = whenMs(when, tapMs)!;
    changeDoseTime(ctx.snap.group!.id, dose, ms, ctx.me.display_name, (e) => {
      console.error(e);
      ctx.showToast({
        key: Date.now(),
        text: isPermissionDenied(e)
          ? 'That change wasn’t accepted. Records older than a day keep their time.'
          : 'That change couldn’t be saved.',
      });
    });
    ctx.showToast({
      key: Date.now(),
      text: `Time changed to ${whenText(ms, tapMs)} · ${dose.medication_name}`,
    });
    close();
  }

  return (
    <div className="sheet-backdrop" data-state={closing ? 'closing' : 'open'} role="dialog" aria-modal="true" aria-label="Change time">
      <div className="sheet" ref={sheetRef} tabIndex={-1} data-testid="time-sheet">
        <p className="sheet-kicker">Change time</p>
        <h2 className="sheet-title">
          <span className="sheet-name">{dose.medication_name}</span>
          <span className="vh"> · </span>
          <span className="sheet-sub">
            {`${dose.dose_amount} ${dose.dose_unit}`} by {dose.caregiver_name}, logged for{' '}
            <span className="nw">{formatClock(dose.givenAtMs)}</span>
          </span>
        </h2>
        <WhenPicker value={when} onChange={setWhen} nowMs={now} />
        <p className="muted small">Both phones will show that you changed it, and the time before.</p>
        <div className="sheet-actions">
          <button className="btn btn-primary btn-lg" onClick={save} disabled={!ok || closing} data-testid="save-time">
            <Icon name="check" />
            Save time
          </button>
          <div className="sheet-row">
            <span />
            <button className="btn btn-ghost" onClick={close}>
              <Icon name="close" />
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
