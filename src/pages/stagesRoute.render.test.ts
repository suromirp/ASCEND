import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../models/goals';
import { trekDaysText } from '../text/trekDays';
import { EMPTY_ROUTE_PLAN, EMPTY_SOLO_PLAN, type SoloPlan } from '../models/routePlan';

// What the trek screens show per route: the GR5 its 36 stages, another trek its own days.
let data: Record<string, unknown>;
vi.mock('../state/AppDataContext', () => ({ useAppData: () => data }));
let today = '2026-10-31';
vi.mock('../utils/dates', async (original) => ({ ...(await original<object>()), todayISO: () => today }));
let solo: SoloPlan = EMPTY_SOLO_PLAN;
vi.mock('../state/useTripPlan', () => ({ useTripPlan: () => ({ plan: EMPTY_ROUTE_PLAN, solo, loaded: true, choose: () => {}, updateSolo: () => {} }) }));

const { StagesPage } = await import('./Stages');
const { SoloOnTrailPage } = await import('./SoloOnTrail');
const { useJourney } = await import('../components/route/journey/useJourney');
const { StagePositionLine } = await import('../components/route/StagePositionLine');

const trek = (name: string, details: object = {}): TrainingGoal => ({ id: name, name, requirements: [], kind: 'trek_hut', details, status: 'active', targetDate: '2027-07-07', createdAt: '', updatedAt: '' } as TrainingGoal);
const show = (page: () => React.JSX.Element | null, path = '/etappes') => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(page)));
const withGoals = (...trainingGoals: TrainingGoal[]) => { data = { trainingGoals, goalMilestones: [], sessionLogs: [], settings: {}, updateSettings: async () => ({}) }; };

const TOUR = { days: 10, distanceKm: 170, gainM: 10000, lossM: 10000 };

describe('the trek screens per route', () => {
  beforeEach(() => withGoals());
  afterEach(() => { today = '2026-10-31'; solo = EMPTY_SOLO_PLAN; });

  it('the GR5 keeps its 36 stages, with your dates', () => {
    withGoals(trek('GR5'));
    const html = show(StagesPage);
    expect(html).toContain('De 36 etappes van de GR5');
    expect(html).toContain('Saint-Gingolph');
    expect(html).toContain('Start 7 juli 2027');
    expect(show(SoloOnTrailPage)).toContain('PGHM');
  });

  it('another route shows its own days and nothing of the GR5', () => {
    withGoals(trek('Tour du Mont Blanc', TOUR));
    const html = show(StagesPage);
    expect(html).toContain('10 dagen');
    expect(html).toContain('7 juli 2027 tot en met 16 juli 2027');
    expect(html).toContain('17 km');
    expect(html).not.toContain('Vul je route aan');
    expect(html).not.toMatch(/Saint-Gingolph|Chésery/);
    const solo = show(SoloOnTrailPage);
    expect(solo).toContain('Per sms, alleen in Frankrijk');
    expect(solo).not.toMatch(/PGHM|GR5|Clarée/);
    // What the letter misses comes with the letter itself: an own trek has no sleeping place per stage.
    expect(solo).toContain(trekDaysText.gaps.where);
    expect(solo).not.toContain('een slaapplek bij elke dag');
  });

  it('without a filled-in route it says what is missing', () => {
    withGoals(trek('Huttentocht'));
    const html = show(StagesPage);
    for (const text of ['Vul je route aan', 'Aantal dagen', 'Afstand', 'Meters omhoog', 'Meters omlaag', 'Naar je doelen']) expect(html).toContain(text);
    expect(html).not.toContain('Een gemiddelde dag');
  });

  it('with two treks it shows the one you came from', () => {
    withGoals(trek('GR5'), trek('Tour', TOUR));
    expect(show(StagesPage, '/etappes?doel=Tour')).toContain('10 dagen');
    expect(show(StagesPage, '/etappes?doel=GR5')).toContain('De 36 etappes van de GR5');
  });

  it('the GR5 turned on by hand has the way back above the stages, the GR5 itself below them', () => {
    const wayBackFirst = (html: string) => {
      expect(html).toContain('Ik loop een andere route');
      return html.indexOf('Ik loop een andere route') < html.indexOf('Je vijf zwaarste dagen');
    };
    withGoals(trek('Tour', TOUR));
    data.settings = { stageRoutes: { Tour: { route: 'gr5', name: 'Tour' } } };
    expect(wayBackFirst(show(StagesPage))).toBe(true);
    withGoals(trek('GR5'));
    expect(wayBackFirst(show(StagesPage))).toBe(false);
  });

  it('Alleen onderweg shows what you wrote about this trek, and names it', () => {
    withGoals(trek('Tour', TOUR), trek('Pyreneeën', TOUR));
    solo = { ...EMPTY_SOLO_PLAN, ownRoutes: { Tour: 'Hut Elena', Pyreneeën: 'Hut Marboré' } };
    const html = show(SoloOnTrailPage, '/onderweg?doel=Pyreneeën');
    expect(html).toContain('Hut Marboré');
    expect(html).toContain('Pyreneeën');
    expect(html).not.toContain('Hut Elena');
  });

  it('the Reisplanner has the tasks and the links of the trek it counts to, also while the GR5 is underway', () => {
    const tasksOf = () => {
      let seen: ReturnType<typeof useJourney> | undefined;
      show(() => { seen = useJourney(); return createElement('i'); });
      return seen!;
    };
    today = '2027-07-10';
    const next = { ...trek('Tour', TOUR), targetDate: '2027-08-20' };
    const underway = { ...trek('GR5'), requirements: [{ id: 'd', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 30, unit: 'days' } }] } as TrainingGoal;
    withGoals(underway, next);
    expect(show(StagesPage)).toContain('De 36 etappes van de GR5');
    const { goalDate, tasks } = tasksOf();
    expect(goalDate).toBe('2027-08-20');
    expect(JSON.stringify(tasks)).not.toContain('GR5');
    expect(tasks.flatMap((t) => (t.link?.to?.startsWith('/onderweg') || t.link?.to?.startsWith('/etappes') ? [t.link.to] : []))).toEqual(expect.arrayContaining(['/etappes?doel=Tour', '/onderweg?doel=Tour']));
    withGoals({ ...trek('GR5'), targetDate: '2027-08-20' });
    expect(tasksOf().tasks.some((t) => t.link?.to === '/etappes?doel=GR5')).toBe(true);
  });

  it('Vandaag measures your place on a stage only on the GR5', () => {
    today = '2027-07-07';
    const place = (goal: TrainingGoal) => {
      withGoals(goal);
      Object.assign(data, { goalMilestones: [{ goalId: goal.id }], settings: { locationOn: true } });
      return show(StagePositionLine);
    };
    expect(place(trek('GR5'))).toContain('Op je etappe');
    expect(place(trek('Tour', TOUR))).toBe('');
  });
});
