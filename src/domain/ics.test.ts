import { describe, expect, it } from 'vitest';
import { buildIcs, icsText, icsTime } from './ics';

describe('calendar reminder file', () => {
  it('writes UTC times', () => {
    expect(icsTime(Date.UTC(2026, 10, 30, 9, 5, 7))).toBe('20261130T090507Z');
  });
  it('escapes text', () => {
    expect(icsText('a, b; c\nd\\')).toBe('a\\, b\; c\\nd\\\\');
  });
  it('has one event with an alarm at its start, CRLF line ends', () => {
    const s = buildIcs({ uid: 'x1', startMs: Date.UTC(2026, 10, 30, 17), title: 'Amoxicillin for Mia', description: 'Check first' }, 0);
    expect(s).toContain('DTSTART:20261130T170000Z\r\n');
    expect(s).toContain('BEGIN:VALARM\r\nACTION:DISPLAY');
    expect(s).toContain('TRIGGER:PT0M');
    expect(s.split('BEGIN:VEVENT')).toHaveLength(2);
    expect(s.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('a daily reminder repeats at the phone’s own clock time', () => {
    const s = buildIcs({ uid: 'd', startMs: new Date(2026, 11, 13, 8).getTime(), title: 'Zyrtec', description: '', rrule: 'FREQ=DAILY' }, 0);
    expect(s).toContain('DTSTART:20261213T080000\r\n');
    expect(s).toContain('RRULE:FREQ=DAILY\r\n');
  });
  it('folds long lines', () => {
    const s = buildIcs({ uid: 'x', startMs: 0, title: 'T'.repeat(200), description: '' }, 0);
    for (const line of s.split('\r\n')) expect(line.length).toBeLessThanOrEqual(75);
  });
});
