/**
 * A calendar file with one event and an alarm at its start. Opening it adds a reminder to the
 * phone's own calendar, which rings even when Oh Right! is closed (no server, free plan).
 */
export interface ReminderEvent {
  uid: string;
  startMs: number;
  title: string;
  description: string;
  url?: string;
  /** Repeat rule, e.g. "FREQ=DAILY" for a once-a-day medicine. */
  rrule?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 20261130T091500Z */
export function icsTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** 20261130T080000, the phone's own clock time ("floating"): a daily reminder stays at 8 AM across a clock change. */
export function icsLocalTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

/** RFC 5545 text escaping. */
export function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Lines longer than 75 octets are folded (approximated by characters; our text is short ASCII). */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
}

export function buildIcs(ev: ReminderEvent, nowMs: number): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Oh Right!//Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${ev.uid}@ohright`,
    `DTSTAMP:${icsTime(nowMs)}`,
    `DTSTART:${ev.rrule ? icsLocalTime(ev.startMs) : icsTime(ev.startMs)}`,
    `DTEND:${ev.rrule ? icsLocalTime(ev.startMs + 15 * 60_000) : icsTime(ev.startMs + 15 * 60_000)}`,
    ...(ev.rrule ? [`RRULE:${ev.rrule}`] : []),
    `SUMMARY:${icsText(ev.title)}`,
    `DESCRIPTION:${icsText(ev.description)}`,
    ...(ev.url ? [`URL:${ev.url}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(ev.title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
