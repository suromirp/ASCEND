import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../data/exercises';
import { EXTRA_FRACTION, shareSource } from '../../data/bodyweightShares';
import type { WeightEntry } from '../../models/metrics';
import { bodyLoadView, carriesBodyweight } from './bodyLoad';
import { loadBodyKg, loadWeight } from './weightTrend';

// Made-up weighings.
const hc = (date: string, kg: number): WeightEntry => ({ date, kg, source: 'health-connect', basis: 'scale' });
const week = [hc('2026-11-01', 70), hc('2026-11-03', 70.4), hc('2026-11-05', 70.6), hc('2026-11-06', 71.4)];

describe('weight for bodyweight exercises', () => {
  it('calculates with the trend, and with the last weighing if you choose that', () => {
    const trend = loadBodyKg({ weightEntries: week });
    expect(trend).toBeGreaterThan(70.4);
    expect(trend).toBeLessThan(71.4);
    expect(loadBodyKg({ weightEntries: week, weightForLoad: 'trend' })).toBe(trend);
    expect(loadBodyKg({ weightEntries: week, weightForLoad: 'latest' })).toBe(71.4);
  });

  it('falls back to the last weighing with too few weighings', () => {
    const two = [hc('2026-11-05', 70.6), hc('2026-11-06', 71.4)];
    expect(loadWeight({ weightEntries: two })).toMatchObject({ kg: 71.4, isTrend: false });
    expect(loadBodyKg({ weightEntries: [] })).toBeUndefined();
  });

  it('with one weighing the trend is that weighing (the golden scenarios do not move)', () => {
    expect(loadBodyKg({ weightEntries: [hc('2026-11-06', 80)] })).toBe(80);
  });
});

describe('bodyLoadView', () => {
  it('shows weight and share in the dot', () => {
    const v = bodyLoadView(exerciseById('hanging-leg-raise'), loadWeight({ weightEntries: week, weightForLoad: 'latest' }), 'latest');
    expect(v?.chip).toBe('71,4 kg · 50%');
    expect(v?.shareLine).toBe('50%, 35,7 kg');
    expect(v?.source).toContain('Schatting');
  });

  it('says so when the trend counts and when there is no weight', () => {
    const t = bodyLoadView(exerciseById('push-up'), loadWeight({ weightEntries: week }), 'trend');
    expect(t?.weightLabel).toContain('Je trend');
    const none = bodyLoadView(exerciseById('push-up'), undefined, 'trend');
    expect(none?.chip).toBe('Gewicht invullen · 65%');
  });

  it('gives nothing for an exercise without own weight or without share', () => {
    expect(bodyLoadView(exerciseById('bulgarian-split-squat'), loadWeight({ weightEntries: week }), 'trend')).toBeUndefined();
    expect(bodyLoadView(exerciseById('barbell-row'), loadWeight({ weightEntries: week }), 'trend')).toBeUndefined();
    expect(bodyLoadView(exerciseById('plank'), loadWeight({ weightEntries: week }), 'trend')).toBeUndefined();
  });

  it('every bodyweight exercise with a share has a source, and the additions are in the list', () => {
    for (const [id, f] of EXTRA_FRACTION) {
      const e = exerciseById(id);
      expect(e?.bodyweightFraction, id).toBe(f);
      expect(carriesBodyweight(e), id).toBe(true);
      expect(shareSource(id).length).toBeGreaterThan(10);
    }
  });
});
