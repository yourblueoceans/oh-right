/**
 * School handoff: what the school should have from you this school year (medicine, forms,
 * copies of the plan), and for each one, who at school took it and when.
 *
 * It answers the question a school asks in October: "We never got an EpiPen for him."
 * The record is the name of the person who took it, the day, and which caregiver handed it over.
 * No doses here: a medicine item is the medicine's name only.
 */
import type { Medication } from './types';
import { formatClock } from './time';

export type HandoffKind = 'medicine' | 'form' | 'copy' | 'other';
export const HANDOFF_KINDS: HandoffKind[] = ['medicine', 'form', 'copy', 'other'];
export const HANDOFF_LABEL_MAX = 60;
export const HANDOFF_TO_MAX = 40;

export interface Handoff {
  id: string;
  patient_id: string;
  /** "2026-27": the school year the item belongs to. */
  school_year: string;
  label: string;
  kind: HandoffKind;
  /** For a medicine item, the medicine it is (so its expiry date can be shown). */
  medication_id: string | null;
  addedAtMs: number;
  /** Taken off the list (only possible before it was handed over). */
  removed: boolean;
  handed: {
    /** Who at school took it, as the caregiver wrote it ("Nurse Kim"). */
    to: string;
    atMs: number;
    by_id: string;
    by_name: string;
  } | null;
  /** The last time a handoff was taken back, so the other caregiver can see it happened. */
  undone: { by_name: string; atMs: number } | null;
  /** Local only: not yet confirmed by the server. */
  pending: boolean;
}

/** A new school year starts on Aug 1 (US schools start mid-August to early September). */
const YEAR_START_MONTH = 7; // August, 0-based

export function schoolYear(ms: number): string {
  const d = new Date(ms);
  const start = d.getMonth() >= YEAR_START_MONTH ? d.getFullYear() : d.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** "2026–27" with an en dash, for display. */
export function schoolYearLabel(year: string): string {
  return year.replace('-', '–');
}

export function previousSchoolYear(year: string): string {
  const start = Number(year.slice(0, 4)) - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** Aug 1 of the year's first calendar year, local time. Handoffs can't be dated before it. */
export function schoolYearStartMs(year: string): number {
  return new Date(Number(year.slice(0, 4)), YEAR_START_MONTH, 1).getTime();
}

/** The things most US schools ask for each year for a child with a severe allergy or asthma. */
export const USUAL_FORMS = ['Allergy action plan', 'Medicine authorization form', 'Self-carry form'];
export const USUAL_COPIES = ['Plan for the teacher', 'Plan for the bus', 'Plan for after-school care'];

export interface Suggestion {
  label: string;
  kind: HandoffKind;
  medication_id: string | null;
}

export interface SuggestionGroup {
  title: string;
  items: Suggestion[];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The chips to tap: the child's emergency medicines by name, then forms and copies of the plan.
 * Anything already on this year's list is left out, so the chips shrink as the list grows.
 */
export function suggestions(emergencyMeds: Medication[], onList: Handoff[]): SuggestionGroup[] {
  const meds: Suggestion[] = emergencyMeds.map((m) => ({ label: m.name, kind: 'medicine', medication_id: m.id }));
  if (meds.length === 0) meds.push({ label: 'Auto-injector', kind: 'medicine', medication_id: null });
  if (!meds.some((m) => /antihistamine|benadryl|cetirizine|zyrtec|diphenhydramine/i.test(m.label)))
    meds.push({ label: 'Antihistamine', kind: 'medicine', medication_id: null });
  const groups: SuggestionGroup[] = [
    { title: 'Medicine', items: meds },
    { title: 'Forms', items: USUAL_FORMS.map((label) => ({ label, kind: 'form', medication_id: null })) },
    { title: 'Copies of the plan', items: USUAL_COPIES.map((label) => ({ label, kind: 'copy', medication_id: null })) },
  ];
  const taken = (s: Suggestion) =>
    onList.some((h) => (s.medication_id && h.medication_id === s.medication_id) || same(h.label, s.label));
  return groups.map((g) => ({ ...g, items: g.items.filter((s) => !taken(s)) })).filter((g) => g.items.length > 0);
}

/** This year's items for one child, in the order they were added. */
export function yearList(all: Handoff[], patientId: string, year: string): Handoff[] {
  return all
    .filter((h) => h.patient_id === patientId && h.school_year === year && !h.removed)
    .sort((a, b) => a.addedAtMs - b.addedAtMs || a.id.localeCompare(b.id));
}

/** Last year's list, as things to add again ("Same as last year"). Ones already on this year's list are left out. */
export function carryOver(all: Handoff[], patientId: string, year: string): Suggestion[] {
  const now = yearList(all, patientId, year);
  return yearList(all, patientId, previousSchoolYear(year))
    .filter((h) => !now.some((n) => same(n.label, h.label)))
    .map((h) => ({ label: h.label, kind: h.kind, medication_id: h.medication_id }));
}

export interface HandoffSummary {
  total: number;
  handed: number;
  /** The line on Home: "2 of 5 handed over", "All 5 handed over". Empty list: null. */
  text: string | null;
}

export function summary(list: Handoff[]): HandoffSummary {
  const total = list.length;
  const handed = list.filter((h) => h.handed).length;
  let text: string | null = null;
  if (total > 0) text = handed === total ? (total === 1 ? 'Handed over' : `All ${total} handed over`) : `${handed} of ${total} handed over`;
  return { total, handed, text };
}

/** The school years one child has items in, newest first (for the report). */
export function yearsWithItems(all: Handoff[], patientId: string): string[] {
  return [...new Set(all.filter((h) => h.patient_id === patientId && !h.removed).map((h) => h.school_year))].sort().reverse();
}

/** A label the person typed: trimmed, inner runs of spaces made single. Null when empty or a duplicate. */
export function cleanLabel(raw: string, onList: Handoff[]): string | null {
  const label = raw.trim().replace(/\s+/g, ' ').slice(0, HANDOFF_LABEL_MAX);
  if (!label || onList.some((h) => same(h.label, label))) return null;
  return label;
}

/** "Dec 5, 8:10 AM". A day picked afterwards (saved at midday) shows the date only. */
export function dayClock(ms: number): string {
  const d = new Date(ms);
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
    ? date
    : `${date}, ${formatClock(ms)}`;
}
