import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { isRunTemplate } from '../../engine/running/raceLeadIn';
import { primePlanningRegisters } from '../../state/planningSync';
import { planWeekReplan } from './weekReplan';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { GoalDetails } from '../../models/goals';

// Week opnieuw plannen in a week with a 5 km test. The test was made from the easy run, so that run does not come back
// beside it, and the Saturday run does not go. Made-up plan toward a 10 km.

const START = '2026-09-28';
const RACE = '2026-12-06';
const at = (day: string, time: string) => vi.setSystemTime(new Date(`${day}T${time}:00`));

describe('planning a week with a test again', () => {
  let monday: string;
  let runs: Set<string>;
  const weekOf = (rows: PlannedSession[]) => rows.filter((s) => mondayOfWeek(s.scheduledDate) === monday && s.status !== 'skipped');
  const shape = (rows: PlannedSession[]) => weekOf(rows).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
  const runDays = (rows: PlannedSession[]) => weekOf(rows).filter((s) => runs.has(s.templateId)).map((s) => s.scheduledDate);

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    at(START, '08:00');
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-replan-test', stepLimitMs: 120_000 });
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' });
    await TrainingGoalsRepo.put({ ...buildGoalDraft({ id: 'race', now: `${START}T08:00:00.000Z`, tile: 'run_race', details: { variant: '10k' } as GoalDetails, date: RACE, name: '', priority: 'top', order: 1 }) });
    await primePlanningRegisters();
    for (let i = 0; i < 3; i++) await syncProgramHorizon();
    const rows = await PlannedSessionsRepo.getAll();
    monday = mondayOfWeek(rows.filter((s) => s.templateId === 'tpl_test_run' && s.status !== 'skipped' && s.scheduledDate > addDays(START, 7)).map((s) => s.scheduledDate).sort()[0]);
    runs = new Set((await SessionTemplatesRepo.getAll()).filter((t) => isRunTemplate(t)).map((t) => t.id));
    at(monday, '08:00');
    await primePlanningRegisters();
    for (let i = 0; i < 3; i++) await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it.each([[0, '08:00'], [1, '08:00'], [1, '21:30'], [2, '21:30'], [3, '08:00']] as const)('a week nobody touched stays as it is (day %i, %s)', async (day, time) => {
    const before = await PlannedSessionsRepo.getAll();
    expect(shape(before).some((s) => s.endsWith('tpl_test_run'))).toBe(true);
    at(addDays(monday, day), time);
    expect(shape((await planWeekReplan(monday))!.after)).toEqual(shape(before));
  }, 60_000);

  it('strides you already did or skipped keep the place of the Saturday run: no extra run comes', async () => {
    const before = await PlannedSessionsRepo.getAll();
    const strides = weekOf(before).find((s) => s.templateId === 'tpl_strides_run')!;
    const tuesday = addDays(monday, 1);
    await PlannedSessionsRepo.put({ ...strides, scheduledDate: tuesday, status: 'moved', movedFromDate: strides.scheduledDate, lock: { by: 'user', at: `${monday}T07:00:00.000Z` } });
    await SessionLogsRepo.put({ id: 'done', plannedSessionId: strides.id, templateId: strides.templateId, type: 'cardio', completedDate: tuesday, completedAt: `${tuesday}T18:00:00.000Z`, variant: 'full', durationMinutes: 30, source: 'manual' } as SessionLog);
    at(addDays(monday, 2), '08:00');
    expect(runDays((await planWeekReplan(monday))!.after)).toHaveLength(runDays(before).length);
    await SessionLogsRepo.delete('done');
    await PlannedSessionsRepo.put({ ...strides, status: 'skipped', lock: { by: 'user', at: `${monday}T07:00:00.000Z` } });
    at(monday, '08:00');
    const after = (await planWeekReplan(monday))!.after;
    expect(runDays(after)).toHaveLength(runDays(before).length - 1);
    expect(shape(after).find((s) => s.endsWith('tpl_test_run'))).toBe(shape(before).find((s) => s.endsWith('tpl_test_run')));
  }, 60_000);

  it('an ordinary week that lost a training to the next one is laid again as the pattern has it', async () => {
    const all = await PlannedSessionsRepo.getAll();
    monday = addDays(monday, -14);
    at(monday, '08:00');
    const before = shape(all);
    const legs = weekOf(all).find((s) => s.templateId === 'tpl_lower_a')!;
    await PlannedSessionsRepo.put({ ...legs, scheduledDate: addDays(monday, 8), status: 'moved', movedFromDate: legs.scheduledDate, lock: { by: 'user', at: `${monday}T07:00:00.000Z` } });
    expect(shape((await planWeekReplan(monday))!.after)).toEqual(before);
  }, 60_000);

  it('after a move of yours the test keeps a day to itself and no run goes', async () => {
    const before = await PlannedSessionsRepo.getAll();
    const lock = { by: 'user' as const, at: `${monday}T07:00:00.000Z` };
    for (const row of weekOf(before).filter((s) => runs.has(s.templateId))) {
      const to = addDays(monday, row.scheduledDate === addDays(monday, 5) ? 1 : 5);
      await PlannedSessionsRepo.put({ ...row, scheduledDate: to, status: 'moved', movedFromDate: row.scheduledDate, lock });
      const after = (await planWeekReplan(monday))!.after;
      const test = weekOf(after).find((s) => s.templateId === 'tpl_test_run')!;
      expect(runDays(after), row.templateId).toHaveLength(runDays(before).length);
      expect(runDays(after).filter((d) => d === test.scheduledDate), row.templateId).toHaveLength(1);
      await PlannedSessionsRepo.put(row);
    }
  }, 60_000);
});
