// TrainingGoal.closing in a backup: an old one without it arrives as it was, a new one keeps it, and a broken value
// stays stored as it is but reads as no closing (goalClosing.ts#readGoalClosing). The data is made up.
import { describe, expect, it } from 'vitest';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { CURRENT_BACKUP_SCHEMA_VERSION } from '../integrations/backupTypes';
import { awaitsClosing, readGoalClosing } from '../../engine/goals/goalClosing';

const goal = (over: Record<string, unknown> = {}) => ({
  id: 'g_race', name: 'Stadsloop', status: 'active', targetDate: '2026-11-29', kind: 'run_race', details: { distanceKm: 10, variant: '10k' },
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', discipline: 'running', target: { amount: 10, unit: 'km' } }],
  createdAt: '2026-06-01T00:00:00.000Z', updatedAt: '2026-06-01T00:00:00.000Z',
  ...over,
});
const file = (schema: number, g: Record<string, unknown>) => ({
  backupSchemaVersion: schema, createdAt: '2026-12-01T00:00:00.000Z',
  payload: { version: 5, trainingGoals: [g], goalMilestones: [], goalMilestoneProgress: [] },
});

describe('schema 7: the closing of a goal', () => {
  it('the schema is at least 7', () => {
    expect(CURRENT_BACKUP_SCHEMA_VERSION).toBeGreaterThanOrEqual(7);
  });

  it('a back-up of schema 6 without closing: the goal waits to be closed', () => {
    const g = normalizeBackupToCurrentModel(file(6, goal())).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toBeUndefined();
    expect(awaitsClosing(g, '2026-12-03')).toBe(true);
  });

  it('a back-up of schema 7 keeps the closing', () => {
    const closing = { outcome: 'done', minutes: 48.5, closedAt: '2026-11-30T09:00:00.000Z', next: 'direction', recovery: { from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' } };
    const g = normalizeBackupToCurrentModel(file(7, goal({ status: 'completed', closing }))).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toEqual(closing);
    expect(readGoalClosing(g.closing)).toEqual(closing);
  });

  it('a broken closing stays raw and reads as no closing', () => {
    const g = normalizeBackupToCurrentModel(file(7, goal({ closing: { outcome: 'gewonnen' } }))).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toEqual({ outcome: 'gewonnen' });
    expect(readGoalClosing(g.closing)).toBeUndefined();
  });
});
