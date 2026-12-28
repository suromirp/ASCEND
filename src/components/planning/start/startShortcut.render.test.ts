// @vitest-environment happy-dom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HorizonChangeInput } from '../../../storage/planning/horizonPlan';
import type { SessionLog } from '../../../models/training';
import type { TrainingGoal } from '../../../models/goals';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { addDays, mondayOfWeek, todayISO } from '../../../utils/dates';

const data = vi.hoisted(() => ({ goals: [] as unknown[], logs: [] as unknown[], settings: {} as object, asked: [] as unknown[] }));
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ templates: [], planHorizonChange: async (input: unknown) => { data.asked.push(input); return null; }, trainingGoals: data.goals, goalMilestones: [], sessionLogs: data.logs, settings: data.settings, updateSettings: async () => ({}) }),
}));
vi.mock('../../goals/useHorizonChange', () => ({ useHorizonChange: () => ({ busy: false, note: null, clearNote: () => undefined, propose: async (make: () => Promise<unknown>) => { await make(); }, sheet: null }) }));

import { StartWizard } from './StartWizard';
import { defaultAnswers, type StartAnswers } from '../../../engine/planning/firstPlan';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SKIP = 'De rest overslaan, het advies gebruiken';
const BEGINNER = 'Sport je de laatste tijd regelmatig?';
const RUNNING = 'Wat loop je nu?';
const THIS_WEEK = todayISO() === addDays(mondayOfWeek(todayISO()), 6) ? 'Vandaag' : 'Deze week';
const RACE_DAY = addDays(mondayOfWeek(todayISO()), 70 + 6);

let root: Root;
let clock = 0;

beforeEach(() => {
  data.goals = [];
  data.logs = [];
  data.settings = {};
  data.asked = [];
  // Every look at the clock is a second later, so no tap comes too early.
  vi.spyOn(performance, 'now').mockImplementation(() => (clock += 1000));
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

function Host({ first }: { first: StartAnswers }) {
  const [answers, setAnswers] = useState(first);
  return createElement(StartWizard, { answers, onAnswers: setAnswers, onClose: () => undefined });
}
async function open(first: Partial<StartAnswers>) {
  await act(async () => root.render(createElement(Host, { first: { tapped: { goal: true, target: true, race: true }, ...defaultAnswers(first.goal), ...first } })));
}
const text = () => document.body.textContent ?? '';
async function tap(label: string) {
  const all = [...document.querySelectorAll<HTMLElement>('button, [role="radio"]')];
  const target = all.find((b) => b.textContent?.trim() === label) ?? all.find((b) => b.textContent?.includes(label));
  if (!target) throw new Error(`no "${label}" in: ${text()}`);
  await act(async () => target.click());
}
// Past the questions before the days: a choice goes on at the tap, the date keeps "Volgende".
async function toDays() {
  for (let i = 0; i < 5 && !text().includes(SKIP); i++) {
    if (text().includes('Wanneer wil je beginnen?')) { await tap(THIS_WEEK); continue; }
    const choice = document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
    if (text().includes('Waar slaap je onderweg?') || !choice) await tap(document.querySelector('input[type="date"]') && !document.querySelector<HTMLInputElement>('input[type="date"]')!.value ? 'Nog geen datum' : 'Volgende');
    else await act(async () => choice.click());
  }
}
const input = () => data.asked[0] as HorizonChangeInput;
const logs = (perWeek: number): SessionLog[] => Array.from({ length: 8 * perWeek }, (_, i) => ({
  id: `l${i}`, templateId: `tpl_${i}`, type: 'cardio', completedDate: addDays(mondayOfWeek(todayISO()), -1 - Math.floor(i / perWeek) * 7), completedAt: '', variant: 'full', durationMinutes: 30, source: 'manual',
}) as unknown as SessionLog);

describe('the shortcut of the start', () => {
  for (const goal of ['race', 'trek', 'fit'] as const) {
    it(`still asks a new user with ${goal} whether they are a beginner`, async () => {
      await open({ goal, race: '10k', ...(goal === 'fit' ? {} : { goalDate: RACE_DAY }) });
      await toDays();
      await tap(SKIP);
      expect(data.asked).toEqual([]);
      expect(text()).toContain(goal === 'race' ? RUNNING : BEGINNER);
      expect(text()).toMatch(/Vraag \d+/);
    });
  }

  it('gives a beginner with a race the walking and jogging', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    await tap('Ik begin (weer) met sporten');
    await tap('Bekijk je plan');
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().program?.ownRun).toBeUndefined();
  });

  it('gives the ordinary plan to somebody who runs an hour', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    await tap('Ongeveer een uur');
    await tap('Bekijk je plan');
    expect(input().settings?.calmLadder).toBeUndefined();
    expect(input().program?.ownRun).toBeUndefined();
  });

  for (const [label, longest] of [['Ongeveer een halfuur', 30], ['Anderhalf uur of langer', 90]] as const) {
    it(`starts from "${label}"`, async () => {
      await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
      await toDays();
      await tap(SKIP);
      await tap(label);
      await tap('Bekijk je plan');
      expect(input().settings?.calmLadder).toBeUndefined();
      expect(input().program?.ownRun).toEqual({ from: mondayOfWeek(todayISO()), longest });
    });
  }

  it('lets somebody who trains but does not run walk and jog first', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    await tap('Ik sport wel, maar loop nog geen halfuur');
    await tap('Bekijk je plan');
    expect(input().settings?.calmLadder).toBe('gentle');
  });

  it('goes back to the days, and from there through every question', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    await tap('Terug');
    expect(text()).toContain(SKIP);
    await tap('Volgende');
    expect(text()).toContain('Op welke dagen wil je trainen?');
  });

  it('asks nothing more when the log shows regular training', async () => {
    data.logs = logs(3);
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    expect(data.asked).toHaveLength(1);
  });

  it('one training in the log is no answer', async () => {
    data.logs = logs(3).slice(0, 1);
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    expect(text()).toContain(RUNNING);
  });

  it('keeps where you sleep on a trek', async () => {
    data.logs = logs(3);
    await open({ goal: 'trek', shelter: 'hut', goalDate: RACE_DAY });
    await toDays();
    await tap(SKIP);
    expect((input().goals?.[0]?.details as { shelter?: string } | undefined)?.shelter).toBe('hut');
  });

  const there = (): TrainingGoal => buildGoalDraft({ id: 'race', now: '', tile: 'run_race', details: { variant: '10k' }, date: RACE_DAY, name: '', priority: 'top', order: 0 });
  for (const [what, goal, settings] of [
    ['', there(), {}],
    [' without a date', { ...there(), status: 'paused', targetDate: undefined }, {}],
    [', also after a yes in the goal form', there(), { calmStart: mondayOfWeek(todayISO()), calmLadder: 'steady' }],
  ] as [string, TrainingGoal, object][]) it(`asks it for a race that was already there${what}`, async () => {
    data.goals = [goal];
    data.settings = settings;
    await open({ goal: 'race' });
    await toDays();
    await tap(SKIP);
    await tap('Ik begin (weer) met sporten');
    await tap('Bekijk je plan');
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().firstPlan?.text?.tail.join(' ')).toContain('Je begint met wandelen en joggen');
  });

  it('asks it for a trek that was already there', async () => {
    data.goals = [buildGoalDraft({ id: 'trek', now: '', tile: 'trek', details: { shelter: 'hut' }, date: RACE_DAY, name: '', priority: 'top', order: 0 })];
    await open({ goal: 'trek' });
    await toDays();
    await tap(SKIP);
    await tap('Na een pauze');
    await tap('Bekijk je plan');
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().firstPlan?.text?.tail.join(' ')).toContain('Tot je tocht geen tempo');
  });
});

describe('the taps of the start', () => {
  const answers = { goal: 'race' as const, race: '10k' as const, goalDate: RACE_DAY };
  const heading = () => document.querySelector('h2')?.textContent;

  it('takes at most twelve taps from the first question to the plan', async () => {
    await open(answers);
    let taps = 0;
    const one = async (label: string) => { taps++; await tap(label); };
    await one('Een tocht of wedstrijd');
    await one('Een hardloopwedstrijd');
    await one('10 kilometer');
    // The date and the button after it.
    taps++;
    await one('Volgende');
    await one(THIS_WEEK);
    await one('Volgende');
    await one('Volgende');
    await one('Geen vaste grens');
    await one('Nee, zonder');
    await one('Ik begin (weer) met sporten');
    await one('Bekijk je plan');
    expect(data.asked).toHaveLength(1);
    expect(taps).toBeLessThanOrEqual(12);
  });

  it('marks nothing you did not tap', async () => {
    await open({ ...answers, tapped: undefined });
    const marked = () => document.querySelectorAll('[role="radio"][aria-checked="true"]').length;
    expect(marked()).toBe(0);
    await tap('Een tocht of wedstrijd');
    expect([heading(), marked()]).toEqual(['Een tocht of een wedstrijd?', 0]);
    await tap('Een hardloopwedstrijd');
    expect([heading(), marked()]).toEqual(['Welke afstand?', 0]);
    await tap('10 kilometer');
    await tap('Terug');
    expect([heading(), marked()]).toEqual(['Welke afstand?', 1]);
  });

  it('a double tap answers one question and does not close the start', async () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const closed = vi.fn();
    function Start() {
      const [a, setA] = useState<StartAnswers>({ ...defaultAnswers('race'), ...answers });
      return createElement(StartWizard, { answers: a, onAnswers: setA, onClose: closed });
    }
    await act(async () => root.render(createElement(Start)));
    now += 1000;
    await tap('Een tocht of wedstrijd');
    expect(heading()).toBe('Een tocht of een wedstrijd?');
    now += 100;
    await tap('Een hardloopwedstrijd');
    await act(async () => document.querySelector<HTMLElement>('.st-sheet-root')!.click());
    await act(async () => document.querySelector<HTMLElement>('[aria-label="Sluiten"]')!.click());
    await act(async () => new Promise((r) => setTimeout(r, 300)));
    expect(heading()).toBe('Een tocht of een wedstrijd?');
    expect(closed).not.toHaveBeenCalled();
  });
});

describe('the days and the week you begin', () => {
  const dayBoxes = () => [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')];
  async function toWhich(first: Partial<StartAnswers>, week = THIS_WEEK) {
    await open(first);
    for (let i = 0; i < 6 && !text().includes('Wanneer wil je beginnen?'); i++) {
      const choice = document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
      if (choice) await act(async () => choice.click()); else await tap('Volgende');
    }
    await tap(week);
    await tap('Volgende');
  }

  it('no day is on before you tap one, and a tap chooses that day', async () => {
    await toWhich({ goal: 'fit', daysPerWeek: 3 });
    expect(dayBoxes().map((b) => b.getAttribute('aria-checked'))).toEqual(Array(7).fill('false'));
    for (const day of ['ma', 'wo']) await tap(day);
    expect(text()).toContain('Kies er nog 1');
    expect([...document.querySelectorAll('button')].find((b) => b.textContent === 'Volgende')?.disabled).toBe(true);
    await tap('vr');
    expect(text()).toContain('Je koos maandag, woensdag en vrijdag.');
    expect(dayBoxes().filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent)).toEqual(['ma', 'wo', 'vr']);
  });

  it('without a choice you go on, and with more days than you train it says so', async () => {
    await toWhich({ goal: 'fit', daysPerWeek: 2 });
    expect([...document.querySelectorAll('button')].find((b) => b.textContent === 'Volgende')?.disabled).toBe(false);
    for (const day of ['di', 'do', 'za']) await tap(day);
    expect(text()).toContain('Je koos 3 dagen en traint er 2.');
  });

  it('the shortcut asks for the missing days instead of dropping the ones you tapped', async () => {
    await open({ goal: 'fit', daysPerWeek: 4, allowedDays: [1, 3, 5] });
    await toDays();
    await tap(SKIP);
    expect(text()).toContain('Op welke dagen wil je trainen?');
    expect(text()).toContain('Kies er nog 1');
  });

  it('keeps next week through the shortcut, and leaves the question out when the goal comes first', async () => {
    data.logs = logs(3);
    const monday = addDays(mondayOfWeek(todayISO()), 7);
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY, startOn: monday, daysPerWeek: 3 });
    await toDays();
    await tap(SKIP);
    // The helper chose this week again.
    expect(input().program?.startDate).toBe(mondayOfWeek(todayISO()));
    data.asked = [];
    act(() => root.unmount());
    root = createRoot(document.getElementById('root')!);
    await open({ goal: 'race', race: '10k', goalDate: addDays(monday, 5), startOn: monday, daysPerWeek: 3 });
    for (let i = 0; i < 5 && !text().includes(SKIP); i++) {
      const choice = document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]');
      if (choice) await act(async () => choice.click()); else await tap('Volgende');
      expect(text()).not.toContain('Wanneer wil je beginnen?');
    }
  });

  it('a start next week makes a plan from that Monday', async () => {
    data.logs = logs(3);
    const sunday = todayISO() === addDays(mondayOfWeek(todayISO()), 6);
    await toWhich({ goal: 'race', race: '10k', goalDate: RACE_DAY, daysPerWeek: 3 }, sunday ? 'Morgen' : 'Volgende week');
    await tap('Terug');
    await tap(SKIP);
    expect(input().program?.startDate).toBe(addDays(mondayOfWeek(todayISO()), 7));
  });
});
