import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { mainGoal } from '../../engine/goals/mainGoal';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { patternDays } from '../../engine/planning/planPass';
import { planEndDay } from '../../engine/planning/programLayout';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks } from '../../engine/running/raceBlock';
import { planLeaveChange } from '../../engine/week/leaveProposal';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, isoWeekday } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalEngineConfigRepo, GoalMilestonesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { writePlanChange } from '../week/planChangeWrite';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';

// Opens the app day after day on plans with days off. A plan you agreed to stays as it is, nothing is written as if you had
// said yes, and no training stands on a day you switched off. Made-up profiles.

const TODAY = '2026-12-08';
const NOW = `${TODAY}T08:00:00.000Z`;
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

const standing = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
const seen = (rows: PlannedSession[], from: string) => rows.filter((s) => s.scheduledDate >= from).map((s) => `${s.scheduledDate} ${s.templateId} ${s.id}`).sort();
const offDays = (rows: PlannedSession[], open: readonly number[]) => rows.filter((s) => s.templateId !== 'tpl_race' && !s.leave && !open.includes(isoWeekday(s.scheduledDate))).map((s) => `${s.scheduledDate} ${s.templateId}`);

async function start(kind: StartAnswers['goal'], answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers(kind), beginner: false, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, NOW);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
}

/** Every step of an opening that can write the plan, in the order of the app (state/boot.ts). */
async function open(day: string): Promise<string[]> {
  at(day);
  const said: string[] = [];
  const sync = async () => { await primePlanningRegisters(); said.push(...((await syncProgramHorizon()).repairs?.lines ?? [])); await primePlanningRegisters(); };
  await sync();
  const step = await runWeeklyPrescriptionStep(day);
  // A question that waits for your answer changes nothing.
  if (step.kind === 'applied') said.push(step.proposal.issue);
  await sync();
  return said;
}

/** All that is stored about the plan, to the letter. */
const stored = async () => JSON.stringify([await PlannedSessionsRepo.getAll(), await PlanChangeProposalsRepo.getAll()]);

async function expectStays(from: string, days: readonly number[], openDays: readonly number[]): Promise<void> {
  for (const n of days) {
    const day = addDays(from, n);
    const [was, records] = [await standing(), (await PlanChangeProposalsRepo.getAll()).length];
    await open(day);
    const now = await standing();
    // The far end of a rolling plan may grow. What stood there stays, and not one training goes.
    expect(seen(now, day).filter((row) => was.some((s) => row.endsWith(` ${s.id}`)))).toEqual(seen(was, day));
    expect((await PlanChangeProposalsRepo.getAll()).length).toBe(records);
    expect(offDays(now, openDays)).toEqual([]);
    // The same day once more: nothing changes, nothing is stored, nothing is said.
    const once = await stored();
    expect(await open(day)).toEqual([]);
    expect(await stored()).toBe(once);
  }
}

async function agree(goal: TrainingGoal): Promise<void> {
  await primePlanningRegisters();
  const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [goal] });
  expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status);
}

async function holiday(startDate: string, endDate: string): Promise<void> {
  await primePlanningRegisters();
  const today = new Date().toLocaleDateString('sv');
  const [sessions, settings, goals, milestones, templates, [program], config] = await Promise.all([PlannedSessionsRepo.getAll(), SettingsRepo.get(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), GoalEngineConfigRepo.get()]);
  const anchor = planEndDay(goals, milestones, today, settings.afterMainGoal, settings);
  const id = mainGoal(goals, milestones)?.id;
  const restDay = settings.restDay ?? 1;
  const period: LeavePeriod = { id: 'away', kind: 'no_training', startDate, endDate };
  let n = 0;
  const { proposal, periodsAfter } = planLeaveChange({
    mode: 'add', period, existing: settings.leavePeriods ?? [], sessions, logs: [], templates, today,
    context: (leave) => ({
      today, placeFrom: today, logs: [], templates, program, restDay, goalDay: anchor, leave, newId: () => `new-${n++}`, until: addDays(endDate, 21),
      blocks: raceBlocks(goals, id, anchor, today, settings), afterGoals: afterGoalWindows(goals, id, anchor, today, settings),
      dailyTimeBudget: effectiveTimeBudget(config.availability, settings.restDay), sameDayPairingPreference: config.strategy.sameDayPairingPreference,
      slotDays: patternDays(templates, settings, restDay), minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
      hikingEnabled: true, leaveAround: 'wide', fixedSports: null, kindAmounts: null,
    }),
  });
  expect(await writePlanChange(proposal, { settings: { leavePeriods: periodsAfter } })).not.toBe('stale');
}

const race = (id: string, date: string, distanceKm: number) =>
  buildGoalDraft({ id, now: NOW, tile: 'run_race', details: { distanceKm }, date, name: 'Tweede loop', priority: 'top', order: 1 });
const trek = (date: string) =>
  buildGoalDraft({ id: 'trek', now: NOW, tile: 'trek', details: { shelter: 'hut', days: 5, distanceKm: 80, gainM: 4000, lossM: 4000 }, date, name: 'Tocht', priority: 'top', order: 2 });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a plan with days off', () => {
  const plans: [string, StartAnswers['goal'], number[], Partial<StartAnswers>][] = [
    ['a race on three days', 'race', [2, 4, 6], { daysPerWeek: 3, race: '10k', goalDate: '2027-03-06' }],
    ['a race on weekdays only', 'race', [1, 2, 4, 5], { daysPerWeek: 4, race: '10k', goalDate: '2027-03-06' }],
    ['a race with many days', 'race', [2, 4, 5, 6, 7], { daysPerWeek: 5, race: 'half', goalDate: '2027-05-02' }],
    ['a leg day before a test run', 'race', [2, 4, 6, 7], { daysPerWeek: 4, race: '10k', goalDate: '2027-03-06', running: 'long' }],
    ['every day open', 'race', [1, 2, 3, 4, 5, 6, 7], { daysPerWeek: 4, race: '10k', goalDate: '2027-03-06' }],
    ['keeping fit', 'fit', [1, 3, 5], { daysPerWeek: 3 }],
    ['a trek', 'trek', [1, 3, 6], { daysPerWeek: 3, goalDate: '2027-06-06' }],
  ];
  it.each(plans)('%s: stays as agreed, through a second race, a trek and a holiday of one day', async (_name, kind, openDays, answers) => {
    await start(kind, { ...answers, allowedDays: openDays });
    expect((await GoalEngineConfigRepo.get()).availability.allowedDays).toEqual(openDays.map((d) => ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'][d - 1]));
    await expectStays(TODAY, [0, 1, 2], openDays);
    await agree(race('second', '2027-05-15', 21.1));
    await expectStays(TODAY, [2, 4, 12], openDays);
    await agree(trek('2027-07-31'));
    await expectStays(TODAY, [12, 13, 27], openDays);
    const from = addDays(TODAY, 27);
    const away = (await standing()).map((s) => s.scheduledDate).filter((d) => d > addDays(from, 7)).sort()[0];
    await holiday(away, away);
    await expectStays(from, [0, 1, 40], openDays);
  }, 60_000);
});
