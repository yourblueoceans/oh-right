import type { DoseUnit, ScheduleKind } from './types';
import { formatDailyTime } from './time';

/** The parts of a medicine's plan that change what a caregiver gives. */
export interface PlanFields {
  name: string;
  dose_amount: number;
  dose_unit: DoseUnit;
  interval_hours: number | null;
  max_doses_per_day: number | null;
  /** Older saved changes have no schedule recorded: then it isn't compared. */
  schedule?: ScheduleKind | null;
  /** Older saved changes have no emergency flag recorded: then it isn't compared. */
  emergency?: boolean;
  /** Older saved changes have no daily time recorded: read as "not once a day". */
  daily_at?: string | null;
}

export interface PlanDiff {
  what: string;
  from: string;
  to: string;
}

const every = (h: number | null) => (h == null ? 'not set' : `every ${h} h`);
const often = (f: PlanFields) => (f.daily_at ? `once a day at ${formatDailyTime(f.daily_at)}` : every(f.interval_hours));
const how = (k: ScheduleKind | null | undefined) => (k === 'scheduled' ? 'at set times' : k === 'as_needed' ? 'only when needed' : 'not set');
const upTo = (n: number | null) => (n == null ? 'not set' : `up to ${n} in 24 h`);

export function planDiffs(before: PlanFields, after: PlanFields): PlanDiff[] {
  const out: PlanDiff[] = [];
  if (before.name !== after.name) out.push({ what: 'Name', from: before.name, to: after.name });
  if (before.dose_amount !== after.dose_amount || before.dose_unit !== after.dose_unit)
    out.push({ what: 'Dose', from: `${before.dose_amount} ${before.dose_unit}`, to: `${after.dose_amount} ${after.dose_unit}` });
  if (often(before) !== often(after)) out.push({ what: 'Schedule', from: often(before), to: often(after) });
  // "For emergencies" is a way of giving too: it decides which group the card sits in.
  const em = before.emergency !== undefined && after.emergency !== undefined && before.emergency !== after.emergency;
  const sch = before.schedule !== undefined && after.schedule !== undefined && (before.schedule ?? null) !== (after.schedule ?? null);
  if (em || sch) {
    const use = (f: PlanFields) => (f.emergency ? 'for emergencies' : how(f.schedule));
    if (use(before) !== use(after)) out.push({ what: 'How to give', from: use(before), to: use(after) });
  }
  if (before.max_doses_per_day !== after.max_doses_per_day)
    out.push({ what: '24-hour limit', from: upTo(before.max_doses_per_day), to: upTo(after.max_doses_per_day) });
  return out;
}

/** How long the other phone keeps showing "Changed by ...". */
export const PLAN_CHANGE_SHOWN_MS = 48 * 3_600_000;
