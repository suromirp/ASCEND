import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';

describe('the choices for sleep and the gap to your target time in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travel along in the settings', async () => {
    await SettingsRepo.set({ sleepPattern: false, sleepNeedMinutes: 390, gapMoments: 'setting' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.sleepPattern).toBe(false);
    expect(back.settings?.sleepNeedMinutes).toBe(390);
    expect(back.settings?.gapMoments).toBe('setting');
  });

  it('an older back-up without these fields imports as before (absent is the advice)', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.sleepPattern;
    delete envelope.payload.settings.sleepNeedMinutes;
    delete envelope.payload.settings.gapMoments;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.sleepPattern).toBeUndefined();
    expect(back.settings?.sleepNeedMinutes).toBeUndefined();
    expect(back.settings?.gapMoments).toBeUndefined();
  });

  it('a damaged or unknown value is left out, also a limit stricter than 7 u', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, sleepPattern: 'ja', sleepNeedMinutes: 480, gapMoments: 'altijd' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.sleepPattern).toBeUndefined();
    expect(back.settings?.sleepNeedMinutes).toBeUndefined();
    expect(back.settings?.gapMoments).toBeUndefined();
  });

  it('the choices for a week with only what matters most and the sleep proposal travel along; an unknown value does not', async () => {
    await SettingsRepo.set({ floorStrength: 2, floorLong: false, sleepProposals: false });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(normalizeBackupToCurrentModel(envelope).settings).toMatchObject({ floorStrength: 2, floorLong: false, sleepProposals: false });
    expect(normalizeBackupToCurrentModel({ ...envelope, payload: { ...envelope.payload, settings: { ...envelope.payload.settings, floorStrength: 'plan' } } }).settings).toMatchObject({ floorStrength: 'plan' });
    envelope.payload.settings = { ...envelope.payload.settings, floorStrength: 4, floorLong: 'nee', sleepProposals: 1 };
    const back = normalizeBackupToCurrentModel(envelope).settings;
    expect([back?.floorStrength, back?.floorLong, back?.sleepProposals]).toEqual([undefined, undefined, undefined]);
  });
});
