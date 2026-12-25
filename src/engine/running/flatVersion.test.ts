// The flat version: when it is offered, what it asks, and that log, watch and plan stay honest. Made-up trainings.
import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { findModalityByKey, flatChoice, flatWayOf, getModalities, isFlatWay, modalitySport } from '../../data/modalities';
import { placeBrief } from '../../data/placeBrief';
import { runningPain, type PlaceAdvice } from '../route/placeAdvice';
import { routeTarget } from '../route/routeTarget';
import { showSpotsFor } from '../route/trainingSpots';
import { defaultPlace, loggedPlace } from '../route/trainingPlace';
import { buildSessionBrief, placePlan } from '../today/sessionBrief';
import { coachLineForToday } from '../today/coach';
import { todayMission } from '../today/todayMission';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { buildWatchWorkout } from '../integrations/watchWorkout';
import { declineAscent } from './ascentAsk';
import { activityToDraft } from '../integrations/activityImport/activityDraft';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { chosenWayOf } from '../integrations/activityImport/plannedMatch';
import { workoutLine } from '../history/workoutDetails';
import { flatGuide, getTrainingGuide } from '../../data/trainingGuide';
import type { SessionLog } from '../../models/training';
import { resolveWatchModel } from '../integrations/watchFields';
import { watchSheet } from '../integrations/watchSheet';
import { addDays } from '../../utils/dates';
import { climbLimit, flatFacts, flatOffer, savedRouteMismatch, type FlatOfferInput } from './flatVersion';

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const HILLS = tpl('tpl_hill_intervals');
const LONG = tpl('tpl_long_run');
const date = program.startDate;
const home = (rule: 'A' | 'E' | 'B'): PlaceAdvice => ({ kind: 'advice', state: 'home', rule, reason: 'r' });
const drive = (rule: 'B' | 'K'): PlaceAdvice => ({ kind: 'advice', state: 'drive', rule, reason: 'r' });
const input = (over: Partial<FlatOfferInput> = {}): FlatOfferInput => {
  const template = over.template ?? HILLS;
  return { template, target: routeTarget({ template, date, program }), advice: home('A'), bestAscentM: 8, ownWay: false, pain: false, enabled: true, ...over };
};

describe('when the flat version is offered', () => {
  it('with advice to stay inside or to drive, for the hill repeats and the long run', () => {
    expect(flatOffer(input())).toBe('hill_blocks_flat');
    expect(flatOffer(input({ template: LONG, advice: home('B') }))).toBe('long_run_flat');
    expect(flatOffer(input({ template: LONG, advice: drive('B') }))).toBe('long_run_flat');
  });
  it('without usable advice only when no loop has climb', () => {
    expect(flatOffer(input({ advice: undefined, bestAscentM: 8 }))).toBe('hill_blocks_flat');
    expect(flatOffer(input({ advice: undefined, bestAscentM: 60 }))).toBeUndefined();
    expect(flatOffer(input({ advice: undefined, bestAscentM: undefined }))).toBeUndefined();
  });
  it('not when your loop or a closer hill is good enough, while searching, with pain or for the key hike', () => {
    expect(flatOffer(input({ advice: { kind: 'none', cause: 'fits', ascentM: 120, askedM: 130 } }))).toBeUndefined();
    expect(flatOffer(input({ advice: { kind: 'none', cause: 'searching' } }))).toBeUndefined();
    expect(flatOffer(input({ advice: { kind: 'advice', state: 'nearer', rule: 'A', reason: 'r' } }))).toBeUndefined();
    expect(flatOffer(input({ advice: home('E') }))).toBeUndefined();
    // Without a map the advice never reaches the pain rule, so pain counts by itself.
    expect(flatOffer(input({ pain: true }))).toBeUndefined();
    expect(flatOffer(input({ advice: undefined, pain: true }))).toBeUndefined();
    expect(flatOffer(input({ template: LONG, advice: drive('K') }))).toBeUndefined();
  });
  it('not when the app does not know what your loops give: no map, no heights or no start', () => {
    for (const cause of ['terrain', 'height', 'start'] as const) {
      for (const template of [HILLS, LONG]) expect(flatOffer(input({ template, advice: { kind: 'none', cause } })), cause).toBeUndefined();
    }
    expect(flatOffer(input({ advice: { kind: 'none', cause: 'places' }, bestAscentM: undefined }))).toBeUndefined();
  });
  it('with loops that are nearly flat also when not every place was read or the nearest hill needs the car', () => {
    const nearer = (travel: 'drive' | 'walk', rule: 'A' | 'E' | 'K' = 'A'): PlaceAdvice => ({ kind: 'advice', state: 'nearer', rule, reason: 'r', spot: { name: 'Heuvel', minutes: 9, travel, point: { lat: 50, lon: 5 } } });
    expect(flatOffer(input({ advice: { kind: 'none', cause: 'places' }, bestAscentM: 10 }))).toBe('hill_blocks_flat');
    expect(flatOffer(input({ advice: nearer('drive'), bestAscentM: 10 }))).toBe('hill_blocks_flat');
    // A hill you can walk to, a loop with some climb or pain: no offer.
    expect(flatOffer(input({ advice: nearer('walk'), bestAscentM: 10 }))).toBeUndefined();
    expect(flatOffer(input({ advice: nearer('drive'), bestAscentM: 40 }))).toBeUndefined();
    expect(flatOffer(input({ advice: nearer('drive', 'E'), bestAscentM: 10 }))).toBeUndefined();
  });
  it('not after a choice of your own, Niet nu, a lowered climb, or with the setting off', () => {
    expect(flatOffer(input({ ownWay: true }))).toBeUndefined();
    expect(flatOffer(input({ enabled: false }))).toBeUndefined();
    const asked = input().target.ascentM;
    expect(flatOffer(input({ ask: declineAscent(date, asked) }))).toBeUndefined();
    expect(flatOffer(input({ ask: { date, lowered: { from: asked, to: 40 } } }))).toBeUndefined();
  });
  it('never for a training that is there for the descending, nor for a flat run or a walk', () => {
    for (const id of ['tpl_hills_descent', 'tpl_easy_run', 'tpl_mountain_hike', 'tpl_bergconditie']) {
      expect(flatOffer(input({ template: tpl(id) })), id).toBeUndefined();
    }
  });
});

describe('what the flat version is', () => {
  it('names what stays and what is missing, and speaks of the goal only with a goal in the hills', () => {
    expect(flatFacts(HILLS, false)).toMatchObject({ keep: ['Hart en longen', 'Harde blokken'], miss: ['Klimkracht'] });
    expect(flatFacts(HILLS, false).effort).toMatch(/op gevoel/);
    expect(flatFacts(LONG, true)).toMatchObject({ keep: ['Hart en longen', 'Tijd op je benen'], miss: ['Klimkracht', 'Dalen'] });
    expect(flatFacts(LONG, true).goal).toBeDefined();
    expect(flatFacts(LONG, false).goal).toBeUndefined();
    expect(flatFacts(LONG, false).effort).toBeUndefined();
  });
  it('asks no climb and the same minutes, so more kilometres', () => {
    for (const template of [HILLS, LONG]) {
      const hilly = routeTarget({ template, date, program });
      const flat = routeTarget({ template, date, program, modalityKey: flatWayOf(template.id) });
      expect(hilly.ascentM).toBeGreaterThan(20);
      expect(flat.ascentM).toBe(0);
      expect(flat.hillRepeats).toBeUndefined();
      expect(flat.run?.minutes).toBe(hilly.run?.minutes);
      expect(flat.distanceKm).toBeGreaterThan(hilly.distanceKm);
    }
  });
  it('is a run, never the default, and the log keeps that it was flat', () => {
    for (const template of [HILLS, LONG, tpl('tpl_hills_descent')]) {
      const way = flatWayOf(template.id)!;
      expect(modalitySport(way)).toBe('running');
      expect(defaultPlace(template)).not.toBe(way);
      expect(loggedPlace(template, { outdoorData: { source: 'manual', durationMinutes: 45, environment: 'outdoor', modality: way } }, undefined)).toBe(way);
    }
  });
  it('a run from the watch on the day itself is logged as flat, a treadmill run or another way is not', () => {
    const session = { id: 'p', templateId: HILLS.id, scheduledDate: date, weekStartDate: date, status: 'planned' as const, order: 0 };
    const match = { session, template: HILLS };
    const run: ExternalActivity = { source: 'garmin', externalId: 'test:run-1', kind: 'run', start: `${date}T09:00:00`, durationSec: 2400, distanceM: 6000, treadmill: false };
    const draft = (activity: ExternalActivity, places: Record<string, string>) => activityToDraft(activity, HILLS, session, chosenWayOf(activity, match, places));
    expect(draft(run, { p: 'hill_blocks_flat' }).outdoorData?.modality ?? draft(run, { p: 'hill_blocks_flat' }).cardioData?.modality).toBe('hill_blocks_flat');
    expect(chosenWayOf({ ...run, treadmill: true }, match, { p: 'hill_blocks_flat' })).toBeUndefined();
    expect(chosenWayOf({ ...run, kind: 'hike' }, match, { p: 'hill_blocks_flat' })).toBeUndefined();
    expect(chosenWayOf(run, match, { p: 'hill_repeats_outdoor' })).toBeUndefined();
    expect(chosenWayOf(run, match, undefined)).toBeUndefined();
    expect(chosenWayOf({ ...run, start: `${addDays(date, 1)}T09:00:00` }, match, { p: 'hill_blocks_flat' })).toBeUndefined();
  });
  it('a run that measured hills is not logged as flat, and the done training does not say so either', () => {
    const session = { id: 'p', templateId: HILLS.id, scheduledDate: date, weekStartDate: date, status: 'planned' as const, order: 0 };
    const run: ExternalActivity = { source: 'garmin', externalId: 'test:run-2', kind: 'run', start: `${date}T09:00:00`, durationSec: 2400, distanceM: 6000, treadmill: false };
    const way = (elevationGainM: number) => chosenWayOf({ ...run, elevationGainM }, { session, template: HILLS }, { p: 'hill_blocks_flat' });
    expect(way(180)).toBeUndefined();
    expect(way(25)).toBe('hill_blocks_flat');
    const place = loggedPlace(HILLS, { outdoorData: { source: 'manual', durationMinutes: 40, environment: 'outdoor' } }, 'hill_blocks_flat');
    expect(place).toBe('hill_repeats_outdoor');
  });
  it('logged pain anywhere in the leg counts, hip and thigh too', () => {
    const log = (area: string, back = 1) => ({ id: 'l', templateId: 'tpl_easy_run', completedDate: addDays(date, -back), completedAt: `${date}T08:00:00.000Z`, type: 'cardio', title: 't', durationMinutes: 30, variant: 'full', source: 'manual', painReports: [{ area, score: 7 }] }) as SessionLog;
    for (const area of ['Knie', 'Heup', 'Heup of lies', 'Hamstring', 'Quadriceps', 'Bovenbeen']) expect(runningPain([log(area)], date), area).toBe(true);
    expect(runningPain([log('Schouder')], date)).toBe(false);
    expect(runningPain([log('Heup', 20)], date)).toBe(false);
  });
  it('the guide and the watch fields say nothing about climbing', () => {
    for (const template of [HILLS, LONG]) {
      const guide = getTrainingGuide(template.id)!;
      expect(JSON.stringify(flatGuide(guide).sections)).not.toMatch(/bergop|heuvel|helling|D\+/i);
      expect(flatGuide(guide).sections.length).toBeGreaterThan(0);
    }
    const sheet = (place?: string) => watchSheet({ template: HILLS, place, showStatus: false, fieldsShown: true, model: resolveWatchModel(undefined), brand: 'garmin', hasZonesNote: false }).fields!;
    expect(sheet().why).toContain('bergop');
    expect(sheet('hill_blocks_flat').why).not.toContain('bergop');
  });
  it('a flat choice that stayed behind after another kind says nothing about the new training', () => {
    expect(climbLimit({ templateId: LONG.id, asks: undefined, place: 'hill_blocks_flat', sessionId: 'p', date, today: date })).toBeUndefined();
    expect(climbLimit({ templateId: 'tpl_intervals', asks: undefined, place: 'hill_blocks_flat', sessionId: 'p', date, today: date })).toBeUndefined();
    expect(flatChoice(HILLS.id, 'long_run_flat')).toBeUndefined();
    expect(flatChoice(HILLS.id, 'hill_blocks_flat')).toBe('hill_blocks_flat');
    const mission = (place?: string) => todayMission({ template: HILLS, date, today: date, program, templates, logs: [], paces: undefined, minutes: 35, exerciseCount: undefined, loweredAscentM: undefined, place });
    expect(mission('long_run_flat')).toEqual(mission());
  });
  it('the logbook does not say uphill for a flat log', () => {
    const log = { templateId: HILLS.id, workout: { reps: 5, repSeconds: 60 } };
    expect(workoutLine(log)).toBe('5 × 60 s bergop');
    expect(workoutLine({ ...log, outdoorData: { source: 'manual', durationMinutes: 35, modality: 'hill_blocks_flat' } })).toBe('5 × 60 s');
  });
  it('a saved route of the other version gets one line, one that fits does not', () => {
    const hilly = { ascentM: 120, distanceM: 5000 };
    const flat = { ascentM: 15, distanceM: 6000 };
    expect(savedRouteMismatch(hilly, true, 0)).toMatch(/heuvels/);
    expect(savedRouteMismatch(flat, true, 0)).toBeUndefined();
    expect(savedRouteMismatch({ ascentM: 40, distanceM: 9000 }, true, 0)).toBeUndefined();
    expect(savedRouteMismatch(flat, false, 110)).toMatch(/vlak/);
    expect(savedRouteMismatch(hilly, false, 110)).toBeUndefined();
    expect(savedRouteMismatch(flat, false, 0)).toBeUndefined();
  });
  it('no screen says uphill, metres of climb or training places any more', () => {
    for (const template of [HILLS, LONG, tpl('tpl_hills_descent')]) {
      const way = flatWayOf(template.id)!;
      const brief = buildSessionBrief(template, date, program, { modalityKey: way, loweredAscentM: 0 });
      const plan = placePlan(buildWorkoutPlan(template, date, program)!, template.id, way);
      const words = [brief.headline, brief.purpose, ...brief.facts.map((f) => `${f.value} ${f.label}`), ...plan.builds.map((b) => b.why), ...plan.timeline.map((s) => `${s.label} ${s.detail ?? ''}`)].join(' | ');
      expect(words, template.id).not.toMatch(/bergop|omhoog|omlaag|hoogteverschil|naar beneden|\d m\b/i);
      expect(showSpotsFor(template, 'D+', way)).toBe(false);
      expect(placeBrief(template.id, way)).toBeDefined();
      const card = todayMission({ template, date, today: date, program, templates, logs: [], paces: undefined, minutes: 45, exerciseCount: undefined, loweredAscentM: 0, place: way });
      expect(coachLineForToday({ template, date, program, tomorrow: [], yesterdayLogs: [], templateById: new Map(), flat: true }), template.id).not.toMatch(/bergop/);
      expect(JSON.stringify(card), template.id).not.toMatch(/bergop|omhoog/i);
    }
  });
  it('keeps minutes and repeats on the watch, with names that are true on the flat', () => {
    const s = { id: 'p', templateId: HILLS.id, scheduledDate: date, weekStartDate: date, status: 'planned' as const, order: 0 };
    const hill = buildWatchWorkout(s, HILLS, program)!;
    const flat = buildWatchWorkout(s, HILLS, program, undefined, { places: { p: 'hill_blocks_flat' } })!;
    expect(flat.type).toBe('Run');
    expect(flat.movingTimeSec).toBe(hill.movingTimeSec);
    expect(flat.description).toBe(hill.description.replaceAll('Hard bergop', 'Hard op gevoel').replaceAll('Terug naar beneden', 'Rustig verder'));
    expect(flat.description).not.toBe(hill.description);
    expect(buildWatchWorkout(s, HILLS, program, undefined, { places: { p: 'hill_blocks_flat' }, placeWorkout: false })).toEqual(hill);
  });
  it('the names on the watch stay Dutch with the app in English', async () => {
    // As at the start of the app: English is there before any other module is read.
    vi.resetModules();
    const { setTexts } = await import('../../text/language');
    setTexts('en', await (await import('../../text/loadTexts')).loadTexts('en'));
    const watch = await import('../integrations/watchWorkout');
    const words = await import('../../data/placeBrief');
    const s = { id: 'p', templateId: HILLS.id, scheduledDate: date, weekStartDate: date, status: 'planned' as const, order: 0 };
    expect(words.placeBrief(HILLS.id, 'hill_blocks_flat')?.workLabel).toBe('hard, by feel');
    expect(watch.buildWatchWorkout(s, HILLS, program, undefined, { places: { p: 'hill_blocks_flat' } })!.description).toContain('Hard op gevoel');
    vi.resetModules();
  });
});

describe('climbLimit', () => {
  const today = date;
  it('is nothing for the flat version, the accepted number after Minder hoogtemeters, else absent', () => {
    const asks = { p: { date, lowered: { from: 300, to: 120 } } };
    expect(climbLimit({ templateId: LONG.id, asks, place: 'long_run_flat', sessionId: 'p', date, today })).toBe(0);
    expect(climbLimit({ templateId: LONG.id, asks, place: undefined, sessionId: 'p', date, today })).toBe(120);
    expect(climbLimit({ templateId: LONG.id, asks: undefined, place: 'long_run_outdoor', sessionId: 'p', date, today })).toBeUndefined();
  });
});

it('every flat way is outside, a run and the last resort', () => {
  const ways = templates.flatMap((t) => (getModalities(t.id) ?? []).filter((m) => isFlatWay(m.key)));
  expect(new Set(ways.map((m) => m.key))).toEqual(new Set(['hill_blocks_flat', 'long_run_flat']));
  for (const m of ways) expect(findModalityByKey(m.key)).toMatchObject({ environment: 'outdoor', role: 'FALLBACK' });
});
