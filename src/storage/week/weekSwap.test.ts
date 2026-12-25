// A swap writes both rows or neither, and undo puts both back.
import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, PlannedSessionsRepo, SessionLogsRepo } from '../core/database';
import { undoSwap, writeSwap, SWAP_STALE, SWAP_UNDO_STALE } from './weekSwap';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import type { PlannedSession, SessionLog } from '../../models/training';

const lock = { by: 'user' as const, at: '2026-09-29T08:00:00.000Z' };
const a: PlannedSession = { id: 'ruil-a', templateId: 'tpl_easy_run', scheduledDate: '2026-10-01', weekStartDate: '2026-09-28', status: 'planned', order: 1 };
const b: PlannedSession = { id: 'ruil-b', templateId: 'tpl_upper_a', scheduledDate: '2026-10-03', weekStartDate: '2026-09-28', status: 'planned', order: 1 };
const change = { aId: a.id, aFrom: a.scheduledDate, bId: b.id, bFrom: b.scheduledDate };

describe('writing a swap', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty({ withProgram: false });
    await PlannedSessionsRepo.put(a);
    await PlannedSessionsRepo.put(b);
  });

  it('both swap day, with your lock and where they came from', async () => {
    await writeSwap(change, lock);
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === a.id)).toMatchObject({ scheduledDate: '2026-10-03', status: 'moved', movedFromDate: '2026-10-01', lock });
    expect(rows.find((s) => s.id === b.id)).toMatchObject({ scheduledDate: '2026-10-01', status: 'moved', movedFromDate: '2026-10-03', lock });
  });

  it('if one has been logged in the meantime, both stay', async () => {
    await SessionLogsRepo.put({ id: 'log-b', plannedSessionId: b.id, templateId: b.templateId, type: 'strength', variant: 'full', completedDate: '2026-10-03', completedAt: '2026-10-03T08:00:00.000Z', source: 'manual', durationMinutes: 50 } as unknown as SessionLog);
    await expect(writeSwap(change, lock)).rejects.toThrow(SWAP_STALE);
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === a.id)).toEqual(a);
    expect(rows.find((s) => s.id === b.id)).toEqual(b);
  });

  it('if one is already on another day, it writes nothing', async () => {
    await expect(writeSwap({ ...change, bFrom: '2026-10-02' }, lock)).rejects.toThrow(SWAP_STALE);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === a.id)).toEqual(a);
  });

  it('undo puts both back', async () => {
    const { before } = await writeSwap(change, lock);
    await undoPlanChangeNow({ id: 'u1', trigger: 'session_moved', title: 'Rustige duurloop en Bovenlichaam A geruild', lines: [], why: '', before, addedIds: [], createdAt: lock.at });
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === a.id)).toEqual(a);
    expect(rows.find((s) => s.id === b.id)).toEqual(b);
  });

  it('undoSwap puts both back if they are still what the swap wrote', async () => {
    const { before, after } = await writeSwap(change, lock);
    await undoSwap(before, after);
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === a.id)).toEqual(a);
    expect(rows.find((s) => s.id === b.id)).toEqual(b);
  });

  it('undoSwap does nothing if one of the two was moved again afterwards', async () => {
    const { before, after } = await writeSwap(change, lock);
    const moved = { ...after[1], scheduledDate: '2026-10-02' };
    await PlannedSessionsRepo.put(moved);
    await expect(undoSwap(before, after)).rejects.toThrow(SWAP_UNDO_STALE);
    const rows = await PlannedSessionsRepo.getAll();
    expect(rows.find((s) => s.id === a.id)).toEqual(after[0]);
    expect(rows.find((s) => s.id === b.id)?.scheduledDate).toBe('2026-10-02');
  });

  it('undoSwap does nothing if one has been logged in the meantime', async () => {
    const { before, after } = await writeSwap(change, lock);
    await SessionLogsRepo.put({ id: 'log-a', plannedSessionId: a.id, templateId: a.templateId, type: 'run', variant: 'full', completedDate: '2026-10-03', completedAt: '2026-10-03T08:00:00.000Z', source: 'manual', durationMinutes: 40 } as unknown as SessionLog);
    await expect(undoSwap(before, after)).rejects.toThrow(SWAP_UNDO_STALE);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === a.id)).toEqual(after[0]);
  });
});
