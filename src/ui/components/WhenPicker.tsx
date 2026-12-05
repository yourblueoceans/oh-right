import { useId } from 'react';
import { formatAgo, formatClock } from '../../domain/time';

const MIN = 60_000;
export const WHEN_WINDOW_MS = 24 * 60 * MIN;

/** "Now", a few minutes back from the moment of the tap, or a time picked on the clock. */
export type When = { kind: 'now' } | { kind: 'ago'; min: number } | { kind: 'at'; ms: number | null };

const AGO = [15, 30, 60, 120];
const agoLabel = (min: number) => (min < 60 ? `${min} min ago` : min === 60 ? '1 hour ago' : `${min / 60} hours ago`);
const agoShort = (min: number) => (min < 60 ? `${min} min` : min === 60 ? '1 hour' : `${min / 60} hours`);

/** The time a choice stands for at `nowMs`; null while a picked time is empty. */
export function whenMs(w: When, nowMs: number): number | null {
  if (w.kind === 'now') return nowMs;
  if (w.kind === 'ago') return nowMs - w.min * MIN;
  return w.ms;
}

/** A picked time must fall in the last 24 hours (a minute of leeway for the clock ticking on). */
export function whenValid(w: When, nowMs: number): boolean {
  const ms = whenMs(w, nowMs);
  return ms != null && ms <= nowMs + MIN && ms >= nowMs - WHEN_WINDOW_MS;
}

/** "Now", "9:40 PM", or "Yesterday 11:50 PM": the time as the person will read it back. */
export function whenText(ms: number, nowMs: number): string {
  if (nowMs - ms < MIN) return 'Now';
  const sameDay = new Date(ms).toDateString() === new Date(nowMs).toDateString();
  return sameDay ? formatClock(ms) : `Yesterday ${formatClock(ms)}`;
}

/** <input type="datetime-local"> wants "2026-12-05T21:40" in local time. */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(v: string): number | null {
  if (!v) return null;
  const ms = new Date(v).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * When the dose was given. Short choices first (the usual "I forgot to log it" is minutes to
 * an hour or two), then the phone's own date-and-time picker for anything else in the last day.
 */
export function WhenPicker({ value, onChange, nowMs }: { value: When; onChange: (w: When) => void; nowMs: number }) {
  const inputId = useId();
  const ms = whenMs(value, nowMs);
  const valid = whenValid(value, nowMs);
  const isOn = (w: When) => w.kind === value.kind && (w.kind !== 'ago' || (value.kind === 'ago' && value.min === w.min));

  return (
    <div className="when" data-testid="when-picker">
      <div className="when-grid" role="radiogroup" aria-label="When it was given">
        <button
          type="button"
          role="radio"
          aria-checked={isOn({ kind: 'now' })}
          className={`chip-btn${isOn({ kind: 'now' }) ? ' on' : ''}`}
          onClick={() => onChange({ kind: 'now' })}
        >
          Now
        </button>
        {AGO.map((min) => (
          <button
            key={min}
            type="button"
            role="radio"
            aria-checked={isOn({ kind: 'ago', min })}
            className={`chip-btn${isOn({ kind: 'ago', min }) ? ' on' : ''}`}
            onClick={() => onChange({ kind: 'ago', min })}
            aria-label={agoLabel(min)}
            data-testid={`when-ago-${min}`}
          >
            {agoShort(min)}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={value.kind === 'at'}
          className={`chip-btn${value.kind === 'at' ? ' on' : ''}`}
          onClick={() => value.kind !== 'at' && onChange({ kind: 'at', ms: ms ?? nowMs })}
          data-testid="when-other"
        >
          Other…
        </button>
      </div>
      {value.kind === 'at' && (
        <label className="when-at" htmlFor={inputId}>
          <span className="vh">Date and time given</span>
          <input
            id={inputId}
            type="datetime-local"
            value={value.ms == null ? '' : toLocalInput(value.ms)}
            min={toLocalInput(nowMs - WHEN_WINDOW_MS + MIN)}
            max={toLocalInput(nowMs)}
            onChange={(e) => onChange({ kind: 'at', ms: fromLocalInput(e.target.value) })}
            data-testid="when-input"
          />
        </label>
      )}
      <p className={`when-read${valid ? '' : ' is-error'}`} aria-live="polite" data-testid="when-read">
        {valid && ms != null
          ? value.kind === 'now'
            ? 'Given just now.'
            : `Given at ${whenText(ms, nowMs)} (${formatAgo(ms, nowMs)}).`
          : 'Pick a time in the last 24 hours.'}
      </p>
    </div>
  );
}
