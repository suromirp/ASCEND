import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, previewProgramHorizon, PlannedSessionsRepo, TrainingGoalsRepo, SettingsRepo,
} from '../core/database';
import type { TrainingGoal } from '../../models/goals';

// The sync leaves trainings that you locked in place and says what it changed. The plan with another setting can be
// computed beforehand without storing anything, for the proposal with "Akkoord".

const TODAY = '2026-10-21';
const lock = { by: 'user' as const, at: '2026-10-21T08:00:00.000Z' };

async function withGoal(date: string): Promise<TrainingGoal> {
  const g0 = (await TrainingGoalsRepo.getAll())[0];
  const goal = { ...g0, status: 'active', targetDate: date } as TrainingGoal;
  await TrainingGoalsRepo.put(goal);
  return goal;
}

describe('the planning sync and the preview beforehand', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-horizon' });
  });
  afterEach(() => vi.useRealTimers());

  it('never removes a training you pinned yourself, not even when the goal date moves in front of it', async () => {
    const goal = await withGoal('2027-08-01');
    await syncProgramHorizon();
    const mine = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate > '2027-03-01' && s.status !== 'skipped')!;
    await PlannedSessionsRepo.put({ ...mine, lock });
    await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-01-15' });
    await syncProgramHorizon();
    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === mine.id)).toBeTruthy();
    // What the system planned after the new goal date is gone.
    expect(after.filter((s) => s.scheduledDate >= '2027-01-15' && !s.lock).length).toBe(0);
  });

  it('does not convert a pinned mountain trek into a long endurance run', async () => {
    await withGoal('2027-08-01');
    await syncProgramHorizon();
    const hikes = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_mountain_hike' && s.scheduledDate >= TODAY);
    expect(hikes.length).toBeGreaterThan(1);
    await PlannedSessionsRepo.put({ ...hikes[0], lock });
    await SettingsRepo.set({ longSundaySession: 'run' });
    const result = await syncProgramHorizon();
    const all = await PlannedSessionsRepo.getAll();
    expect(all.find((s) => s.id === hikes[0].id)?.templateId).toBe('tpl_mountain_hike');
    expect(all.find((s) => s.id === hikes[1].id)?.templateId).not.toBe('tpl_mountain_hike');
    // Never silent: what the sync changed by itself stands in the notice.
    expect(result.repairs?.lines.some((l) => l.includes('Bergtocht'))).toBe(true);
  });

  it('calculates another setting or goal date beforehand without saving anything', async () => {
    const goal = await withGoal('2027-08-01');
    await syncProgramHorizon();
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    const settingsBefore = JSON.stringify(await SettingsRepo.get());
    const run = await previewProgramHorizon({ settings: { longSundaySession: 'run' } });
    expect(run.after.filter((s) => s.templateId === 'tpl_mountain_hike' && s.scheduledDate >= TODAY).length).toBe(0);
    const earlier = await previewProgramHorizon({ goals: [{ ...goal, targetDate: '2027-01-15' }] });
    expect(earlier.after.filter((s) => s.scheduledDate >= '2027-01-15').length).toBe(0);
    expect(earlier.before.length).toBeGreaterThan(earlier.after.length);
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect(JSON.stringify(await SettingsRepo.get())).toBe(settingsBefore);
  });

  // What you skipped yourself stays after the goal date. A skipped row of the system goes, but it stands in the
  // notice and undo puts it back.
  it('leaves a row you skipped yourself, and puts a skipped row of the system in the notice for undo', async () => {
    const goal = await withGoal('2027-08-01');
    await syncProgramHorizon();
    const late = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate > '2027-03-01' && s.status !== 'skipped');
    const mine = { ...late[0], status: 'skipped' as const, lock };
    const systems = { ...late[1], status: 'skipped' as const };
    await PlannedSessionsRepo.put(mine);
    await PlannedSessionsRepo.put(systems);
    await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-01-15' });
    const result = await syncProgramHorizon();
    const after = await PlannedSessionsRepo.getAll();
    expect(after.find((s) => s.id === mine.id)).toEqual(mine);
    expect(after.find((s) => s.id === systems.id)).toBeUndefined();
    expect(result.repairs?.stored.find((s) => s.id === systems.id)).toEqual(systems);
  });
});
