// A worked example: one trek at about 140, 40 and 10 days away, told as one story through
// `buildWeeklyPrescription`. The separate guarantees have their own unit tests; this one shows that they hold
// together.

import { describe, it, expect } from 'vitest';
import { buildWeeklyPrescription, type WeeklyPrescriptionBuildInputs, type ResolvedCapabilityDemand } from './weeklyPrescriptionBuilder';
import { keyId } from '../goals/capability';
import type { SessionTemplate } from '../../models/training';
import type { CapabilityGap } from '../../models/capability';
import type { ProgressionDecision } from '../../models/progression';
import type { TrainingGoal } from '../../models/goals';
import type { GoalFocus, FeasibilityAssessment } from '../../models/feasibility';
import type { GoalOverview } from '../goals/goalOverview';

const ASOF = '2026-09-08';
const WEEK1 = '2026-09-21';

const ASCENT_KEY = { dimension: 'ascent_capacity' as const };
const ASCENT_KEY_ID = keyId(ASCENT_KEY);

// A loaded hill session that serves several capabilities at once, shaped like the long run of the default program.
const tplGr5Hike: SessionTemplate = {
  id: 'tpl_gr5_hike',
  name: 'GR5 Beladen Heuveltraining',
  type: 'hiking',
  durationVariants: { full: 150 },
  outdoorTarget: { targetElevationM: 900, targetDistanceKm: 18, backpackWeightKg: 10 },
};

function gr5Goal(targetDate: string): TrainingGoal {
  return {
    id: 'goal-gr5', name: 'GR5', requirements: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    status: 'active', targetDate,
  };
}

function gap(overrides: Partial<CapabilityGap> = {}): CapabilityGap {
  return { key: ASCENT_KEY, demand: { amount: 1500, unit: 'm_elevation_gain' }, status: 'gap', confidence: 'medium', criticality: 'critical', explanation: '', ...overrides };
}

function focus(overrides: Partial<GoalFocus> = {}): GoalFocus {
  return { goalId: 'goal-gr5', score: 50, normalizedPct: 100, reasons: [], asOf: ASOF, ...overrides };
}

function feasibility(overrides: Partial<FeasibilityAssessment> = {}): FeasibilityAssessment {
  return { goalId: 'goal-gr5', status: 'on_track', confidence: 'medium', explanation: '', ...overrides };
}

function overview(targetDate: string, gapOverrides: Partial<CapabilityGap> = {}): GoalOverview {
  const goal = gr5Goal(targetDate);
  return { goal, gaps: [gap(gapOverrides)], feasibility: feasibility(), focus: focus() };
}

function decision(overrides: Partial<ProgressionDecision> = {}): ProgressionDecision {
  return { key: ASCENT_KEY, state: 'consolidate', reason: 'GR5 ascent capacity', ruleId: 'TEST', poorResponsePattern: false, accumulationReviewDue: false, ...overrides };
}

function baseInputs(overrides: Partial<WeeklyPrescriptionBuildInputs>): WeeklyPrescriptionBuildInputs {
  return {
    weekStartDate: WEEK1,
    weeksIntoForecast: 1,
    goalOverviews: [],
    resolvedDemand: new Map(),
    anchorBaselineCoverage: new Map([[ASCENT_KEY_ID, { count: 1, sessionIds: ['s1'] }]]),
    plannedSessions: [],
    templates: [tplGr5Hike],
    previousWeekPrescription: null,
    strengthStrategy: null,
    asOf: ASOF,
    ...overrides,
  };
}

function resolvedDemand(state: ProgressionDecision['state']): Map<string, ResolvedCapabilityDemand> {
  return new Map([[ASCENT_KEY_ID, { decision: decision({ state }), goalIds: ['goal-gr5'] }]]);
}

describe('Weekly Prescription Builder: GR5 worked example', () => {
  it('~140 days out (band base): consolidate, flat specificityWeight, and KEEP on the very next unchanged call', () => {
    // About 140 days away.
    const goalOverview = overview('2027-01-26');
    const inputs = baseInputs({ goalOverviews: [goalOverview], resolvedDemand: resolvedDemand('consolidate') });

    const first = buildWeeklyPrescription(inputs);
    expect(first.specificityRampBand).toBe('base');
    const line = first.lines[0];
    // A critical key weighs 1.0 in the base band, plus 0.1 because this goal is behind on it.
    expect(line.specificityWeight).toBeCloseTo(1.1, 5);
    // Consolidate never grows or shrinks.
    expect(line.targetSessionCount).toBe(1);
    // There is nothing to compare with yet.
    expect(line.decision).toBe('consolidate');

    const second = buildWeeklyPrescription({ ...inputs, previousWeekPrescription: first });
    // Nothing changed, so the week is kept.
    expect(second.lines[0].decision).toBe('keep');
  });

  it('~40 days out (band specific): progress grows session count and volume, specificityWeight jumps to 1.35', () => {
    // About 40 days away.
    const goalOverview = overview('2026-10-18');
    const inputs = baseInputs({ goalOverviews: [goalOverview], resolvedDemand: resolvedDemand('progress'), weeksIntoForecast: 1 });

    const result = buildWeeklyPrescription(inputs);
    expect(result.specificityRampBand).toBe('specific');
    const line = result.lines[0];
    // 1.35 in the band `specific`, plus 0.1 for being behind.
    expect(line.specificityWeight).toBeCloseTo(1.45, 5);
    // The baseline of 1, plus 1, because the band allows growth.
    expect(line.targetSessionCount).toBe(2);
    expect(line.decision).toBe('progress');
    // The volume grows from the duration of the template itself, 150 minutes.
    expect(line.targetDuration!.max.amount).toBeGreaterThan(150);
  });

  it('~10 days out (band taper): composition freezes exactly where the specific-band snapshot left it — only volume shrinks', () => {
    const specificOverview = overview('2026-10-18');
    const specificResult = buildWeeklyPrescription(baseInputs({ goalOverviews: [specificOverview], resolvedDemand: resolvedDemand('progress'), weeksIntoForecast: 1 }));

    // The goal enters its taper. In the app the decisions already say `taper` here, because `applyTaperOverride`
    // uses the same 21 days as the band.
    // About 10 days away.
    const taperOverview = overview('2026-09-18');
    const taperInputs = baseInputs({
      goalOverviews: [taperOverview],
      resolvedDemand: new Map([[ASCENT_KEY_ID, { decision: decision({ state: 'taper', taperReductionFactor: 0.3 }), goalIds: ['goal-gr5'] }]]),
      previousWeekPrescription: specificResult,
    });
    const taperResult = buildWeeklyPrescription(taperInputs);

    expect(taperResult.specificityRampBand).toBe('taper');
    const line = taperResult.lines[0];
    // Which slots exist is frozen as it was in the band `specific` and never decided again in the taper.
    expect(line.targetSessionCount).toBe(specificResult.lines[0].targetSessionCount);
    expect(line.candidateTemplateIds).toEqual(specificResult.lines[0].candidateTemplateIds);
    // Both bands share the same weight.
    expect(line.specificityWeight).toBe(specificResult.lines[0].specificityWeight);
    // But the volume did shrink.
    expect(line.targetDuration!.max.amount).toBeLessThan(specificResult.lines[0].targetDuration!.max.amount);
    expect(line.decision).toBe('taper');
  });

  it('Test CRITICAL-FLOOR reaffirmed at this layer: even deep in the block, a critical GR5 key never drops to zero sessions', () => {
    const goalOverview = overview('2026-10-18', { criticality: 'critical' });
    const inputs = baseInputs({
      goalOverviews: [goalOverview],
      resolvedDemand: new Map([[ASCENT_KEY_ID, { decision: decision({ state: 'reduce' }), goalIds: ['goal-gr5'] }]]),
      anchorBaselineCoverage: new Map([[ASCENT_KEY_ID, { count: 1, sessionIds: ['s1'] }]]),
    });
    const result = buildWeeklyPrescription(inputs);
    // It would be 0 without the floor.
    expect(result.lines[0].targetSessionCount).toBe(1);
  });

  it('Test FORECAST-NO-RUNAWAY-COMPOUNDING reaffirmed: the planned trajectory never compounds across the GR5 forecast batch', () => {
    const goalOverview = overview('2026-10-18');
    const week6 = buildWeeklyPrescription(baseInputs({
      goalOverviews: [goalOverview],
      resolvedDemand: resolvedDemand('progress'),
      // min(1 + 0.12 * 6, 1.3) = 1.3, so never 1.12^6.
      weeksIntoForecast: 6,
    }));
    // 150 minutes times 1.3, with a range of 10% to both sides.
    expect(week6.lines[0].targetDuration!.max.amount).toBeCloseTo(150 * 1.3 * 1.1, 1);
  });
});
