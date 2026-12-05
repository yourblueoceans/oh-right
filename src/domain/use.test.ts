import { describe, expect, it } from 'vitest';
import { fieldsFor, PURPOSES, purposeText, useOf } from './use';

describe('how a medicine is given', () => {
  it('reads older medicines from the fields they already have', () => {
    expect(useOf({ schedule: 'scheduled', emergency: false })).toBe('scheduled');
    expect(useOf({ schedule: 'as_needed', emergency: false })).toBe('as_needed');
    expect(useOf({ schedule: null, emergency: false })).toBeNull();
    // An emergency medicine is an emergency medicine whatever its schedule said.
    expect(useOf({ schedule: 'scheduled', emergency: true })).toBe('emergency');
  });

  it('writes back the same two fields', () => {
    expect(fieldsFor('scheduled')).toEqual({ schedule: 'scheduled', emergency: false });
    expect(fieldsFor('as_needed')).toEqual({ schedule: 'as_needed', emergency: false });
    expect(fieldsFor('emergency')).toEqual({ schedule: 'as_needed', emergency: true });
  });
});

describe('what it is for', () => {
  it('reads as a short phrase under the name', () => {
    expect(purposeText('Infection')).toBe('For infection');
    expect(purposeText('Fever or pain')).toBe('For fever or pain');
    expect(purposeText('  ')).toBe('');
    // Typed acronyms stay as typed.
    expect(purposeText('ADHD')).toBe('For ADHD');
  });

  it('offers reasons, never medicine names or amounts', () => {
    for (const list of Object.values(PURPOSES))
      for (const p of list) {
        expect(p).not.toMatch(/\d/);
        expect(p).not.toMatch(/tylenol|motrin|advil|epipen|amox/i);
      }
  });
});
