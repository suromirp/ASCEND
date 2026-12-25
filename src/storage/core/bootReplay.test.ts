// Runs the opening twice on made-up data. The first time may write; the second time nothing changed, so nothing may
// be written and no line may appear in the change log. Otherwise every opening writes the same prescriptions with new
// ids and says that the week was updated.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import {
  wipeAllData,
  syncProgramHorizon,
  SettingsRepo,
  TrainingGoalsRepo,
  SessionLogsRepo,
  PlannedSessionsRepo,
  PlanChangeProposalsRepo,
  WeeklyPrescriptionsRepo,
  TrainingPrescriptionsRepo,
  SessionTemplatesRepo,
  GoalEngineConfigRepo,
} from './database';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { computeForecastReplan } from '../../engine/planning/adaptiveReplanner';
import type { SessionLog } from '../../models/training';

// A Wednesday, well before the race and the trek of this test.
const NOW = '2026-10-07T08:00:00';
const TODAY = '2026-10-07';

// Counts every write on a store (put, add, delete, clear) while `fn` runs.
async function countWrites<T>(fn: () => Promise<T>): Promise<{ result: T; writes: string[] }> {
  const writes: string[] = [];
  const spies = (['put', 'add', 'delete', 'clear'] as const).map((method) => {
    const original = IDBObjectStore.prototype[method] as (...args: unknown[]) => unknown;
    return vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      writes.push(`${method} ${this.name}`);
      return original.apply(this, args);
    } as never);
  });
  try {
    return { result: await fn(), writes };
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

// What the app does at a cold start, in the same order: the opening steps, the planning sync, then the steps in the
// background.
async function boot() {
  await runBootMigrations({ seedProgram: true });
  await syncProgramHorizon();
  const forecast = computeForecastReplan({
    plannedSessions: await PlannedSessionsRepo.getAll(),
    templates: await SessionTemplatesRepo.getAll(),
    availability: (await GoalEngineConfigRepo.get()).availability,
    asOf: TODAY,
  });
  const weekly = await runWeeklyPrescriptionStep(TODAY);
  return { forecast, weekly };
}

function fakeLog(i: number, daysAgo: number, templateId: string, type: SessionLog['type'], minutes: number, distanceKm?: number, elevationGainM?: number): SessionLog {
  const date = addDays(TODAY, -daysAgo);
  const data = { durationMinutes: minutes, distanceKm, elevationGainM, environment: 'outdoor' as const, source: 'manual' as const };
  return {
    id: `fake_log_${i}`, templateId, type, completedDate: date, completedAt: `${date}T18:00:00`, variant: 'full', durationMinutes: minutes, rpe: 6, source: 'manual',
    ...(type === 'hiking' ? { outdoorData: data } : { cardioData: data }),
  };
}

describe('replaying start-up twice', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    await wipeAllData();
    // A made-up race in the spring and the trek in the summer.
    await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-06' });
    await runBootMigrations({ seedProgram: true });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5');
    expect(gr5).toBeDefined();
    await TrainingGoalsRepo.put({ ...gr5!, status: 'active', targetDate: '2027-07-18' });
    const logs = [
      fakeLog(1, 2, 'tpl_easy_run', 'cardio', 40, 6),
      fakeLog(2, 4, 'tpl_long_run', 'cardio', 75, 11),
      fakeLog(3, 9, 'tpl_easy_run', 'cardio', 35, 5.5),
      fakeLog(4, 12, 'tpl_bergconditie', 'hiking', 90, 9, 450),
      fakeLog(5, 16, 'tpl_easy_run', 'cardio', 45, 7),
      fakeLog(6, 19, 'tpl_long_run', 'cardio', 80, 12),
      fakeLog(7, 23, 'tpl_bergconditie', 'hiking', 100, 10, 520),
      fakeLog(8, 26, 'tpl_easy_run', 'cardio', 40, 6.5),
    ];
    for (const l of logs) await SessionLogsRepo.put(l);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('the second start-up writes nothing and puts no line in the change log', async () => {
    // The first opening sets the weekly prescription for the first time. That may write, but it is no change of a
    // planning you knew, so there is no notice.
    const first = await boot();
    expect(first.weekly).toEqual({ kind: 'unchanged', wrote: true });
    expect((await TrainingPrescriptionsRepo.getAll()).length).toBeGreaterThan(0);
    expect((await PlanChangeProposalsRepo.getAll()).length).toBe(0);

    const planningBefore = await PlannedSessionsRepo.getAll();
    const logbookBefore = await PlanChangeProposalsRepo.getAll();
    const weeklyBefore = await WeeklyPrescriptionsRepo.getAll();
    const trainingBefore = await TrainingPrescriptionsRepo.getAll();
    // the weekly prescription really runs
    expect(weeklyBefore.length).toBeGreaterThan(0);

    const { result, writes } = await countWrites(boot);

    expect(writes).toEqual([]);
    expect(result.weekly).toEqual({ kind: 'unchanged', wrote: false });
    expect(result.forecast.proposal.changes).toEqual([]);
    expect(await PlanChangeProposalsRepo.getAll()).toEqual(logbookBefore);
    expect(await PlannedSessionsRepo.getAll()).toEqual(planningBefore);
    expect(await WeeklyPrescriptionsRepo.getAll()).toEqual(weeklyBefore);
    expect(await TrainingPrescriptionsRepo.getAll()).toEqual(trainingBefore);
  });

  it('opening five times puts nothing in the log', async () => {
    for (let i = 0; i < 5; i++) await boot();
    const logbook = await PlanChangeProposalsRepo.getAll();
    expect(logbook.map((p) => p.issue)).toEqual([]);
  });

  it('after a restored back-up (without prescriptions) the first opening reports no updated week planning', async () => {
    await boot();
    await boot();
    const trainingBefore = (await TrainingPrescriptionsRepo.getAll()).length;
    const planningBefore = await PlannedSessionsRepo.getAll();
    // A backup does not hold the derived prescriptions, so after putting one back they are empty.
    for (const w of await WeeklyPrescriptionsRepo.getAll()) await WeeklyPrescriptionsRepo.delete(w.id);
    for (const t of await TrainingPrescriptionsRepo.getAll()) await TrainingPrescriptionsRepo.delete(t.id);
    const logbookBefore = await PlanChangeProposalsRepo.getAll();
    const after = await boot();
    expect(after.weekly).toEqual({ kind: 'unchanged', wrote: true });
    expect(await PlanChangeProposalsRepo.getAll()).toEqual(logbookBefore);
    expect(await PlannedSessionsRepo.getAll()).toEqual(planningBefore);
    expect((await TrainingPrescriptionsRepo.getAll()).length).toBe(trainingBefore);
  });

  it('a real change is seen and recorded', async () => {
    await boot();
    await boot();
    const weeklyBefore = await WeeklyPrescriptionsRepo.getAll();
    // The first goal moves forward, and the week plan has to follow.
    const goals = await TrainingGoalsRepo.getAll();
    const race = goals.find((g) => g.marathonSlot === true)!;
    await TrainingGoalsRepo.put({ ...race, targetDate: addDays(mondayOfWeek(TODAY), 7 * 6) });
    await boot();
    await boot();
    const weeklyAfter = await WeeklyPrescriptionsRepo.getAll();
    expect(weeklyAfter.length).toBeGreaterThan(0);
    expect(JSON.stringify(weeklyAfter.map((w) => [w.weekStartDate, w.specificityRampBand]))).not.toEqual(
      JSON.stringify(weeklyBefore.map((w) => [w.weekStartDate, w.specificityRampBand])),
    );
  });
});
