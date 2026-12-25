import { describe, expect, it } from 'vitest';
import { JOURNEY_TASKS } from '../../data/journeyTasks';
import { OWN_ROUTE_TASKS } from '../../data/journeyTasksOwn';
import { ALARM } from '../../data/soloSafety';
import { EMPTY_ROUTE_PLAN, EMPTY_SOLO_PLAN } from '../../models/routePlan';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { journeyProgress, markDone, tasksForRoute, tasksForShelter } from '../goals/journey';
import { departingTrek } from '../goals/journeyAccess';
import { buildOwnDepartureLetter, letterFor, ownLetterGaps } from '../today/departureLetter';
import { buildItinerary, sanitizeSoloPlan, withOwnRoute } from './routePlan';
import { leadingBlanks, ownDays, ownTrek, stageRouteOf, stagesTrek, withStageRoute } from './trekStages';

const TODAY = '2026-10-31';
const trek = (name: string, details: GoalDetails = {}, more: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'goal_trek', name, requirements: [], kind: 'trek_hut', details, status: 'active', targetDate: '2027-07-07', createdAt: '', updatedAt: '', ...more,
} as TrainingGoal);
const TOUR = { days: 10, distanceKm: 170, gainM: 10000, lossM: 9000 };

describe('stageRouteOf', () => {
  it('knows the GR5 by the name you gave it', () => {
    for (const name of ['GR5', 'De GR 5 in de zomer', 'gr-5 Alpen', 'Grande Traversée des Alpes', 'GTA en GR5']) expect(stageRouteOf(trek(name), undefined), name).toBe('gr5');
    expect(stageRouteOf(trek('GR5', { days: 30, distanceKm: 620, gainM: 30000, lossM: 30000 }), undefined)).toBe('gr5');
  });
  it('another route, another part of the GR5 and no goal have no stages', () => {
    for (const name of ['Tour du Mont Blanc', 'GR52', 'GR54', 'GR20', 'GR5 Vogezen', 'GR5 door de Ardennen', 'GR5 België', 'GR5 zuidelijk deel', 'GR5 Vlaanderen', 'GR5 Doubs', 'GTA', 'GTA Piemonte', 'Huttentocht']) expect(stageRouteOf(trek(name), undefined), name).toBe('own');
    expect(stageRouteOf(undefined, undefined)).toBe('own');
  });
  it('GTA is also a route in Italy, so it needs a distance that fits', () => {
    expect(stageRouteOf(trek('GTA', { distanceKm: 600, days: 30 }), undefined)).toBe('gr5');
    expect(stageRouteOf(trek('GTA Italië', { distanceKm: 600, days: 30 }), undefined)).toBe('own');
  });
  it('a week or a short stretch is not the whole GR5', () => {
    expect(stageRouteOf(trek('GR5', { days: 7 }), undefined)).toBe('own');
    expect(stageRouteOf(trek('GR5', { distanceKm: 170 }), undefined)).toBe('own');
  });
  it('the name the app gives a first trek says nothing by itself', () => {
    expect(stageRouteOf(trek('GR5 / ALPENKLAAR'), undefined)).toBe('own');
    expect(stageRouteOf(trek('GR5 / ALPENKLAAR', { distanceKm: 600, days: 32 }), undefined)).toBe('gr5');
  });
  it('your answer wins, for this goal under this name only', () => {
    const goal = trek('GR5 / ALPENKLAAR');
    const answers = withStageRoute(undefined, goal, 'gr5');
    expect(stageRouteOf(goal, answers)).toBe('gr5');
    expect(stageRouteOf({ ...goal, name: 'Tour du Mont Blanc' }, answers)).toBe('own');
    expect(stageRouteOf({ ...goal, id: 'other' }, answers)).toBe('own');
    expect(stageRouteOf(trek('GR5'), withStageRoute(answers, trek('GR5'), 'own'))).toBe('own');
  });
  it('reads past a damaged answer and keeps the good ones', () => {
    expect(stageRouteOf(trek('GR5'), { goal_trek: { route: 'x', name: 'GR5' } })).toBe('gr5');
    expect(stageRouteOf(trek('GR5'), 'broken')).toBe('gr5');
    expect(withStageRoute({ a: { route: 'own', name: 'A' }, b: 3 }, trek('T'), 'own')).toEqual({ a: { route: 'own', name: 'A' }, goal_trek: { route: 'own', name: 'T' } });
  });
});

describe('stagesTrek', () => {
  const main = trek('GR5', {}, { id: 'main' });
  const other = trek('Tour', TOUR, { id: 'tour' });
  const race = trek('10 km', {}, { id: 'race', kind: 'run_race' });
  const ladder = new Set(['main']);
  it('takes the trek you came from, otherwise the main one', () => {
    expect(stagesTrek([main, other], ladder, TODAY, 'tour')?.id).toBe('tour');
    expect(stagesTrek([main, other], ladder, TODAY)?.id).toBe('main');
    expect(stagesTrek([main, race], ladder, TODAY, 'race')?.id).toBe('main');
    expect(stagesTrek([main], ladder, TODAY, 'gone')?.id).toBe('main');
  });
  it('without one you came from: the active trek that leaves first, before a paused one', () => {
    const soon = { ...other, targetDate: '2027-03-01' } as TrainingGoal;
    expect(stagesTrek([main, soon], ladder, TODAY)?.id).toBe('tour');
    expect(stagesTrek([{ ...main, status: 'paused' }, other], ladder, TODAY)?.id).toBe('tour');
    expect(stagesTrek([{ ...main, status: 'paused' }], ladder, TODAY)?.id).toBe('main');
    // The same trek whose date the Reisplanner counts to.
    expect(departingTrek([main, soon], ladder, TODAY)?.id).toBe('tour');
  });
  it('a trek that waits for closing still shows itself', () => {
    const done = { ...other, targetDate: '2026-10-01' } as TrainingGoal;
    expect(stagesTrek([main, done], ladder, TODAY, 'tour')?.id).toBe('tour');
  });
  it('without a trek there is none', () => {
    expect(stagesTrek([race], new Set(), TODAY)).toBeUndefined();
    expect(stagesTrek([], new Set(), TODAY)).toBeUndefined();
  });
});

describe('ownTrek', () => {
  it('gives the dates and an average day from the answers', () => {
    const out = ownTrek(trek('Tour', TOUR), [], TODAY);
    expect(out).toMatchObject({ days: 10, start: '2027-07-07', end: '2027-07-16', missing: [], heavy: [] });
    expect(out.dayNow).toBeUndefined();
    expect(out.average.map((r) => [r.key, r.need])).toEqual([['distance', 17], ['time', 435], ['up', 1000], ['down', 900]]);
  });
  it('sets your best day of the last eight weeks beside it', () => {
    const log = { id: 'l', type: 'hiking', completedDate: '2026-10-20', durationMinutes: 240, outdoorData: { elevationGainM: 400, elevationLossM: 400, distanceKm: 12 } } as unknown as SessionLog;
    const best = Object.fromEntries(ownTrek(trek('Tour', TOUR), [log], TODAY).average.map((r) => [r.key, r.best]));
    expect(best).toEqual({ time: 240, distance: undefined, up: 400, down: 400 });
  });
  it('counts the day during the trek, and only then', () => {
    expect(ownTrek(trek('Tour', TOUR), [], '2027-07-07').dayNow).toBe(1);
    expect(ownTrek(trek('Tour', TOUR), [], '2027-07-16').dayNow).toBe(10);
    expect(ownTrek(trek('Tour', TOUR), [], '2027-07-17').dayNow).toBeUndefined();
  });
  it('says what is missing and makes nothing up', () => {
    const empty = ownTrek(trek('Tour'), [], TODAY);
    expect(empty.missing).toEqual(['days', 'distance', 'up', 'down']);
    expect(empty.average).toEqual([]);
    expect(empty.end).toBeUndefined();
    // Without the climb no walking time: the norm would give too short a day.
    const half = ownTrek(trek('Tour', { days: 10, distanceKm: 170 }), [], TODAY);
    expect(half.missing).toEqual(['up', 'down']);
    expect(half.average.map((r) => r.key)).toEqual(['distance']);
    expect(ownTrek({ ...trek('Tour', TOUR), status: 'paused', targetDate: undefined }, [], TODAY).missing).toEqual(['date']);
  });
  it('without a number of days the whole distance is not an average day', () => {
    const goal = trek('Tour', {}, { requirements: [{ id: 'k', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 600, unit: 'km' } }] });
    expect(ownTrek(goal, [], TODAY)).toMatchObject({ total: { km: 600 }, average: [], missing: ['days', 'up', 'down'] });
    const heavy = { ...goal, requirements: [...goal.requirements, { id: 'u', kind: 'elevationGain', scope: 'TOTAL_EVENT', target: { amount: 30000, unit: 'm' } }, { id: 'p', kind: 'distance', scope: 'PER_DAY', target: { amount: 25, unit: 'km' } }] } as TrainingGoal;
    expect(ownTrek(heavy, [], TODAY).heavy).toEqual([]);
  });
  it('asks again for a number of days that cannot be right', () => {
    expect(ownTrek(trek('Tour', { ...TOUR, days: 1000 }), [], TODAY)).toMatchObject({ missing: ['days'], average: [] });
  });
  it('a flat route with zero metres is filled in', () => {
    const flat = ownTrek(trek('Pieterpad', { days: 5, distanceKm: 100, gainM: 0, lossM: 0 }), [], TODAY);
    expect(flat.missing).toEqual([]);
    expect(flat.average.map((r) => r.key)).toEqual(['distance', 'time']);
  });
  it('keeps the heavy day you set yourself apart from the average', () => {
    const base = trek('Tour', TOUR, { requirements: [
      { id: 'a', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 170, unit: 'km' } },
      { id: 'b', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 10, unit: 'days' } },
      { id: 'c', kind: 'elevationGain', scope: 'TOTAL_EVENT', target: { amount: 10000, unit: 'm_elevation_gain' } },
      { id: 'd', kind: 'elevationGain', scope: 'PER_DAY', target: { amount: 1400, unit: 'm_elevation_gain' } },
    ] });
    const out = ownTrek(base, [], TODAY);
    expect(out.average.find((r) => r.key === 'up')?.need).toBe(1000);
    expect(out.heavy.find((r) => r.key === 'up')?.need).toBe(1400);
  });
  it('lists every day in calendar weeks, across a month and a year', () => {
    expect(ownDays('2026-12-30', 4).map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(ownDays(undefined, 2)).toEqual([{ day: 1 }, { day: 2 }]);
    expect(leadingBlanks('2027-07-07')).toBe(2);
    expect(leadingBlanks(undefined)).toBe(0);
  });
});

const FRENCH = /GR ?5|GR52|GR55|vanoise|haute-savoie|mercantour|queyras|menton|nice\b|thonon|chamonix|peisey|refuge|gîte|PGHM|Gendloc|clarée|maria hemelvaart|dertig loopdagen/i;

describe('the texts of another route', () => {
  it('no task names a place of the GR5, and none loses its tick', () => {
    const own = tasksForRoute(JOURNEY_TASKS, 'own');
    for (const task of own) expect(`${task.title} ${task.why} ${task.link?.label ?? ''} ${task.link?.url ?? ''}`, task.id).not.toMatch(FRENCH);
    expect(own.map((x) => [x.id, x.window, x.after])).toEqual(JOURNEY_TASKS.map((x) => [x.id, x.window, x.after]));
    const ticked = markDone(undefined, 'route-keuze', TODAY);
    for (const shelter of ['hut', 'tent', 'both'] as const) {
      expect(journeyProgress(tasksForShelter(own, shelter), ticked)).toEqual(journeyProgress(tasksForShelter(JOURNEY_TASKS, shelter), ticked));
    }
  });
  it('rewrites only tasks that exist, and the GR5 keeps its own', () => {
    const ids = new Set(JOURNEY_TASKS.map((x) => x.id));
    for (const id of Object.keys(OWN_ROUTE_TASKS)) expect(ids.has(id), id).toBe(true);
    expect(tasksForRoute(JOURNEY_TASKS, 'gr5')).toBe(JOURNEY_TASKS);
  });
  it('the alarm card gives 114 only as the French number', () => {
    const { own, gr5 } = ALARM;
    expect(JSON.stringify([own.reach, own.steps, own.noCoverage, own.cost])).not.toMatch(FRENCH);
    for (const line of own.steps.filter((s) => s.includes('114'))) expect(line).toContain('Frankrijk');
    expect(own.smsReach).toContain('Frankrijk');
    expect(gr5.steps[0]).toContain('PGHM');
  });
});

describe('the letter of another route', () => {
  const letterTrek = { ...ownTrek(trek('Tour du Mont Blanc', TOUR), [], TODAY), name: 'Tour du Mont Blanc', shelter: 'hut' as const, where: 'Dag 1: van het dal naar de eerste hut' };
  it('holds your trek and what you wrote, and nothing of the GR5', () => {
    const letter = buildOwnDepartureLetter(letterTrek, { ...EMPTY_SOLO_PLAN, who: 'Sam' });
    // The screen gets this letter, also when a stage plan of the GR5 is still stored.
    const days = buildItinerary(EMPTY_ROUTE_PLAN, '2027-07-07');
    expect(letterFor(letterTrek, days, { ...EMPTY_SOLO_PLAN, who: 'Sam' }).letter).toBe(letter);
    expect(letterFor(undefined, days, EMPTY_SOLO_PLAN).letter).toContain('GR5');
    expect(letter).toContain('Hoi Sam,');
    expect(letter).toContain('Tour du Mont Blanc');
    expect(letter).toContain('7 juli 2027');
    expect(letter).toContain('16 juli 2027');
    expect(letter).toContain('10 dagen, ongeveer 170 km, 10.000 m omhoog, 9.000 m omlaag');
    expect(letter).toContain('Dag 1: van het dal');
    expect(letter).not.toMatch(FRENCH);
  });
  it('asks for what is not there yet', () => {
    const bare = { ...ownTrek({ ...trek('Tocht'), status: 'paused', targetDate: undefined }, [], TODAY), name: 'Tocht', shelter: 'tent' as const, where: '' };
    expect(ownLetterGaps(EMPTY_SOLO_PLAN, bare)).toEqual(expect.arrayContaining(['de startdatum van je tocht', 'hoeveel dagen je loopt', 'waar je per dag loopt en slaapt']));
    expect(buildOwnDepartureLetter(bare, EMPTY_SOLO_PLAN)).toContain('De datums volgen nog.');
  });
  it('keeps your days through a backup, and an older plan reads as before', () => {
    expect(sanitizeSoloPlan({ ...EMPTY_SOLO_PLAN, ownRoutes: { a: 'Dag 1', b: 3, c: '' } })?.ownRoutes).toEqual({ a: 'Dag 1' });
    expect(withOwnRoute({ ...EMPTY_SOLO_PLAN, ownRoutes: { a: 'Dag 1', b: 'Hut' } }, 'b', 'Dal').ownRoutes).toEqual({ a: 'Dag 1', b: 'Dal' });
    expect(sanitizeSoloPlan({ ...EMPTY_SOLO_PLAN, ownRoutes: 'x' })).toEqual(EMPTY_SOLO_PLAN);
    expect(sanitizeSoloPlan({ ...EMPTY_SOLO_PLAN })).toEqual(EMPTY_SOLO_PLAN);
  });
});
