import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { GAP_NEWS_SHIFT, gapGoalOf, newTestSentence, racePaceSentence, resolveGapMoments, setTimeSentence } from './gapMoments';
import { racePaces } from '../running/racePaces';
import { PREDICTION_SPREAD, type TestResult } from '../running/racePrediction';
import { buildGoalDraft } from '../goals/goalDraft';

// All numbers are made up: a 10 km in 47:00.
const TODAY = '2026-11-30';
const RACE = '2027-03-06';
const test = (date: string, minutes: number): TestResult => ({ date, km: 5, minutes });
const paces = (...tests: TestResult[]) => racePaces(tests, 10);
const input = (p: ReturnType<typeof paces>, target: number | null = 47) => ({ paces: p, km: 10, targetMinutes: target ?? undefined, raceDate: RACE, today: TODAY, growth: 'average' as const });

describe('gapMoments: moment 1, under the field of the target time', () => {
  it('names the gap as a dry fact, with the same calculation as the card', () => {
    const s = setTimeSentence(input(paces(test('2026-11-17', 27.5))))!;
    expect(s).toMatch(/^Je verwachte tijd nu is 57:\d\d\. Op 6 maart: ongeveer \d\d tot \d\d minuten\. .* is dan niet realistisch: .* Je doeltijd blijft zoals jij hem kiest\.$/);
  });

  it('gives a slower range if you chose careful growth', () => {
    const p = paces(test('2026-11-17', 27.5));
    const fast = (growth: 'average' | 'careful') => Number(/ongeveer (\d+) tot/.exec(setTimeSentence({ ...input(p), growth })!)![1]);
    expect(fast('careful')).toBeGreaterThan(fast('average'));
  });

  it('stays silent without a test, without a target time, without a date and with a doubtful test', () => {
    expect(setTimeSentence(input(undefined))).toBeUndefined();
    expect(setTimeSentence(input(paces(test('2026-11-17', 27)), null))).toBeUndefined();
    expect(setTimeSentence({ ...input(paces(test('2026-11-17', 27))), raceDate: undefined })).toBeUndefined();
    expect(setTimeSentence({ ...input(paces(test('2026-09-17', 26), test('2026-11-17', 29))) })).toBeUndefined();
  });

  it('stays silent if the target time is within the band: there is nothing to report', () => {
    expect(setTimeSentence(input(paces(test('2026-11-17', 27.5)), 58))).toBeUndefined();
  });

  it('stays silent if the race is past', () => {
    expect(setTimeSentence({ ...input(paces(test('2026-11-17', 27))), raceDate: '2026-11-17' })).toBeUndefined();
  });

  it('never uses a verdict about the goal', () => {
    const s = setTimeSentence(input(paces(test('2026-11-17', 27))))!;
    expect(s).not.toMatch(/ambiti|onrealisti|haalbaar|[\u2013\u2014]/i);
  });
});

describe('gapMoments: moment 2, after a test that says something new', () => {
  const before = paces(test('2026-10-06', 29.75));
  const after = paces(test('2026-10-06', 29.75), test('2026-11-26', 27.5));

  it('says how much faster your expected time became', () => {
    const s = newTestSentence({ ...input(after), previous: before })!;
    expect(s).toMatch(/^Deze test zet je verwachte tijd op 57:\d\d, \d:\d\d sneller dan de vorige\. Op 6 maart: ongeveer \d\d tot \d\d minuten\.$/);
  });

  it('stays silent with a test equal to the previous one and with a shift within the test noise', () => {
    const same = paces(test('2026-10-06', 29.75), test('2026-11-26', 29.75));
    expect(newTestSentence({ ...input(same), previous: before })).toBeUndefined();
    const tiny = paces(test('2026-10-06', 29.75), test('2026-11-26', 29.75 * (1 - GAP_NEWS_SHIFT / 2)));
    expect(newTestSentence({ ...input(tiny), previous: before })).toBeUndefined();
  });

  it('stays silent after a short night, also with real news', () => {
    expect(newTestSentence({ ...input(after), previous: before })).toBeDefined();
    expect(newTestSentence({ ...input(after), previous: before, afterShortNight: true })).toBeUndefined();
  });

  it('stays silent with a slower test and without a previous test', () => {
    const slower = paces(test('2026-10-06', 26.5), test('2026-11-26', 27));
    expect(newTestSentence({ ...input(slower), previous: paces(test('2026-10-06', 26.5)) })).toBeUndefined();
    expect(newTestSentence({ ...input(after), previous: undefined })).toBeUndefined();
  });

  it('stays silent with a goal that was already within the band, also after a faster test', () => {
    expect(newTestSentence({ ...input(after, 60), previous: before })).toBeUndefined();
  });

  it('also names it if your target time moves from outside to inside the band, without a big shift', () => {
    // From 60:00 to 58:30 is 2.5%, which is below the noise of a test. A target of 53:30 then lies just inside the
    // band.
    const prev = paces(test('2026-10-06', 60 / 2 ** 1.06 * 1));
    const now = paces(test('2026-10-06', 60 / 2 ** 1.06), test('2026-11-26', 58.5 / 2 ** 1.06));
    expect(newTestSentence({ ...input(prev), previous: undefined })).toBeUndefined();
    const s = newTestSentence({ ...input(now, 53.5), previous: prev })!;
    expect(s).toMatch(/^Deze test zet je verwachte tijd op 58:30, 1:30 sneller dan de vorige\./);
    // Without the target entering the band, such a small shift says nothing.
    expect(newTestSentence({ ...input(now, 47), previous: prev })).toBeUndefined();
  });

  it('uses the test noise of 3.5% and leaves the spread of the card at 2.5%', () => {
    expect(GAP_NEWS_SHIFT).toBe(0.035);
    expect(PREDICTION_SPREAD).toBe(0.025);
  });
});

describe('gapMoments: moment 4, the race pace at your expected time', () => {
  const goal = { goalId: 'g', km: 10, targetMinutes: 47, raceDate: RACE };
  const p = paces(test('2026-11-17', 27.5));

  it('is there from the start of the race block (eight weeks before the race week)', () => {
    // The first date is the Monday exactly eight weeks before the week of the race, and the second the day before it.
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-04' })).toMatch(/^Wedstrijdtempo op je verwachte tijd: 57:\d\d op 10 km, ongeveer 5:4\d per km\.$/);
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-03' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: p, date: RACE })).toBeDefined();
    expect(racePaceSentence({ goal, paces: p, date: '2027-03-07' })).toBeUndefined();
  });

  it('stays silent after a short night', () => {
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-18', afterShortNight: true })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: p, date: '2027-01-18', afterShortNight: false })).toBeDefined();
  });

  it('stays silent without a goal, without a test and with a doubtful test', () => {
    expect(racePaceSentence({ goal: undefined, paces: p, date: '2027-01-18' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: undefined, date: '2027-01-18' })).toBeUndefined();
    expect(racePaceSentence({ goal, paces: paces(test('2026-09-17', 26), test('2026-11-17', 29)), date: '2027-01-18' })).toBeUndefined();
  });
});

describe('gapMoments: the setting and the goal', () => {
  it('is on fixed moments until you choose otherwise', () => {
    expect(resolveGapMoments(undefined)).toBe('moments');
    expect(resolveGapMoments('setting')).toBe('setting');
    expect(resolveGapMoments('never')).toBe('never');
    expect(resolveGapMoments('altijd')).toBe('moments');
  });

  it('picks the next running race with distance, target time and date still to come', () => {
    const mk = (id: string, date: string, targetMinutes?: number): TrainingGoal => buildGoalDraft({ id, now: '2026-10-18T10:00:00.000Z', tile: 'run_race', details: { variant: '10k', targetMinutes }, date, name: id, priority: 'top', order: 0 });
    const goals = [mk('later', '2027-04-17', 50), mk('zonder', '2027-01-18'), mk('eerst', RACE, 47), mk('voorbij', '2026-11-17', 50)];
    expect(gapGoalOf(goals, TODAY)).toEqual({ goalId: 'eerst', km: 10, targetMinutes: 47, raceDate: RACE });
    expect(gapGoalOf([], TODAY)).toBeUndefined();
  });
});
