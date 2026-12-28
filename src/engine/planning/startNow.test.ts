import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { EXAMPLE_DAYS } from '../../data/trekDays';
import { BODY_PART_OPTIONS } from '../../data/bodyAreas';
import { isLeavePeriod } from '../week/leave';
import { hikeMinutes, homeLines, homeStrength, painLine, PAIN_SPOTS, runLines, runMinutes, runNowFrom, startComplaint, startRange, WEEK_KM, withTrekDay } from './startNow';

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
  expect([undefined, 'to2', 'to4', 'more'].map((a) => hikeMinutes(a as never))).toEqual([0, 60, 120, 240]);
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
  it('the plan only promises a proposal that comes, and else says that nothing changes', () => {
    const complaint = startComplaint({ spot: 'Knie', score: 5 }, TODAY);
    const said = (starts: string, on: string[]) => painLine(complaint, TODAY, starts, (_, day) => on.includes(day)).join();
    expect(painLine(startComplaint({ spot: 'Knie', score: 1 }, TODAY), TODAY, TODAY, () => true)).toEqual([]);
    expect(said(TODAY, [TODAY])).toContain('Hierna krijg je een voorstel dat die plek ontziet');
    expect(said('2027-01-18', ['2027-01-18'])).toContain('Vlak voor je begint krijg je een voorstel');
    for (const line of [said(TODAY, []), said('2027-01-18', [])]) {
      expect(line).toContain('Je trainingen blijven zoals ze zijn');
      expect(line).not.toContain('voorstel');
    }
  });
});

describe('your runs in the proposal', () => {
  const lines = (more: object) => runLines({ weekKm: 'to30', longestKm: 12, ...more }, 21.1, '2027-05-30', TODAY);
  it('repeats what you run, the easy pace of your time and whether your goal is within reach', () => {
    expect(lines({})).toEqual(['Je loopt nu 20 tot 30 km per week, met een langste loop van 12 km.']);
    const [, easy, goal] = lines({ recent: { km: 10, minutes: 50 }, goalMinutes: 110 });
    expect(easy).toMatch(/^Je liep 10 km in 50:00\. Daarbij past een rustig tempo van \d:\d\d tot \d:\d\d per km\.$/);
    expect(goal).toMatch(/^Je doel is 1:50\. Haalbaar lijkt nu /);
    expect(lines({ recent: { km: 10, minutes: 50 }, goalMinutes: 80 })[2]).toContain('sneller dan');
    expect(lines({ goalMinutes: 110 })[1]).toBe('Je doel is 1:50.');
  });
});

describe('strength at home in the proposal', () => {
  it('says until when, what 48 hours do, and when a period of your own is in the way', () => {
    const home = homeStrength(TODAY, [], 'leave-1');
    expect(homeLines({ asked: false, sessions: 2, today: TODAY })).toEqual([]);
    expect(homeLines({ asked: true, home, sessions: 1, today: TODAY })).toHaveLength(1);
    expect(homeLines({ asked: true, home, sessions: 3, today: TODAY })[1]).toContain('48 uur rust');
    expect(homeLines({ asked: true, sessions: 2, today: TODAY })[0]).toContain('nog niet in je plan');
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
