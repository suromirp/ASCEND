// @vitest-environment happy-dom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HorizonChangeInput } from '../../../storage/planning/horizonPlan';
import type { SessionLog } from '../../../models/training';
import type { TrainingGoal } from '../../../models/goals';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { addDays, mondayOfWeek, todayISO } from '../../../utils/dates';

const data = vi.hoisted(() => ({ goals: [] as unknown[], logs: [] as unknown[], settings: {} as object, asked: [] as unknown[], complaints: [] as unknown[], agrees: false, templates: [] as unknown[] }));
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ templates: data.templates, planHorizonChange: async (input: unknown) => { data.asked.push(input); return null; }, trainingGoals: data.goals, goalMilestones: [], sessionLogs: data.logs, settings: data.settings, updateSettings: async () => ({}), injuryNotes: [], addInjury: async (note: unknown) => { data.complaints.push(note); } }),
}));
vi.mock('../../goals/useHorizonChange', () => ({ useHorizonChange: () => ({ busy: false, note: null, clearNote: () => undefined, propose: async (make: () => Promise<unknown>, words: { onStored: () => void }) => { await make(); if (data.agrees) words.onStored(); }, sheet: null }) }));

import { StartWizard } from './StartWizard';
import { defaultAnswers, type StartAnswers } from '../../../engine/planning/firstPlan';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SKIP = 'De rest overslaan, het advies gebruiken';
const BEGINNER = 'Sport je de laatste tijd regelmatig?';
const RUNNING = 'Wat loop je nu?';
const DAYS = 'Op welke dagen wil je trainen?';
const PICK = 'Kies jij maar voor mij';
const THIS_WEEK = todayISO() === addDays(mondayOfWeek(todayISO()), 6) ? 'Vandaag' : 'Deze week';
const RACE_DAY = addDays(mondayOfWeek(todayISO()), 70 + 6);

let root: Root;
let clock = 0;

beforeEach(() => {
  data.goals = [];
  data.logs = [];
  data.settings = {};
  data.asked = [];
  data.complaints = [];
  data.agrees = false;
  data.templates = [];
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
  await act(async () => root.render(createElement(Host, { first: { tapped: { goal: true, race: true }, ...defaultAnswers(first.goal), ...first } })));
}
const PAIN = 'Heb je nu ergens last van?';
const text = () => document.body.textContent ?? '';
async function tap(label: string) {
  const all = [...document.querySelectorAll<HTMLElement>('button, [role="radio"]')];
  const target = all.find((b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label) ?? all.find((b) => b.textContent?.includes(label));
  if (!target) throw new Error(`no "${label}" in: ${text()}`);
  await act(async () => target.click());
}
const next = () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Volgende');
// To the question with the shortcut. What was chosen before goes on at the tap; a day, a date and the number of days keep "Volgende".
async function toTime(until = SKIP) {
  for (let i = 0; i < 7 && !text().includes(until); i++) {
    if (text().includes('Wanneer wil je beginnen?')) await tap(THIS_WEEK);
    else if (text().includes('Hoe zwaar is een dag?')) { await tap('Gemiddeld'); await tap('Volgende'); }
    else if (text().includes(DAYS) && next()!.disabled) await tap(PICK);
    else if (next()) await tap('Volgende');
    else if (document.querySelector<HTMLInputElement>('input[type="date"]')) await tap('Nog geen datum');
    else await act(async () => document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')!.click());
  }
}
// The last question: nothing hurts.
async function finish() {
  if (next()) await tap('Volgende');
  expect(text()).toContain(PAIN);
  await tap('Nee');
  await tap('Bekijk je plan');
}
const input = () => data.asked[0] as HorizonChangeInput;
const logs = (perWeek: number): SessionLog[] => Array.from({ length: 8 * perWeek }, (_, i) => ({
  id: `l${i}`, templateId: `tpl_${i}`, type: 'cardio', completedDate: addDays(mondayOfWeek(todayISO()), -1 - Math.floor(i / perWeek) * 7), completedAt: '', variant: 'full', durationMinutes: 30, source: 'manual',
}) as unknown as SessionLog);

describe('the shortcut of the start', () => {
  for (const goal of ['race', 'trek', 'fit'] as const) {
    it(`still asks a new user with ${goal} whether they are a beginner`, async () => {
      await open({ goal, race: '10k', ...(goal === 'fit' ? {} : { goalDate: RACE_DAY }) });
      await toTime();
      await tap(SKIP);
      expect(data.asked).toEqual([]);
      expect(text()).toContain(goal === 'race' ? RUNNING : BEGINNER);
      expect(text()).toMatch(/Vraag \d+/);
    });
  }

  it('gives a beginner with a race the walking and jogging', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await tap('Ik loop nog niet');
    await tap('Nee, ik begin net of opnieuw');
    await finish();
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().program?.ownRun).toBeUndefined();
  });

  it('gives the ordinary plan to somebody who runs an hour', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await tap('10 tot 20');
    await tap('Een kilometer meer');
    await finish();
    expect(input().settings?.calmLadder).toBeUndefined();
    expect(input().program?.ownRun).toBeUndefined();
  });

  for (const [label, longest] of [['tot 10', 30], ['30 tot 45', 90], ['meer', 110]] as const) {
    it(`starts from ${label} kilometres a week`, async () => {
      await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
      await toTime();
      await tap(SKIP);
      await tap(label);
      await finish();
      expect(input().settings?.calmLadder).toBeUndefined();
      expect(input().program?.ownRun).toEqual({ from: mondayOfWeek(todayISO()), longest });
    });
  }

  it('lets somebody who trains but does not run walk and jog first', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await tap('Ik loop nog niet');
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    await tap('Ja');
    await finish();
    expect(input().settings?.calmLadder).toBe('gentle');
  });

  it('goes back to the time, and from there through every question', async () => {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await tap('Terug');
    expect(text()).toContain(SKIP);
    await tap('Geen vaste grens');
    expect(text()).toContain('Wil je ook krachttraining?');
  });

  it('asks only what hurts when the log shows regular training', async () => {
    data.logs = logs(3);
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await finish();
    expect(data.asked).toHaveLength(1);
  });

  it('one training in the log is no answer', async () => {
    data.logs = logs(3).slice(0, 1);
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    expect(text()).toContain(RUNNING);
  });

  it('keeps where you sleep on a trek', async () => {
    data.logs = logs(3);
    await open({ goal: 'trek', shelter: 'hut', goalDate: RACE_DAY });
    await toTime();
    await tap(SKIP);
    await finish();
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
    await toTime();
    await tap(SKIP);
    await tap('Ik loop nog niet');
    await tap('Nee, ik begin net of opnieuw');
    await finish();
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().firstPlan?.text?.tail.join(' ')).toContain('Je begint met wandelen en joggen');
  });

  it('asks it for a trek that was already there', async () => {
    data.goals = [buildGoalDraft({ id: 'trek', now: '', tile: 'trek', details: { shelter: 'hut' }, date: RACE_DAY, name: '', priority: 'top', order: 0 })];
    await open({ goal: 'trek' });
    await toTime();
    await tap(SKIP);
    await tap('Na een pauze');
    await finish();
    expect(input().settings).toMatchObject({ calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(input().firstPlan?.text?.tail.join(' ')).toContain('Tot je tocht geen tempo');
  });
});

describe('the taps of the start', () => {
  const answers = { goal: 'race' as const, race: '10k' as const, goalDate: RACE_DAY };
  const heading = () => document.querySelector('h2')?.textContent;

  it('takes at most fourteen taps from the first question to the plan', async () => {
    await open(answers);
    let taps = 0;
    const one = async (label: string) => { taps++; await tap(label); };
    await one('Een hardloopwedstrijd');
    await one('10 kilometer');
    // The date and the button after it.
    taps++;
    await one('Volgende');
    await one(THIS_WEEK);
    await one(PICK);
    await one('Geen vaste grens');
    await one('Nee, zonder');
    await one('Ik loop nog niet');
    await one('Nee, ik begin net of opnieuw');
    await one('Volgende');
    // Who starts with walking and jogging is not asked for a time.
    expect(heading()).toBe('Heb je nu ergens last van?');
    await one('Sla deze vraag over');
    expect(data.asked).toHaveLength(1);
    expect(taps).toBeLessThanOrEqual(14);
  });

  it('marks nothing you did not tap', async () => {
    await open({ ...answers, tapped: undefined });
    const marked = () => document.querySelectorAll('[role="radio"][aria-checked="true"]').length;
    expect(marked()).toBe(0);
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
    await tap('Een hardloopwedstrijd');
    expect(heading()).toBe('Welke afstand?');
    now += 100;
    await tap('10 kilometer');
    await act(async () => document.querySelector<HTMLElement>('.st-sheet-root')!.click());
    await act(async () => document.querySelector<HTMLElement>('[aria-label="Sluiten"]')!.click());
    await act(async () => new Promise((r) => setTimeout(r, 300)));
    expect(heading()).toBe('Welke afstand?');
    expect(closed).not.toHaveBeenCalled();
  });
});

describe('the days and the week you begin', () => {
  const dayBoxes = () => [...document.querySelectorAll<HTMLElement>('[role="checkbox"]')];
  const dayTap = async (day: number) => act(async () => dayBoxes()[day - 1].click());
  async function toDays(first: Partial<StartAnswers>, week = THIS_WEEK) {
    await open(first);
    await toTime('Wanneer wil je beginnen?');
    await tap(week);
    expect(text()).toContain(DAYS);
  }

  it('no day is on before you tap one, and the days you tap are how often you train', async () => {
    await toDays({ goal: 'fit' });
    expect(dayBoxes().map((b) => b.getAttribute('aria-checked'))).toEqual(Array(7).fill('false'));
    expect(next()?.disabled).toBe(true);
    await dayTap(1);
    expect(text()).toContain('Kies er nog 1');
    expect(next()?.disabled).toBe(true);
    await dayTap(3);
    await dayTap(5);
    expect(text()).toContain('Je traint 3 dagen. Voor dit doel is dat genoeg.');
    await tap('Volgende');
    await tap(SKIP);
    await tap('Ja');
    await finish();
    expect(input().firstPlan).toMatchObject({ allowedDays: ['mon', 'wed', 'fri'] });
  });

  it('two days are few for a race, and seven are more than you train', async () => {
    await toDays({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    for (const day of [2, 6]) await dayTap(day);
    expect(text()).toContain('Je traint 2 dagen. Voor 10 km zijn 4 dagen beter.');
    for (const day of [1, 3, 4, 5, 7]) await dayTap(day);
    expect(text()).toContain('Je koos 7 dagen en traint er 6.');
  });

  it('names the days that are left with the free weekday, and asks more days for a longer race', async () => {
    await toDays({ goal: 'race', race: 'full', goalDate: RACE_DAY });
    for (const day of [1, 3, 6]) await dayTap(day);
    expect(text()).toContain('Je traint 3 dagen. Voor een hele marathon zijn 4 dagen beter.');
    await dayTap(6);
    for (const day of [2, 4, 5]) await dayTap(day);
    expect(text()).toContain('Je koos 5 dagen en traint er 4.');
  });

  it('lets the app choose, and says so when you come back', async () => {
    await toDays({ goal: 'fit' });
    await tap(PICK);
    expect(text()).toContain(SKIP);
    await tap('Terug');
    expect(text()).toContain('Je krijgt 3 dagen die goed op elkaar aansluiten.');
    expect(next()?.disabled).toBe(false);
  });

  it('leaves the question about the week out when the goal comes first', async () => {
    const monday = addDays(mondayOfWeek(todayISO()), 7);
    await open({ goal: 'race', race: '10k', goalDate: addDays(monday, 5), startOn: monday });
    for (let i = 0; i < 5 && !text().includes(DAYS); i++) {
      expect(text()).not.toContain('Wanneer wil je beginnen?');
      if (next()) await tap('Volgende'); else await act(async () => document.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')!.click());
    }
    expect(text()).toContain(DAYS);
  });

  it('a start next week makes a plan from that Monday', async () => {
    data.logs = logs(3);
    const sunday = todayISO() === addDays(mondayOfWeek(todayISO()), 6);
    await toDays({ goal: 'race', race: '10k', goalDate: RACE_DAY }, sunday ? 'Morgen' : 'Volgende week');
    await tap(PICK);
    await tap(SKIP);
    await finish();
    expect(input().program?.startDate).toBe(addDays(mondayOfWeek(todayISO()), 7));
  });
});

describe('what you do and feel now', () => {
  async function type(at: number, value: string) {
    const field = document.querySelectorAll<HTMLInputElement>('input')[at];
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('focusout', { bubbles: true }));
    });
  }
  async function toRaceTime() {
    await open({ goal: 'race', race: '10k', goalDate: RACE_DAY });
    await toTime();
    await tap('Geen vaste grens');
    await tap('Nee, zonder');
    await tap('20 tot 30');
    await tap('Volgende');
    expect(text()).toContain('Wil je een tijd lopen?');
  }

  it('a recent time and a goal time end up in the settings, and show what is within reach', async () => {
    await toRaceTime();
    await tap('5 km');
    expect(next()?.disabled).toBe(true);
    await type(0, '25:00');
    expect(text()).toContain('Haalbaar:');
    await type(1, '40:00');
    expect(text()).toContain('sneller dan wat nu haalbaar is');
    await tap('Volgende');
    await tap('Sla deze vraag over');
    expect(input().settings).toMatchObject({ saidRaceTime: { km: 5, minutes: 25, date: todayISO() } });
    expect(input().goals?.[0]).toMatchObject({ requirements: [{ target: { amount: 10 } }, { kind: 'targetTime', target: { amount: 40, unit: 'min' } }] });
  });

  it('the shortcut after going back keeps every answer about you', async () => {
    await toRaceTime();
    await type(0, '45:00');
    await tap('Volgende');
    await tap('Knie');
    for (let i = 0; i < 4; i++) await tap('Terug');
    await tap(SKIP);
    expect(input().goals?.[0]).toMatchObject({ requirements: [{}, { kind: 'targetTime', target: { amount: 45 } }] });
    expect(input().firstPlan?.text?.pain).toMatchObject({ bodyPart: 'Knie' });
  });

  it('without a time nothing of it is stored', async () => {
    await toRaceTime();
    await tap('Ik loop niet op tijd');
    await tap('Sla deze vraag over');
    expect(input().settings?.saidRaceTime).toBeUndefined();
  });

  it('a complaint is written after the yes, not with the plan, and never without pain', async () => {
    data.logs = logs(3);
    data.agrees = true;
    for (const [spot, wanted] of [['Nee', []], ['Knie', [{ date: todayISO(), bodyPart: 'Knie', severity: 'licht' }]]] as const) {
      act(() => root.unmount());
      root = createRoot(document.getElementById('root')!);
      await open({ goal: 'fit' });
      await toTime();
      await tap('Geen vaste grens');
      await tap('Nee, zonder');
      await tap(spot);
      if (spot === 'Knie') { expect(text()).toContain('dan krijg je daar na je plan een voorstel voor'); await tap('Minder pijn'); await tap('Minder pijn'); expect(text()).toContain('Daar kun je gewoon mee beginnen'); }
      await tap('Bekijk je plan');
      expect(data.complaints).toEqual(wanted);
    }
  });

  it('strength at home brings a period with your own weight, and asks no experience', async () => {
    data.templates = buildDefaultProgramData().templates;
    data.logs = logs(3);
    await open({ goal: 'fit' });
    await toTime();
    await tap('Geen vaste grens');
    await tap('Ja');
    await tap('Thuis, met je eigen gewicht');
    expect(text()).toContain('Heb je nu ergens last van?');
    await tap('Sla deze vraag over');
    expect(input().settings?.leavePeriods).toMatchObject([{ kind: 'no_gym', noGym: { strength: 'bodyweight' } }]);
  });
});
