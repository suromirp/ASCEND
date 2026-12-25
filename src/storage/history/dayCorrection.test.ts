import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InjuryNote } from '../../models/injury';
import type { SessionLog } from '../../models/training';
import { InjuryNotesRepo, SessionLogsRepo, wipeAllData } from '../core/database';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { changeLogDayStored } from './dayCorrection';

const log = (): SessionLog => ({ id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-19', completedAt: '2026-11-19T10:00:00.000Z', variant: 'full', durationMinutes: 43, source: 'manual' });
const note = (id: string, fromLogId?: string): InjuryNote => ({ id, date: '2026-11-19', bodyPart: 'Knie', severity: 'matig', ...(fromLogId ? { fromLogId } : {}) }) as InjuryNote;
const only = async () => (await SessionLogsRepo.getAll())[0];

describe('changeLogDayStored', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
    await wipeAllData();
    await SessionLogsRepo.put(log());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('writes the day, takes the complaint of this training along, and back is exactly as it was', async () => {
    await InjuryNotesRepo.put(note('own', 'k1'));
    await InjuryNotesRepo.put(note('other'));
    expect(await changeLogDayStored('k1', '2026-11-19', '2026-11-18')).toBe(true);
    expect(await only()).toMatchObject({ completedDate: '2026-11-18', dayCorrection: { wasDate: '2026-11-19', wasAt: '2026-11-19T10:00:00.000Z' } });
    expect(Object.fromEntries((await InjuryNotesRepo.getAll()).map((n) => [n.id, n.date]))).toEqual({ own: '2026-11-18', other: '2026-11-19' });
    expect(await changeLogDayStored('k1', '2026-11-18', '2026-11-19')).toBe(true);
    expect(await only()).toEqual(log());
    expect((await InjuryNotesRepo.getAll()).every((n) => n.date === '2026-11-19')).toBe(true);
  });

  it('a complaint never moves past the day it was over', async () => {
    await InjuryNotesRepo.put({ ...note('own', 'k1'), resolvedDate: '2026-11-19' });
    await changeLogDayStored('k1', '2026-11-19', '2026-11-20');
    expect((await InjuryNotesRepo.getAll())[0].date).toBe('2026-11-19');
    await changeLogDayStored('k1', '2026-11-20', '2026-11-19');
    expect((await InjuryNotesRepo.getAll())[0].date).toBe('2026-11-19');
  });

  it('writes nothing for a log that moved meanwhile, is gone, or a day ahead', async () => {
    expect(await changeLogDayStored('k1', '2026-11-17', '2026-11-18')).toBe(false);
    expect(await changeLogDayStored('weg', '2026-11-19', '2026-11-18')).toBe(false);
    expect(await changeLogDayStored('k1', '2026-11-19', '2026-11-21')).toBe(false);
    expect(await only()).toEqual(log());
  });

  it('all or nothing: when the complaint cannot be written the log stays', async () => {
    await InjuryNotesRepo.put(note('own', 'k1'));
    const proto = (globalThis as unknown as { IDBObjectStore: { prototype: { put: (...a: unknown[]) => unknown } } }).IDBObjectStore.prototype;
    const original = proto.put;
    let calls = 0;
    vi.spyOn(proto, 'put').mockImplementation(function (this: unknown, ...args: unknown[]) {
      calls++;
      if (calls === 2) throw new Error('made-up write error');
      return original.apply(this, args);
    });
    await expect(changeLogDayStored('k1', '2026-11-19', '2026-11-18')).rejects.toThrow('made-up');
    vi.restoreAllMocks();
    expect(await only()).toEqual(log());
  });

  it('goes along in a backup', async () => {
    await changeLogDayStored('k1', '2026-11-19', '2026-11-18');
    const moved = await only();
    const back = normalizeBackupToCurrentModel({ backupSchemaVersion: 1, createdAt: '2026-11-20T00:00:00.000Z', payload: { version: 1, program: null, templates: [], plannedSessions: [], sessionLogs: [moved], objectives: [], milestoneProgress: [], injuryNotes: [], settings: {} } });
    expect(back.sessionLogs).toEqual([moved]);
  });
});
