import { describe, expect, it } from 'vitest';
import { carryOver, cleanLabel, previousSchoolYear, schoolYear, schoolYearLabel, schoolYearStartMs, suggestions, summary, yearList, type Handoff } from './handoff';
import type { Medication } from './types';

const h = (label: string, extra: Partial<Handoff> = {}): Handoff => ({
  id: label,
  patient_id: 'jun',
  school_year: '2026-27',
  label,
  kind: 'form',
  medication_id: null,
  addedAtMs: 1,
  removed: false,
  handed: null,
  undone: null,
  pending: false,
  ...extra,
});
const epi = { id: 'epi', name: 'EpiPen Jr', emergency: true } as Medication;

describe('school handoff', () => {
  it('starts a new school year on Aug 1', () => {
    expect(schoolYear(new Date(2026, 6, 31).getTime())).toBe('2025-26');
    expect(schoolYear(new Date(2026, 7, 1).getTime())).toBe('2026-27');
    expect(schoolYear(new Date(2027, 0, 15).getTime())).toBe('2026-27');
    expect(schoolYear(new Date(2099, 8, 1).getTime())).toBe('2099-00');
    expect(previousSchoolYear('2026-27')).toBe('2025-26');
    expect(schoolYearLabel('2026-27')).toBe('2026–27');
    expect(schoolYearStartMs('2026-27')).toBe(new Date(2026, 7, 1).getTime());
  });

  it('suggests the child’s emergency medicines by name, and drops what is on the list', () => {
    const all = suggestions([epi], []);
    expect(all.map((g) => g.title)).toEqual(['Medicine', 'Forms', 'Copies of the plan']);
    expect(all[0].items.map((s) => s.label)).toEqual(['EpiPen Jr', 'Antihistamine']);
    const later = suggestions([epi], [h('EpiPen Jr', { medication_id: 'epi', kind: 'medicine' }), h('allergy ACTION plan')]);
    expect(later[0].items.map((s) => s.label)).toEqual(['Antihistamine']);
    expect(later[1].items.map((s) => s.label)).not.toContain('Allergy action plan');
  });

  it('offers a generic auto-injector when no emergency medicine is set up', () => {
    expect(suggestions([], [])[0].items.map((s) => s.label)).toEqual(['Auto-injector', 'Antihistamine']);
  });

  it('counts what was handed over', () => {
    expect(summary([]).text).toBeNull();
    const handed = { to: 'Nurse Kim', atMs: 1, by_id: 'm', by_name: 'Esther' };
    expect(summary([h('a', { handed }), h('b')]).text).toBe('1 of 2 handed over');
    expect(summary([h('a', { handed }), h('b', { handed })]).text).toBe('All 2 handed over');
    expect(summary([h('a', { handed })]).text).toBe('Handed over');
  });

  it('lists one child’s year without removed items, and carries last year over', () => {
    const all = [
      h('Old plan', { school_year: '2025-26' }),
      h('Allergy action plan', { school_year: '2025-26' }),
      h('Allergy action plan'),
      h('Gone', { removed: true }),
      h('Other child', { patient_id: 'mia' }),
    ];
    expect(yearList(all, 'jun', '2026-27').map((x) => x.label)).toEqual(['Allergy action plan']);
    expect(carryOver(all, 'jun', '2026-27').map((x) => x.label)).toEqual(['Old plan']);
  });

  it('cleans a typed label and refuses a duplicate', () => {
    expect(cleanLabel('  Spare   inhaler ', [])).toBe('Spare inhaler');
    expect(cleanLabel('spare inhaler', [h('Spare inhaler')])).toBeNull();
    expect(cleanLabel('   ', [])).toBeNull();
  });
});
