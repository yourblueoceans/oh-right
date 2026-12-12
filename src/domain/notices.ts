import { INGREDIENTS, type DoseEvent, type Medication, type NoticeKind } from './types';
import { startOfLocalDay, formatAgo, formatClock, formatDailyTime, formatDuration, dailyTimeOn, parseDailyTime } from './time';

/** Technical window for "two people pressed at nearly the same time". Not a dosing rule. */
export const ALSO_LOGGED_WINDOW_MS = 5 * 60_000;

export interface Notice {
  kind: NoticeKind;
  text: string;
}

function fmtDose(amount: number, unit: string): string {
  return `${amount} ${unit}`;
}

function activeFor(events: DoseEvent[], medicationId: string): DoseEvent[] {
  return events
    .filter((e) => e.medication_id === medicationId && e.status === 'given')
    .sort((a, b) => b.givenAtMs - a.givenAtMs);
}

/** A once-a-day medicine with its clock time set. Emergency and "only when needed" ones never are. */
export function isDaily(med: Pick<Medication, 'daily_at' | 'emergency' | 'schedule'>): boolean {
  return !med.emergency && med.schedule === 'scheduled' && !!parseDailyTime(med.daily_at);
}

export function lastDose(events: DoseEvent[], medicationId: string): DoseEvent | null {
  return activeFor(events, medicationId)[0] ?? null;
}

export function dosesToday(events: DoseEvent[], medicationId: string, nowMs: number): number {
  const start = startOfLocalDay(nowMs);
  return activeFor(events, medicationId).filter((e) => e.givenAtMs >= start && e.givenAtMs <= nowMs + 60_000).length;
}

/** Doses on the whole local day containing `ms` (for a dose logged for an earlier time). */
export function dosesOnDay(events: DoseEvent[], medicationId: string, ms: number): number {
  const start = startOfLocalDay(ms);
  // The next local midnight, not +24 h: a day can be 23 or 25 hours when the clocks change.
  const next = new Date(start);
  next.setDate(next.getDate() + 1);
  const end = next.getTime();
  return activeFor(events, medicationId).filter((e) => e.givenAtMs >= start && e.givenAtMs < end).length;
}

export const DAY_MS = 24 * 3_600_000;

/**
 * Doses in the last 24 hours up to `atMs`. Labels count "in 24 hours", not per calendar day:
 * at 1 AM the doses from 9 PM still count, which a midnight reset would hide.
 */
export function dosesIn24h(events: DoseEvent[], medicationId: string, atMs: number): number {
  return activeFor(events, medicationId).filter((e) => e.givenAtMs > atMs - DAY_MS && e.givenAtMs <= atMs + 60_000).length;
}

/**
 * How many doses a new one at `atMs` would make in the busiest 24-hour stretch that includes it.
 * For "now" that is the last 24 hours plus this one; for an earlier time, later doses count too.
 */
export function doseNumberIn24h(events: DoseEvent[], medicationId: string, atMs: number): number {
  const times = activeFor(events, medicationId)
    .map((e) => e.givenAtMs)
    .filter((t) => t > atMs - DAY_MS && t < atMs + DAY_MS);
  // Every window that holds atMs starts at atMs or at one of the doses before it.
  const starts = [atMs, ...times.filter((t) => t < atMs)];
  let most = 0;
  for (const s of starts) {
    const n = times.filter((t) => t >= s && t < s + DAY_MS).length;
    if (n > most) most = n;
  }
  return most + 1;
}

/**
 * Soft notices shown on the Confirm screen before a dose is recorded.
 * The app never judges safety: it only compares against the plan the parent typed in.
 * An empty plan (null interval / null max) never produces interval/daily notices.
 */
export function computeNotices(args: {
  medication: Medication;
  events: DoseEvent[];
  nowMs: number;
  myId: string;
  enteredAmount: number;
  /** When the dose was given, if earlier than now ("I forgot to log it"). Defaults to now. */
  givenAtMs?: number;
  /** Every medicine of the care team, so two products with the same ingredient can be noticed. */
  medications?: Medication[];
}): Notice[] {
  const { medication: med, events, nowMs, myId, enteredAmount } = args;
  const at = args.givenAtMs ?? nowMs;
  const earlier = nowMs - at >= 60_000;
  const notices: Notice[] = [];
  const active = activeFor(events, med.id);

  // also_logged: someone else logged this same medicine within 5 minutes of this time.
  const recentOther = active.find((e) => e.caregiver_id !== myId && Math.abs(at - e.givenAtMs) < ALSO_LOGGED_WINDOW_MS);
  if (recentOther) {
    notices.push({
      kind: 'also_logged',
      text: earlier
        ? `${recentOther.caregiver_name} logged this at ${formatClock(recentOther.givenAtMs)}.`
        : `${recentOther.caregiver_name} logged this ${formatAgo(recentOther.givenAtMs, nowMs)}.`,
    });
  }

  if (isDaily(med)) {
    // Once a day: the question is "given today?", not "how many hours since?". A dose a little
    // earlier than yesterday's never warns; a second one on the same day does.
    const sameDay = active.find((e) => startOfLocalDay(e.givenAtMs) === startOfLocalDay(at));
    if (sameDay) {
      const plan = `Your plan: once a day at ${formatDailyTime(med.daily_at!)}.`;
      notices.push({
        kind: 'too_soon',
        text: earlier
          ? `A dose is already logged that day, at ${formatClock(sameDay.givenAtMs)}. ${plan}`
          : recentOther && sameDay.id === recentOther.id
            ? plan
            : `Already given today, at ${formatClock(sameDay.givenAtMs)}. ${plan}`,
      });
    }
  } else if (med.interval_hours != null && med.interval_hours > 0) {
    const gap = med.interval_hours * 3_600_000;
    const plan = `Your plan: every ${med.interval_hours} ${med.interval_hours === 1 ? 'hour' : 'hours'}.`;
    // The nearest dose on either side: an earlier time can also land just before a later dose.
    const before = earlier ? active.find((e) => e.givenAtMs <= at) : active[0];
    const after = earlier ? [...active].reverse().find((e) => e.givenAtMs > at) : undefined;
    if (before && Math.max(0, at - before.givenAtMs) < gap) {
      notices.push({
        kind: 'too_soon',
        // Who and when are already on the line above the notice; this says only how it compares.
        // When another caregiver's record is already named above, don't say "just now" a third time.
        text: earlier
          ? `The dose before was at ${formatClock(before.givenAtMs)}, ${formatDuration(at - before.givenAtMs)} earlier. ${plan}`
          : recentOther && before.id === recentOther.id
            ? plan
            : `Last dose was ${formatAgo(before.givenAtMs, nowMs)}. ${plan}`,
      });
    } else if (after && after.givenAtMs - at < gap) {
      notices.push({
        kind: 'too_soon',
        text: `${after.caregiver_name} logged a dose at ${formatClock(after.givenAtMs)}, ${formatDuration(after.givenAtMs - at)} after this time. ${plan}`,
      });
    }
  }

  if (med.max_doses_per_day != null && med.max_doses_per_day > 0) {
    const n = doseNumberIn24h(events, med.id, at);
    if (n > med.max_doses_per_day) {
      notices.push({
        kind: 'over_daily',
        text: `This would be dose ${n} in 24\u00a0hours. Your plan: up to ${med.max_doses_per_day} in 24\u00a0hours.`,
      });
    }
  }

  // Another of this child's medicines has the same ingredient and was given in the 24 hours around
  // this time. Said as a fact (which one, when, who); the app never adds the amounts up.
  const ing = INGREDIENTS.find((i) => i.key === med.ingredient);
  if (ing && args.medications) {
    const others = new Set(
      args.medications.filter((m) => m.id !== med.id && m.patient_id === med.patient_id && m.ingredient === ing.key).map((m) => m.id),
    );
    const near = events
      .filter((e) => e.status === 'given' && others.has(e.medication_id) && Math.abs(at - e.givenAtMs) < DAY_MS)
      .sort((a, b) => Math.abs(at - a.givenAtMs) - Math.abs(at - b.givenAtMs))[0];
    if (near) {
      const when = earlier || near.givenAtMs > at ? `at ${formatClock(near.givenAtMs)}` : formatAgo(near.givenAtMs, nowMs);
      notices.push({
        kind: 'same_ingredient',
        text: `${near.medication_name} also has ${ing.label.toLowerCase()}. ${near.caregiver_name} gave it ${when}.`,
      });
    }
  }

  if (Number.isFinite(enteredAmount) && enteredAmount !== med.dose_amount) {
    notices.push({
      kind: 'dose_differs',
      text: `You entered ${fmtDose(enteredAmount, med.dose_unit)}. Your plan: ${fmtDose(med.dose_amount, med.dose_unit)}.`,
    });
  }

  return notices;
}

/**
 * Spec S6: after two people log the same medicine within 5 minutes, both screens
 * keep showing it on the medicine card for a while (30 min).
 */
export function concurrentNotice(events: DoseEvent[], medicationId: string, myId: string, nowMs: number): string | null {
  const active = activeFor(events, medicationId).filter((e) => nowMs - e.givenAtMs < 30 * 60_000);
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.caregiver_id === b.caregiver_id) continue;
      if (Math.abs(a.givenAtMs - b.givenAtMs) >= ALSO_LOGGED_WINDOW_MS) continue;
      const other = a.caregiver_id === myId ? b : b.caregiver_id === myId ? a : null;
      if (other) return `${other.caregiver_name} also logged this ${formatAgo(other.givenAtMs, nowMs)}.`;
      return `${a.caregiver_name} and ${b.caregiver_name} both logged this within 5 min.`;
    }
  }
  return null;
}

/** "Next per your plan" time for the medicine card, or null when no interval is set. */
export function nextPerPlan(med: Medication, events: DoseEvent[], nowMs = Date.now()): number | null {
  const last = lastDose(events, med.id);
  if (isDaily(med)) {
    if (!last) return null;
    // Given today: tomorrow at the usual time. Not yet today: today's time, even once it has passed.
    const givenToday = last.givenAtMs >= startOfLocalDay(nowMs);
    return dailyTimeOn(nowMs, med.daily_at!, givenToday ? 1 : 0);
  }
  if (med.interval_hours == null) return null;
  if (!last) return null;
  return last.givenAtMs + med.interval_hours * 3_600_000;
}

/** Merge events by id so a re-sent dose never shows twice (S4 / AC8b). */
export function dedupeEvents(events: DoseEvent[]): DoseEvent[] {
  const byId = new Map<string, DoseEvent>();
  for (const e of events) {
    const prev = byId.get(e.id);
    // Prefer the server-confirmed copy over a pending local one.
    if (!prev || (prev.pending && !e.pending)) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => b.givenAtMs - a.givenAtMs);
}

export function p95(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1);
  return s[idx];
}

export interface UpNext {
  med: Medication;
  at: number;
  due: boolean;
}

/**
 * What the plan says comes next across every medicine, soonest first: plan times that just passed
 * lead, then the coming ones. A plan time missed by more than a whole interval is left out (the
 * medicine was stopped or forgotten), so one old medicine never sits at the top for days; its own
 * card still shows it. Only medicines on a schedule with an interval and a first dose count.
 */
export function upNext(meds: Medication[], events: DoseEvent[], nowMs: number): UpNext[] {
  const out: UpNext[] = [];
  for (const med of meds) {
    if (med.archived || med.emergency || med.schedule === 'as_needed') continue;
    const daily = isDaily(med);
    if (!daily && med.interval_hours == null) continue;
    const at = nextPerPlan(med, events, nowMs);
    if (at == null) continue;
    if (daily) {
      // Not given yesterday or today: stopped or forgotten, so it doesn't sit at the top for days.
      const last = lastDose(events, med.id)!;
      // The previous local midnight by the calendar, not -24 h: a day can be 23 or 25 hours.
      const y = new Date(startOfLocalDay(nowMs));
      y.setDate(y.getDate() - 1);
      if (last.givenAtMs < y.getTime()) continue;
    } else if (at <= nowMs - med.interval_hours! * 3_600_000) continue;
    out.push({ med, at, due: at <= nowMs });
  }
  return out.sort((a, b) => (a.due === b.due ? a.at - b.at : a.due ? -1 : 1));
}
