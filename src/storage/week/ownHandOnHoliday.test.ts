// Your own hand may put a training on a holiday, and there it stays. Made-up profile.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession } from '../../models/training';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { backOnOwnDayRow, movedRow } from '../../engine/running/testMoveRestore';
import { needsYourLock } from '../../engine/week/leave';
import { weekConcerns } from '../../engine/week/weekConcerns';
import { swapRows } from '../../engine/week/weekSwap';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';

const TODAY = '2026-11-02';
const HOLIDAY = addDays(TODAY, 11);
const MONDAY = mondayOfWeek(HOLIDAY);
const lock = { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` };
const leavePeriods: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: HOLIDAY, endDate: HOLIDAY }];

const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));
async function open(day = TODAY) {
  at(day);
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}
const week = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.weekStartDate === MONDAY && s.status !== 'skipped');
const easyOf = async () => (await week()).find((s) => s.templateId === 'tpl_easy_run')!;
const stored = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test-own-hand' });
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), beginner: false, daysPerWeek: 4 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: setup.settings,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await SettingsRepo.set({ leavePeriods });
  await open();
});
afterEach(() => { vi.useRealTimers(); });

it('a training you move to a holiday stays there at every opening, and Week asks nothing more', async () => {
  const easy = await easyOf();
  const mine = { ...movedRow(easy, HOLIDAY, lock), weekStartDate: MONDAY };
  await PlannedSessionsRepo.put(mine);
  for (const day of [TODAY, addDays(TODAY, 1), HOLIDAY]) await open(day);
  expect(await stored(easy.id)).toMatchObject({ scheduledDate: HOLIDAY, status: 'moved', lock });
  const input = { sessions: await PlannedSessionsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), today: TODAY, leave: leavePeriods };
  expect(weekConcerns(input, MONDAY).filter((c) => c.rule === 'LEAVE-OFF')).toEqual([]);
  const byProposal = input.sessions.map((s) => (s.id === easy.id ? { ...s, lock: { ...lock, by: 'proposal' as const } } : s));
  expect(weekConcerns({ ...input, sessions: byProposal }, MONDAY).filter((c) => c.rule === 'LEAVE-OFF')).toHaveLength(1);
});

it('a fever on that day is still said', async () => {
  const easy = await easyOf();
  await PlannedSessionsRepo.put({ ...movedRow(easy, HOLIDAY, lock), weekStartDate: MONDAY });
  const today = addDays(HOLIDAY, -1);
  const input = {
    sessions: await PlannedSessionsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), today, leave: leavePeriods,
    illness: [{ id: 'i', kind: 'below_neck' as const, startDate: today }],
  };
  expect(weekConcerns(input, MONDAY).filter((c) => c.finding.subjectId === easy.id).map((c) => c.rule)).toEqual(['ILL']);
});

it('a training that goes back to its own day, a holiday by now, stays there too, also by a swap', async () => {
  const easy = await easyOf();
  const away: PlannedSession = { ...easy, status: 'moved', movedFromDate: HOLIDAY, lock };
  expect(needsYourLock(HOLIDAY, false)).toBe(true);
  await PlannedSessionsRepo.put(backOnOwnDayRow(away, HOLIDAY, lock));
  await open();
  await open(addDays(TODAY, 1));
  expect(await stored(easy.id)).toMatchObject({ scheduledDate: HOLIDAY, lock });
  const other = { ...away, id: 'other', scheduledDate: HOLIDAY, movedFromDate: undefined };
  expect(swapRows(away, other, lock)[0]).toMatchObject({ scheduledDate: HOLIDAY, lock });
});

it('without your lock the planning still keeps the holiday free', async () => {
  const easy = await easyOf();
  await PlannedSessionsRepo.put({ ...easy, scheduledDate: HOLIDAY });
  await open();
  expect((await stored(easy.id))?.scheduledDate).not.toBe(HOLIDAY);
});
