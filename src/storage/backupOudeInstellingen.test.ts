import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode, resetWhenMissingKeys, settingsAfterFullRestore } from './backupMerge';
import type { AppSettings } from './database';

// I-305: volledig herstellen van een oude back-up zet elke instelling die de back-up niet kent terug op het advies.
// Samenvoegen laat de huidige waarde staan. De historielijsten van het toestel blijven. Nagemaakte gegevens.

describe('settingsAfterFullRestore', () => {
  const now = { strengthTrackedExternally: true, introSoundEnabled: false, askDoubtTest: false, routeBackBeforeDark: true, weightEntries: [{ date: '2026-12-01', kg: 80, source: 'manual' }] } as unknown as AppSettings;

  it('een voorkeur die de back-up niet kent gaat terug op het advies (afwezig of standaard)', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false });
    expect(next.introSoundEnabled).toBe(true);
    expect('askDoubtTest' in next).toBe(false);
    expect('routeBackBeforeDark' in next).toBe(false);
  });

  it('een veld dat de back-up wel heeft, geldt; historie blijft', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false, introSoundEnabled: true, askDoubtTest: true });
    expect(next.askDoubtTest).toBe(true);
    expect(next.weightEntries).toHaveLength(1);
  });

  it('de lijst komt uit de Instelbaar-registry: elke voorkeur die daar een terugzetknop heeft staat erin, data niet', () => {
    const keys = resetWhenMissingKeys();
    for (const k of ['askDoubtTest', 'routeBackBeforeDark', 'publicHolidayOffers', 'introSoundEnabled', 'runInsight', 'overviews']) expect(keys).toContain(k);
    for (const k of ['strengthModel', 'heartRate', 'clothingAdjust', 'beginnerLadder', 'beginnerStart', 'beginnerBuild', 'strengthTraining', 'noGoalWaves', 'waveReviewDone', 'calmStart', 'startChoices', 'sessionDurationEstimates', 'journey', 'packList', 'homeLocation']) expect(keys).not.toContain(k);
  });

  it('data en antwoorden blijven staan als de back-up ze niet kent; het strengthModel houdt zijn profielen', () => {
    const device = {
      ...now,
      heartRate: { maxHr: 190, lthr: 170, restingHr: 50 }, clothingAdjust: { warmer: 1 }, noGoalWaves: true, waveReviewDone: '2026-11-01', beginnerLadder: { step: 2 },
      calmStart: '2026-11-02', startChoices: ['a'], sessionDurationEstimates: { tpl_x: 45 },
      strengthModel: { enabled: true, forgeMode: 'slim', strengthAim: 'kracht', profiles: { gym1: { bars: [20] } } },
    } as unknown as AppSettings;
    const next = settingsAfterFullRestore(device, {}) as unknown as Record<string, unknown>;
    for (const k of ['heartRate', 'clothingAdjust', 'noGoalWaves', 'waveReviewDone', 'beginnerLadder', 'calmStart', 'startChoices', 'sessionDurationEstimates']) expect(next[k]).toEqual((device as unknown as Record<string, unknown>)[k]);
    // Slim en doel gaan terug (Lookout r9), de profielen blijven.
    expect(next.strengthModel).toEqual({ enabled: true, profiles: { gym1: { bars: [20] } } });
    // Zonder forgeMode en doel op het toestel blijft het hele model staan (M1).
    const plain = { ...device, strengthModel: { enabled: true, profiles: { gym1: { bars: [20] } } } } as unknown as AppSettings;
    expect(settingsAfterFullRestore(plain, {}).strengthModel).toEqual({ enabled: true, profiles: { gym1: { bars: [20] } } });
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
    await SettingsRepo.set({ askDoubtTest: false, routeBackBeforeDark: true, heartRate: { maxHr: 190 }, clothingAdjust: { warmer: 1 } as never, weightEntries: [{ date: '2026-12-01', kg: 80, source: 'manual' }] });
    const backup = normalizeBackupToCurrentModel(old);
    const selections = defaultActionsForMode(mode);
    const policy = defaultPlanPolicyForMode(mode);
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, mode, selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return { settings: await SettingsRepo.get(), preview, snapshot };
  };

  it('volledig herstellen zet een ontbrekende instelling terug op het advies en laat het zien in de preview', async () => {
    const { settings, preview } = await restore('full_restore');
    expect(settings.askDoubtTest).toBeUndefined();
    expect(settings.routeBackBeforeDark).toBeUndefined();
    expect(settings.weightEntries).toEqual([{ date: '2026-12-01', kg: 80, source: 'manual' }]);
    expect(settings.heartRate).toEqual({ maxHr: 190 });
    expect(settings.clothingAdjust).toEqual({ warmer: 1 });
    expect(JSON.stringify(preview)).toContain('askDoubtTest');
  });

  it('samenvoegen laat de huidige waarden staan', async () => {
    const { settings } = await restore('merge');
    expect(settings.askDoubtTest).toBe(false);
    expect(settings.routeBackBeforeDark).toBe(true);
  });

  it('Ongedaan maken na de import zet de voorkeur van het toestel terug en laat data staan', async () => {
    const { snapshot } = await restore('full_restore');
    expect((await SettingsRepo.get()).askDoubtTest).toBeUndefined();
    await restoreSnapshot(snapshot.id);
    const back = await SettingsRepo.get();
    expect(back.askDoubtTest).toBe(false);
    expect(back.heartRate).toEqual({ maxHr: 190 });
  });
});
