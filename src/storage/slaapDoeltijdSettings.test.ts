import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';

// De instellingen van I-433 stap 1 (Slaap als patroon, Genoeg slaap voor jou) en I-435 (Het gat tot je doeltijd noemen).
describe('de keuzes voor slaap en het gat tot je doeltijd in de back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('reizen mee in de instellingen', async () => {
    await SettingsRepo.set({ sleepPattern: false, sleepNeedMinutes: 390, gapMoments: 'setting' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.sleepPattern).toBe(false);
    expect(back.settings?.sleepNeedMinutes).toBe(390);
    expect(back.settings?.gapMoments).toBe('setting');
  });

  it('een oudere back-up zonder deze velden importeert zoals eerst (afwezig is het advies)', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.sleepPattern;
    delete envelope.payload.settings.sleepNeedMinutes;
    delete envelope.payload.settings.gapMoments;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.sleepPattern).toBeUndefined();
    expect(back.settings?.sleepNeedMinutes).toBeUndefined();
    expect(back.settings?.gapMoments).toBeUndefined();
  });

  it('een beschadigde of onbekende waarde wordt weggelaten, ook een grens strenger dan 7 u', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, sleepPattern: 'ja', sleepNeedMinutes: 480, gapMoments: 'altijd' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.sleepPattern).toBeUndefined();
    expect(back.settings?.sleepNeedMinutes).toBeUndefined();
    expect(back.settings?.gapMoments).toBeUndefined();
  });
});
