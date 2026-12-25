import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { normalizeStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';

// A valid strength model with its keys in another order is not damaged.
describe('strengthModel in a back-up', () => {
  it('does not count another order of the keys as skipped', () => {
    const clean = normalizeStrengthSettings({ enabled: true, activeProfileId: 'a', profiles: [{ id: 'a', name: 'Thuis', barsKg: [20], platesKg: [5] }] });
    expect(clean).toBeDefined();
    const reversed = Object.fromEntries(Object.entries(clean as Record<string, unknown>).reverse());
    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: reversed }, skipped);
    expect(skipped.n).toBe(0);
    expect(out?.strengthModel).toEqual(clean);
  });

  it('does still count a value that really dropped', () => {
    const skipped = { n: 0 };
    cleanSettings({ strengthModel: { enabled: true, activeProfileId: 'a', profiles: [{ id: 'a', name: 'Thuis', barsKg: ['kapot'] }] } }, skipped);
    expect(skipped.n).toBe(1);
  });

  it('keeps Spieren voor de berg and the added exercises (made up)', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: { mountainMuscles: false, addedExercises: { tpl_lower_a: ['tibialis-raise'] } } }, skipped);
    expect(skipped.n).toBe(0);
    expect(out?.strengthModel).toMatchObject({ mountainMuscles: false, addedExercises: { tpl_lower_a: ['tibialis-raise'] } });
  });
});

// The setting Snelknoppen tonen no longer exists.
describe('an old back-up with Snelknoppen tonen', () => {
  it('imports without error and leaves the field out', () => {
    for (const value of [false, true, 'kapot']) {
      const skipped = { n: 0 };
      const out = cleanSettings({ forgeQuickButtons: value, forgeSwipeDelete: false }, skipped);
      expect(skipped.n).toBe(0);
      expect(out).not.toHaveProperty('forgeQuickButtons');
      expect(out?.forgeSwipeDelete).toBe(false);
    }
  });
});
