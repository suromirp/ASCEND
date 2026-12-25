// Both fields in the settings are optional, so an old backup without them must stay importable. Made-up data.
import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateFirstSheet } from '../core/migrations';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const sel = defaultActionsForMode('full_restore');
  const pol = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, sel, pol);
  const snapshot = await createPreImportSnapshot();
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', sel, pol, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
}

const MAP = { 'reentry:2026-11-24': { shownOn: '2026-11-26', snoozes: 1 } };

describe('firstSheet in the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('an old backup without firstSheet: the migration leaves it as it was', () => {
    expect(migrateFirstSheet(undefined)).toEqual({ value: undefined, skipped: 0 });
    const count = { n: 0 };
    const out = cleanSettings({ askSweat: true }, count);
    expect(out && 'firstSheet' in out).toBe(false);
    expect(count.n).toBe(0);
  });

  it('an old backup without the folder imports as before and leaves the folder on the device', async () => {
    const envelope = await buildBackupEnvelope();
    expect(envelope.payload.settings.firstSheet).toBeUndefined();
    expect(normalizeBackupToCurrentModel(envelope).skippedInvalid).toBe(0);
    await SettingsRepo.set({ firstSheet: MAP });
    await importEnvelope(envelope);
    expect((await SettingsRepo.get()).firstSheet).toEqual(MAP);
  });

  it('goes along in the export and comes back on an empty device, with the setting', async () => {
    await SettingsRepo.set({ firstSheet: MAP, firstAdviceSheet: false });
    const envelope = await buildBackupEnvelope();
    expect(envelope.payload.settings.firstSheet).toEqual(MAP);
    await wipeAllData();
    await importEnvelope(envelope);
    const restored = await SettingsRepo.get();
    expect(restored.firstSheet).toEqual(MAP);
    expect(restored.firstAdviceSheet).toBe(false);
  });

  it('restoring: a sheet that already came on the device does not come back', async () => {
    await SettingsRepo.set({ firstSheet: MAP });
    const envelope = await buildBackupEnvelope();
    await SettingsRepo.set({ firstSheet: { 'reentry:2026-11-24': { shownOn: '2026-11-27', snoozes: 2 } } });
    await importEnvelope(envelope);
    expect((await SettingsRepo.get()).firstSheet).toEqual({ 'reentry:2026-11-24': { shownOn: '2026-11-27', snoozes: 2 } });
  });

  it('a broken line or value drops out and is counted', async () => {
    const envelope = await buildBackupEnvelope();
    const backup = normalizeBackupToCurrentModel({ ...envelope, payload: { ...envelope.payload, settings: { firstSheet: { ...MAP, kapot: { shownOn: 'ooit', snoozes: 1 } }, firstAdviceSheet: 'ja' } } });
    expect(backup.settings.firstSheet).toEqual(MAP);
    expect(backup.settings).not.toHaveProperty('firstAdviceSheet');
    expect(backup.skippedInvalid).toBe(2);
  });
});
