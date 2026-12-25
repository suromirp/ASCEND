import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode, resetWhenMissingKeys, settingsAfterFullRestore } from './backupMerge';
import type { AppSettings } from '../core/database';

// Made-up data. A full restore of an old backup puts every preference the backup does not know back on the advice. A
// merge keeps the current value, and the history lists of the device stay.

describe('settingsAfterFullRestore', () => {
  const now = { strengthTrackedExternally: true, introSoundEnabled: false, askDoubtTest: false, routeBackBeforeDark: true, weightEntries: [{ date: '2026-12-01', kg: 80, source: 'manual' }] } as unknown as AppSettings;

  it('a preference the backup does not know goes back to the advice (absent or default)', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false });
    expect(next.introSoundEnabled).toBe(true);
    expect('askDoubtTest' in next).toBe(false);
    expect('routeBackBeforeDark' in next).toBe(false);
  });

  it('a field the backup does have applies; history stays', () => {
    const next = settingsAfterFullRestore(now, { strengthTrackedExternally: false, introSoundEnabled: true, askDoubtTest: true });
    expect(next.askDoubtTest).toBe(true);
    expect(next.weightEntries).toHaveLength(1);
  });

  it('the list comes from the Instelbaar registry: every preference with a reset button there is in it, data is not', () => {
    const keys = resetWhenMissingKeys();
    for (const k of ['askDoubtTest', 'routeBackBeforeDark', 'publicHolidayOffers', 'introSoundEnabled', 'runInsight', 'overviews']) expect(keys).toContain(k);
    for (const k of ['strengthModel', 'heartRate', 'clothingAdjust', 'beginnerLadder', 'beginnerStart', 'beginnerBuild', 'strengthTraining', 'noGoalWaves', 'waveReviewDone', 'calmStart', 'startChoices', 'sessionDurationEstimates', 'journey', 'packList', 'homeLocation']) expect(keys).not.toContain(k);
  });

  it('data and answers stay when the backup does not know them; the strengthModel keeps its profiles', () => {
    const device = {
      ...now,
      heartRate: { maxHr: 190, lthr: 170, restingHr: 50 }, clothingAdjust: { warmer: 1 }, noGoalWaves: true, waveReviewDone: '2026-11-01', beginnerLadder: { step: 2 },
      calmStart: '2026-11-02', startChoices: ['a'], sessionDurationEstimates: { tpl_x: 45 },
      strengthModel: { enabled: true, forgeMode: 'slim', strengthAim: 'kracht', profiles: { gym1: { bars: [20] } } },
    } as unknown as AppSettings;
    const next = settingsAfterFullRestore(device, {}) as unknown as Record<string, unknown>;
    for (const k of ['heartRate', 'clothingAdjust', 'noGoalWaves', 'waveReviewDone', 'beginnerLadder', 'calmStart', 'startChoices', 'sessionDurationEstimates']) expect(next[k]).toEqual((device as unknown as Record<string, unknown>)[k]);
    // Mode and aim go back; the profiles stay.
    expect(next.strengthModel).toEqual({ enabled: true, profiles: { gym1: { bars: [20] } } });
    // Without a forgeMode and an aim on the device the whole model stays.
    const plain = { ...device, strengthModel: { enabled: true, profiles: { gym1: { bars: [20] } } } } as unknown as AppSettings;
    expect(settingsAfterFullRestore(plain, {}).strengthModel).toEqual({ enabled: true, profiles: { gym1: { bars: [20] } } });
  });
});

describe('restoring an old backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  const restore = async (mode: 'full_restore' | 'merge') => {
    await SettingsRepo.set({ strengthTrackedExternally: false, introSoundEnabled: true });
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    // A made-up old backup that does not know the newer settings yet.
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

  it('full restore puts a missing setting back to the advice and shows it in the preview', async () => {
    const { settings, preview } = await restore('full_restore');
    expect(settings.askDoubtTest).toBeUndefined();
    expect(settings.routeBackBeforeDark).toBeUndefined();
    expect(settings.weightEntries).toEqual([{ date: '2026-12-01', kg: 80, source: 'manual' }]);
    expect(settings.heartRate).toEqual({ maxHr: 190 });
    expect(settings.clothingAdjust).toEqual({ warmer: 1 });
    expect(JSON.stringify(preview)).toContain('askDoubtTest');
  });

  it('merging leaves the current values', async () => {
    const { settings } = await restore('merge');
    expect(settings.askDoubtTest).toBe(false);
    expect(settings.routeBackBeforeDark).toBe(true);
  });

  it('Ongedaan maken after the import puts the preference of the device back and leaves data', async () => {
    const { snapshot } = await restore('full_restore');
    expect((await SettingsRepo.get()).askDoubtTest).toBeUndefined();
    await restoreSnapshot(snapshot.id);
    const back = await SettingsRepo.get();
    expect(back.askDoubtTest).toBe(false);
    expect(back.heartRate).toEqual({ maxHr: 190 });
  });
});
