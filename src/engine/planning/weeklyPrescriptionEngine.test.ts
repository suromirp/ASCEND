import { describe, it, expect } from 'vitest';
import { computeWeeklyPrescriptionPlan, keepsInPlace } from './weeklyPrescriptionEngine';
import { keyId } from '../goals/capability';
import { addDays } from '../../utils/dates';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { CapabilityGap } from '../../models/capability';
import type { ProgressionDecision } from '../../models/progression';
import type { TrainingGoal } from '../../models/goals';
import type { GoalFocus, FeasibilityAssessment } from '../../models/feasibility';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { GoalOverview } from '../goals/goalOverview';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';

// A Monday: the committed weeks begin on 09-07 and 09-14, and the forecast on 09-21.
const ASOF = '2026-09-07';
const ANCHOR_WEEK = '2026-09-14';
// The first week of the forecast.
const FORECAST_WEEK_1 = '2026-09-21';
// The second week of the forecast.
const FORECAST_WEEK_2 = '2026-09-28';

const ASCENT_KEY = { dimension: 'ascent_capacity' as const };
const ASCENT_KEY_ID = keyId(ASCENT_KEY);

function availability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function goal(overrides: Partial<TrainingGoal> = {}): TrainingGoal {
  return {
    id: 'goal-gr5', name: 'GR5', requirements: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    // In the band `specific`, though no fixture below depends on it.
    status: 'active', targetDate: '2026-10-18',
    ...overrides,
  } as TrainingGoal;
}

function gap(overrides: Partial<CapabilityGap> = {}): CapabilityGap {
  return { key: ASCENT_KEY, demand: { amount: 1000, unit: 'm_elevation_gain' }, status: 'meets', confidence: 'medium', criticality: 'critical', explanation: '', ...overrides };
}

function focus(overrides: Partial<GoalFocus> = {}): GoalFocus {
  return { goalId: 'goal-gr5', score: 50, normalizedPct: 100, reasons: [], asOf: ASOF, ...overrides };
}

function feasibility(overrides: Partial<FeasibilityAssessment> = {}): FeasibilityAssessment {
  return { goalId: 'goal-gr5', status: 'on_track', confidence: 'medium', explanation: '', ...overrides };
}

function overview(overrides: Partial<GoalOverview> = {}): GoalOverview {
  const g = overrides.goal ?? goal();
  return { goal: g, gaps: overrides.gaps ?? [gap()], feasibility: overrides.feasibility ?? feasibility({ goalId: g.id }), focus: overrides.focus ?? focus({ goalId: g.id }) };
}

function decision(overrides: Partial<ProgressionDecision> = {}): ProgressionDecision {
  return { key: ASCENT_KEY, state: 'progress', reason: 'test reason', ruleId: 'TEST', poorResponsePattern: false, accumulationReviewDue: false, ...overrides };
}

const tplHike: SessionTemplate = {
  id: 'tpl_hike', name: 'Berghike', type: 'hiking', durationVariants: { full: 120 },
  outdoorTarget: { targetElevationM: 800, targetDistanceKm: 15 },
};
const tplStrength: SessionTemplate = { id: 'tpl_strength', name: 'Kracht A', type: 'strength', durationVariants: { full: 60 } };

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 };
}

describe('computeWeeklyPrescriptionPlan', () => {
  it('folds multi-week sequentially: week+3 grows off week+2\'s freshly computed row when no persisted history exists yet, and every item stays in the forecast range', () => {
    const plannedSessions = [
      // The anchor is the last committed week, with a baseline of 1.
      session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK),
      // The first forecast week already has one matching session, and the second has none.
      session('fw1-1', tplHike.id, '2026-09-23', FORECAST_WEEK_1),
    ];

    const result = computeWeeklyPrescriptionPlan(
      [FORECAST_WEEK_1, FORECAST_WEEK_2], [goal()], [overview()], new Map([[ASCENT_KEY_ID, decision({ state: 'progress' })]]),
      plannedSessions, [tplHike], availability(), null, [], [], undefined, undefined, ASOF,
    );

    expect(result.prescriptions).toHaveLength(2);
    expect(result.prescriptions.map((p) => p.weekStartDate)).toEqual([FORECAST_WEEK_1, FORECAST_WEEK_2]);
    // The baseline of 1, plus 1, which stays under the cap.
    expect(result.prescriptions[0].lines[0].targetSessionCount).toBe(2);
    // It follows the fixed anchor and not the output of the week before.
    expect(result.prescriptions[1].lines[0].targetSessionCount).toBe(2);

    // Nothing may land inside the committed weeks. A `replace` item has no date of its own, so it is checked
    // through its planned session.
    const plannedById = new Map(plannedSessions.map((s) => [s.id, s]));
    for (const item of result.proposal.changes) {
      const date = item.newSessionDraft?.scheduledDate ?? item.toDate ?? item.fromDate;
      if (date !== undefined) {
        expect(date >= FORECAST_WEEK_1).toBe(true);
      } else if (item.plannedSessionId) {
        expect(plannedById.get(item.plannedSessionId)?.weekStartDate).not.toBe(ANCHOR_WEEK);
      }
    }

    expect(result.proposal.trigger).toBe('weekly_prescription_computed');
  });

  it('Test CANDIDATE-NUMBERS-ACTUALLY-SUPPLIED: a progress line whose session count didn\'t change still gets a real, non-undefined targetDistance/elevationGain on its TrainingPrescription', () => {
    const plannedSessions = [
      // The anchor week is already at the cap of 2 sessions, so the count does not grow while the volume still
      // does. Then the count stays and only the content changes.
      session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK),
      session('anchor2', tplHike.id, '2026-09-18', ANCHOR_WEEK),
      session('fw1-1', tplHike.id, '2026-09-21', FORECAST_WEEK_1),
      session('fw1-2', tplHike.id, '2026-09-24', FORECAST_WEEK_1),
    ];

    const result = computeWeeklyPrescriptionPlan(
      [FORECAST_WEEK_1], [goal()], [overview()], new Map([[ASCENT_KEY_ID, decision({ state: 'progress' })]]),
      plannedSessions, [tplHike], availability(), null, [], [], undefined, undefined, ASOF,
    );

    const line = result.prescriptions[0].lines[0];
    // Already at the cap.
    expect(line.targetSessionCount).toBe(2);
    // The state really is `progress` and not `consolidate`.
    expect(line.decision).toBe('progress');

    // The week already has two of them, so the change must come through the content only.
    expect(result.proposal.changes.some((i) => i.action === 'add' || i.action === 'remove')).toBe(false);

    const replaceItems = result.proposal.changes.filter((i) => i.action === 'replace' && (i.plannedSessionId === 'fw1-1' || i.plannedSessionId === 'fw1-2'));
    expect(replaceItems.length).toBeGreaterThan(0);

    const writtenIds = new Set(replaceItems.map((i) => i.newPrescriptionId));
    const written = result.newTrainingPrescriptions.filter((p) => writtenIds.has(p.id));
    expect(written.length).toBeGreaterThan(0);
    for (const prescription of written) {
      expect(prescription.elevationGain).toBeDefined();
      expect(prescription.elevationGain!.amount).toBeGreaterThan(0);
    }
  });

  it('Test STRENGTH-OCCUPANCY-NEVER-BYPASSED: a week already fully booked with strength sessions never gets a session silently double-booked onto an occupied day', () => {
    // Strength has no demand from a goal, so it has no focus to weigh. It may be swapped out when a goal needs the
    // day, but only visibly; only recovery is protected.
    const fullWeek = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'];
    const plannedSessions = [
      // A baseline of 1 stays under the cap, so growth is asked for.
      session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK),
      ...fullWeek.map((d, i) => session(`str${i}`, tplStrength.id, d, FORECAST_WEEK_1)),
    ];

    const result = computeWeeklyPrescriptionPlan(
      [FORECAST_WEEK_1], [goal()], [overview()], new Map([[ASCENT_KEY_ID, decision({ state: 'progress' })]]),
      plannedSessions, [tplHike, tplStrength], availability(), null, [], [], undefined, undefined, ASOF,
    );

    // The line asks for growth, from 1 to 2.
    expect(result.prescriptions[0].lines[0].targetSessionCount).toBe(2);

    const adds = result.proposal.changes.filter((i) => i.action === 'add');
    const removes = result.proposal.changes.filter((i) => i.action === 'remove');
    // The growth was given.
    expect(adds.length).toBeGreaterThan(0);

    // Never a silent double booking: every date of an addition was freed by an explicit removal.
    for (const add of adds) {
      const date = add.newSessionDraft!.scheduledDate;
      const freed = removes.find((r) => r.toDate === date);
      expect(freed).toBeDefined();
      expect(fullWeek.some((_d, idx) => freed!.plannedSessionId === `str${idx}`)).toBe(true);
      // Never a removal without a reason.
      expect(freed!.reason?.length).toBeGreaterThan(0);
    }
  });

  it('week-over-week KEEP: a matching skeleton keeps from the second forecast week onward (the first forecast week has no computed predecessor to compare against), and stays keep on re-run with no new items', () => {
    // The third week of the forecast.
    const FORECAST_WEEK_3 = '2026-10-05';
    const plannedSessions = [
      session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK),
      session('fw1-1', tplHike.id, '2026-09-21', FORECAST_WEEK_1),
      session('fw2-1', tplHike.id, '2026-09-28', FORECAST_WEEK_2),
      session('fw3-1', tplHike.id, '2026-10-05', FORECAST_WEEK_3),
    ];
    const decisionsByKey = new Map([[ASCENT_KEY_ID, decision({ state: 'consolidate' })]]);
    const weekStarts = [FORECAST_WEEK_1, FORECAST_WEEK_2, FORECAST_WEEK_3];

    const first = computeWeeklyPrescriptionPlan(
      weekStarts, [goal()], [overview()], decisionsByKey, plannedSessions, [tplHike], availability(), null, [], [], undefined, undefined, ASOF,
    );

    // The first forecast week has nothing before it, because a committed week has no prescription, so it is never
    // `keep`.
    expect(first.prescriptions[0].lines[0].decision).toBe('consolidate');
    // The later weeks match the week before them within the same run.
    expect(first.prescriptions[1].lines[0].decision).toBe('keep');
    expect(first.prescriptions[2].lines[0].decision).toBe('keep');
    // Every week already matches its target.
    expect(first.proposal.changes).toEqual([]);

    const second = computeWeeklyPrescriptionPlan(
      weekStarts, [goal()], [overview()], decisionsByKey, plannedSessions, [tplHike], availability(), null, first.prescriptions, [], undefined, undefined, ASOF,
    );

    // The same input gives the same output: `consecutiveKeepWeeks` shows how far the pattern repeats in this batch
    // and does not count on with every run.
    expect(second.prescriptions[1].lines[0].decision).toBe('keep');
    expect(second.prescriptions[1].consecutiveKeepWeeks).toBe((first.prescriptions[1] as WeeklyPrescription).consecutiveKeepWeeks);
    expect(second.proposal.changes).toEqual([]);
  });

  it('a persisted row for a week no longer in the current batch (the horizon rolled forward) still extends the keep chain — never just the freshly-recomputed sibling', () => {
    // The third week of the forecast.
    const FORECAST_WEEK_3 = '2026-10-05';
    const plannedSessions = [
      session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK),
      session('fw1-1', tplHike.id, '2026-09-21', FORECAST_WEEK_1),
      session('fw2-1', tplHike.id, '2026-09-28', FORECAST_WEEK_2),
      session('fw3-1', tplHike.id, '2026-10-05', FORECAST_WEEK_3),
    ];
    const decisionsByKey = new Map([[ASCENT_KEY_ID, decision({ state: 'consolidate' })]]);

    // Batch 1, today.
    const batch1 = computeWeeklyPrescriptionPlan(
      [FORECAST_WEEK_1, FORECAST_WEEK_2], [goal()], [overview()], decisionsByKey, plannedSessions, [tplHike], availability(), null, [], [], undefined, undefined, ASOF,
    );
    expect(batch1.prescriptions[1].consecutiveKeepWeeks).toBe(1);

    // Batch 2, at a later start: the horizon moved on, so the first week is no longer computed. The week before
    // must come from the stored history, or the chain breaks silently.
    const batch2 = computeWeeklyPrescriptionPlan(
      [FORECAST_WEEK_2, FORECAST_WEEK_3], [goal()], [overview()], decisionsByKey, plannedSessions, [tplHike], availability(), null, batch1.prescriptions, [], undefined, undefined, ASOF,
    );

    expect(batch2.prescriptions[0].weekStartDate).toBe(FORECAST_WEEK_2);
    // The chain goes on through the stored row of the week before.
    expect(batch2.prescriptions[0].lines[0].decision).toBe('keep');
    // The same as in batch 1.
    expect(batch2.prescriptions[0].consecutiveKeepWeeks).toBe(1);
    // A week that is new to every batch follows the fresh row of the week before it.
    expect(batch2.prescriptions[1].lines[0].decision).toBe('keep');
    expect(batch2.prescriptions[1].consecutiveKeepWeeks).toBe(2);
  });
});

// With the default week the prescription may never take out a session of the pattern to put another one in. The
// text gives the plain fact first, without terms such as "forecast-bereik".
describe('computeWeeklyPrescriptionPlan: what is stated with it', () => {
  const run = (plannedSessions: PlannedSession[], days: TrainingAvailability = availability()) => computeWeeklyPrescriptionPlan(
    [FORECAST_WEEK_1], [goal()], [overview()], new Map([[ASCENT_KEY_ID, decision({ state: 'progress' })]]),
    plannedSessions, [tplHike, tplRest], days, null, [], [], undefined, undefined, ASOF,
  ).proposal.consequences;
  // Recovery never makes room, so a week with recovery on every day is really full.
  const tplRest: SessionTemplate = { id: 'tpl_rest', name: 'Herstel', type: 'recovery', durationVariants: { full: 30 } };

  it('says from when it applies, in plain words', () => {
    const text = run([session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK)]);
    expect(text).toBe('Geldt over twee weken. Deze en volgende week blijven zoals ze zijn.');
  });

  it('says it dryly when a week is full', () => {
    const full = Array.from({ length: 7 }, (_, i) => session(`s${i}`, 'tpl_rest', addDays(FORECAST_WEEK_1, i), FORECAST_WEEK_1));
    const text = run([session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK), ...full]);
    expect(text).toContain('In 1 week past niet alles: er is geen dag waar het bij kan.');
    expect(text).not.toMatch(/forecast|week \+2|\u2013|\u2014/);
  });

  // The text may not say that every day is taken while a day is free on which you do not train.
  it('does not say that every day is taken when there is a free day on which you do not train', () => {
    // Recovery from Monday to Saturday; Sunday is empty, but you do not train on Sunday.
    const sixDays = Array.from({ length: 6 }, (_, i) => session(`s${i}`, 'tpl_rest', addDays(FORECAST_WEEK_1, i), FORECAST_WEEK_1));
    const text = run([session('anchor1', tplHike.id, '2026-09-16', ANCHOR_WEEK), ...sixDays], availability({ allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'] }));
    expect(text).toContain('In 1 week past niet alles: er is geen dag waar het bij kan.');
    expect(text).not.toContain('elke dag');
  });
});

describe('computeWeeklyPrescriptionPlan — the default weekly pattern stays', () => {
  it('never removes the long run (or any pattern session) from a forecast week', async () => {
    const { buildDefaultProgramData } = await import('../../data/defaultProgram');
    const { templates, program } = buildDefaultProgramData();
    const pattern = templates.filter((t) => t.defaultDayOfWeek);
    const weekOf = (monday: string) => pattern.map((t) => session(`${monday}-${t.id}`, t.id, new Date(Date.parse(monday) + (t.defaultDayOfWeek! - 1) * 86400000).toISOString().slice(0, 10), monday));
    const plannedSessions = [...weekOf('2026-09-07'), ...weekOf(ANCHOR_WEEK), ...weekOf(FORECAST_WEEK_1), ...weekOf(FORECAST_WEEK_2)];
    const keys = [ASCENT_KEY, { dimension: 'endurance_duration' as const, discipline: 'hiking' }, { dimension: 'descent_tolerance' as const }];
    const decisionsByKey = new Map(keys.map((key) => [keyId(key), decision({ key, state: 'progress' })]));
    const goalOverviews = [overview({ gaps: keys.map((key) => gap({ key, status: 'gap' })) })];
    for (const state of ['progress', 'consolidate', 'reduce'] as const) {
      for (const d of decisionsByKey.values()) d.state = state;
      const result = computeWeeklyPrescriptionPlan(
        [FORECAST_WEEK_1, FORECAST_WEEK_2], [goal()], goalOverviews, decisionsByKey, plannedSessions, templates, availability(), null, [], [], program, 'automatic', ASOF,
      );
      const removed = result.proposal.changes.filter((c) => c.action === 'remove').map((c) => plannedSessions.find((s) => s.id === c.plannedSessionId)?.templateId);
      expect(removed, state).toEqual([]);
    }
  });
});

describe('what the weekly prescription never takes out', () => {
  it('keeps the test runs, the race and the extra trainings, besides the weekly pattern', () => {
    for (const id of ['tpl_test_run', 'tpl_race', 'tpl_strides_run', 'tpl_fartlek', 'tpl_progression_run', 'tpl_recovery_run', 'tpl_ruck_walk']) {
      expect(keepsInPlace({ id, defaultDayOfWeek: undefined })).toBe(true);
    }
    expect(keepsInPlace({ id: 'tpl_long_run', defaultDayOfWeek: 7 })).toBe(true);
    // A template without a weekday or a reason of its own may still be swapped.
    expect(keepsInPlace({ id: 'tpl_bergconditie', defaultDayOfWeek: undefined })).toBe(false);
  });

  it('keeps what fills a slot of the pattern: tempo run, intervals, hills up and down, mountain hike, first hike day', () => {
    for (const id of ['tpl_tempo_run', 'tpl_intervals', 'tpl_hills_descent', 'tpl_mountain_hike', 'tpl_hike_day_one']) {
      expect(keepsInPlace({ id, defaultDayOfWeek: undefined }), id).toBe(true);
    }
  });

  it('keeps a strength training that only the week shape gives a day', () => {
    for (const id of ['tpl_full_body', 'tpl_lower_b']) expect(keepsInPlace({ id, defaultDayOfWeek: undefined }), id).toBe(true);
  });

  it('keeps whatever you or an accepted proposal fixed in place', () => {
    expect(keepsInPlace({ id: 'tpl_bergconditie', defaultDayOfWeek: undefined }, { lock: { by: 'user', at: '' } })).toBe(true);
  });
});
