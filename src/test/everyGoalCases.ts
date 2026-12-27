// The made-up athletes of the test `everyGoal`: every kind of goal, for a beginner, an average and a trained person, soon
// and far away, on every kind of day, one goal and several. Each one takes a few seconds, so a new one replaces another
// or adds something no other one shows. `known` lists each fault the app still has: its code in the backlog, the check of
// `goalReplayChecks.ts` that finds it and how often. A repair takes its entry out of here.

import type { GoalDetails } from '../models/goals';
import { addDays } from '../utils/dates';
import { REPLAY_START, type GoalAsk, type Level, type Route, type Scenario } from './goalReplayKit';

export interface GoalCase extends Scenario { known: Readonly<Record<string, number>> }

/** The Sunday that ends week `n`, or a day before it. */
const inWeek = (n: number, daysBefore = 0) => addDays(REPLAY_START, 7 * n - 1 - daysBefore);
const [SATURDAY, FRIDAY, WEDNESDAY, MONDAY] = [1, 2, 4, 6];

const race = (variant: string, date: string, more: GoalDetails = {}): GoalAsk => ({ tile: 'run_race', details: { variant, ...more } as GoalDetails, date });
const trek = (shelter: 'hut' | 'tent', days: number, date?: string, name?: string): GoalAsk => ({
  tile: 'trek', details: { shelter, days, distanceKm: 14 * days, gainM: 750 * days, lossM: 750 * days }, ...(date ? { date } : {}), ...(name ? { name } : {}),
});
const dayHike = (date: string): GoalAsk => ({ tile: 'day_hike', details: { distanceKm: 24, gainM: 1500, lossM: 1500 }, date });

const form = (...goals: GoalAsk[]): Route => ({ kind: 'form', goals });
const start = (answers: Extract<Route, { kind: 'wizard' }>['answers']): Route => ({ kind: 'wizard', answers });
const one = (name: string, level: Level, route: Route, known: GoalCase['known'] = {}, more: Partial<Scenario> = {}): GoalCase => ({ name: `${name}, ${level}`, level, route, known, ...more });

export const RACES: readonly GoalCase[] = [
  one('5 km in 3 weeks from the start', 'beginner', start({ goal: 'race', race: '5k', goalDate: inWeek(3) })),
  one('5 km in 9 weeks', 'trained', form(race('5k', inWeek(9))),
    { 'I-825 undo': 1 }),
  one('10 km in 11 weeks from the start', 'beginner', start({ goal: 'race', race: '10k', goalDate: inWeek(11) })),
  one('10 km in 11 weeks', 'average', form(race('10k', inWeek(11))),
    { 'I-823 second card': 1, 'I-825 undo': 1 }),
  one('10 km on a Wednesday, closed after it', 'trained', form(race('10k', inWeek(11, WEDNESDAY))),
    { 'I-825 undo': 1 }, { closes: true }),
  one('10 km on a Saturday with a target time, yes to every question', 'average', form(race('10k', inWeek(11, SATURDAY), { targetMinutes: 55 })),
    { 'I-823 second card': 1, 'I-825 undo': 1 }, { accepts: true }),
  one('10 km on a Saturday without a log', 'average', { kind: 'form', logs: 'none', goals: [race('10k', inWeek(11, SATURDAY))] },
    { 'I-823 second card': 1, 'I-825 undo': 1 }),
  one('10 km on a Wednesday from the start', 'average', start({ goal: 'race', race: '10k', goalDate: inWeek(11, WEDNESDAY) }),
    { 'I-823 second card': 1, 'I-824 unasked': 2 }),
  one('10 km on a Friday from the start', 'trained', start({ goal: 'race', race: '10k', goalDate: inWeek(11, FRIDAY) })),
  one('10 km from the start, a run on the day after the long one', 'average', start({ goal: 'race', race: '10k', goalDate: inWeek(12), allowedDays: [1, 3, 5, 7], daysPerWeek: 4 }),
    { 'I-958 hard run after long run': 2 }),
  one('10 km without a date from the start', 'average', start({ goal: 'race', race: '10k' }),
    { 'I-824 unasked': 3 }),
];
export const LONG_RACES: readonly GoalCase[] = [
  one('half marathon in 4 weeks', 'average', form(race('half', inWeek(4))),
    { 'I-825 undo': 1 }),
  one('half marathon in 13 weeks from the start', 'average', start({ goal: 'race', race: 'half', goalDate: inWeek(13) }),
    { 'I-824 unasked': 3 }),
  one('half marathon in 13 weeks from the start, an hour is no trouble', 'average', start({ goal: 'race', race: 'half', goalDate: inWeek(13), running: 'hour' }),
    { 'I-824 unasked': 5 }),
  one('half marathon from the start, an hour is no trouble, one run long ago', 'average', start({ goal: 'race', race: 'half', goalDate: inWeek(13), running: 'hour' }),
    { 'I-824 unasked': 5 }, { oldRun: 40 }),
  one('half marathon on a Friday', 'beginner', form(race('half', inWeek(13, FRIDAY))),
    { 'I-825 undo': 1 }),
  one('marathon in 6 weeks from the start', 'trained', start({ goal: 'race', race: 'full', goalDate: inWeek(6) }),
    {}),
  one('marathon in 19 weeks from the start', 'average', start({ goal: 'race', race: 'full', goalDate: inWeek(19) }),
    { 'I-823 second card': 1, 'I-824 unasked': 6 }),
  one('marathon in 19 weeks', 'trained', form(race('marathon', inWeek(19))),
    { 'I-825 undo': 1, 'I-823 second card': 1 }),
];
export const TREKS: readonly GoalCase[] = [
  one('four days of huts in 4 weeks', 'trained', form(trek('hut', 4, inWeek(4, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-824 unasked': 1 }),
  one('four days of huts in 17 weeks', 'beginner', form(trek('hut', 4, inWeek(17, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1 }),
  one('four days of huts on a Wednesday, closed after it', 'average', form(trek('hut', 4, inWeek(17, WEDNESDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-824 unasked': 3 }, { closes: true }),
  one('ten days with a tent from a Monday', 'average', form(trek('tent', 10, inWeek(17, MONDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-824 unasked': 3 }),
  one('trek in 17 weeks from the start', 'average', start({ goal: 'trek', goalDate: inWeek(17, SATURDAY) }),
    { 'I-824 unasked': 3 }),
  one('trek without a date from the start', 'trained', start({ goal: 'trek' })),
  one('hard day hike in 15 weeks', 'average', form(dayHike(inWeek(15, SATURDAY))),
    { 'I-825 undo': 1, 'I-824 unasked': 3 }),
  one('mountaineering in 25 weeks', 'trained', form({ tile: 'mountaineering', details: { days: 2, gainM: 1400, packKg: 10 }, date: inWeek(25, SATURDAY) }),
    { 'I-825 undo': 1, 'I-824 unasked': 3 }),
];
export const SEVERAL: readonly GoalCase[] = [
  one('5 km, 10 km and half marathon', 'average', form(race('5k', inWeek(8)), race('10k', inWeek(14)), race('half', inWeek(22))),
    { 'I-825 undo': 1, 'I-823 second card': 2 }),
  one('10 km two weeks before a half marathon', 'trained', form(race('half', inWeek(13)), race('10k', inWeek(11))),
    { 'I-825 undo': 1 }),
  one('trek with a 10 km before it', 'average', form(trek('hut', 4, inWeek(24, SATURDAY)), race('10k', inWeek(12))),
    { 'I-825 undo': 1, 'I-823 second card': 2, 'I-824 unasked': 4 }),
  one('10 km and a trek added after it', 'average', form(race('10k', inWeek(12)), trek('hut', 4, inWeek(24, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 3, 'I-824 unasked': 4 }),
  one('half marathon and a trek added after it', 'trained', form(race('half', inWeek(13)), trek('hut', 4, inWeek(26, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-824 unasked': 3 }),
  one('half marathon, a trek before it and one long after it', 'average', form(race('half', inWeek(20)), trek('hut', 4, inWeek(14, SATURDAY)), trek('tent', 5, inWeek(30, SATURDAY), 'Tweede tocht')),
    { 'I-825 undo': 1, 'I-823 second card': 4, 'I-824 unasked': 1 }),
  one('two treks', 'beginner', form(trek('hut', 4, inWeek(17, SATURDAY)), trek('tent', 5, inWeek(30, SATURDAY), 'Tweede tocht')),
    { 'I-825 undo': 1, 'I-823 second card': 1 }),
  one('stronger with a 10 km before it', 'average', form({ tile: 'stronger', details: {}, date: inWeek(14) }, race('10k', inWeek(12))),
    { 'I-825 undo': 1 }),
];
export const NO_DATE: readonly GoalCase[] = [
  one('stronger from the start', 'average', start({ goal: 'stronger' })),
  one('stay fit from the start', 'beginner', start({ goal: 'fit' })),
  one('get fitter from the start', 'trained', start({ goal: 'improve' })),
];
/** What comes in between: missed weeks with the app closed, illness, and holidays, before and just before the goal. */
export const BREAKS: readonly GoalCase[] = [
  one('10 km with three missed weeks and a calmer return', 'trained', form(race('10k', inWeek(13))),
    { 'I-825 undo': 1 }, { life: { missed: [{ from: 28, days: 21 }], calm: true } }),
  one('10 km with a holiday of nine days', 'trained', form(race('10k', inWeek(13))),
    { 'I-825 undo': 1 }, { life: { away: [{ from: 33, days: 9, kind: 'no_training' }] } }),
  one('10 km with ten days of fever', 'average', form(race('10k', inWeek(13))),
    { 'I-825 undo': 1, 'I-823 second card': 1 }, { life: { ill: [{ from: 28, days: 10, kind: 'below_neck' }], calm: true } }),
  one('10 km with a cold', 'beginner', form(race('10k', inWeek(13))),
    { 'I-825 undo': 1 }, { life: { ill: [{ from: 30, days: 4, kind: 'above_neck' }] } }),
  one('half marathon with fever in the last two weeks', 'average', form(race('half', inWeek(15, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1 }, { life: { ill: [{ from: 91, days: 4, kind: 'below_neck' }] } }),
  one('marathon with a holiday of sixteen days', 'average', form(race('marathon', inWeek(19))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-875 sheet of a break': 1 }, { life: { away: [{ from: 33, days: 16, kind: 'no_training' }], calm: true } }),
  one('half marathon with six missed weeks and a calmer return', 'trained', form(race('half', inWeek(20))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-942 week jump': 1 }, { life: { missed: [{ from: 28, days: 42 }], calm: true } }),
  one('marathon with six missed weeks and no to the calmer return', 'average', form(race('marathon', inWeek(24))),
    { 'I-825 undo': 1, 'I-823 second card': 1, 'I-941 not ready and not told': 1 }, { life: { missed: [{ from: 42, days: 42 }] } }),
  one('10 km with eighteen missed days and a calmer return', 'trained', form(race('10k', inWeek(16))),
    { 'I-825 undo': 1 }, { life: { missed: [{ from: 28, days: 18 }], calm: true } }),
  one('four days of huts with illness, a holiday and missed days', 'average', form(trek('hut', 4, inWeek(17, SATURDAY))),
    { 'I-825 undo': 1, 'I-824 unasked': 3, 'I-875 sheet of a break': 1 }, {
    life: { ill: [{ from: 20, days: 4, kind: 'stomach' }], away: [{ from: 40, days: 9, kind: 'no_training' }], missed: [{ from: 60, days: 4 }], calm: true },
  }),
  one('four days of huts with twenty-one missed days and a calmer return', 'average', form(trek('hut', 4, inWeek(24, SATURDAY))),
    { 'I-825 undo': 1, 'I-824 unasked': 2 }, { life: { missed: [{ from: 105, days: 21 }], calm: true } }),
  one('four days of huts with two weeks without a gym', 'beginner', form(trek('hut', 4, inWeek(17, SATURDAY))),
    { 'I-825 undo': 1, 'I-823 second card': 1 }, { life: { away: [{ from: 33, days: 14, kind: 'no_gym' }] } }),
  one('stronger with a holiday of nine days', 'average', start({ goal: 'stronger' }),
    {}, { life: { away: [{ from: 33, days: 9, kind: 'no_training' }] } }),
];
/** Sports the app has no build-up for: it has to say so. */
export const NO_BUILD_UP: readonly GoalCase[] = [
  one('trail run', 'average', form({ tile: 'trail', details: { distanceKm: 20, gainM: 800, lossM: 800 }, date: inWeek(16) }),
    { 'I-825 undo': 1, 'I-827 no build-up but other lengths': 1 }, { after: 7 }),
  one('bike tour', 'trained', form({ tile: 'bike', details: { distanceKm: 100 }, date: inWeek(16) }),
    { 'I-825 undo': 1, 'I-827 no build-up but other lengths': 1 }, { after: 7 }),
  one('triathlon', 'beginner', form({ tile: 'triathlon', details: { variant: 'sprint' } as GoalDetails, date: inWeek(16) }),
    { 'I-825 undo': 1, 'I-827 no build-up but other lengths': 1 }, { after: 7 }),
];
