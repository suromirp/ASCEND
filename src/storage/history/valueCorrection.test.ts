import { beforeEach, describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { SessionLogsRepo, wipeAllData } from '../core/database';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { changeLogValuesStored } from './valueCorrection';

const log = (): SessionLog => ({ id: 'r1', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-11-19', completedAt: '2026-11-19T10:00:00.000Z', variant: 'full', durationMinutes: 45, rpe: 4, source: 'manual', cardioData: { durationMinutes: 45, source: 'manual' } });
const from = { durationMinutes: 45, rpe: 4 };
const only = async () => (await SessionLogsRepo.getAll())[0];

describe('changeLogValuesStored', () => {
  beforeEach(async () => {
    await wipeAllData();
    await SessionLogsRepo.put(log());
  });

  it('writes the correction, and back is exactly as it was', async () => {
    expect(await changeLogValuesStored('r1', from, { durationMinutes: 54, rpe: 6 })).toBe(true);
    expect(await only()).toMatchObject({ durationMinutes: 54, rpe: 6, valueCorrection: { wasDurationMinutes: 45, wasRpe: 4 } });
    expect(await changeLogValuesStored('r1', { durationMinutes: 54, rpe: 6 }, undefined)).toBe(true);
    expect(await only()).toEqual(log());
  });

  it('writes nothing over a log that changed meanwhile, is gone, or was never corrected', async () => {
    expect(await changeLogValuesStored('r1', { durationMinutes: 44, rpe: 4 }, { durationMinutes: 54 })).toBe(false);
    expect(await changeLogValuesStored('weg', from, { durationMinutes: 54 })).toBe(false);
    expect(await changeLogValuesStored('r1', from, undefined)).toBe(false);
    expect(await only()).toEqual(log());
  });

  it('of two taps at the same time only the first is written', async () => {
    expect(await Promise.all([changeLogValuesStored('r1', from, { durationMinutes: 54 }), changeLogValuesStored('r1', from, { durationMinutes: 60 })])).toEqual([true, false]);
    expect((await only()).durationMinutes).toBe(54);
  });

  it('goes along in a backup', async () => {
    await changeLogValuesStored('r1', from, { durationMinutes: 54, rpe: 6 });
    const stored = await only();
    const back = normalizeBackupToCurrentModel({ backupSchemaVersion: 1, createdAt: '2026-11-20T00:00:00.000Z', payload: { version: 1, program: null, templates: [], plannedSessions: [], sessionLogs: [stored], objectives: [], milestoneProgress: [], injuryNotes: [], settings: {} } });
    expect(back.sessionLogs).toEqual([stored]);
  });
});
