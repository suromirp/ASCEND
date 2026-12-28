import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { EXAMPLE_DAYS } from '../../data/trekDays';
import { BODY_PART_OPTIONS } from '../../data/bodyAreas';
import { isLeavePeriod } from '../week/leave';
import { hikeMinutes, homeStrength, nowLines, PAIN_SPOTS, runMinutes, runNowFrom, startComplaint, startRange, WEEK_KM, withTrekDay } from './startNow';

const TODAY = '2027-01-11';

describe('what you run now', () => {
  it('turns your longest run into the start of the plan', () => {
    expect([1, 4, 5, 8, 9, 10, 14, 15, 40].map((longestKm) => runNowFrom({ weekKm: 'to10', longestKm }))).toEqual(['none', 'none', 'short', 'hour', 'hour', 'hour', 'hour', 'long', 'long']);
    expect(runNowFrom({})).toBeUndefined();
  });
  it('who runs many kilometres in short runs still gets the week of a runner, with its own longest run', () => {
    expect(runNowFrom({ weekKm: 'to45', longestKm: 9 })).toBe('long');
    expect(runNowFrom({ weekKm: 'to45', longestKm: 4 })).toBe('none');
  });
  it('counts in steps of five minutes and never past four hours', () => {
    expect([undefined, 5, 8, 21, 40].map(runMinutes)).toEqual([undefined, 30, 50, 125, 240]);
  });
  it('opens every answer on a longest run that fits in such a week', () => {
    for (const [i, { longest }] of WEEK_KM.entries()) expect(longest).toBeLessThanOrEqual([10, 20, 30, 45, 60][i] / 2);
  });
});

it('a hike counts for the least your answer stands for', () => {
  expect([undefined, 'to1', 'to2', 'to4', 'more'].map((a) => hikeMinutes(a as never))).toEqual([0, 45, 60, 120, 240]);
});

describe('a day of your trek', () => {
  const goal: TrainingGoal = { id: 'g', name: 'Tocht', status: 'paused', requirements: [], createdAt: '', updatedAt: '' };
  it('stores the example you chose for every day, with a pack that fits where you sleep', () => {
    const tent = withTrekDay(goal, { trekDay: 'hard', trekDays: 4 }, 'tent');
    const hut = withTrekDay(goal, { trekDay: 'hard', trekDays: 4 }, 'hut');
    const { km, metres } = EXAMPLE_DAYS.hard.value;
    expect(tent.details).toMatchObject({ days: 4, distanceKm: 4 * km, gainM: 4 * metres });
    expect(tent.execution).toBe('stages');
    expect(hut.details!.packKg!).toBeLessThan(tent.details!.packKg!);
    expect(tent.requirements.length).toBeGreaterThan(0);
  });
  it('without an answer the goal stays as it was', () => expect(withTrekDay(goal, {})).toBe(goal));
});

describe('strength at home', () => {
  it('is a period without a gym of twelve weeks, with your own weight and the runs as planned', () => {
    const [period] = homeStrength(TODAY, [], 'leave-1')!;
    expect(isLeavePeriod(period)).toBe(true);
    expect(period).toEqual({ id: 'leave-1', kind: 'no_gym', startDate: TODAY, endDate: '2027-04-04', noGym: { amount: 'normal', strength: 'bodyweight', hills: false } });
  });
  it('never lies over a period of your own', () => {
    const own = { id: 'own', kind: 'free_days' as const, startDate: '2027-02-01', endDate: '2027-02-07' };
    expect(homeStrength(TODAY, [own], 'leave-1')).toBeUndefined();
    const later = { ...own, startDate: '2027-05-01', endDate: '2027-05-07' };
    expect(homeStrength(TODAY, [later], 'leave-1')?.map((p) => p.id)).toEqual(['leave-1', 'own']);
  });
});

describe('pain at the start', () => {
  it('every spot is one Lichaam knows', () => {
    for (const spot of PAIN_SPOTS) expect(BODY_PART_OPTIONS, spot).toContain(spot);
  });
  it('is a complaint of today with how bad it is, and nothing without pain', () => {
    expect(startComplaint(undefined, TODAY)).toBeUndefined();
    expect(startComplaint({ score: 0 }, TODAY)).toBeUndefined();
    expect(startComplaint({ spot: 'Knie', score: 1 }, TODAY)).toEqual({ date: TODAY, bodyPart: 'Knie', severity: 'licht' });
    expect(startComplaint({ spot: 'Knie', score: 8 }, TODAY)?.severity).toBe('ernstig');
  });
  it('the proposal of your plan says that another one follows, only when one does', () => {
    expect(nowLines({ pain: { spot: 'Knie', score: 1 }, today: TODAY })).toEqual([]);
    expect(nowLines({ pain: { spot: 'Knie', score: 5 }, today: TODAY })).toEqual(['Je gaf aan dat je last hebt van je knie. Hierna krijg je een voorstel dat die plek ontziet.']);
  });
});

describe('what is within reach', () => {
  const of = (goalMinutes?: number) => startRange({ recent: { km: 10, minutes: 55 }, goalMinutes, km: 10, date: '2027-04-04', today: TODAY })!;
  it('lies around or under your recent time and does not move with your goal', () => {
    const { from, to, tooFast } = of();
    expect(from).toBeLessThan(to);
    expect(from).toBeLessThan(55);
    expect(from).toBeGreaterThan(45);
    expect(tooFast).toBe(false);
    expect([of(40).from, of(40).to, of(40).tooFast]).toEqual([from, to, true]);
    expect(of(60).tooFast).toBe(false);
  });
  it('says nothing without a recent time', () => expect(startRange({ goalMinutes: 50, km: 10, today: TODAY })).toBeUndefined());
});
