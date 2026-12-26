import { describe, expect, it } from 'vitest';
import { addDays, isoWeekday } from '../../utils/dates';
import type { RunRoad } from '../running/runRoad';
import { conflictsForGoals } from './goalConflicts';
import { buildGoalDraft, suggestPriority } from './goalDraft';
import { afterAgreeLine, changedDetails, expectedTime, firstRaceDay, roadView, runGoalHero, type RunGoalFacts } from './runGoalView';

// Made-up dates and times.
const TODAY = '2027-01-04';
const facts = (over: Partial<RunGoalFacts> = {}): RunGoalFacts => ({ details: { variant: '10k' }, date: '2027-04-04', today: TODAY, logs: [], plannedSessions: [], templates: [], settings: {}, ...over });
const week = (n: number, minutes: number | null, more = {}) => {
  const monday = new Date(Date.UTC(2027, 0, 4 + 7 * n)).toISOString().slice(0, 10);
  return { monday, minutes, ...(minutes === null ? {} : { date: new Date(Date.UTC(2027, 0, 10 + 7 * n)).toISOString().slice(0, 10) }), ...more };
};
const road = (weeks: ReturnType<typeof week>[], raceDate: string, planned = weeks.length, stops = false) => ({ raceDate, weeks, planned, stops }) as RunRoad;

describe('the day a new goal opens on', () => {
  it('is a Sunday, later for a longer distance', () => {
    const days = ['5k', '10k', 'half', 'marathon'].map((variant) => firstRaceDay({ variant }, TODAY));
    for (const d of days) expect(isoWeekday(d)).toBe(7);
    expect([...days].sort()).toEqual(days);
    expect(days[0] > TODAY).toBe(true);
  });
  it('moves on to a week that fits beside another race, and stays put without a clash', () => {
    const half = { variant: 'half' };
    const alone = firstRaceDay(half, TODAY);
    const race = (date: string) => buildGoalDraft({ id: 'ten', now: TODAY, tile: 'run_race', details: { variant: '10k' }, date, name: '', priority: 'top', order: 0 });
    const beside = race(addDays(alone, -1));
    const day = firstRaceDay(half, TODAY, [beside]);
    expect(day > alone).toBe(true);
    expect(isoWeekday(day)).toBe(7);
    const own = (date: string) => ({ ...race(date), id: 'half', details: half, priority: suggestPriority([beside], date, undefined, { tile: 'run_race', details: half }) });
    expect(conflictsForGoals([beside, own(alone)], new Set(), TODAY)).toHaveLength(1);
    expect(conflictsForGoals([beside, own(day)], new Set(), TODAY)).toEqual([]);
    // The week before has room only for a race without a build-up.
    expect(own(addDays(day, -7)).priority).toBe('verkenning');
    expect(own(day).priority).not.toBe('verkenning');
    // A race far away, or one already behind you, changes nothing.
    expect(firstRaceDay(half, TODAY, [race(addDays(alone, 200))])).toBe(alone);
    expect(firstRaceDay(half, TODAY, [race('2026-12-01')])).toBe(alone);
  });
});

describe('the hero of a running goal', () => {
  it('says how long to go and why there is no expected time yet', () => {
    expect(runGoalHero(facts())).toMatchObject({ value: { number: 13 }, caption: expect.stringMatching(/^Zo 4 april 2027\. Na een testloop/) });
    // No promise of a time that never comes.
    expect(runGoalHero(facts({ beginner: true })).caption).toBe('Zo 4 april 2027.');
    expect(runGoalHero(facts({ noTestAhead: true })).caption).toBe('Zo 4 april 2027.');
    expect(runGoalHero(facts({ details: { variant: 'marathon' } })).caption).toContain('geen verwachte tijd');
  });
  it('counts days in the last two weeks, and knows the day itself', () => {
    expect(runGoalHero(facts({ date: '2027-01-05' })).value).toEqual({ number: 1, unit: 'dag' });
    expect(runGoalHero(facts({ date: TODAY })).value).toEqual({ word: 'Vandaag' });
  });
  it('without a day, or with a day behind you, it promises nothing', () => {
    expect(runGoalHero(facts({ date: undefined })).value).toEqual({ state: 'Nog geen dag' });
    expect(runGoalHero(facts({ date: '2026-12-01' })).value).toEqual({ state: 'Voorbij' });
  });
  it('gives no time to who starts again', () => {
    expect(expectedTime(facts({ beginner: true })).status).toBe('none');
  });
});

describe('the road to the race', () => {
  const ten = { variant: '10k' };
  it('marks the longest week, and what is only an expectation', () => {
    const view = roadView(road([week(0, 50), week(1, 60), week(2, null), week(3, 80), week(4, 45)], '2027-02-14', 3), ten)!;
    expect(view.longest.minutes).toBe(80);
    expect(view.chart).toMatchObject({ values: [50, 60, null, 80, 45], planned: 3, lead: 0, startLabel: '50 min', peak: { index: 3, label: '80 min' }, light: [4], caption: 'Het gestreepte stuk is een verwachting en de losse punten zijn je rustigere weken.' });
  });
  it('names the weeks of walking and jogging', () => {
    const walk = { walkJog: true };
    expect(roadView(road([week(0, 30, walk), week(1, 35, walk), week(2, 40)], '2027-01-31'), ten)!.chart).toMatchObject({ lead: 2, caption: 'De eerste 2 weken wandel en jog je.' });
    // Everything that is drawn is explained, also when a walk, an easier week and a dashed part come together.
    expect(roadView({ ...road([week(0, 30, walk), week(1, 40, walk), week(2, 30), week(3, 50)], '2027-02-07'), planned: 3 }, ten)!.chart.caption).toBe('De eerste 2 weken wandel en jog je. Het gestreepte stuk is een verwachting en de losse punten zijn je rustigere weken.');
    expect(roadView(road([week(0, 30, walk), week(1, 35, walk)], '2027-01-24'), ten)!.chart.caption).toBe('Tot je wedstrijd wandel en jog je.');
  });
  it('draws no race where the plan ends before it', () => {
    const view = roadView(road([week(0, 50), week(1, 60)], '2027-04-04', 2, true), ten)!;
    expect(view.chart.goal).toBeUndefined();
    expect(view.chart.endLabel).toBe('60 min');
  });
  it('a climb has no easy weeks, a dip has, and the end label is a week on the line', () => {
    const view = roadView(road([50, 60, 70, 45, 80, 90, 60, 50].map((m, n) => week(n, m)), '2027-06-06', 8, true), ten)!;
    expect(view.chart.light).toEqual([3, 6, 7]);
    expect(view.chart.endLabel).toBe('90 min');
  });
  it('has nothing to draw without a run', () => {
    expect(roadView(road([week(0, null)], '2027-01-17'), ten)).toBeUndefined();
  });
});

describe('what Akkoord does', () => {
  const line = (near: number, later: number, onlyLengths = false, lengths = false) => afterAgreeLine({ near, later, onlyLengths }, { lengths });
  it('names hikes that only get another climb or pack', () => {
    expect(afterAgreeLine({ near: 1, later: 8, onlyLengths: true }, { lengths: true, hikes: 'only' })).toContain('Je bergtochten worden anders');
    // Runs change as well: then it is a number of trainings, and not only their length.
    expect(afterAgreeLine({ near: 1, later: 8, onlyLengths: true }, { lengths: true, hikes: 'too' })).toContain('verandert 1 training in');
  });
  it('says it in one line', () => {
    expect(line(1, 0)).toBe('Na Akkoord verandert 1 training in de komende 2 weken.');
    expect(line(2, 3)).toBe('Na Akkoord veranderen 2 trainingen in de komende 2 weken en 3 daarna.');
    expect(line(0, 3)).toContain('blijven de komende 2 weken gelijk');
    expect(line(0, 0, true, true)).toContain('Alleen de lengte');
    expect(line(0, 0, true)).toContain('blijven zoals ze zijn');
  });
  it('with only other lengths never says that a week with a longer run stays the same', () => {
    expect(line(2, 9, true)).toBe('Na Akkoord blijven je dagen gelijk. De lengte verandert van 2 trainingen in de komende 2 weken en 9 daarna.');
    expect(line(1, 0, true)).toBe('Na Akkoord blijven je dagen gelijk. De lengte verandert van 1 training in de komende 2 weken.');
    expect(line(0, 4, true)).toBe('Na Akkoord blijven de komende 2 weken gelijk. Daarna verandert de lengte van 4 trainingen.');
  });
});

describe('another distance', () => {
  const stored = { variant: '10k', distanceKm: 10, targetMinutes: 49.5 };
  it('empties the goal time and never fills one in', () => {
    expect(changedDetails({ variant: '10k', targetMinutes: 47 }, { variant: 'marathon', distanceKm: 42.2 })).toEqual({ variant: 'marathon', distanceKm: 42.2, targetMinutes: undefined });
    expect(changedDetails({ variant: 'eigen', distanceKm: 16, targetMinutes: 90 }, { distanceKm: 18 }).targetMinutes).toBeUndefined();
    expect(changedDetails({ variant: 'marathon', distanceKm: 42.2 }, { variant: '10k', distanceKm: 10 }).targetMinutes).toBeUndefined();
  });
  it('back on the stored distance it is your own stored goal again', () => {
    const half = changedDetails(stored, { variant: 'half', distanceKm: 21.1 }, stored);
    expect(half.targetMinutes).toBeUndefined();
    expect(JSON.stringify(changedDetails(half, { variant: '10k', distanceKm: 10 }, stored))).toBe(JSON.stringify(stored));
  });
  it('another day or time leaves the rest', () => {
    expect(changedDetails(stored, { targetMinutes: 48 }, stored)).toEqual({ ...stored, targetMinutes: 48 });
  });
});
