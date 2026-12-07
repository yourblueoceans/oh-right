import { describe, expect, it } from 'vitest';
import { computeNotices, concurrentNotice, dedupeEvents, dosesOnDay, dosesToday, nextPerPlan, p95, upNext } from './notices';
import type { DoseEvent, Medication } from './types';

const H = 3_600_000;
const MIN = 60_000;
// 2026-11-26 15:00 local
const NOW = new Date(2026, 10, 26, 15, 0, 0).getTime();

const amox: Medication = {
  id: 'amox',
  patient_id: 'mia',
  name: 'Amoxicillin',
  dose_amount: 250,
  dose_unit: 'mg',
  interval_hours: 8,
  max_doses_per_day: 3,
  plan_note: '',
  archived: false,
  schedule: 'scheduled',
  last_change: null,
  form: null,
  strength: '',
  emergency: false,
  expires: '',
  place: '',
  purpose: '',
};
const noPlan: Medication = { ...amox, id: 'tyl', name: "Children's Tylenol", dose_amount: 5, dose_unit: 'mL', interval_hours: null, max_doses_per_day: null };

let n = 0;
function ev(p: Partial<DoseEvent> & { givenAtMs: number }): DoseEvent {
  n++;
  return {
    id: `e${n}`,
    patient_id: 'mia',
    medication_id: 'amox',
    medication_name: 'Amoxicillin',
    caregiver_id: 'dad',
    caregiver_name: 'Dad',
    dose_amount: 250,
    dose_unit: 'mg',
    receivedAtMs: null,
    source: 'button',
    sticker_id: null,
    status: 'given',
    undoneAtMs: null,
    undone_by: null,
    undone_by_name: null,
    restoredAtMs: null,
    restored_by_name: null,
    notices_shown: [],
    note: '',
    timeChangedAtMs: null,
    time_changed_by_name: null,
    givenAtBeforeMs: null,
    pending: false,
    ...p,
  };
}

const kinds = (xs: { kind: string }[]) => xs.map((x) => x.kind).sort();

describe('computeNotices', () => {
  it('shows nothing when the last dose is outside the interval and under the daily max', () => {
    const events = [ev({ givenAtMs: NOW - 9 * H })];
    expect(computeNotices({ medication: amox, events, nowMs: NOW, myId: 'mom', enteredAmount: 250 })).toEqual([]);
  });

  it('too_soon when the parent-entered interval has not passed, with the plan in the text', () => {
    const events = [ev({ givenAtMs: NOW - (3 * H + 50 * MIN) })];
    const r = computeNotices({ medication: amox, events, nowMs: NOW, myId: 'mom', enteredAmount: 250 });
    expect(kinds(r)).toEqual(['too_soon']);
    expect(r[0].text).toBe('Last dose was 3 h 50 min ago. Your plan: every 8 hours.');
  });

  it('over_daily counts only today (local midnight) and ignores undone records', () => {
    const today0 = new Date(2026, 10, 26, 0, 30).getTime();
    const events = [
      ev({ givenAtMs: new Date(2026, 10, 25, 23, 0).getTime() }), // yesterday
      ev({ givenAtMs: today0 }),
      ev({ givenAtMs: today0 + 4 * H }),
      ev({ givenAtMs: today0 + 5 * H, status: 'undone' }),
      ev({ givenAtMs: today0 + 9 * H }), // 9:30 → 5.5 h ago
    ];
    expect(dosesToday(events, 'amox', NOW)).toBe(3);
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: NOW, myId: 'mom', enteredAmount: 250 });
    expect(kinds(r)).toEqual(['over_daily']);
    expect(r[0].text).toBe('This would be dose 4 today. Your plan: up to 3 a day.');
  });

  it('never shows interval/daily notices when the plan is empty (AC6)', () => {
    const events = Array.from({ length: 10 }, (_, i) => ev({ medication_id: 'tyl', givenAtMs: NOW - (i + 10) * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' }));
    const r = computeNotices({ medication: noPlan, events, nowMs: NOW, myId: 'mom', enteredAmount: 5 });
    expect(r).toEqual([]);
  });

  it('dose_differs when the entered dose is not the plan dose (AC7)', () => {
    const r = computeNotices({ medication: noPlan, events: [], nowMs: NOW, myId: 'mom', enteredAmount: 10 });
    expect(kinds(r)).toEqual(['dose_differs']);
    expect(r[0].text).toBe('You entered 10 mL. Your plan: 5 mL.');
  });

  it('also_logged when another caregiver logged the same medicine within 5 minutes (S6)', () => {
    const events = [ev({ medication_id: 'tyl', givenAtMs: NOW - 1 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' })];
    const r = computeNotices({ medication: noPlan, events, nowMs: NOW, myId: 'dad', enteredAmount: 5 });
    expect(kinds(r)).toEqual(['also_logged']);
    expect(r[0].text).toBe('Mom logged this 1 min ago.');
  });

  it('too_soon names only the plan when the also-logged record above already says when', () => {
    const events = [ev({ medication_id: 'amox', givenAtMs: NOW - 1 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' })];
    const med = { ...noPlan, id: 'amox', interval_hours: 8 };
    const r = computeNotices({ medication: med, events, nowMs: NOW, myId: 'dad', enteredAmount: 5 });
    expect(kinds(r)).toEqual(['also_logged', 'too_soon']);
    expect(r[1].text).toBe('Your plan: every 8 hours.');
  });

  it('also_logged ignores my own records and records older than 5 minutes', () => {
    const events = [
      ev({ medication_id: 'tyl', givenAtMs: NOW - 1 * MIN, caregiver_id: 'dad' }),
      ev({ medication_id: 'tyl', givenAtMs: NOW - 6 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' }),
    ];
    expect(computeNotices({ medication: noPlan, events, nowMs: NOW, myId: 'dad', enteredAmount: 5 })).toEqual([]);
  });

  it('wording never judges safety', () => {
    const events = [ev({ givenAtMs: NOW - 1 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' }), ev({ givenAtMs: NOW - 2 * H }), ev({ givenAtMs: NOW - 4 * H })];
    const r = computeNotices({ medication: amox, events, nowMs: NOW, myId: 'dad', enteredAmount: 500 });
    expect(kinds(r)).toEqual(['also_logged', 'dose_differs', 'over_daily', 'too_soon']);
    for (const x of r) expect(x.text.toLowerCase()).not.toMatch(/unsafe|overdose|do not give|wait until|danger/);
  });
});

describe('concurrentNotice', () => {
  it('both screens see the other person after near-simultaneous logs', () => {
    const events = [
      ev({ givenAtMs: NOW - 2 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom' }),
      ev({ givenAtMs: NOW - 1 * MIN, caregiver_id: 'dad', caregiver_name: 'Dad' }),
    ];
    expect(concurrentNotice(events, 'amox', 'dad', NOW)).toBe('Mom also logged this 2 min ago.');
    expect(concurrentNotice(events, 'amox', 'mom', NOW)).toBe('Dad also logged this 1 min ago.');
    expect(concurrentNotice(events, 'amox', 'grandma', NOW)).toContain('both logged');
  });

  it('is quiet when one of them was undone', () => {
    const events = [
      ev({ givenAtMs: NOW - 2 * MIN, caregiver_id: 'mom', caregiver_name: 'Mom', status: 'undone' }),
      ev({ givenAtMs: NOW - 1 * MIN }),
    ];
    expect(concurrentNotice(events, 'amox', 'dad', NOW)).toBeNull();
  });
});

describe('idempotency & helpers', () => {
  it('dedupeEvents keeps one copy per id and prefers the confirmed one (AC8b)', () => {
    const a = ev({ givenAtMs: NOW - MIN, pending: true });
    const b = { ...a, pending: false };
    const c = ev({ givenAtMs: NOW });
    const r = dedupeEvents([a, c, b, a]);
    expect(r.map((x) => x.id)).toEqual([c.id, a.id]);
    expect(r[1].pending).toBe(false);
  });

  it('nextPerPlan only exists with an interval', () => {
    const events = [ev({ givenAtMs: NOW - H })];
    expect(nextPerPlan(amox, events)).toBe(NOW + 7 * H);
    expect(nextPerPlan({ ...amox, interval_hours: null }, events)).toBeNull();
  });

  it('p95', () => {
    expect(p95([])).toBeNull();
    expect(p95(Array.from({ length: 20 }, (_, i) => i + 1))).toBe(19);
  });
});

describe('computeNotices for an earlier time ("forgot to log it")', () => {
  it('compares with the dose before that time, not the latest one', () => {
    const events = [ev({ givenAtMs: NOW - 1 * H, caregiver_id: 'me' }), ev({ givenAtMs: NOW - 12 * H, caregiver_id: 'me' })];
    // 9 h after the 12-h-ago dose and 2 h before the 1-h-ago one: closer than 8 h to the later dose.
    const r = computeNotices({ medication: amox, events, nowMs: NOW, myId: 'me', enteredAmount: 250, givenAtMs: NOW - 3 * H });
    expect(kinds(r)).toEqual(['too_soon']);
    expect(r[0].text).toBe('Dad logged a dose at 2:00 PM, 2 h after this time. Your plan: every 8 hours.');
  });

  it('no gap notice when the earlier time fits the plan on both sides', () => {
    const events = [ev({ givenAtMs: NOW - 20 * H, caregiver_id: 'me' })];
    const r = computeNotices({ medication: amox, events, nowMs: NOW, myId: 'me', enteredAmount: 250, givenAtMs: NOW - 10 * H });
    expect(r.find((x) => x.kind === 'too_soon')).toBeUndefined();
  });

  it('counts the day of the chosen time for the daily plan', () => {
    const y = NOW - 24 * H; // yesterday 15:00
    const events = [ev({ givenAtMs: y - 6 * H }), ev({ givenAtMs: y - 3 * H }), ev({ givenAtMs: y + 2 * H })];
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: NOW, myId: 'me', enteredAmount: 250, givenAtMs: y + 6 * H });
    const daily = r.find((x) => x.kind === 'over_daily');
    expect(daily?.text).toBe('This would be dose 4 that day. Your plan: up to 3 a day.');
  });

  it('also_logged looks around the chosen time', () => {
    const events = [ev({ givenAtMs: NOW - 2 * H + 2 * MIN, medication_id: 'tyl', caregiver_id: 'dad', caregiver_name: 'Dad' })];
    const r = computeNotices({ medication: noPlan, events, nowMs: NOW, myId: 'me', enteredAmount: 5, givenAtMs: NOW - 2 * H });
    expect(kinds(r)).toEqual(['also_logged']);
  });
});

describe('dosesOnDay', () => {
  it('ends at the next local midnight, also on a 25-hour day', () => {
    // Uses the machine's zone; in a zone with DST, Nov 1 2026 has 25 hours.
    const day = new Date(2026, 10, 1, 12, 0, 0).getTime();
    const lastMinute = new Date(2026, 10, 1, 23, 59, 0).getTime();
    const nextDay = new Date(2026, 10, 2, 0, 1, 0).getTime();
    const events = [ev({ givenAtMs: lastMinute }), ev({ givenAtMs: nextDay })];
    expect(dosesOnDay(events, 'amox', day)).toBe(1);
  });
});

describe('upNext', () => {
  const cet: Medication = { ...amox, id: 'cet', name: 'Cetirizine', interval_hours: 24, max_doses_per_day: 1 };
  const ibu: Medication = { ...amox, id: 'ibu', name: 'Ibuprofen', interval_hours: 6, schedule: 'as_needed' };
  const epi: Medication = { ...amox, id: 'epi', name: 'EpiPen', emergency: true };

  it('puts the soonest plan time first, whichever medicine was given last', () => {
    const events = [ev({ givenAtMs: NOW - 1 * H }), ev({ medication_id: 'cet', givenAtMs: NOW - 20 * H })];
    expect(upNext([amox, cet], events, NOW).map((x) => [x.med.id, x.due])).toEqual([
      ['cet', false],
      ['amox', false],
    ]);
  });

  it('a plan time that just passed leads, and moves on once that medicine is given', () => {
    const before = [ev({ givenAtMs: NOW - 9 * H }), ev({ medication_id: 'cet', givenAtMs: NOW - 2 * H })];
    expect(upNext([amox, cet], before, NOW)[0]).toMatchObject({ med: { id: 'amox' }, due: true });
    const after = [...before, ev({ givenAtMs: NOW - 1 * MIN })];
    expect(upNext([amox, cet], after, NOW).map((x) => [x.med.id, x.due])).toEqual([
      ['amox', false],
      ['cet', false],
    ]);
  });

  it('leaves out a medicine missed by more than a whole interval, as-needed and emergency ones', () => {
    const events = [
      ev({ givenAtMs: NOW - 17 * H }),
      ev({ medication_id: 'cet', givenAtMs: NOW - 2 * H }),
      ev({ medication_id: 'ibu', givenAtMs: NOW - 1 * H }),
      ev({ medication_id: 'epi', givenAtMs: NOW - 1 * H }),
    ];
    expect(upNext([amox, cet, ibu, epi], events, NOW).map((x) => x.med.id)).toEqual(['cet']);
  });
});
