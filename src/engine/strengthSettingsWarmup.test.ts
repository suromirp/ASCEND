import { describe, expect, it } from 'vitest';
import { checkModelKey, normalizeProfile, normalizeStrengthSettings, resolveStrengthSettings, strengthModelKey, withProfile } from './strengthSettings';

const base = { id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], stackStepKg: 5 };

describe('de warming-up in het sportschoolprofiel', () => {
  it('afwezig blijft afwezig: de standaard geldt', () => {
    const p = normalizeProfile(base)!;
    expect('warmupGear' in p).toBe(false);
    expect('warmupPicks' in p).toBe(false);
  });

  it('rommelig gereedschap: bekend, ontdubbeld, vaste volgorde', () => {
    expect(normalizeProfile({ ...base, warmupGear: ['fiets', 'band', 'fiets', 'zwembad', 3] })!.warmupGear).toEqual(['band', 'fiets']);
    expect(normalizeProfile({ ...base, warmupGear: [] })!.warmupGear).toEqual([]);
    expect('warmupGear' in normalizeProfile({ ...base, warmupGear: ['zwembad'] })!).toBe(false);
    expect('warmupGear' in normalizeProfile({ ...base, warmupGear: 'band' })!).toBe(false);
  });

  it('rommelige keuzes vallen weg en de lijst is kort', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`plek${i}`, 'x']));
    expect(Object.keys(normalizeProfile({ ...base, warmupPicks: many })!.warmupPicks!)).toHaveLength(20);
    expect(normalizeProfile({ ...base, warmupPicks: { schouderblad: 'muurglijders', heup: 4, ['x'.repeat(41)]: 'a', enkel: '' } })!.warmupPicks).toEqual({ schouderblad: 'muurglijders' });
    expect('warmupPicks' in normalizeProfile({ ...base, warmupPicks: ['a'] })!).toBe(false);
  });

  it('withProfile zet het gereedschap in het actieve profiel', () => {
    const next = withProfile(undefined, { warmupGear: ['band'] });
    expect(resolveStrengthSettings(next).profile.warmupGear).toEqual(['band']);
  });

  it('de timer: advies Zelf starten, rommel valt weg', () => {
    expect(resolveStrengthSettings(undefined).warmupTimer).toBe('zelf');
    expect(normalizeStrengthSettings({ warmupTimer: 'vanzelf' })?.warmupTimer).toBe('vanzelf');
    expect(normalizeStrengthSettings({ warmupTimer: 'altijd' } as never)?.warmupTimer).toBeUndefined();
  });

  it('de warming-up raakt geen gewicht: de sleutels van het model veranderen niet', () => {
    const before = withProfile(undefined, {});
    const after = { ...withProfile(before, { warmupGear: ['band'], warmupPicks: { heup: 'beenzwaaien' } }), warmupTimer: 'uit' as const };
    expect(strengthModelKey(after)).toBe(strengthModelKey(before));
    expect(checkModelKey(after)).toBe(checkModelKey(before));
  });
});
