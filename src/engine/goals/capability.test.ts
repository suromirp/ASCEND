import { describe, it, expect } from 'vitest';
import { extractEvidenceFromLog, extractEvidenceFromLogs, computeCapabilityEstimate, recencyBand } from './capability';
import type { SessionLog } from '../../models/training';

function log(overrides: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'l1',
    templateId: 'tpl_x',
    type: 'hiking',
    completedDate: '2026-09-01',
    completedAt: '2026-09-01T10:00:00.000Z',
    variant: 'full',
    durationMinutes: 60,
    source: 'manual',
    ...overrides,
  };
}

describe('extractEvidenceFromLog', () => {
  it('produces aerobic_engine evidence for any non-recovery session', () => {
    const evidence = extractEvidenceFromLog(log({ type: 'cardio', durationMinutes: 45 }));
    expect(evidence).toContainEqual(expect.objectContaining({ key: { dimension: 'aerobic_engine' }, measured: { amount: 45, unit: 'min' }, evidenceType: 'direct' }));
  });

  it('produces no evidence at all for a recovery session', () => {
    const evidence = extractEvidenceFromLog(log({ type: 'recovery', durationMinutes: 20 }));
    expect(evidence).toEqual([]);
  });

  it('produces discipline-specific endurance_duration and mechanical_tolerance for hiking', () => {
    const evidence = extractEvidenceFromLog(log({ type: 'hiking', durationMinutes: 120 }));
    expect(evidence).toContainEqual(expect.objectContaining({ key: { dimension: 'endurance_duration', discipline: 'hiking' }, measured: { amount: 120, unit: 'min' } }));
    expect(evidence).toContainEqual(expect.objectContaining({ key: { dimension: 'mechanical_tolerance', discipline: 'hiking' }, measured: { amount: 120, unit: 'min' } }));
  });

  it('produces DIRECT ascent_capacity from real outdoor elevation gain, PROXY from an estimated/treadmill one', () => {
    const real = extractEvidenceFromLog(log({ outdoorData: { durationMinutes: 60, elevationGainM: 500, source: 'manual' } }));
    expect(real).toContainEqual(expect.objectContaining({ key: { dimension: 'ascent_capacity' }, evidenceType: 'direct' }));

    const estimated = extractEvidenceFromLog(log({ outdoorData: { durationMinutes: 60, elevationGainM: 500, estimatedElevation: true, source: 'manual' } }));
    expect(estimated).toContainEqual(expect.objectContaining({ key: { dimension: 'ascent_capacity' }, evidenceType: 'proxy' }));
  });

  it('keeps descent_tolerance independent of ascent, no D- evidence without an actual elevationLossM', () => {
    const evidence = extractEvidenceFromLog(log({ outdoorData: { durationMinutes: 60, elevationGainM: 500, source: 'manual' } }));
    expect(evidence.some((e) => e.key.dimension === 'descent_tolerance')).toBe(false);
  });

  it('produces load_carriage evidence from backpack weight', () => {
    const evidence = extractEvidenceFromLog(log({ outdoorData: { durationMinutes: 60, backpackWeightKg: 10, source: 'manual' } }));
    expect(evidence).toContainEqual(expect.objectContaining({ key: { dimension: 'load_carriage' }, measured: { amount: 10, unit: 'kg' } }));
  });

  it('derives running pace (sustainable_output) only for cardio/running, never implied for hiking', () => {
    const running = extractEvidenceFromLog(log({ type: 'cardio', durationMinutes: 30, rpe: 7, outdoorData: { durationMinutes: 30, distanceKm: 5, source: 'manual' } }));
    expect(running).toContainEqual(expect.objectContaining({ key: { dimension: 'sustainable_output', discipline: 'running' }, measured: { amount: 6, unit: 'min_per_km' } }));
    // An easy run is slow on purpose, so it says nothing about the pace you can hold.
    const easy = extractEvidenceFromLog(log({ type: 'cardio', durationMinutes: 30, rpe: 3, outdoorData: { durationMinutes: 30, distanceKm: 4, source: 'manual' } }));
    expect(easy.some((e) => e.key.dimension === 'sustainable_output')).toBe(false);
    // Its distance does count for a race goal, in kilometres.
    expect(easy).toContainEqual(expect.objectContaining({ key: { dimension: 'endurance_duration', discipline: 'running' }, measured: { amount: 4, unit: 'km' } }));

    const hiking = extractEvidenceFromLog(log({ type: 'hiking', durationMinutes: 60, outdoorData: { durationMinutes: 60, distanceKm: 5, source: 'manual' } }));
    expect(hiking.some((e) => e.key.dimension === 'sustainable_output')).toBe(false);
  });

  it('produces strength evidence only when real set/weight data exists — never fabricated when tracked externally', () => {
    const withWeights = extractEvidenceFromLog(log({
      type: 'strength',
      durationMinutes: 45,
      strengthData: [{ exerciseId: 'e1', exerciseName: 'Squat', sets: [{ reps: 5, weightKg: 80 }, { reps: 5, weightKg: 85 }] }],
    }));
    expect(withWeights).toContainEqual(expect.objectContaining({ key: { dimension: 'strength' }, measured: { amount: 85, unit: 'kg' } }));

    // Tracked in another app: completed here without strengthData.
    const externallyTracked = extractEvidenceFromLog(log({ type: 'strength', durationMinutes: 45 }));
    expect(externallyTracked.some((e) => e.key.dimension === 'strength')).toBe(false);
  });

  it('extractEvidenceFromLogs flattens across multiple logs', () => {
    const logs = [log({ id: 'l1', type: 'cardio' }), log({ id: 'l2', type: 'hiking' })];
    const evidence = extractEvidenceFromLogs(logs);
    expect(evidence.some((e) => e.sourceId === 'l1')).toBe(true);
    expect(evidence.some((e) => e.sourceId === 'l2')).toBe(true);
  });
});

describe('recencyBand', () => {
  it('buckets by age in days, using the default window for a dimension with no override', () => {
    // 12 days
    expect(recencyBand('2026-08-20', '2026-09-01', 'endurance_duration')).toBe('current');
    // 48 days
    expect(recencyBand('2026-07-15', '2026-09-01', 'endurance_duration')).toBe('supporting');
    // 92 days
    expect(recencyBand('2026-06-01', '2026-09-01', 'endurance_duration')).toBe('historical');
    expect(recencyBand('2026-01-01', '2026-09-01', 'endurance_duration')).toBe('older');
  });

  // Aerobic evidence decays fastest and strength slowest.
  it('decays aerobic/cardio evidence faster than the default window', () => {
    // 18 days: past the aerobic current band of 14 days.
    expect(recencyBand('2026-08-14', '2026-09-01', 'aerobic_engine')).toBe('supporting');
    // The same age is still current in the default band.
    expect(recencyBand('2026-08-14', '2026-09-01', 'endurance_duration')).toBe('current');
  });

  it('decays strength evidence slower than the default window', () => {
    // 25 days: still inside the strength current band of 28 days.
    expect(recencyBand('2026-08-07', '2026-09-01', 'strength')).toBe('current');
    // The same age is past the default current band of 21 days.
    expect(recencyBand('2026-08-07', '2026-09-01', 'endurance_duration')).toBe('supporting');
  });

  it('gives mountain-specific dimensions (ascent/descent/pack) a tighter current band than the default', () => {
    // 18 days: past the ascent current band of 14 days.
    expect(recencyBand('2026-08-14', '2026-09-01', 'ascent_capacity')).toBe('supporting');
    // The same age is still current in the default band.
    expect(recencyBand('2026-08-14', '2026-09-01', 'endurance_duration')).toBe('current');
  });
});

describe('computeCapabilityEstimate', () => {
  const key = { dimension: 'ascent_capacity' as const };
  const asOf = '2026-09-01';

  it('returns confidence unknown with no computed zero when there is no evidence at all', () => {
    const estimate = computeCapabilityEstimate(key, [], asOf);
    expect(estimate).toEqual({ key, confidence: 'unknown', unconfirmedPeak: false, evidenceRefs: [], asOf });
  });

  it('never lets missing strength evidence read as a demonstrated zero (Strength Program Strategy Addendum v0.1)', () => {
    // No evidence at all, for example because every session was logged in another app.
    const estimate = computeCapabilityEstimate({ dimension: 'strength' }, [], asOf);
    expect(estimate.confidence).toBe('unknown');
    expect(estimate.peakExposure).toBeUndefined();
    expect(estimate.repeatableAnchor).toBeUndefined();
  });

  it('distinguishes peak exposure from a corroborated repeatable anchor', () => {
    const evidence = [
      // An old, single peak.
      { id: 'e1', key, measured: { amount: 1200, unit: 'm_elevation_gain' as const }, date: '2026-06-20', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e2', key, measured: { amount: 800, unit: 'm_elevation_gain' as const }, date: '2026-08-25', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e3', key, measured: { amount: 850, unit: 'm_elevation_gain' as const }, date: '2026-08-28', evidenceType: 'direct' as const, source: 'sessionLog' as const },
    ];
    const estimate = computeCapabilityEstimate(key, evidence, asOf);
    expect(estimate.peakExposure).toEqual({ amount: 1200, unit: 'm_elevation_gain' });
    // The second best of the two recent points.
    expect(estimate.repeatableAnchor).toEqual({ amount: 800, unit: 'm_elevation_gain' });
    // The peak (1200) differs from the anchor (800).
    expect(estimate.unconfirmedPeak).toBe(true);
    // At least two recent direct points.
    expect(estimate.confidence).toBe('high');
  });

  it('is low confidence when only historical/older evidence exists', () => {
    const evidence = [
      { id: 'e1', key, measured: { amount: 900, unit: 'm_elevation_gain' as const }, date: '2026-01-01', evidenceType: 'direct' as const, source: 'sessionLog' as const },
    ];
    const estimate = computeCapabilityEstimate(key, evidence, asOf);
    expect(estimate.confidence).toBe('low');
    expect(estimate.repeatableAnchor).toBeUndefined();
    expect(estimate.peakExposure).toEqual({ amount: 900, unit: 'm_elevation_gain' });
  });

  it('picks the correct "peak" for a lower_is_more unit (pace) — the fastest, not the largest number', () => {
    const paceKey = { dimension: 'sustainable_output' as const, discipline: 'running' };
    const evidence = [
      { id: 'e1', key: paceKey, measured: { amount: 6.0, unit: 'min_per_km' as const }, date: '2026-08-28', evidenceType: 'derived' as const, source: 'sessionLog' as const },
      { id: 'e2', key: paceKey, measured: { amount: 5.5, unit: 'min_per_km' as const }, date: '2026-08-29', evidenceType: 'derived' as const, source: 'sessionLog' as const },
    ];
    const estimate = computeCapabilityEstimate(paceKey, evidence, asOf);
    // A faster pace is better.
    expect(estimate.peakExposure).toEqual({ amount: 5.5, unit: 'min_per_km' });
  });

  // How far a peak may lie from its anchor depends on the dimension: about 15% outdoors, about 5% for a strength
  // test.
  it('confirms an outdoor peak within ~15% of its anchor, terrain/weather variability, not an exact match', () => {
    const evidence = [
      { id: 'e1', key, measured: { amount: 1000, unit: 'm_elevation_gain' as const }, date: '2026-08-25', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e2', key, measured: { amount: 900, unit: 'm_elevation_gain' as const }, date: '2026-08-28', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e3', key, measured: { amount: 900, unit: 'm_elevation_gain' as const }, date: '2026-08-30', evidenceType: 'direct' as const, source: 'sessionLog' as const },
    ];
    const estimate = computeCapabilityEstimate(key, evidence, asOf);
    expect(estimate.peakExposure).toEqual({ amount: 1000, unit: 'm_elevation_gain' });
    expect(estimate.repeatableAnchor).toEqual({ amount: 900, unit: 'm_elevation_gain' });
    // About 11% apart, inside the margin of 15% for ascent.
    expect(estimate.unconfirmedPeak).toBe(false);
  });

  it('demands a tighter ~5% margin for a standardized strength test — the same 11% gap stays unconfirmed', () => {
    const strengthKey = { dimension: 'strength' as const };
    const evidence = [
      { id: 'e1', key: strengthKey, measured: { amount: 100, unit: 'kg' as const }, date: '2026-08-25', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e2', key: strengthKey, measured: { amount: 90, unit: 'kg' as const }, date: '2026-08-28', evidenceType: 'direct' as const, source: 'sessionLog' as const },
      { id: 'e3', key: strengthKey, measured: { amount: 90, unit: 'kg' as const }, date: '2026-08-30', evidenceType: 'direct' as const, source: 'sessionLog' as const },
    ];
    const estimate = computeCapabilityEstimate(strengthKey, evidence, asOf);
    // About 11% apart, outside the margin of 5% for strength.
    expect(estimate.unconfirmedPeak).toBe(true);
  });
});
