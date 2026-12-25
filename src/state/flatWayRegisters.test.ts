// The flat version you chose reaches the planner through the registers, and choosing it runs the week check again.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { PlannedSessionsRepo, seedIfEmpty, SessionTemplatesRepo, wipeAllData } from '../storage/core/database';
import { clearTrainingPlace, resetTrainingPlaceCache, saveTrainingPlace } from '../storage/route/trainingPlace';
import { freshnessAt, setFreshnessContext } from '../engine/planning/scheduler';
import { horizonKey, primePlanningRegisters } from './planningSync';
import type { PlannedSession } from '../models/training';

const TODAY = '2026-11-02';
const hills: PlannedSession = { id: 'heuvels', templateId: 'tpl_hill_intervals', scheduledDate: '2026-11-05', weekStartDate: TODAY, status: 'planned', order: 0 };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  resetTrainingPlaceCache();
  await seedIfEmpty();
  await PlannedSessionsRepo.put(hills);
});
afterEach(() => {
  setFreshnessContext(undefined);
  vi.useRealTimers();
});

const indexAfter = async () => freshnessAt('2026-11-06', [hills], new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t])), []).index;

describe('the flat version in the planner', () => {
  it('counts from the first round after opening, before any screen read the choice', async () => {
    await primePlanningRegisters();
    const hilly = await indexAfter();
    await saveTrainingPlace(hills.id, hills.scheduledDate, 'hill_blocks_flat', TODAY);
    resetTrainingPlaceCache();
    await primePlanningRegisters();
    expect(await indexAfter()).toBeLessThan(hilly);
  });

  it('choosing it and taking it back both ask for a round; another way does not', async () => {
    const before = await horizonKey();
    await saveTrainingPlace(hills.id, hills.scheduledDate, 'incline_treadmill_intervals', TODAY);
    expect(await horizonKey()).toBe(before);
    await saveTrainingPlace(hills.id, hills.scheduledDate, 'hill_blocks_flat', TODAY);
    expect(await horizonKey()).not.toBe(before);
    await clearTrainingPlace(hills.id);
    expect(await horizonKey()).toBe(before);
  });
});
