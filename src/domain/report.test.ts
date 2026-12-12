import { describe, expect, it } from 'vitest';
import { buildReport, daysBetween } from './report';
import type { DoseEvent, Medication } from './types';

const H = 3_600_000;
const day0 = new Date(2026, 10, 20, 0, 0, 0).getTime();
const med = (over: Partial<Medication> = {}): Medication => ({
  id: 'amox', patient_id: 'mia', name: 'Amoxicillin', dose_amount: 5, dose_unit: 'mL', interval_hours: 8,
  max_doses_per_day: null, plan_note: '', archived: false, schedule: 'scheduled', last_change: null, form: null, strength: '', emergency: false, expires: '', place: '', purpose: '', ingredient: null, on_hand: null, on_hand_at_ms: null, daily_at: null, ...over,
});
let n = 0;
const dose = (atMs: number, over: Partial<DoseEvent> = {}): DoseEvent => ({
  id: `d${n++}`, patient_id: 'mia', medication_id: 'amox', medication_name: 'Amoxicillin', caregiver_id: 'mom',
  caregiver_name: 'Mom', dose_amount: 5, dose_unit: 'mL', givenAtMs: atMs, receivedAtMs: atMs, source: 'button',
  sticker_id: null, status: 'given', undoneAtMs: null, undone_by: null, undone_by_name: null, restoredAtMs: null, restored_by_name: null, notices_shown: [], note: '', timeChangedAtMs: null, time_changed_by_name: null, givenAtBeforeMs: null,
  pending: false, ...over,
});

describe('report', () => {
  it('lists every day in the range, inclusive', () => {
    expect(daysBetween(day0 + 5 * H, day0 + 2 * 24 * H + H)).toHaveLength(3);
  });

  it('counts given doses per day and per person; undone ones are counted apart', () => {
    const ev = [dose(day0 + 8 * H), dose(day0 + 16 * H, { caregiver_id: 'dad', caregiver_name: 'Dad' }), dose(day0 + 23 * H, { status: 'undone' })];
    const [r] = buildReport([med()], ev, day0, day0 + 2 * 24 * H - 1);
    expect(r.given).toHaveLength(2);
    expect(r.undone).toBe(1);
    expect(r.days.map((d) => d.count)).toEqual([2, 0]);
    expect(r.daysWithDose).toBe(1);
    expect(r.byPerson.map((p) => [p.name, p.count])).toEqual([['Mom', 1], ['Dad', 1]]);
  });

  it('finds gaps more than an hour past the plan, only for medicines given at set times', () => {
    const ev = [dose(day0 + 1 * H), dose(day0 + 9.5 * H), dose(day0 + 23 * H)];
    expect(buildReport([med()], ev, day0, day0 + 24 * H)[0].longGaps).toEqual([
      { afterMs: day0 + 9.5 * H, untilMs: day0 + 23 * H, hours: 13.5 },
    ]);
    expect(buildReport([med({ schedule: 'as_needed' })], ev, day0, day0 + 24 * H)[0].longGaps).toBeNull();
  });

  it('marks days over the daily limit the caregiver set', () => {
    const ev = [dose(day0 + H), dose(day0 + 2 * H), dose(day0 + 3 * H)];
    expect(buildReport([med({ max_doses_per_day: 2 })], ev, day0, day0 + 24 * H)[0].daysOverLimit).toEqual([day0]);
  });

  it('a hidden medicine shows only when it has records in the range', () => {
    expect(buildReport([med({ archived: true })], [], day0, day0 + H)).toHaveLength(0);
  });
});
