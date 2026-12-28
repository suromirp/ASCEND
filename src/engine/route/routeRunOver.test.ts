// How much longer a running loop may be: advice 3 percent, walking keeps 12.
import { describe, expect, it } from 'vitest';
import { CLOSE_ENOUGH, SHORT_LIMIT } from './planner/planInput';
import { aimOf, better, fitsDistance, overLimitOf, tooShort } from './planner/loopScore';
import { proposalNotes } from './planner/proposalText';
import { RUN_OVER_ADVICE, resolveRunOver } from './routeClimbPlan';
import { rankSavedRoutes, placeNeed, suggestPlace, type PlaceNeed } from './places';
import { routeTarget } from './routeTarget';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Place, SavedRoute } from '../../models/place';
import type { SessionTemplate } from '../../models/training';

const loop = (distanceM: number) => ({ style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM, ascentM: 0, repeatedShare: 0 });
const run = { distanceKm: 10, ascentM: 0, overLimit: RUN_OVER_ADVICE };
const walk = { distanceKm: 10, ascentM: 0, minutes: 120 };

describe('Route mag langer zijn', () => {
  it('without a choice 3 percent applies, something strange too', () => {
    expect(resolveRunOver(undefined)).toBe(0.03);
    expect(resolveRunOver(0.5)).toBe(0.03);
    expect(resolveRunOver(0.12)).toBe(0.12);
  });

  it('104 percent drops out for running with the advice and fits for walking', () => {
    expect(fitsDistance(loop(10400), run)).toBe(false);
    expect(fitsDistance(loop(10300), run)).toBe(true);
    expect(fitsDistance(loop(10400), walk)).toBe(true);
  });

  it('with Ruim 110 percent goes through for running, with Iets langer it does not', () => {
    expect(fitsDistance(loop(11000), { ...run, overLimit: 0.12 })).toBe(true);
    expect(fitsDistance(loop(11000), { ...run, overLimit: 0.08 })).toBe(false);
  });

  it('the short side and a target without the field stay as they were', () => {
    expect(tooShort(loop(9000), run)).toBe(false);
    expect(tooShort(loop(8999), run)).toBe(true);
    expect(overLimitOf({})).toBe(CLOSE_ENOUGH);
    expect(SHORT_LIMIT).toBe(0.1);
  });

  it('the note Langer dan follows the same limit', () => {
    // Out and back: a sentence. A round loop says the length as a number outside its own band.
    const simple = (distanceM: number) => ({ ...loop(distanceM), style: 'simple' as const });
    expect(proposalNotes(simple(10400), run)).toEqual(['Langer dan de 10 km van je training.']);
    expect(proposalNotes(simple(10300), run)).toEqual([]);
    expect(proposalNotes(simple(11000), { ...run, overLimit: 0.12 })).toEqual([]);
    expect(proposalNotes(loop(10400), run)).toEqual([]);
    expect(proposalNotes(loop(10400), walk).some((n) => n.startsWith('Langer dan'))).toBe(false);
  });

  it('the aim for running is below the distance, for walking and without a limit it stays 1,03', () => {
    expect(aimOf(run)).toBeLessThan(1);
    expect(aimOf({ ...run, overLimit: 0.12 })).toBe(1);
    expect(aimOf(walk)).toBe(1.03);
    expect(aimOf({})).toBe(1.03);
  });

  it('if nothing fits, for running a too short loop beats a too long one, for walking the old behaviour', () => {
    const score = (p: { distanceM: number }) => Math.abs(p.distanceM - 10000);
    const short = { ...loop(8800), style: 'adventure' as const };
    const long = { ...loop(10800), style: 'adventure' as const };
    expect(better(short, long, run, score)).toBe(true);
    expect(better(long, short, run, score)).toBe(false);
    expect(better(short, long, walk, score)).toBe(false);
    expect(better(long, short, walk, score)).toBe(true);
  });
});

// Every place that builds a running target gets the same limit.
describe('Route mag langer zijn in every place', () => {
  const START = { lat: 50, lon: 5 };
  const saved = (id: string, distanceM: number): SavedRoute => ({ id, placeId: 'p', name: id, source: 'proposal', distanceM, ascentM: 0, points: [START, START], createdAt: '2026-01-05' });
  const easy = buildDefaultProgramData().templates.find((t) => t.id === 'tpl_easy_run') as SessionTemplate;
  const target = routeTarget({ template: easy, date: '2026-11-12', logs: [], testPace: { fast: 330, slow: 370 } });

  it('routeTarget passes the advice for running, or the choice; for walking nothing', () => {
    expect(target.overLimit).toBe(0.03);
    expect(routeTarget({ template: easy, date: '2026-11-12', runOver: 0.12 }).overLimit).toBe(0.12);
    expect(routeTarget({ template: easy, date: '2026-11-12', runOver: 7 }).overLimit).toBe(0.03);
  });

  it('a stored route of 108 percent no longer fits for running with the advice, with Ruim it does', () => {
    const route = saved('r', target.distanceKm * 1000 * 1.08);
    expect(rankSavedRoutes([route], target)[0].fits).toBe(false);
    expect(rankSavedRoutes([route], { ...target, overLimit: 0.12 })[0].fits).toBe(true);
    expect(rankSavedRoutes([route], { distanceKm: target.distanceKm, ascentM: 0 })[0].fits).toBe(true);
  });

  it('the limit goes along into the need and the places', () => {
    const hillsT = { id: 'h', roles: ['hills' as const], durationVariants: { full: 60 } };
    const need = placeNeed(hillsT, { distanceKm: 10, ascentM: 200, overLimit: 0.03 }) as Extract<PlaceNeed, { kind: 'ascent' }>;
    expect(need).toMatchObject({ kind: 'ascent', overLimit: 0.03 });
    expect(placeNeed(hillsT, { distanceKm: 10, ascentM: 200 })).not.toHaveProperty('overLimit');
    const place: Place = { id: 'p', name: 'p', lat: 50.1, lon: 5, source: 'map', createdAt: '2026-01-05' };
    const route = { ...saved('r', 10800), ascentM: 200 };
    expect(suggestPlace(need, [place], [route], START, 100)).toBeUndefined();
    expect(suggestPlace({ ...need, overLimit: 0.12 }, [place], [route], START, 100)).toBeDefined();
  });
});
