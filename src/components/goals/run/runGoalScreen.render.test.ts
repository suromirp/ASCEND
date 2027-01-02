// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const planHorizonChange = vi.fn();
const applyHorizonPlan = vi.fn();
const data = { trainingGoals: [] as TrainingGoal[] };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ goalMilestones: [], sessionLogs: [], plannedSessions: [], templates: [], settings: {}, leavePeriods: [], planHorizonChange, applyHorizonPlan, ...data }),
}));
vi.mock('../../planning/ProposalSheet', () => ({ ProposalSheet: ({ answerless, emptyText, onClose }: { answerless: boolean; emptyText?: string; onClose: () => void }) => createElement('button', { onClick: onClose }, `BLAD ${answerless} ${emptyText ?? 'vol'}`) }));

import { RunGoalScreen } from './RunGoalScreen';
import type { GoalScreenProps } from '../live/useGoalScreen';
import type { TrainingGoal } from '../../../models/goals';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import type { HorizonChangeInput, HorizonPlan } from '../../../storage/planning/horizonPlan';
import { goalsText } from '../../../text/goals';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';
import { addDays, todayISO } from '../../../utils/dates';
import { FAILED_NOTE } from '../horizonOutcome';

const TODAY = todayISO();
const inWeeks = (n: number) => addDays(TODAY, 7 * n);
const plan = (input: HorizonChangeInput, over: Partial<HorizonPlan> = {}): HorizonPlan => ({
  input, proposal: { id: 'p', trigger: 'goal_created', issue: 'Test', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: '' },
  notes: [], lengths: ['Lange loop wordt langer.'], trainings: [], counts: { moved: 0, changed: 0, added: 0, removed: 0 }, ...over,
} as unknown as HorizonPlan);
const race = (over: Partial<TrainingGoal> = {}, details: TrainingGoal['details'] = { variant: '10k' }) =>
  ({ ...buildGoalDraft({ id: 'race', now: '', tile: 'run_race', details, date: inWeeks(20), name: '', priority: 'voortop', order: 0 }), ...over }) as TrainingGoal;

const inputFor = vi.fn((next: TrainingGoal, _beginner: boolean | undefined) => ({ title: 'Test', why: '', explanation: '', trigger: 'goal_created', goals: [next] }) as unknown as HorizonChangeInput);
const onDone = vi.fn();
const onClose = vi.fn();
const settle = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function open(props: Partial<GoalScreenProps> = {}) {
  render(createElement(RunGoalScreen, { asksBeginner: () => false, inputFor, onDone, onClose, declined: 'Niets veranderd.', ...props }));
  await settle();
}
const text = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.querySelector('[data-choice]') ?? b).textContent?.trim() === label) as HTMLButtonElement;
const row = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find((b) => b.textContent?.startsWith(label))!;
const tap = async (el: Element) => { fireEvent.click(el); await settle(); };
const type = async (el: Element, value: string) => { fireEvent.change(el, { target: { value } }); fireEvent.blur(el); await settle(); };
const lastGoal = () => (planHorizonChange.mock.calls.at(-1)![0] as HorizonChangeInput).goals![0];

beforeEach(() => {
  data.trainingGoals = [];
  planHorizonChange.mockReset().mockImplementation(async (input: HorizonChangeInput) => plan(input));
  applyHorizonPlan.mockReset().mockResolvedValue('applied');
  inputFor.mockClear(); onDone.mockClear(); onClose.mockClear();
});
afterEach(cleanup);

describe('a new running goal', () => {
  it('opens on a ready proposal and works it out again after every choice', async () => {
    await open();
    expect(button('Akkoord').disabled).toBe(false);
    const first = lastGoal();
    expect(first.details).toMatchObject({ variant: '10k', distanceKm: 10 });
    expect(planHorizonChange.mock.calls[0][1]).toEqual({ roadTo: first.id });
    await tap(row(runGoalText.distance));
    await tap(button('Halve marathon'));
    expect(lastGoal()).toMatchObject({ id: first.id, details: { variant: 'half', distanceKm: 21.1 } });
    expect(lastGoal().targetDate! > first.targetDate!).toBe(true);
  });

  it('stores the plan on screen, and nothing before that', async () => {
    await open();
    expect(applyHorizonPlan).not.toHaveBeenCalled();
    const shown = await planHorizonChange.mock.results.at(-1)!.value;
    await tap(button('Akkoord'));
    expect(applyHorizonPlan.mock.calls[0][0]).toBe(shown);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('"Liever niet" stores nothing', async () => {
    await open();
    await tap(button('Liever niet'));
    expect(applyHorizonPlan).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith('Niets veranderd.');
  });

  it('never fills in a goal time, and passes yours on as you typed it', async () => {
    await open();
    expect(lastGoal().details?.targetMinutes).toBeUndefined();
    await tap(row(runGoalText.time));
    await type(document.querySelector('input')!, '49:30');
    expect(lastGoal().details?.targetMinutes).toBe(49.5);
    expect(text()).toContain(runGoalText.timeYours);
  });

  it('empties your goal time on another distance, and shows the number keys', async () => {
    await open();
    await tap(row(runGoalText.time));
    expect(document.querySelector('input')!.inputMode).toBe('numeric');
    await type(document.querySelector('input')!, '4500');
    expect(lastGoal().details?.targetMinutes).toBe(45);
    await tap(row(runGoalText.distance));
    await tap(button('Hele marathon'));
    expect(lastGoal().details?.targetMinutes).toBeUndefined();
    expect(row(runGoalText.time).textContent).toContain(runGoalText.timeEmpty);
  });

  it('a digit corrected in the middle of the time gives the time you meant', async () => {
    await open();
    await tap(row(runGoalText.distance));
    await tap(button('Halve marathon'));
    await tap(row(runGoalText.time));
    const field = document.querySelector('input')!;
    const edit = async (value: string, caret: number) => { fireEvent.change(field, { target: { value, selectionStart: caret, selectionEnd: caret } }); await settle(); };
    await edit('1:45:00', 7);
    await edit('1:5:00', 2);
    expect(field.value).toBe('1:5:00');
    await edit('1:35:00', 3);
    expect(lastGoal().details?.targetMinutes).toBe(95);
    // An hour put in front of the minutes.
    await edit('47:00', 5);
    await edit('145:00', 1);
    expect(field.value).toBe('1:45:00');
  });

  it('keeps a date you picked when the distance changes', async () => {
    await open();
    await tap(row(runGoalText.when));
    await type(document.querySelector('input[type=date]')!, inWeeks(30));
    await tap(row(runGoalText.distance));
    await tap(button('5 km'));
    expect(lastGoal().targetDate).toBe(inWeeks(30));
  });
});

describe('the beginner question', () => {
  const asks = { asksBeginner: (_: string, dated: boolean) => dated };
  it('is never filled in, stands before the date, and holds everything back until it is answered', async () => {
    await open(asks);
    const pills = [button(ladderText.ask.fresh), button(ladderText.ask.regular)];
    for (const p of pills) expect(p.getAttribute('aria-pressed')).toBe('false');
    expect(pills[0].compareDocumentPosition(row(runGoalText.when)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button('Akkoord').disabled).toBe(true);
    expect(text()).toContain(ladderText.ask.missing);
    expect(planHorizonChange).not.toHaveBeenCalled();
    await tap(pills[0]);
    expect(inputFor.mock.calls.at(-1)![1]).toBe(true);
    expect(button('Akkoord').disabled).toBe(false);
    // Once answered it is the first row, still before the date.
    expect(row(runGoalText.regular).compareDocumentPosition(row(runGoalText.when)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await tap(row(runGoalText.regular));
    await tap(button(ladderText.ask.regular));
    expect(inputFor.mock.calls.at(-1)![1]).toBe(false);
  });
  it('is not asked when the log already answers, nor for a race behind you that keeps its date', async () => {
    await open();
    expect(text()).not.toContain(ladderText.ask.title);
    expect(inputFor.mock.calls.at(-1)![1]).toBeUndefined();
    cleanup();
    await open({ ...asks, goal: race({ targetDate: inWeeks(-4) }) });
    expect(text()).not.toContain(ladderText.ask.title);
  });
});

describe('a goal that exists', () => {
  it('opens with its own answers and says that nothing changed yet', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { lengths: [] }));
    await open({ goal: race({ name: 'Mijn loop' }, { variant: '10k', targetMinutes: 50 }) });
    expect(row(runGoalText.name).textContent).toContain('Mijn loop');
    expect(row(runGoalText.time).textContent).toContain('50:00');
    expect(row(runGoalText.importance)).toBeUndefined();
    expect(text()).toContain(runGoalText.bar.same);
    expect(button('Akkoord').disabled).toBe(true);
  });

  it('changes only what you change', async () => {
    const goal = race({ name: 'Mijn loop', order: 3, priorityChosen: true, acceptedConflicts: ['x'], notes: 'eigen notitie' } as Partial<TrainingGoal>, { variant: 'half', targetMinutes: 118 });
    data.trainingGoals = [goal];
    await open({ goal });
    await tap(row(runGoalText.when));
    await type(document.querySelector('input[type=date]')!, inWeeks(26));
    const { updatedAt: _a, ...after } = lastGoal();
    const { updatedAt: _b, ...before } = goal;
    expect(after).toEqual({ ...before, targetDate: inWeeks(26) });
  });

  it('with a day behind it asks for a new day before anything changes', async () => {
    await open({ goal: race({ targetDate: inWeeks(-4) }) });
    expect(text()).toContain(runGoalText.bar.newDay);
    expect(button('Akkoord').disabled).toBe(true);
    await type(document.querySelector('input[type=date]')!, inWeeks(20));
    expect(button('Akkoord').disabled).toBe(false);
  });

  it('that had no kind yet needs a distance', async () => {
    const { kind: _kind, details: _details, ...old } = race();
    await open({ goal: { ...old, name: 'Iets', requirements: [] } as TrainingGoal });
    expect(button('Akkoord').disabled).toBe(true);
    expect(planHorizonChange).not.toHaveBeenCalled();
  });

  it('keeps a distance of your own', async () => {
    await open({ goal: race({}, { variant: 'eigen', distanceKm: 16 }) });
    expect(row(runGoalText.distance).textContent).toContain('16 km');
    expect(lastGoal().details?.distanceKm).toBe(16);
  });

  it('without a day asks for one first', async () => {
    await open({ goal: race({ status: 'paused', targetDate: undefined }) });
    expect(text()).toContain('Nog geen dag');
    expect(button('Akkoord').disabled).toBe(true);
    expect(document.querySelector('input[type=date]')).not.toBeNull();
    await type(document.querySelector('input[type=date]')!, inWeeks(20));
    expect(lastGoal()).toMatchObject({ status: 'active', targetDate: inWeeks(20) });
    expect(button('Akkoord').disabled).toBe(false);
  });
});

describe('too little time', () => {
  const note = () => document.querySelector('[data-goal-runway]')?.textContent ?? '';
  it('is said, follows the date and never stops you', async () => {
    await open({ goal: race({ targetDate: inWeeks(4) }, { variant: 'half' }) });
    expect(note()).toContain('4 weken is te kort om rustig op te bouwen naar een halve marathon');
    await type(document.querySelector('input[type=date]') ?? (await tap(row(runGoalText.when)), document.querySelector('input[type=date]')!), inWeeks(40));
    expect(note()).toBe('');
    await type(document.querySelector('input[type=date]')!, inWeeks(3));
    expect(note()).toContain('3 weken is');
    expect(button('Akkoord').disabled).toBe(false);
  });
});

describe('questions the plan asks', () => {
  it('a fixed race day waits for your answer', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, input.dropRaces || input.keepRaces ? {} : { asksRaces: [{ id: 'r', date: inWeeks(10) }] }));
    await open();
    expect(button('Akkoord').disabled).toBe(true);
    expect(text()).toContain(runGoalText.bar.races);
    expect(button(goalsText.fixedRace.keep).getAttribute('aria-pressed')).toBe('false');
    await tap(button(goalsText.fixedRace.keep));
    expect(planHorizonChange.mock.calls.at(-1)![0]).toMatchObject({ dropRaces: [], keepRaces: ['r'] });
    expect(button('Akkoord').disabled).toBe(false);
  });
  it('an answer about one race does not hold for another', async () => {
    let id = 'r';
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, input.dropRaces || input.keepRaces ? {} : { asksRaces: [{ id, date: inWeeks(10) }] }));
    await open();
    await tap(button(goalsText.fixedRace.drop));
    expect(button('Akkoord').disabled).toBe(false);
    id = 'other';
    await tap(row(runGoalText.distance));
    await tap(button('5 km'));
    expect(button('Akkoord').disabled).toBe(true);
  });
});

describe('two goals close together', () => {
  const conflict = { rule: 'TOP-TOP', goalId: 'x', otherGoalId: 'y', gapDays: 21, neededDays: 42, message: 'Er zitten 3 weken tussen.', suggestion: 'Maak er een Verkenning van.', resolution: { kind: 'lower_label', to: 'verkenning' } };
  const close = (over = {}) => planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, input.goals![0].priority === 'top' ? { conflicts: [{ ...conflict, goalId: input.goals![0].id, ...over }] as never } : {}));
  it('the question stands above the chart, and Akkoord waits for your answer', async () => {
    close();
    await open();
    expect(text()).toContain('Er zitten 21 dagen tussen, en er zijn er 42 nodig. In het voorstel wordt 10 km wedstrijd Verkenning.');
    await tap(row(runGoalText.clash.why));
    expect(text()).toContain('Er zitten 3 weken tussen. Maak er een Verkenning van.');
    expect(button('Akkoord').disabled).toBe(true);
    expect(text()).toContain(runGoalText.bar.clash);
    for (const label of [runGoalText.clash.advice, runGoalText.clash.both]) expect(button(label).getAttribute('aria-pressed')).toBe('false');
    expect(button(runGoalText.clash.advice).compareDocumentPosition(document.querySelector('[aria-busy]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Your own label stays until you answer, with the reason where you tapped.
    await tap(row(runGoalText.importance));
    expect(row(runGoalText.importance).textContent).toContain('Top');
    expect(text()).toContain(runGoalText.clash.ask);
    expect(button(runGoalText.clash.toQuestion)).toBeTruthy();
    // An answer stays when you only give the goal another name.
    await tap(button(runGoalText.clash.both));
    const asked = () => button(runGoalText.clash.both).getAttribute('aria-pressed');
    expect(asked()).toBe('true');
    await tap(row(runGoalText.name));
    await type(document.querySelector('input[type=text]')!, 'Mijn loop');
    expect(asked()).toBe('true');
    // Another label asks again.
    await tap(row(runGoalText.importance));
    await tap(button('Top'));
    expect(asked()).toBe('false');
  });
  it('changing a goal speaks of its own label', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { conflicts: [{ ...conflict, goalId: 'race', resolution: { kind: 'tell' } }] as never }));
    data.trainingGoals = [race({ priority: 'top' }), race({ id: 'other', priority: 'top', targetDate: inWeeks(60) })];
    await open({ goal: data.trainingGoals[0] });
    expect(text()).toContain(runGoalText.clash.noFit);
    cleanup();
    data.trainingGoals = [race({ priority: 'verkenning' }), data.trainingGoals[1]];
    await open({ goal: data.trainingGoals[0] });
    expect(text()).toContain('doe je als training mee');
  });
  it('one it only tells about does not hold you up', async () => {
    close({ resolution: { kind: 'tell' } });
    await open();
    expect(text()).toContain(runGoalText.clash.title);
    expect(button(runGoalText.clash.advice)).toBeUndefined();
    expect(button('Akkoord').disabled).toBe(false);
  });
});

describe('a plan that ends before the race', () => {
  it('says so, also when no week is left to draw', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { runRoad: { raceDate: input.goals![0].targetDate!, weeks: [], planned: 0, stops: true } }));
    await open();
    expect(text()).toContain(runGoalText.road.stops);
    expect(text()).not.toContain(runGoalText.calmer);
  });
});

describe('a race without weeks of its own', () => {
  it('keeps the longest run when the calmer days are unknown', async () => {
    const weeks = [50, 60].map((minutes, i) => ({ monday: inWeeks(i), date: inWeeks(i), minutes }));
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan({ ...input, goals: [] }, { runRoad: { raceDate: inWeeks(2), weeks, planned: 2, stops: false } }));
    await open();
    expect(text()).toContain(runGoalText.longest);
    expect(text()).not.toContain(runGoalText.calmer);
  });
});

describe('what the plan changes besides the trainings', () => {
  it('names the hikes, and folds a long list without hiding that there is more', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan(input, { lengths: [], hikes: 'Je bergtochten worden korter.', notes: ['Een.', 'Twee.', 'Drie.'] }));
    await open();
    expect(text()).toContain('Je bergtochten worden korter.');
    expect(text()).toContain(runGoalText.bar.lengths);
    expect(text()).not.toContain('Drie.');
    await tap(row(runGoalText.moreNotes(2)));
    expect(text()).toContain('Drie.');
  });
  it('shows the label the plan stores, not the one you tapped', async () => {
    planHorizonChange.mockImplementation(async (input: HorizonChangeInput) => plan({ ...input, goals: input.goals!.map((g) => ({ ...g, priority: 'voortop' as const })) }));
    await open();
    expect(lastGoal().priority).toBe('top');
    expect(row(runGoalText.importance).textContent).toContain('Voortop');
  });
});

describe('while it is being stored', () => {
  it('after a save that failed the advised label follows the date again', async () => {
    data.trainingGoals = [race({ id: 'other', priority: 'top', targetDate: inWeeks(40) })];
    applyHorizonPlan.mockResolvedValueOnce('failed');
    await open();
    await tap(row(runGoalText.when));
    const day = () => document.querySelector('input[type=date]')!;
    await type(day(), inWeeks(50));
    const far = lastGoal().priority;
    await type(day(), inWeeks(20));
    expect(lastGoal().priority).not.toBe(far);
    await tap(button('Akkoord'));
    await type(day(), inWeeks(50));
    expect(lastGoal().priority).toBe(far);
  });

  it('nothing on the screen moves or can be changed', async () => {
    let done: (status: string) => void = () => undefined;
    applyHorizonPlan.mockImplementation(() => new Promise((r) => { done = r; }));
    let asked = true;
    const props = { asksBeginner: () => asked, inputFor, onDone, onClose, declined: '' };
    const { rerender } = render(createElement(RunGoalScreen, props));
    await settle();
    await tap(button(ladderText.ask.regular));
    const made = planHorizonChange.mock.calls.length;
    await tap(button('Akkoord'));
    // The app reads the goals again before the answer is there.
    asked = false;
    data.trainingGoals = [lastGoal()];
    rerender(createElement(RunGoalScreen, { ...props, mainGoalId: lastGoal().id }));
    await settle();
    expect(row(runGoalText.importance).textContent).toContain('Top');
    expect(row(runGoalText.distance).closest('[inert]')).not.toBeNull();
    expect(planHorizonChange.mock.calls.length).toBe(made);
    done('applied'); await settle();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('when it does not work', () => {
  it('a proposal that fails says so and can be tried again', async () => {
    planHorizonChange.mockRejectedValueOnce(new Error('Kapot.'));
    await open();
    expect(document.querySelector('[role=alert]')?.textContent).toBe('Kapot.');
    await tap(button(runGoalText.again));
    expect(button('Akkoord').disabled).toBe(false);
  });
  it('storing that fails keeps the screen open; a plan that moved is worked out again', async () => {
    applyHorizonPlan.mockResolvedValueOnce('failed').mockResolvedValueOnce('stale');
    await open();
    await tap(button('Akkoord'));
    expect(document.querySelector('[role=alert]')?.textContent).toBe(FAILED_NOTE);
    const made = planHorizonChange.mock.calls.length;
    await tap(button('Akkoord'));
    expect(text()).toContain(runGoalText.bar.stale);
    expect(planHorizonChange.mock.calls.length).toBe(made + 1);
    expect(onDone).not.toHaveBeenCalled();
    await tap(button('Akkoord'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it('an older proposal never replaces the one of your last choice', async () => {
    const waits: ((v: HorizonPlan) => void)[] = [];
    planHorizonChange.mockImplementation((input: HorizonChangeInput) => new Promise((r) => { waits.push(() => r(plan(input))); }));
    await open();
    await tap(row(runGoalText.distance));
    await tap(button('5 km'));
    await tap(button('Hele marathon'));
    expect(waits).toHaveLength(1);
    waits[0]({} as HorizonPlan); await settle();
    expect(button('Akkoord').disabled).toBe(true);
    expect(waits).toHaveLength(2);
    waits[1]({} as HorizonPlan); await settle();
    expect(lastGoal().details?.variant).toBe('marathon');
    expect(button('Akkoord').disabled).toBe(false);
  });
  it('the list of all trainings only shows', async () => {
    await open();
    await tap(button(runGoalText.all));
    await tap(button('BLAD true vol'));
    expect(applyHorizonPlan).not.toHaveBeenCalled();
  });
});
