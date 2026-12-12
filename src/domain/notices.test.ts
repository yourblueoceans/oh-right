import { describe, expect, it } from 'vitest';
import { computeNotices, concurrentNotice, dedupeEvents, doseNumberIn24h, dosesIn24h, dosesOnDay, dosesToday, isDaily, nextPerPlan, p95, upNext } from './notices';
import type { DoseEvent, Medication } from './types';

const H = 3_600_000;
const MIN = 60_000;
// 2026-11-26 15:00 local
const NOW = new Date(2026, 10, 26, 15, 0, 0).getTime();

const amox: Medication = {
  on_hand: null,
  on_hand_at_ms: null,
  daily_at: null,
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
  ingredient: null,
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

  it('over_daily counts the last 24 hours, not since midnight, and ignores undone records', () => {
    const today0 = new Date(2026, 10, 26, 0, 30).getTime();
    const events = [
      ev({ givenAtMs: new Date(2026, 10, 25, 23, 0).getTime() }), // yesterday
      ev({ givenAtMs: today0 }),
      ev({ givenAtMs: today0 + 4 * H }),
      ev({ givenAtMs: today0 + 5 * H, status: 'undone' }),
      ev({ givenAtMs: today0 + 9 * H }), // 9:30 → 5.5 h ago
    ];
    expect(dosesToday(events, 'amox', NOW)).toBe(3);
    // Yesterday 11 PM is 16 hours ago: it still counts toward "in 24 hours".
    expect(dosesIn24h(events, 'amox', NOW)).toBe(4);
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: NOW, myId: 'mom', enteredAmount: 250 });
    expect(kinds(r)).toEqual(['over_daily']);
    expect(r[0].text).toBe('This would be dose 5 in 24\u00a0hours. Your plan: up to 3 in 24\u00a0hours.');
  });

  it('over_daily at 1 AM still sees the evening doses a midnight reset would hide', () => {
    const oneAm = new Date(2026, 10, 27, 1, 0).getTime();
    const events = [19, 21, 23].map((h) => ev({ givenAtMs: new Date(2026, 10, 26, h, 0).getTime() }));
    expect(dosesToday(events, 'amox', oneAm)).toBe(0);
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: oneAm, myId: 'mom', enteredAmount: 250 });
    expect(kinds(r)).toEqual(['over_daily']);
  });

  it('a dose more than 24 hours ago no longer counts', () => {
    const events = [ev({ givenAtMs: NOW - 25 * H }), ev({ givenAtMs: NOW - 26 * H }), ev({ givenAtMs: NOW - 27 * H })];
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: NOW, myId: 'mom', enteredAmount: 250 });
    expect(r).toEqual([]);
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

  it('counts the 24 hours around the chosen time, later doses too', () => {
    // An earlier dose slots in between: two before it and one after it fall in one 24-hour stretch.
    const at = NOW - 10 * H;
    const events = [ev({ givenAtMs: at - 20 * H }), ev({ givenAtMs: at - 2 * H }), ev({ givenAtMs: at + 3 * H })];
    expect(doseNumberIn24h(events, 'amox', at)).toBe(4);
    const r = computeNotices({ medication: { ...amox, interval_hours: null }, events, nowMs: NOW, myId: 'me', enteredAmount: 250, givenAtMs: at });
    const daily = r.find((x) => x.kind === 'over_daily');
    expect(daily?.text).toBe('This would be dose 4 in 24\u00a0hours. Your plan: up to 3 in 24\u00a0hours.');
  });

  it('a 24-hour stretch is counted once, not the doses on both sides added up', () => {
    const at = NOW - 10 * H;
    // 23 h before and 23 h after: 46 hours apart, never in the same 24 hours.
    const events = [ev({ givenAtMs: at - 23 * H }), ev({ givenAtMs: at + 9 * H })];
    expect(doseNumberIn24h(events, 'amox', at)).toBe(2);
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

describe('same_ingredient', () => {
  const tylenol: Medication = { ...noPlan, id: 'tyl', name: "Children's Tylenol", ingredient: 'acetaminophen' };
  const cold: Medication = { ...noPlan, id: 'cold', name: 'Cold & Cough', ingredient: 'acetaminophen' };
  const motrin: Medication = { ...noPlan, id: 'mot', name: 'Motrin', ingredient: 'ibuprofen' };
  const sibling: Medication = { ...cold, id: 'cold2', patient_id: 'leo' };
  const meds = [tylenol, cold, motrin, sibling];

  it("says when another of the child's medicines with the same ingredient was given", () => {
    const events = [ev({ medication_id: 'cold', medication_name: 'Cold & Cough', givenAtMs: NOW - 2 * H, caregiver_name: 'Sam' })];
    const r = computeNotices({ medication: tylenol, events, nowMs: NOW, myId: 'me', enteredAmount: 5, medications: meds });
    expect(kinds(r)).toEqual(['same_ingredient']);
    expect(r[0].text).toBe('Cold & Cough also has acetaminophen. Sam gave it 2 h ago.');
  });

  it('ignores other ingredients, other children, the same medicine, undone records and doses over 24 hours ago', () => {
    const events = [
      ev({ medication_id: 'mot', givenAtMs: NOW - 1 * H }),
      ev({ medication_id: 'cold2', givenAtMs: NOW - 1 * H, patient_id: 'leo' }),
      ev({ medication_id: 'tyl', givenAtMs: NOW - 1 * H }),
      ev({ medication_id: 'cold', givenAtMs: NOW - 1 * H, status: 'undone' }),
      ev({ medication_id: 'cold', givenAtMs: NOW - 25 * H }),
    ];
    const r = computeNotices({ medication: tylenol, events, nowMs: NOW, myId: 'me', enteredAmount: 5, medications: meds });
    expect(r).toEqual([]);
  });

  it('says nothing when the medicine has no ingredient marked', () => {
    const events = [ev({ medication_id: 'cold', givenAtMs: NOW - 1 * H })];
    const r = computeNotices({ medication: { ...tylenol, ingredient: null }, events, nowMs: NOW, myId: 'me', enteredAmount: 5, medications: meds });
    expect(r).toEqual([]);
  });

  it('for an earlier time, names the clock time of the nearest one', () => {
    const events = [ev({ medication_id: 'cold', medication_name: 'Cold & Cough', givenAtMs: NOW - 1 * H, caregiver_name: 'Sam' })];
    const r = computeNotices({ medication: tylenol, events, nowMs: NOW, myId: 'me', enteredAmount: 5, givenAtMs: NOW - 3 * H, medications: meds });
    expect(r[0].text).toBe('Cold & Cough also has acetaminophen. Sam gave it at 2:00 PM.');
  });
});

describe('once a day (tester 12-10)', () => {
  // A daily allergy medicine given at 8 AM. NOW is 3 PM.
  const zyr: Medication = { ...amox, id: 'zyr', name: 'Zyrtec', dose_amount: 5, dose_unit: 'mL', interval_hours: null, max_doses_per_day: null, daily_at: '08:00' };
  const at = (dayOffset: number, h: number, m = 0) => {
    const d = new Date(NOW);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.getTime();
  };
  const z = (t: number, who = 'Sam') => ev({ medication_id: 'zyr', medication_name: 'Zyrtec', givenAtMs: t, caregiver_name: who, caregiver_id: who });

  it('is only on a schedule, never for emergencies or as needed', () => {
    expect(isDaily(zyr)).toBe(true);
    expect(isDaily({ ...zyr, emergency: true })).toBe(false);
    expect(isDaily({ ...zyr, schedule: 'as_needed' })).toBe(false);
    expect(isDaily({ ...zyr, daily_at: null })).toBe(false);
    expect(isDaily({ ...zyr, daily_at: '8am' })).toBe(false);
  });

  it('next is tomorrow once given today, today until then', () => {
    expect(nextPerPlan(zyr, [z(at(0, 8, 5))], NOW)).toBe(at(1, 8));
    expect(nextPerPlan(zyr, [z(at(-1, 8, 30))], NOW)).toBe(at(0, 8));
    expect(nextPerPlan(zyr, [], NOW)).toBeNull();
  });

  it('a dose a little earlier than yesterday’s is not "too soon"', () => {
    const r = computeNotices({ medication: zyr, events: [z(at(-1, 8, 30))], nowMs: at(0, 7, 50), myId: 'me', enteredAmount: 5 });
    expect(r).toEqual([]);
  });

  it('a second dose on the same day is said once, as a fact', () => {
    const r = computeNotices({ medication: zyr, events: [z(at(0, 8, 2))], nowMs: NOW, myId: 'me', enteredAmount: 5 });
    expect(kinds(r)).toEqual(['too_soon']);
    expect(r[0].text).toBe('Already given today, at 8:02 AM. Your plan: once a day at 8:00 AM.');
  });

  it('for an earlier time, looks at that day', () => {
    const r = computeNotices({ medication: zyr, events: [z(at(-1, 9))], nowMs: NOW, myId: 'me', enteredAmount: 5, givenAtMs: at(-1, 20) });
    expect(r[0].text).toBe('A dose is already logged that day, at 9:00 AM. Your plan: once a day at 8:00 AM.');
  });

  it('shows in up next until it has been missed for a whole day', () => {
    expect(upNext([zyr], [z(at(-1, 8))], NOW)).toEqual([{ med: zyr, at: at(0, 8), due: true }]);
    expect(upNext([zyr], [z(at(0, 8))], NOW)).toEqual([{ med: zyr, at: at(1, 8), due: false }]);
    expect(upNext([zyr], [z(at(-3, 8))], NOW)).toEqual([]);
  });
});
