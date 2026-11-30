import type { DoseEvent, Medication } from './types';
import { startOfLocalDay } from './time';

const HOUR = 3_600_000;
/** A gap counts as "longer than your plan" when it runs more than this past the plan interval. */
export const LATE_GRACE_MS = HOUR;

export interface Gap {
  /** The dose before the gap. */
  afterMs: number;
  /** The dose that ended it. */
  untilMs: number;
  hours: number;
}

export interface MedReport {
  med: Medication;
  given: DoseEvent[]; // oldest first
  undone: number;
  byPerson: Array<{ id: string; name: string; count: number }>;
  /** Local-midnight ms of each day in the range, oldest first, with that day's count. */
  days: Array<{ dayMs: number; count: number }>;
  daysWithDose: number;
  /** Only for "at set times" medicines with an interval. */
  longGaps: Gap[] | null;
  /** Only when a daily limit is set. */
  daysOverLimit: number[] | null;
}

/** Local midnights from `fromMs`'s day to `toMs`'s day, inclusive. */
export function daysBetween(fromMs: number, toMs: number): number[] {
  const out: number[] = [];
  const d = new Date(startOfLocalDay(fromMs));
  const end = startOfLocalDay(toMs);
  while (d.getTime() <= end) {
    out.push(d.getTime());
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * A summary per medicine, from caregivers' own records, measured against the plan they
 * entered. Facts only: counts, gaps and days over their own limit, never "should have".
 */
export function buildReport(meds: Medication[], events: DoseEvent[], fromMs: number, toMs: number): MedReport[] {
  const days = daysBetween(fromMs, toMs);
  const inRange = events.filter((e) => e.givenAtMs >= fromMs && e.givenAtMs <= toMs);
  return meds
    .map((med) => {
      const mine = inRange.filter((e) => e.medication_id === med.id);
      const given = mine.filter((e) => e.status === 'given').sort((a, b) => a.givenAtMs - b.givenAtMs);
      const per = new Map<number, number>();
      for (const e of given) per.set(startOfLocalDay(e.givenAtMs), (per.get(startOfLocalDay(e.givenAtMs)) ?? 0) + 1);
      const people = new Map<string, { id: string; name: string; count: number }>();
      for (const e of given) {
        const p = people.get(e.caregiver_id) ?? { id: e.caregiver_id, name: e.caregiver_name, count: 0 };
        p.count++;
        people.set(e.caregiver_id, p);
      }
      let longGaps: Gap[] | null = null;
      if (med.schedule === 'scheduled' && med.interval_hours != null) {
        const limit = med.interval_hours * HOUR + LATE_GRACE_MS;
        longGaps = [];
        for (let i = 1; i < given.length; i++) {
          const gap = given[i].givenAtMs - given[i - 1].givenAtMs;
          if (gap > limit) longGaps.push({ afterMs: given[i - 1].givenAtMs, untilMs: given[i].givenAtMs, hours: gap / HOUR });
        }
      }
      const daysOverLimit =
        med.max_doses_per_day != null ? days.filter((d) => (per.get(d) ?? 0) > med.max_doses_per_day!) : null;
      return {
        med,
        given,
        undone: mine.length - given.length,
        byPerson: [...people.values()].sort((a, b) => b.count - a.count),
        days: days.map((d) => ({ dayMs: d, count: per.get(d) ?? 0 })),
        daysWithDose: per.size,
        longGaps,
        daysOverLimit,
      };
    })
    .filter((r) => r.given.length > 0 || r.undone > 0 || !r.med.archived);
}
