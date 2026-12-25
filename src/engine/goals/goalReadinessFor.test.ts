import { describe, it, expect } from 'vitest';
import { goalReadinessFor, usesMilestoneReadiness } from './goalReadinessFor';
import { computeMainGoalReadiness } from './gr5Readiness';
import { estimatedHikingMinutes } from './goalRoute';
import type { GoalDetails, GoalKindId, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';

const TODAY = '2026-10-28';
const OLD = '2026-01-01T10:00:00Z';
const goal = (kind: GoalKindId, details: GoalDetails, createdAt = OLD): TrainingGoal => ({
  id: `g-${kind}`, name: 'Doel', status: 'active', targetDate: '2027-06-01', createdAt, updatedAt: createdAt, kind, details, requirements: [],
} as TrainingGoal);

let n = 0;
const base = (date: string, minutes: number): SessionLog => ({
  id: `l${n++}`, templateId: 't', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
});
const hike = (date: string, minutes: number, km: number, upDown: number): SessionLog => ({
  ...base(date, minutes), outdoorData: { durationMinutes: minutes, distanceKm: km, elevationGainM: upDown, elevationLossM: upDown, source: 'manual' },
} as SessionLog);
const run = (date: string, minutes: number, km: number, gain = 0): SessionLog => ({
  ...base(date, minutes), type: 'cardio', sport: 'running', templateId: 'tpl_easy_run',
  cardioData: { modality: 'run', durationMinutes: minutes, distanceKm: km, elevationGainM: gain, source: 'manual' },
} as SessionLog);
const lift = (date: string, kg: number): SessionLog => ({
  ...base(date, 60), type: 'strength', sport: 'strength', templateId: 'tpl_lower',
  strengthData: [{ exerciseId: 'squat', exerciseName: 'Squat', sets: [{ reps: 5, weightKg: kg, rir: 0 }] }],
} as unknown as SessionLog);

const DIN = estimatedHikingMinutes(10, 500, 500);
const hikesAt = (dates: string[]) => dates.map((d) => hike(d, Math.round(DIN * 1.15), 10, 500));
const day = (createdAt?: string) => goal('day_hike', { distanceKm: 16, gainM: 1200, timeLimitMinutes: 420 }, createdAt);

describe('which calculation belongs to which goal', () => {
  it('a day hike with a time limit gets the meter Tempo, a trail with a cutoff too', () => {
    const r = goalReadinessFor(day(), hikesAt(['2026-10-20', '2026-10-13', '2026-10-06']), TODAY, {})!;
    expect(r.meters.some((m) => m.key === 'tempo')).toBe(true);
    const trail = goal('trail', { variant: 'ultra', distanceKm: 50, gainM: 2500, expectedMinutes: 660, cutoffMinutes: 660 });
    const t = goalReadinessFor(trail, [run('2026-10-15', 270, 25, 1000)], TODAY, {})!;
    expect(t.meters.some((m) => m.key === 'tempo')).toBe(true);
  });

  it('a running race with a goal time gets the facts of the race', () => {
    const r = goalReadinessFor(goal('run_race', { variant: '10k', distanceKm: 10, targetMinutes: 50 }), [], TODAY, {})!;
    expect(r.race?.status).toBe('none');
  });

  it('Sterker worden gets the strength meter', () => {
    const g = goal('stronger', { strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }] });
    const r = goalReadinessFor(g, [lift('2026-10-20', 90)], TODAY, {})!;
    expect(r.meters.find((m) => m.key === 'krachttrend')?.text).toBe('Squat nog 10 kg voor 5 herhalingen');
  });

  it('the goal with the milestones calculates like Je stand, and says nothing while there is nothing to measure', () => {
    const g = { ...goal('trek_hut', {}), requirements: [] } as TrainingGoal;
    const direct = computeMainGoalReadiness(g.requirements, [], TODAY);
    const r = goalReadinessFor(g, [], TODAY, {}, { isMain: true });
    expect(r === undefined).toBe(direct.percent === undefined);
    if (r) expect(r.percent).toBe(direct.percent);
  });

  it('a main goal that is a race gets the race calculation, a trek or a goal without kind the milestone calculation', () => {
    const race = goal('run_race', { variant: '10k', distanceKm: 10, targetMinutes: 50 });
    expect(goalReadinessFor(race, [], TODAY, {}, { isMain: true })?.race?.status).toBe('none');
    const strong = goal('stronger', { strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }] });
    const sr = goalReadinessFor(strong, [lift('2026-10-20', 90)], TODAY, {}, { isMain: true })!;
    expect(sr.meters.some((m) => m.key === 'krachttrend')).toBe(true);
    expect(usesMilestoneReadiness(goal('trek_hut', {}))).toBe(true);
    expect(usesMilestoneReadiness(goal('trek_tent', {}))).toBe(true);
    expect(usesMilestoneReadiness({ ...goal('trek_hut', {}), kind: undefined } as TrainingGoal)).toBe(true);
    expect(usesMilestoneReadiness(race)).toBe(false);
    expect(usesMilestoneReadiness(day())).toBe(false);
  });

  it('for a trek the number of Je stand (computeMainGoalReadiness) equals that of the Ascend card', () => {
    const reqs = [{ id: 'r', kind: 'distance', target: { amount: 20, unit: 'km' } }] as unknown as TrainingGoal['requirements'];
    const g = { ...goal('trek_hut', {}), requirements: reqs } as TrainingGoal;
    const logs = hikesAt(['2026-10-20', '2026-10-13']);
    const card = goalReadinessFor(g, logs, TODAY, {}, { isMain: true });
    const ownCard = computeMainGoalReadiness(g.requirements, logs, TODAY);
    expect(card?.percent).toBe(ownCard?.percent);
    expect(card?.sentence).toBe(ownCard?.sentence);
  });

  it('a goal without own calculation gets the normal one', () => {
    const r = goalReadinessFor(goal('fit', { weeklyMinutes: 150, strengthDays: 2 }), [run('2026-10-20', 40, 6)], TODAY, {})!;
    expect(r.race).toBeUndefined();
    expect(r.meters.length).toBeGreaterThan(0);
  });
});

describe('the settings are passed on to the calculation', () => {
  const logs = hikesAt(['2026-10-20', '2026-10-13', '2026-10-06']);
  const tempo = (settings: Parameters<typeof goalReadinessFor>[3]) => goalReadinessFor(day(), logs, TODAY, settings)!.meters.find((m) => m.key === 'tempo')!.share;

  it('the margin with a time limit: no margin gives a higher meter than 5% and then 10%', () => {
    expect(tempo({ limitMargin: 'none' })).toBeGreaterThan(tempo({ limitMargin: 'five' }));
    expect(tempo({ limitMargin: 'five' })).toBeGreaterThan(tempo({ limitMargin: 'ten' }));
    expect(tempo({})).toBe(tempo({ limitMargin: 'ten' }));
    expect(tempo({ limitMargin: 'zomaar' })).toBe(tempo({}));
  });

  it('the growth in calculating: cautious gives a lower meter', () => {
    expect(tempo({ goalGrowth: 'careful' })).toBeLessThan(tempo({}));
    expect(tempo({ goalGrowth: 'kapot' })).toBe(tempo({}));
  });

  it('the growth also applies to Sterker worden', () => {
    const g = goal('stronger', { strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }] });
    const l = [lift('2026-10-20', 90)];
    const avg = goalReadinessFor(g, l, TODAY, {})!.meters.find((m) => m.key === 'krachttrend')!.share;
    const careful = goalReadinessFor(g, l, TODAY, { goalGrowth: 'careful' })!.meters.find((m) => m.key === 'krachttrend')!.share;
    expect(careful).toBeLessThan(avg);
  });
});

describe('the difference with four weeks back (since)', () => {
  const dates = ['2026-09-28', '2026-09-23', '2026-09-18'];
  it('for a day hike it only counts when the goal itself existed for four weeks', () => {
    const fresh = goalReadinessFor(day('2026-10-27T10:00:00Z'), hikesAt(dates), TODAY, {})!;
    expect(fresh.change).toBeUndefined();
    const old = goalReadinessFor(day(), hikesAt(dates), TODAY, {})!;
    expect(typeof old.change).toBe('number');
  });

  it('for Sterker worden and a trail run too', () => {
    const s = goal('stronger', { strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }] }, '2026-10-27T10:00:00Z');
    expect(goalReadinessFor(s, [lift('2026-09-28', 90), lift('2026-10-20', 92)], TODAY, {})!.change).toBeUndefined();
    const t = goal('trail', { variant: 'ultra', distanceKm: 50, gainM: 2500, cutoffMinutes: 660 }, '2026-10-27T10:00:00Z');
    expect(goalReadinessFor(t, [run('2026-09-28', 270, 25, 1000), run('2026-10-20', 270, 25, 1000)], TODAY, {})!.change).toBeUndefined();
  });
});
