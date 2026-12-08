/**
 * "In date, in place" for emergency medicines (EpiPen, rescue inhaler).
 * The date is the one printed on the box or pen: month and year. A label that says 03/2027
 * can be used through the end of March 2027.
 */

/** How early the home screen starts to mention an expiry date that is coming up. */
export const EXPIRY_SOON_DAYS = 60;

const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-03" (as an `<input type="month">` gives it), or null when empty or malformed. */
export function parseExpiry(s: string): { year: number; month: number } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;
  return { year, month };
}

/** "Mar 2027". */
export function formatExpiry(s: string): string {
  const e = parseExpiry(s);
  return e ? `${MONTHS[e.month - 1]} ${e.year}` : '';
}

/** The first moment the medicine is past its date: the start of the month after the printed one. */
export function expiryEndMs(s: string): number | null {
  const e = parseExpiry(s);
  return e ? new Date(e.year, e.month, 1).getTime() : null;
}

export type ReadyState = 'unset' | 'ok' | 'soon' | 'expired';

export interface Ready {
  state: ReadyState;
  /** The line the card shows: "In date until Mar 2027", "Expires Mar 2027", "Expired Feb 2026". */
  text: string;
  /** Days left, only while it is coming up ("in 45 days"). */
  daysLeft: number | null;
}

export function readiness(expires: string, now: number): Ready {
  const end = expiryEndMs(expires);
  if (end == null) return { state: 'unset', text: 'Expiry date not set', daysLeft: null };
  const label = formatExpiry(expires);
  if (end <= now) return { state: 'expired', text: `Expired ${label}`, daysLeft: null };
  const daysLeft = Math.ceil((end - now) / DAY_MS);
  if (daysLeft <= EXPIRY_SOON_DAYS) return { state: 'soon', text: `Expires ${label}`, daysLeft };
  // "Expires Mar 2028" reads more naturally than "In date until" (tester 12-08), and it is the same word
  // as the amber state; the color and the picture say which one it is.
  return { state: 'ok', text: `Expires ${label}`, daysLeft: null };
}

/**
 * How many emergency pens or inhalers are left where they're kept: the last count a parent saved,
 * minus every use logged after it (by when it was logged; undone uses don't count). Null when nobody counted.
 * Never below zero. Uses come from the recent records the app holds (the newest 300).
 */
export function onHandLeft(
  med: { id: string; on_hand: number | null; on_hand_at_ms: number | null },
  doses: { medication_id: string; status: string; givenAtMs: number; receivedAtMs: number | null }[],
): number | null {
  if (med.on_hand == null) return null;
  const since = med.on_hand_at_ms ?? 0;
  // A use counts down when it was logged after the count, even if it was logged as "earlier".
  const used = doses.filter((d) => d.medication_id === med.id && d.status !== 'undone' && (d.receivedAtMs ?? d.givenAtMs) > since).length;
  return Math.max(0, med.on_hand - used);
}
