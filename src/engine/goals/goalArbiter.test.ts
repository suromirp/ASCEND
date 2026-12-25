import { describe, it, expect } from 'vitest';
import { applyTaperOverride, taperReductionFactor, TAPER_WINDOW_DAYS } from './goalArbiter';
import type { ProgressionDecision } from '../../models/progression';

function decision(overrides: Partial<ProgressionDecision> = {}): ProgressionDecision {
  return {
    key: { dimension: 'ascent_capacity' },
    state: 'progress',
    reason: 'test reason',
    ruleId: 'HEURISTIC-PROGRESSION-CONFIDENCE-GATE',
    poorResponsePattern: false,
    accumulationReviewDue: false,
    ...overrides,
  };
}

describe('applyTaperOverride', () => {
  it('overrides a non-recover decision to taper within the taper window', () => {
    const result = applyTaperOverride(decision({ state: 'progress' }), 10);
    expect(result.state).toBe('taper');
    expect(result.ruleId).toBe('HEURISTIC-ADVENTURE-FRESHEN');
  });

  it('never overrides a genuine recover decision — a real recovery need is never masked by tapering', () => {
    const result = applyTaperOverride(decision({ state: 'recover' }), 5);
    expect(result.state).toBe('recover');
  });

  it('leaves the decision untouched outside the taper window', () => {
    const result = applyTaperOverride(decision({ state: 'progress' }), TAPER_WINDOW_DAYS + 5);
    expect(result.state).toBe('progress');
  });

  it('leaves the decision untouched when there is no goal date at all', () => {
    const result = applyTaperOverride(decision({ state: 'progress' }), undefined);
    expect(result.state).toBe('progress');
  });

  it('does not re-taper a decision already in taper', () => {
    const already = decision({ state: 'taper', ruleId: 'some-other-rule' });
    const result = applyTaperOverride(already, 5);
    expect(result).toEqual(already);
  });

  it('attaches a graduated taperReductionFactor, growing as the goal gets closer', () => {
    const result = applyTaperOverride(decision({ state: 'progress' }), 7);
    expect(result.taperReductionFactor).toBeGreaterThan(0);
    expect(result.taperReductionFactor).toBeLessThan(0.5);
  });
});

describe('taperReductionFactor', () => {
  it('is 0 at the far edge of the taper window (day 21)', () => {
    expect(taperReductionFactor(TAPER_WINDOW_DAYS)).toBe(0);
  });

  it('reaches the max reduction (0.5) on the event day itself', () => {
    expect(taperReductionFactor(0)).toBe(0.5);
  });

  it('ramps linearly in between, day 14 (1/3 through) is roughly a third of the max reduction', () => {
    expect(taperReductionFactor(14)).toBeCloseTo(0.17, 1);
  });

  it('is 0 outside the taper window or when there is no goal date at all', () => {
    expect(taperReductionFactor(undefined)).toBe(0);
    expect(taperReductionFactor(TAPER_WINDOW_DAYS + 1)).toBe(0);
    expect(taperReductionFactor(-1)).toBe(0);
  });
});

