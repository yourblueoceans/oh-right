import { describe, expect, it } from 'vitest';
import { expiryEndMs, formatExpiry, onHandLeft, parseExpiry, readiness } from './ready';

describe('ready (in date, in place)', () => {
  it('reads the month and year printed on the box', () => {
    expect(parseExpiry('2027-03')).toEqual({ year: 2027, month: 3 });
    expect(parseExpiry('')).toBeNull();
    expect(parseExpiry('2027-13')).toBeNull();
    expect(parseExpiry('03/2027')).toBeNull();
    expect(formatExpiry('2027-03')).toBe('Mar 2027');
  });

  it('is in date through the end of the printed month', () => {
    const end = expiryEndMs('2027-03')!;
    expect(end).toBe(new Date(2027, 3, 1).getTime());
    expect(readiness('2027-03', end - 1).state).toBe('soon');
    expect(readiness('2027-03', end)).toEqual({ state: 'expired', text: 'Expired Mar 2027', daysLeft: null });
  });

  it('mentions a date coming up within 60 days, and is quiet before that', () => {
    const end = expiryEndMs('2027-03')!;
    expect(readiness('2027-03', end - 45 * 86_400_000)).toEqual({ state: 'soon', text: 'Expires Mar 2027', daysLeft: 45 });
    expect(readiness('2027-03', end - 61 * 86_400_000)).toEqual({ state: 'ok', text: 'Expires Mar 2027', daysLeft: null });
    expect(readiness('', end).state).toBe('unset');
  });
});

describe('onHandLeft', () => {
  const med = { id: 'epi', on_hand: 2, on_hand_at_ms: 1000 };
  const use = (receivedAtMs: number, status = 'given') => ({ medication_id: 'epi', status, givenAtMs: 0, receivedAtMs });
  it('counts down for each use logged after the count, never below zero', () => {
    expect(onHandLeft(med, [])).toBe(2);
    expect(onHandLeft(med, [use(500), use(2000)])).toBe(1);
    expect(onHandLeft(med, [use(2000), use(3000), use(4000)])).toBe(0);
    expect(onHandLeft(med, [use(2000, 'undone')])).toBe(2);
    expect(onHandLeft({ ...med, on_hand: null }, [use(2000)])).toBeNull();
  });
});
