import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import { anchorHoldsUntil, heartIsAuto, heartModePatch, type AutoField } from './heartMode';

const FIELDS: AutoField[] = ['lthr', 'maxHr', 'restingHr'];

describe('Automatisch or Zelf ingesteld', () => {
  it('is automatic without a choice, and each number has its own', () => {
    for (const f of FIELDS) {
      expect(heartIsAuto(undefined, f)).toBe(true);
      const hand = heartModePatch(f, false);
      expect(FIELDS.filter((g) => !heartIsAuto(hand, g))).toEqual([f]);
      expect(heartIsAuto({ ...hand, ...heartModePatch(f, true) }, f)).toBe(true);
    }
  });

  it('"Alleen tonen" of an older back-up counts as set yourself', () => {
    expect(heartIsAuto({ ownMaxHr: 'show' }, 'maxHr')).toBe(false);
    expect(heartIsAuto({ sourceAnchors: 'show' }, 'restingHr')).toBe(false);
  });
});

describe('until when a number holds', () => {
  const holds = (e: Partial<AnchorEntry>) => anchorHoldsUntil({ heartRateHistory: [{ field: 'lthr', value: 170, source: 'zelf', changedOn: '2026-10-05', ...e }] }, 'lthr');

  it('typed or put back: the day you did that; measured: the day of the measurement', () => {
    expect(holds({})).toBe('2026-10-05');
    expect(holds({ source: 'testloop', measuredOn: '2026-10-01' })).toBe('2026-10-01');
    expect(holds({ source: 'testloop', measuredOn: '2026-10-01', back: true })).toBe('2026-10-05');
  });

  it('nothing when nobody knows since when it stands there', () => {
    expect(holds({ baseline: true })).toBe('');
    expect(anchorHoldsUntil({}, 'lthr')).toBe('');
  });
});
