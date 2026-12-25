import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData } from '../core/database';
import { RoutePlanRepo, SoloPlanRepo } from './routePlan';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { EMPTY_ROUTE_PLAN, EMPTY_SOLO_PLAN, type RoutePlan, type SoloPlan } from '../../models/routePlan';

// Made-up data: nothing here belongs to a real person.
const plan: RoutePlan = { choices: { t1e1: { sleep: 'tent' }, t2e6: { sleep: 'bivak', restAfter: true } }, updatedAt: '2026-10-22T10:00:00.000Z' };
const solo: SoloPlan = { who: 'Sam', checkInTime: '20:00', ifMissing: 'bel na twee uur', satellite: 'nog-niet', satelliteNote: '', gear: 'groene tent', updatedAt: '2026-10-22T10:00:00.000Z' };

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const selections = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
}

describe('stage plan and solo checklist in storage and backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('gives an empty plan when nothing has been saved', async () => {
    expect(await RoutePlanRepo.get()).toEqual(EMPTY_ROUTE_PLAN);
    expect(await SoloPlanRepo.get()).toEqual(EMPTY_SOLO_PLAN);
  });

  it('keeps both and reads them back', async () => {
    await RoutePlanRepo.set(plan);
    await SoloPlanRepo.set(solo);
    expect(await RoutePlanRepo.get()).toEqual(plan);
    expect(await SoloPlanRepo.get()).toEqual(solo);
  });

  it('goes along in the export (data v5, backup 8) and comes back after a full restore', async () => {
    await RoutePlanRepo.set(plan);
    await SoloPlanRepo.set(solo);
    const envelope = await buildBackupEnvelope();
    expect(envelope.backupSchemaVersion).toBe(8);
    expect(envelope.payload).toMatchObject({ version: 5, routePlan: plan, soloPlan: solo });

    await wipeAllData();
    expect(await RoutePlanRepo.get()).toEqual(EMPTY_ROUTE_PLAN);
    await importEnvelope(envelope);
    expect(await RoutePlanRepo.get()).toEqual(plan);
    expect(await SoloPlanRepo.get()).toEqual(solo);
  });

  it('exports null if nothing was ever filled in', async () => {
    const envelope = await buildBackupEnvelope();
    expect(envelope.payload).toMatchObject({ routePlan: null, soloPlan: null });
  });

  it('leaves the plan on the device alone with a backup from before schema v5', async () => {
    await RoutePlanRepo.set(plan);
    await SoloPlanRepo.set(solo);
    const v4 = { backupSchemaVersion: 4, createdAt: '2026-10-01T00:00:00.000Z', payload: { version: 4, program: null, templates: [], plannedSessions: [], sessionLogs: [], trainingGoals: [], goalMilestones: [], goalMilestoneProgress: [], capabilityEvidence: [], injuryNotes: [], settings: {}, goalEngineConfig: null, strengthProgramStrategies: [], strengthProgramRecommendations: [], planChangeProposals: [], adviceResponses: null } };
    const backup = normalizeBackupToCurrentModel(v4);
    expect(backup.routePlan).toBeUndefined();
    expect(backup.soloPlan).toBeUndefined();
    await importEnvelope(v4);
    expect(await RoutePlanRepo.get()).toEqual(plan);
    expect(await SoloPlanRepo.get()).toEqual(solo);
  });

  it('skips an unreadable plan in a backup and counts it', () => {
    const backup = normalizeBackupToCurrentModel({ backupSchemaVersion: 5, createdAt: '2026-10-22T00:00:00.000Z', payload: { version: 5, routePlan: 'kapot', soloPlan: { who: 'Sam', checkInTime: '99:99' } } });
    expect(backup.routePlan).toBeUndefined();
    expect(backup.soloPlan).toMatchObject({ who: 'Sam', checkInTime: '' });
    // The plan, and the time that is no time.
    expect(backup.skippedInvalid).toBe(2);
  });

  it('refuses a backup of a newer version', () => {
    expect(() => normalizeBackupToCurrentModel({ backupSchemaVersion: 9, createdAt: 'x', payload: { version: 6 } })).toThrow(/nieuwere versie/);
  });

  it('wipes both when wiping all data', async () => {
    await RoutePlanRepo.set(plan);
    await SoloPlanRepo.set(solo);
    await wipeAllData();
    expect(await RoutePlanRepo.get()).toEqual(EMPTY_ROUTE_PLAN);
    expect(await SoloPlanRepo.get()).toEqual(EMPTY_SOLO_PLAN);
  });
});
