// Catching up writes the missed row as skipped and a new row on the chosen day. Undo puts the old row back as it was
// and removes the new one. No log is involved.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { wipeAllData, seedIfEmpty, PlannedSessionsRepo, SessionLogsRepo } from '../core/database';
import { writeCatchUp } from './catchUpApply';
import { getTrainingPlace, resetTrainingPlaceCache, saveTrainingPlace } from '../route/trainingPlace';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import type { PlannedSession } from '../../models/training';

const lock = { by: 'user' as const, at: '2026-09-29T08:00:00.000Z' };
const old: PlannedSession = { id: 'gemist1', templateId: 'tpl_upper_a', scheduledDate: '2026-09-23', weekStartDate: '2026-09-21', status: 'planned', order: 1, plannedMinutes: 50 };

describe('writing catching up and undoing it', () => {
  // Choices of long ago are cleaned up by the clock.
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-29T08:00:00'));
    await wipeAllData();
    resetTrainingPlaceCache();
    await seedIfEmpty();
    await PlannedSessionsRepo.put(old);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('the old row stays on its day, skipped; the new one is on the chosen day', async () => {
    const logsBefore = await SessionLogsRepo.getAll();
    const added = await writeCatchUp(old, '2026-10-01', lock, 'nieuw1');
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === 'gemist1')).toMatchObject({ scheduledDate: '2026-09-23', status: 'skipped', lock });
    expect(rows.find((s) => s.id === added.id)).toMatchObject({ templateId: 'tpl_upper_a', scheduledDate: '2026-10-01', plannedMinutes: 50, catchUp: { fromId: 'gemist1', fromDate: '2026-09-23' } });
    expect(await SessionLogsRepo.getAll()).toEqual(logsBefore);
  });

  it.each(['long_run_flat', 'long_run_treadmill'])('the way you chose goes along, also when it is caught up twice: %s', async (way) => {
    const run: PlannedSession = { ...old, id: 'loop1', templateId: 'tpl_long_run' };
    await PlannedSessionsRepo.put(run);
    await saveTrainingPlace('loop1', '2026-09-23', way, '2026-09-23');
    const once = await writeCatchUp(run, '2026-10-01', lock, 'loop2');
    await writeCatchUp(once, '2026-10-06', lock, 'loop3');
    resetTrainingPlaceCache();
    expect(await getTrainingPlace('loop3')).toBe(way);
  });

  it('without a choice nothing is chosen for you', async () => {
    await writeCatchUp(old, '2026-10-01', lock, 'nieuw1');
    expect(await getTrainingPlace('nieuw1')).toBeUndefined();
  });

  it('undo puts both back', async () => {
    const added = await writeCatchUp(old, '2026-10-01', lock, 'nieuw1');
    await undoPlanChangeNow({ id: 'u1', trigger: 'session_moved', title: 'Bovenlichaam A ingehaald', lines: [], why: '', before: [old], addedIds: [added.id], createdAt: '2026-09-29T08:00:00.000Z' });
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === 'gemist1')).toEqual(old);
    expect(rows.some((s) => s.id === 'nieuw1')).toBe(false);
  });
});
