import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { horizonAsk } from '../../components/goals/horizonAsk';
import type { TrainingGoal } from '../../models/goals';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { knownAtStart, startSettingsPatch } from '../../engine/settings/startPlanSettings';
import type { StartGoalKind } from '../../engine/week/weekShape';
import type { SessionLog } from '../../models/training';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, horizonLogWorthy, type HorizonChangeInput, type HorizonPlan } from './horizonPlan';

// Somebody who trains but has nothing in the log, and the step to the weekends before a trek. Made-up people.

const START = '2027-01-04';
const NOW = `${START}T08:00:00.000Z`;
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open() {
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}

async function accept(input: HorizonChangeInput) {
  const plan = await computeHorizonPlan(input, { prime: primePlanningRegisters });
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (result.status === 'stale' || result.status === 'failed') throw new Error(result.status);
  expect(horizonLogWorthy(plan, result)).toBe(true);
  for (let i = 0; i < 3; i++) await open();
  return plan;
}

async function start(goal: StartGoalKind, answers: Partial<StartAnswers> = {}, logs: SessionLog[] = [], older = false, today = START) {
  const setup = buildFirstPlan({ ...defaultAnswers(goal), beginner: false, ...answers }, await SessionTemplatesRepo.getAll(), today, NOW, undefined, knownAtStart(await SettingsRepo.get(), logs));
  const { weekendStep: _step, ...before } = setup.program;
  return accept({
    title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', program: older ? before : setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
}

async function minutes(id: string): Promise<{ week: number; minutes: number }[]> {
  const template = (await SessionTemplatesRepo.getAll()).find((t) => t.id === id)!;
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === id && s.status !== 'skipped').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((s) => ({ week: Math.floor(daysBetween(START, s.scheduledDate) / 7) + 1, minutes: plannedMinutesOf(s, template, program) }));
}
const facts = async () => ({
  settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  milestones: await GoalMilestonesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today: START,
});
const offers = async () => planUpdateAdvice({ ...(await facts()), responded: () => false });
const run = (durationMinutes: number): SessionLog => ({ id: 'log-1', templateId: 'tpl_long_run', type: 'cardio', sport: 'running', completedDate: '2026-12-30', durationMinutes, completionStatus: 'full', createdAt: NOW, updatedAt: NOW }) as unknown as SessionLog;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(START);
  await wipeAllData();
  await runBootMigrations({ build: 'test-steps' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a plan without a goal and without a run in the log', () => {
  for (const goal of ['fit', 'improve'] as const) {
    for (const daysPerWeek of [3, 4]) {
      it(`starts "${goal}" with ${daysPerWeek} days at 50 minutes and grows in small steps`, async () => {
        const plan = await start(goal, { daysPerWeek });
        const long = await minutes('tpl_long_run');
        expect(long[0].minutes).toBe(50);
        let longest = 0;
        for (const { minutes: m } of long) {
          if (longest > 0) expect(m).toBeLessThanOrEqual(Math.round((longest * 1.1) / 5) * 5 + 5);
          longest = Math.max(longest, m);
        }
        expect(longest).toBeGreaterThan(75);
        expect(plan.notes.some((n) => n.startsWith('Je lange loop begint met 50 minuten'))).toBe(true);
      });
    }
  }

  // Monday morning; a Sunday evening, when today no longer counts; a Saturday and a Sunday with the long run earlier in the week.
  const whens: [string, string, Partial<StartAnswers>, object][] = [
    ['on a Monday', `${START}T08:00:00`, {}, {}],
    ['on a Sunday evening', '2027-01-10T20:30:00', {}, {}],
    ['on a Saturday, for Monday to Friday', '2027-01-09T08:00:00', { allowedDays: [1, 2, 3, 4, 5] }, {}],
    ['on a Sunday, for Monday to Saturday', '2027-01-10T08:00:00', { allowedDays: [1, 2, 3, 4, 5, 6] }, {}],
    ['with waves of three weeks', `${START}T08:00:00`, {}, { waves: { length: 3 } }],
    ['without running', `${START}T08:00:00`, {}, { enabledSports: { running: false } }],
  ];
  for (const [when, now, answers, stored] of whens) {
    it.each((['fit', 'improve', 'stronger'] as const).flatMap((goal) => [2, 3, 4, 5, 6].map((daysPerWeek) => ({ goal, daysPerWeek }))))(`names the first long run of "$goal" with $daysPerWeek days as Week shows it, or says nothing, ${when}`, async ({ goal, daysPerWeek }) => {
      vi.setSystemTime(new Date(now));
      await SettingsRepo.set(stored);
      const plan = await start(goal, { daysPerWeek, ...answers }, [], false, now.slice(0, 10));
      const line = plan.notes.find((n) => n.startsWith('Je lange loop begint met'));
      const [long] = await minutes('tpl_long_run');
      // Without the mark the plan has the same run, so there is nothing to explain.
      const { ownRun: _own, ...without } = (await ProgramsRepo.getAll())[0];
      void _own;
      await ProgramsRepo.put(without);
      await open();
      const [ordinary] = await minutes('tpl_long_run');
      expect(line?.match(/met (\d+) minuten/)?.[1]).toBe(long && ordinary.minutes > long.minutes ? String(long.minutes) : undefined);
    });
  }

  it('names both numbers toward a race as Week shows them after a start on a Sunday evening', async () => {
    vi.setSystemTime(new Date('2027-01-10T20:30:00'));
    const plan = await start('race', { race: 'half', goalDate: addDays(START, 20 * 7 - 1), running: 'long' }, [], false, '2027-01-10');
    const long = await minutes('tpl_long_run');
    expect(long[0].week).toBe(2);
    expect(plan.notes).toContain(`Je lange loop begint met ${long[0].minutes} minuten en in week 3 is hij ${long.find((l) => l.week === 3)!.minutes} minuten.`);
  });

  it('counts with the week minutes you chose before', async () => {
    const stored = { weekBudget: { minutes: 300 } };
    const lines = (budget: object) => buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 5, beginner: false }, templates, START, NOW, undefined, knownAtStart(budget, [])).lines.join(' ');
    const templates = await SessionTemplatesRepo.getAll();
    expect(lines({})).not.toContain('Je lange loop begint');
    expect(lines(stored)).toContain('Je lange loop begint met 50 minuten');
  });

  it('follows the log when there is one', async () => {
    await SessionLogsRepo.put(run(80));
    const plan = await start('fit', {}, [run(80)]);
    expect((await ProgramsRepo.getAll())[0].ownRun).toBeUndefined();
    expect((await minutes('tpl_long_run'))[0].minutes).toBeGreaterThan(80);
    expect(plan.notes.join(' ')).not.toContain('nog geen loopjes');
  });

  it('leaves "Rustig aan" as it was', async () => {
    await start('easy');
    expect((await ProgramsRepo.getAll())[0].ownRun).toBeUndefined();
  });
});

describe('the first proposal toward a day that is too close', () => {
  it('says it for a runner with a marathon in three weeks, first after the goal', async () => {
    const plan = await start('race', { race: 'full', goalDate: addDays(START, 20), running: 'hour' });
    expect(plan.notes[1]).toContain('3 weken is te kort om rustig op te bouwen naar een hele marathon');
  });

  it('is quiet with enough weeks, and lets the ladder speak for who starts from nothing', async () => {
    expect((await start('race', { race: 'full', goalDate: addDays(START, 160), running: 'hour' })).notes.join(' ')).not.toContain('te kort');
    const setup = buildFirstPlan({ ...defaultAnswers('race'), race: 'full', goalDate: addDays(START, 20), beginner: true }, await SessionTemplatesRepo.getAll(), START, NOW);
    expect(setup.lines.filter((l) => l.includes('te kort')).length).toBe(0);
    expect(setup.lines.some((l) => l.includes('Dat is weinig voor deze afstand'))).toBe(true);
  });
});

describe('the weekends before a trek', () => {
  const trekDate = addDays(START, 7 * 20 - 2);

  it('start small in a new plan, without an offer', async () => {
    await start('trek', { goalDate: trekDate });
    const [saturday] = await minutes('tpl_hike_day_one');
    const sunday = (await minutes('tpl_mountain_hike')).find((h) => h.week === saturday.week)!;
    expect([saturday.minutes, sunday.minutes]).toEqual([85, 175]);
    expect(await offers()).toEqual([]);
  });

  it('stay as they are in a plan from before, until Akkoord on the offer', async () => {
    await start('trek', { goalDate: trekDate }, [], true);
    const was = await minutes('tpl_mountain_hike');
    expect(Math.max(...was.map((h) => h.minutes))).toBe(300);
    const offer = await offers();
    expect(offer.map((o) => o.planUpdate)).toEqual(['weekend']);
    const given = await facts();
    const plan = await accept({ ...planUpdateProposal('weekend', given), trigger: 'availability_changed', ...planUpdateChange('weekend', given) });
    const [saturday] = await minutes('tpl_hike_day_one');
    const sunday = (await minutes('tpl_mountain_hike')).find((h) => h.week === saturday.week)!;
    expect(plan.notes[0]).toContain(`eerst ${saturday.minutes} en dan ${sunday.minutes} minuten wandelen.`);
    expect(plan.notes[0]).toContain('In dat weekend staat nu 150 en 240 minuten.');
    expect(plan.notes.filter((n) => n.startsWith('Het weekend van')).length).toBe(1);
    expect(saturday.minutes).toBeLessThan(100);
    // Only the weekends change, not the hikes before them.
    const now = await minutes('tpl_mountain_hike');
    expect(now.length).toBe(was.length);
    expect(now[0]).toEqual(was[0]);
    expect(await offers()).toEqual([]);
  });

  it('come along with a trek that is added to a plan that runs, and the proposal says so', async () => {
    await start('fit', { daysPerWeek: 5 });
    const goal = buildGoalDraft({ id: 'goal-trek', now: NOW, tile: 'trek', details: { shelter: 'tent', days: 6, distanceKm: 90, gainM: 5000, lossM: 5000 }, date: trekDate, name: 'Tocht', priority: 'top', order: 1 });
    const plan = await accept({ title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', goals: [goal] });
    expect(plan.notes.filter((n) => n.startsWith('Het weekend van')).length).toBe(1);
    expect((await ProgramsRepo.getAll())[0].weekendStep).toBeDefined();
    expect(Math.min(...(await minutes('tpl_hike_day_one')).map((h) => h.minutes))).toBeLessThan(100);
  });

  const edit = async (change: Partial<TrainingGoal>) => {
    const [trek] = await TrainingGoalsRepo.getAll();
    return computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'goal_changed', goals: [{ ...trek, ...change } as TrainingGoal] }, { prime: primePlanningRegisters });
  };
  const asks = (plan: HorizonPlan) => horizonAsk({ items: plan.proposal.changes.length, lengths: plan.lengths.length, ask: 'always', alwaysAsk: plan.alwaysAsk, settingAsks: () => false });

  it('do not change with another name, label or order of the trek', async () => {
    await start('trek', { goalDate: trekDate }, [], true);
    for (const change of [{ name: 'Andere naam' }, { order: 5 }, { priority: 'voortop' as const, priorityChosen: true }]) {
      const plan = await edit(change);
      expect(plan.input.program).toBeUndefined();
      expect(plan.notes.join(' ')).not.toContain('wandelen');
    }
  });

  it('come with another day of the trek, and then the proposal is always shown', async () => {
    await start('trek', { goalDate: trekDate }, [], true);
    const plan = await edit({ targetDate: addDays(trekDate, 1) });
    expect(plan.input.program?.weekendStep).toBeDefined();
    expect(plan.input.sameDays).toBe('Je dagen blijven gelijk, alleen de lengte verandert.');
    // The weeks move too, so what stood there before is not said.
    for (const days of [7, 14, -7]) expect((await edit({ targetDate: addDays(trekDate, days) })).notes.join(' ')).not.toContain('staat nu');
    expect(asks({ ...plan, lengths: [], proposal: { ...plan.proposal, changes: [] } })).toBe(true);
  });

  it('stay as they are after "Liever niet", also with another day', async () => {
    await start('trek', { goalDate: trekDate }, [], true);
    const [trek] = await TrainingGoalsRepo.getAll();
    await MetaRepo.set('adviceResponses', { [`weekend-step:${trek.id}`]: { response: 'declined' } });
    expect((await edit({ targetDate: addDays(trekDate, 1) })).input.program).toBeUndefined();
    // A second trek or the offer of the phases does not bring it either, because the step holds for the whole plan.
    const second = { ...trek, id: 'second', targetDate: addDays(trekDate, 100) } as TrainingGoal;
    expect((await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', goals: [second] }, { prime: primePlanningRegisters })).input.program).toBeUndefined();
    const offer = async () => (await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'availability_changed', ...planUpdateChange('trek', await facts()) }, { prime: primePlanningRegisters })).input.program;
    expect(await offer()).toBeUndefined();
    await MetaRepo.set('adviceResponses', {});
    expect((await offer())?.weekendStep).toBeDefined();
  });
});
