// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const planHorizonChange = vi.fn();
const applyHorizonPlan = vi.fn();
let goals: unknown[] = [];
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ trainingGoals: goals, goalMilestones: [], sessionLogs: [], plannedSessions: [], templates: [], settings: {}, leavePeriods: [], planHorizonChange, applyHorizonPlan }),
}));

import type { TrainingGoal } from '../../../models/goals';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { hasRoom } from '../../../engine/goals/goalConflicts';
import { exampleRoute } from '../../../engine/goals/trekGoalView';
import type { HorizonChangeInput, HorizonPlan } from '../../../storage/planning/horizonPlan';
import { goalsText } from '../../../text/goals';
import { trekGoalText } from '../../../text/trekGoal';
import { runGoalText } from '../../../text/runGoal';
import { addDays, todayISO } from '../../../utils/dates';
import type { GoalScreenProps } from '../live/useGoalScreen';
import { TrekGoalScreen } from './TrekGoalScreen';

const inWeeks = (n: number) => addDays(todayISO(), 7 * n);
const plan = (input: HorizonChangeInput, over: Partial<HorizonPlan> = {}): HorizonPlan => ({
  input, proposal: { id: 'p', trigger: 'goal_created', issue: 'Test', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: '' },
  notes: [], lengths: ['Wandeling wordt langer.'], trainings: [], counts: { moved: 0, changed: 0, added: 0, removed: 0 }, ...over,
} as unknown as HorizonPlan);
const trek = (details: TrainingGoal['details'], over: Partial<TrainingGoal> = {}): TrainingGoal =>
  ({ ...buildGoalDraft({ id: 'trek', now: '', tile: 'trek', details: details ?? {}, date: inWeeks(24), name: 'Tocht', priority: 'top', order: 0 }), ...over }) as TrainingGoal;

const onDone = vi.fn();
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function open(props: Partial<GoalScreenProps> = {}) {
  render(createElement(TrekGoalScreen, { asksBeginner: () => false, inputFor: (next) => ({ title: 'Test', why: '', explanation: '', trigger: 'goal_created', goals: [next] }) as unknown as HorizonChangeInput, onDone, onClose: () => undefined, declined: 'Niets veranderd.', ...props }));
  await settle();
}
const text = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.querySelector('[data-choice]') ?? b).textContent?.trim() === label) as HTMLButtonElement;
const row = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find((b) => b.textContent?.startsWith(label))!;
const tap = async (el: Element) => { fireEvent.click(el); await settle(); };
const fill = async (el: Element, value: string) => { fireEvent.change(el, { target: { value } }); fireEvent.blur(el); await settle(); };
const inputs = () => [...document.querySelectorAll('input')];
const lastGoal = () => (planHorizonChange.mock.calls.at(-1)![0] as HorizonChangeInput).goals![0];

beforeEach(() => {
  planHorizonChange.mockReset().mockImplementation(async (input: HorizonChangeInput) => plan(input));
  applyHorizonPlan.mockReset().mockResolvedValue('applied');
  onDone.mockClear();
  goals = [];
});
afterEach(cleanup);

describe('a new trek', () => {
  it.each([
    [trekGoalText.days, '999999', 'Klopt het aantal dagen?'],
    [trekGoalText.pack, '500', 'Klopt je rugzak?'],
    [trekGoalText.pack, '0', 'Een 0 kan hier niet.'],
  ])('a number that cannot be at %s (%s) holds Akkoord back and says why', async (which, typed, says) => {
    await open();
    await tap(row(which));
    await tap(button(trekGoalText.otherDays));
    await fill(inputs()[0], typed);
    expect(text()).toContain(says);
    expect(button('Akkoord').disabled).toBe(true);
  });

  it('opens on a day that stands clear of another goal, and stays there when you choose a label', async () => {
    await open();
    const alone = lastGoal().targetDate!;
    cleanup();
    goals = [{ ...trek({}, { id: 'race', name: 'Wedstrijd', targetDate: alone }) }];
    await open();
    const day = lastGoal().targetDate!;
    expect(day > addDays(alone, 6)).toBe(true);
    expect(hasRoom(lastGoal(), goals as TrainingGoal[], undefined, todayISO())).toBe(true);
    await tap(row(trekGoalText.all));
    await tap(row(runGoalText.importance));
    await tap(button('Verkenning'));
    expect(lastGoal()).toMatchObject({ targetDate: day, priority: 'verkenning' });
  });

  it('keeps its day while Akkoord is stored, also when the other goals change with it', async () => {
    goals = [trek({}, { id: 'race', targetDate: inWeeks(80) })];
    await open();
    const day = lastGoal().targetDate!;
    const calls = planHorizonChange.mock.calls.length;
    applyHorizonPlan.mockImplementation(async () => { goals = [trek({}, { id: 'race', targetDate: day })]; return 'applied'; });
    const before = row(trekGoalText.when).textContent;
    await tap(button('Akkoord'));
    expect(onDone).toHaveBeenCalled();
    expect(row(trekGoalText.when).textContent).toBe(before);
    expect(planHorizonChange.mock.calls.length).toBe(calls);
  });

  it('the row of the day leads to a question that waits at the top', async () => {
    await open({ asksBeginner: () => true });
    await tap(row(trekGoalText.when));
    const seen = vi.fn();
    HTMLElement.prototype.scrollIntoView = seen;
    await tap(button(runGoalText.clash.toQuestion));
    expect(seen).toHaveBeenCalled();
    expect(document.activeElement?.textContent).toContain('Ja');
  });

  it('opens on a ready proposal with an example that says it is one', async () => {
    await open();
    expect(button('Akkoord').disabled).toBe(false);
    expect(lastGoal()).toMatchObject({ kind: 'trek_tent', details: { days: 5, ...exampleRoute('normal', 5), packKg: 14, shelter: 'tent' } });
    expect(planHorizonChange.mock.calls[0][1]).toEqual({ roadTo: lastGoal().id });
    await tap(row(trekGoalText.route));
    expect(text()).toContain('Een voorbeeld:');
  });

  it('lets the example, the pack and the day follow your answers, until you choose them yourself', async () => {
    await open();
    const first = lastGoal();
    await tap(row(trekGoalText.days));
    await tap(button('10'));
    expect(lastGoal().details).toMatchObject({ days: 10, ...exampleRoute('normal', 10) });
    await tap(row(trekGoalText.sleep));
    await tap(button(trekGoalText.shelter.hut));
    expect(lastGoal()).toMatchObject({ kind: 'trek_hut', details: { packKg: 12 } });
    await tap(row(trekGoalText.when));
    await fill(document.querySelector('input[type=date]')!, inWeeks(40));
    await tap(row(trekGoalText.days));
    await tap(button('2'));
    expect(lastGoal().targetDate).toBe(inWeeks(40));
    expect(lastGoal().targetDate).not.toBe(first.targetDate);
  });

  it('typing another number of days keeps the example', async () => {
    await open();
    await tap(row(trekGoalText.days));
    await tap(button(trekGoalText.otherDays));
    await fill(inputs()[0], '');
    expect(button('Akkoord').disabled).toBe(true);
    expect(row(trekGoalText.route).textContent).toContain(trekGoalText.kinds.normal);
    await fill(inputs()[0], '8');
    expect(lastGoal().details).toMatchObject({ days: 8, ...exampleRoute('normal', 8) });
  });

  it('a route of your own starts empty and holds Akkoord back until it is whole', async () => {
    await open();
    await tap(row(trekGoalText.route));
    await tap(button(trekGoalText.ownRoute));
    expect(inputs().map((i) => i.value)).toEqual(['', '', '']);
    // Nothing on the mountain is still about the example.
    expect(text()).not.toContain(trekGoalText.mountain.example);
    expect(button('Akkoord').disabled).toBe(true);
    const calls = planHorizonChange.mock.calls.length;
    await fill(inputs()[0], '60');
    await fill(inputs()[1], '4000');
    expect(planHorizonChange.mock.calls.length).toBe(calls);
    await fill(inputs()[2], '3500');
    expect(lastGoal().details).toMatchObject({ distanceKm: 60, gainM: 4000, lossM: 3500, days: 5 });
    expect(button('Akkoord').disabled).toBe(false);
    expect(text()).toContain('per dag, met');
  });

  it('says a big step in a tile of its own, once, and the safety line of a tent', async () => {
    const bigStep = { date: inWeeks(2), was: 70, minutes: 120, line: 'De regel van het plan.' };
    const step = 'Je langste training gaat van 1 uur 10 min naar 2 uur';
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { notes: ['Eerste.', bigStep.line], bigStep, hikeRoad: { departure: inWeeks(20), weeks: [], planned: 0, stops: false } }));
    await open();
    expect(text()).toContain(trekGoalText.bigStep);
    expect(text().split(step)).toHaveLength(2);
    expect(text()).not.toContain(bigStep.line);
    expect(text()).toContain(goalsText.cautionTitle);
  });

  it('says the big step also when there is no line to draw', async () => {
    const bigStep = { date: inWeeks(2), was: 70, minutes: 120, line: 'De regel van het plan.' };
    const step = 'Je langste training gaat van 1 uur 10 min naar 2 uur';
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { notes: [bigStep.line], bigStep }));
    await open();
    expect(text()).toContain(step);
  });

  it('asks about a route that no day can hold', async () => {
    await open();
    await tap(row(trekGoalText.route));
    await tap(button(trekGoalText.ownRoute));
    await fill(inputs()[0], '900');
    await fill(inputs()[1], '9000');
    await fill(inputs()[2], '9000');
    expect(text()).toContain(trekGoalText.tooLong('50'));
    expect(button('Akkoord').disabled).toBe(true);
  });

  it('"Liever niet" stores nothing', async () => {
    await open();
    await tap(button('Liever niet'));
    expect(applyHorizonPlan).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith('Niets veranderd.');
  });
});

describe('a trek that exists', () => {
  it('fills in nothing it does not know', async () => {
    const goal = trek({ shelter: 'tent' });
    await open({ goal });
    expect(text()).toContain(trekGoalText.hero.noRoute);
    expect(row(trekGoalText.days).textContent).toContain(trekGoalText.daysEmpty);
    expect(row(trekGoalText.pack).textContent).toContain(trekGoalText.packEmpty);
    expect(text()).toContain(runGoalText.bar.same);
    // A route needs your days, and those are yours to say.
    await tap(row(trekGoalText.route));
    expect(text()).toContain(trekGoalText.daysFirst);
    expect(button(trekGoalText.kinds.easy)).toBeUndefined();
    await tap(row(trekGoalText.all));
    await tap(row(runGoalText.name));
    await fill(document.querySelector('input[type=text]')!, 'Andere naam');
    const { distanceKm, gainM, days, packKg } = lastGoal().details!;
    expect([distanceKm, gainM, days, packKg]).toEqual([undefined, undefined, undefined, undefined]);
    expect(button('Akkoord').disabled).toBe(false);
  });

  it('half a route is never stored, and what you know of it stays on screen', async () => {
    await open({ goal: trek({ shelter: 'tent', distanceKm: 600 }) });
    expect(row(trekGoalText.route).textContent).toContain('600 km');
    await tap(row(trekGoalText.days));
    await tap(button('5'));
    expect(button('Akkoord').disabled).toBe(true);
    expect(row(trekGoalText.route).textContent).toContain('600 km');
    cleanup();
    await open({ goal: trek({ shelter: 'tent' }) });
    await tap(row(trekGoalText.days));
    await tap(button('5'));
    await tap(row(trekGoalText.route));
    await tap(button(trekGoalText.kinds.normal));
    expect(button('Akkoord').disabled).toBe(false);
    await tap(row(trekGoalText.days));
    await tap(button(trekGoalText.otherDays));
    await fill(inputs()[0], '');
    expect(button('Akkoord').disabled).toBe(true);
  });

  it('keeps your pack when you sleep somewhere else, and changes only what you change', async () => {
    const goal = trek({ shelter: 'tent', days: 4, distanceKm: 61, gainM: 3100, lossM: 2900, packKg: 11 });
    await open({ goal });
    await tap(row(trekGoalText.sleep));
    await tap(button(trekGoalText.shelter.hut));
    expect(lastGoal()).toMatchObject({ id: 'trek', name: 'Tocht', targetDate: goal.targetDate, details: { days: 4, distanceKm: 61, gainM: 3100, lossM: 2900, packKg: 11, shelter: 'hut' } });
  });

  it('the main goal from before the kinds opens too, and another name fills in nothing', async () => {
    const { kind: _kind, details: _details, ...rest } = trek({ shelter: 'tent' });
    void _kind; void _details;
    await open({ goal: rest as TrainingGoal });
    expect(button('Akkoord').disabled).toBe(true);
    await tap(row(trekGoalText.all));
    await tap(row(runGoalText.name));
    await fill(document.querySelector('input[type=text]')!, 'Andere naam');
    expect(lastGoal().details?.distanceKm).toBeUndefined();
  });
});
