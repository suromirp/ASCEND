import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode, settingsAfterFullRestore } from './backupMerge';
import type { AppSettings } from './database';

// I-305: volledig herstellen van een oude back-up zet elke instelling die de back-up niet kent terug op het advies.
// Samenvoegen laat de huidige waarde staan. De historielijsten van het toestel blijven. Nagemaakte gegevens.

describe('settingsAfterFullRestore', () => {
  const now = { strengthTrackedExternally: true, introSoundEnabled: false, askDoubtTest: false, routeBackBeforeDark: true, weightEntries: [{ date: '2026-12-01', kg: 80, source: 'manual' }], lastExportReminderDismissedAt: '2026-12-02T08:00:00Z' } as unknown as AppSettings;

  it('een veld dat de back-up niet kent gaat terug op het advies (afwezig of standaard)', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false, introSoundEnabled: true });
    expect(next.strengthTrackedExternally).toBe(false);
    expect(next.introSoundEnabled).toBe(true);
    expect('askDoubtTest' in next).toBe(false);
    expect('routeBackBeforeDark' in next).toBe(false);
  });

  it('een veld dat de back-up wel heeft, geldt; historie en de herinnering van het toestel blijven', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false, introSoundEnabled: true, askDoubtTest: true });
    expect(next.askDoubtTest).toBe(true);
    expect(next.weightEntries).toEqual([{ date: '2026-12-01', kg: 80, source: 'manual' }]);
    expect(next.lastExportReminderDismissedAt).toBe('2026-12-02T08:00:00Z');
  });
});

describe('oude back-up terugzetten', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  const restore = async (mode: 'full_restore' | 'merge') => {
    await SettingsRepo.set({ strengthTrackedExternally: false, introSoundEnabled: true });
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    // Een nagemaakte oude back-up: kent de nieuwere instellingen nog niet.
    delete old.payload.settings.askDoubtTest;
    delete old.payload.settings.routeBackBeforeDark;
    await SettingsRepo.set({ askDoubtTest: false, routeBackBeforeDark: true, weightEntries: [{ date: '2026-12-01', kg: 80, source: 'manual' }] });
    const backup = normalizeBackupToCurrentModel(old);
    const selections = defaultActionsForMode(mode);
    const policy = defaultPlanPolicyForMode(mode);
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, mode, selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return { settings: await SettingsRepo.get(), preview };
  };

  it('volledig herstellen zet een ontbrekende instelling terug op het advies en laat het zien in de preview', async () => {
    const { settings, preview } = await restore('full_restore');
    expect(settings.askDoubtTest).toBeUndefined();
    expect(settings.routeBackBeforeDark).toBeUndefined();
    expect(settings.weightEntries).toEqual([{ date: '2026-12-01', kg: 80, source: 'manual' }]);
    expect(JSON.stringify(preview)).toContain('askDoubtTest');
  });

  it('samenvoegen laat de huidige waarden staan', async () => {
    const { settings } = await restore('merge');
    expect(settings.askDoubtTest).toBe(false);
    expect(settings.routeBackBeforeDark).toBe(true);
  });
});
