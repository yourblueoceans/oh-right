import { describe, expect, it } from 'vitest';
import { planDiffs } from './plan';

const base = { name: 'Amoxicillin', dose_amount: 5, dose_unit: 'mL' as const, interval_hours: 8, max_doses_per_day: null };

describe('planDiffs', () => {
  it('is empty when nothing that changes the dose changed', () => {
    expect(planDiffs(base, { ...base })).toEqual([]);
  });
  it('lists dose, schedule and limit changes in plain words', () => {
    expect(planDiffs(base, { ...base, dose_amount: 7.5, interval_hours: null, max_doses_per_day: 3 })).toEqual([
      { what: 'Dose', from: '5 mL', to: '7.5 mL' },
      { what: 'Schedule', from: 'every 8 h', to: 'not set' },
      { what: '24-hour limit', from: 'not set', to: 'up to 3 in 24 h' },
    ]);
  });
  it('moving to once a day says the time', () => {
    expect(planDiffs(base, { ...base, interval_hours: null, daily_at: '08:00' })).toEqual([
      { what: 'Schedule', from: 'every 8 h', to: 'once a day at 8:00 AM' },
    ]);
    expect(planDiffs({ ...base, interval_hours: null, daily_at: '08:00' }, { ...base, interval_hours: null, daily_at: '08:00' })).toEqual([]);
  });
  it('changing how it is given is a plan change', () => {
    expect(planDiffs({ ...base, schedule: 'scheduled' }, { ...base, schedule: 'as_needed' })).toEqual([
      { what: 'How to give', from: 'at set times', to: 'only when needed' },
    ]);
    // An older saved change without a schedule doesn't count as one.
    expect(planDiffs(base, { ...base, schedule: 'as_needed' })).toEqual([]);
  });
  it('moving a medicine to "For emergencies" is a change of how it is given, and so is moving it back', () => {
    const daily = { ...base, schedule: 'scheduled' as const, emergency: false };
    const pen = { ...base, schedule: 'scheduled' as const, emergency: true };
    expect(planDiffs(daily, pen)).toEqual([{ what: 'How to give', from: 'at set times', to: 'for emergencies' }]);
    expect(planDiffs(pen, daily)).toEqual([{ what: 'How to give', from: 'for emergencies', to: 'at set times' }]);
    // An older saved change without the flag doesn't count as one.
    expect(planDiffs({ ...base, schedule: 'scheduled' }, pen)).toEqual([]);
  });
  it('a unit change is a dose change', () => {
    expect(planDiffs(base, { ...base, dose_unit: 'mg' })).toEqual([{ what: 'Dose', from: '5 mL', to: '5 mg' }]);
  });
});
