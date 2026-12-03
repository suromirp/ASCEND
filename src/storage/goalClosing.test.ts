// Schema 7 (Doel afsluiten): TrainingGoal.closing. Een oude back-up zonder afsluiting komt binnen zoals hij was;
// een nieuwe met afsluiting houdt hem; een kapotte waarde blijft ruw staan en leest als geen afsluiting
// (engine/goalClosing.ts#readGoalClosing). Nagemaakte gegevens.
import { describe, expect, it } from 'vitest';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { CURRENT_BACKUP_SCHEMA_VERSION } from './backupTypes';
import { awaitsClosing, readGoalClosing } from '../engine/goalClosing';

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

describe('schema 7: de afsluiting van een doel', () => {
  it('het schema is 7', () => {
    expect(CURRENT_BACKUP_SCHEMA_VERSION).toBe(7);
  });

  it('een back-up van schema 6 zonder afsluiting: het doel wacht op afsluiten', () => {
    const g = normalizeBackupToCurrentModel(file(6, goal())).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toBeUndefined();
    expect(awaitsClosing(g, '2026-12-03')).toBe(true);
  });

  it('een back-up van schema 7 houdt de afsluiting', () => {
    const closing = { outcome: 'done', minutes: 48.5, closedAt: '2026-11-30T09:00:00.000Z', next: 'direction', recovery: { from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' } };
    const g = normalizeBackupToCurrentModel(file(7, goal({ status: 'completed', closing }))).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toEqual(closing);
    expect(readGoalClosing(g.closing)).toEqual(closing);
  });

  it('een kapotte afsluiting blijft ruw staan en leest als geen afsluiting', () => {
    const g = normalizeBackupToCurrentModel(file(7, goal({ closing: { outcome: 'gewonnen' } }))).trainingGoals.find((x) => x.id === 'g_race')!;
    expect(g.closing).toEqual({ outcome: 'gewonnen' });
    expect(readGoalClosing(g.closing)).toBeUndefined();
  });
});
