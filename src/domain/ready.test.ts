import { describe, expect, it } from 'vitest';
import { expiryEndMs, formatExpiry, parseExpiry, readiness } from './ready';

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
    expect(readiness('2027-03', end - 61 * 86_400_000)).toEqual({ state: 'ok', text: 'In date until Mar 2027', daysLeft: null });
    expect(readiness('', end).state).toBe('unset');
  });
});
