import type { Medication, ScheduleKind } from './types';

/**
 * The first question when adding a medicine: how is it given? Each answer asks for different
 * things. A schedule wants hours and a daily count; "only when needed" wants a gap to watch;
 * an emergency medicine wants its expiry month and where it is kept, and no schedule at all.
 *
 * Stored as the two fields the rest of the app already reads (`schedule`, `emergency`), so older
 * medicines and older app versions keep working.
 */
export type MedUse = ScheduleKind | 'emergency';

/** `icon` names a picture in the app's one icon set (ui/components/Icon.tsx). */
export const MED_USES: Array<{ use: MedUse; label: string; eg: string; icon: 'scheduled' | 'asNeeded' | 'emergency' }> = [
  { use: 'scheduled', label: 'On a schedule', eg: 'Like an antibiotic. Shows today’s count and the next time.', icon: 'scheduled' },
  { use: 'as_needed', label: 'Only when needed', eg: 'Like fever medicine. Shows when it was last given.', icon: 'asNeeded' },
  { use: 'emergency', label: 'For emergencies', eg: 'Like an EpiPen. Shows the expiry month and where it’s kept.', icon: 'emergency' },
];

export function useOf(med: Pick<Medication, 'schedule' | 'emergency'>): MedUse | null {
  if (med.emergency) return 'emergency';
  return med.schedule;
}

export function fieldsFor(use: MedUse): { schedule: ScheduleKind; emergency: boolean } {
  return use === 'emergency' ? { schedule: 'as_needed', emergency: true } : { schedule: use, emergency: false };
}

/**
 * "What is it for?" in a parent's words. A medicine's purpose next to its name is how pharmacists
 * keep look-alike medicines apart (ISMP). These name a reason only: never a drug or a dose.
 */
export const PURPOSES: Record<MedUse, string[]> = {
  scheduled: ['Infection', 'Fever or pain', 'Allergy', 'Asthma', 'Stomach', 'Skin'],
  as_needed: ['Fever or pain', 'Allergy', 'Asthma', 'Stomach', 'Skin', 'Infection'],
  emergency: ['Allergic reaction', 'Asthma attack', 'Seizure', 'Low blood sugar'],
};

export const PURPOSE_MAX = 30;

/** "For infection", "For fever or pain". Typed text keeps its own capitals after the first letter. */
export function purposeText(purpose: string): string {
  const p = purpose.trim();
  if (!p) return '';
  const lower = p.length > 1 && p[1] === p[1].toUpperCase() && /[A-Z]/.test(p[1]) ? p : p[0].toLowerCase() + p.slice(1);
  return `For ${lower}`;
}
