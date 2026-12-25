import { describe, expect, it } from 'vitest';
import { checkModelKey, strengthModelKey } from './strengthModelKey';
import { normalizeProfile } from './gymProfile';
import { normalizeStrengthSettings, resolveStrengthSettings } from './strengthSettings';
import { withProfile } from './strengthSettingsChange';

const base = { id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], stackStepKg: 5 };

describe('the warm-up in the gym profile', () => {
  it('absent stays absent: the default applies', () => {
    const p = normalizeProfile(base)!;
    expect('warmupGear' in p).toBe(false);
    expect('warmupPicks' in p).toBe(false);
  });

  it('messy equipment: known, deduplicated, fixed order', () => {
    expect(normalizeProfile({ ...base, warmupGear: ['fiets', 'band', 'fiets', 'zwembad', 3] })!.warmupGear).toEqual(['band', 'fiets']);
    expect(normalizeProfile({ ...base, warmupGear: [] })!.warmupGear).toEqual([]);
    expect('warmupGear' in normalizeProfile({ ...base, warmupGear: ['zwembad'] })!).toBe(false);
    expect('warmupGear' in normalizeProfile({ ...base, warmupGear: 'band' })!).toBe(false);
  });

  it('messy choices are dropped and the list is short', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`plek${i}`, 'x']));
    expect(Object.keys(normalizeProfile({ ...base, warmupPicks: many })!.warmupPicks!)).toHaveLength(20);
    expect(normalizeProfile({ ...base, warmupPicks: { schouderblad: 'muurglijders', heup: 4, ['x'.repeat(41)]: 'a', enkel: '' } })!.warmupPicks).toEqual({ schouderblad: 'muurglijders' });
    expect('warmupPicks' in normalizeProfile({ ...base, warmupPicks: ['a'] })!).toBe(false);
  });

  it('withProfile puts the equipment in the active profile', () => {
    const next = withProfile(undefined, { warmupGear: ['band'] });
    expect(resolveStrengthSettings(next).profile.warmupGear).toEqual(['band']);
  });

  it('the timer: advice Zelf starten, junk is dropped', () => {
    expect(resolveStrengthSettings(undefined).warmupTimer).toBe('zelf');
    expect(normalizeStrengthSettings({ warmupTimer: 'vanzelf' })?.warmupTimer).toBe('vanzelf');
    expect(normalizeStrengthSettings({ warmupTimer: 'altijd' } as never)?.warmupTimer).toBeUndefined();
  });

  it('the warm-up touches no weight: the keys of the model do not change', () => {
    const before = withProfile(undefined, {});
    const after = { ...withProfile(before, { warmupGear: ['band'], warmupPicks: { heup: 'beenzwaaien' } }), warmupTimer: 'uit' as const };
    expect(strengthModelKey(after)).toBe(strengthModelKey(before));
    expect(checkModelKey(after)).toBe(checkModelKey(before));
  });
});
