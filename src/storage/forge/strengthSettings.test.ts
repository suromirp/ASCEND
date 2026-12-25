import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { DEFAULT_PROFILE } from '../../engine/forge/program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';

describe('Forge settings and the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travel along in the export, in the settings', async () => {
    const mine = { enabled: false, warmup: 'scheme' as const, workSets: 'equal' as const, profiles: [{ ...DEFAULT_PROFILE, barsKg: [20], stackStepKg: 2.5 }], activeProfileId: DEFAULT_PROFILE.id };
    await SettingsRepo.set({ strengthModel: mine });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.strengthModel).toEqual(mine);
    expect(resolveStrengthSettings(back.settings?.strengthModel).profile.stackStepKg).toBe(2.5);
  });

  it('an older back-up without Forge settings reads as the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.strengthModel;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.strengthModel).toBeUndefined();
    expect(resolveStrengthSettings(back.settings?.strengthModel).enabled).toBe(true);
  });

  it('rejects junk: no record drops, a record keeps only valid values', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, strengthModel: 'uit' };
    expect(normalizeBackupToCurrentModel(envelope).settings?.strengthModel).toBeUndefined();

    envelope.payload.settings = {
      ...envelope.payload.settings,
      strengthModel: { enabled: 'nee', warmup: 'off', profiles: [{ id: 'p', barsKg: [-1, 'x'], stackStepKg: 'groot' }], onzin: true },
    };
    const clean = normalizeBackupToCurrentModel(envelope).settings?.strengthModel;
    expect(clean?.enabled).toBeUndefined();
    expect(clean?.warmup).toBe('off');
    expect(clean?.profiles?.[0].barsKg).toEqual(DEFAULT_PROFILE.barsKg);
    expect(clean?.profiles?.[0].stackStepKg).toBe(5);
    expect(JSON.stringify(clean)).not.toContain('onzin');
  });

  it('an old back-up with an old rest sound imports and reads as the nearest new tone', async () => {
    for (const [old, now] of [['gong', 'templebell'], ['boxing', 'clearbell'], ['cowbell', 'clearbell'], ['chime', 'clearbell'], ['bell', 'clearbell'], ['whistle', 'clearbell'], ['beep', 'clearbell']] as const) {
      const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
      envelope.payload.settings = { ...envelope.payload.settings, strengthModel: { restAlert: 'sound', restSound: old } };
      const back = normalizeBackupToCurrentModel(envelope).settings?.strengthModel;
      expect(back?.restAlert).toBe('sound');
      expect(back?.restSound).toBe(now);
      const resolved = resolveStrengthSettings(back);
      expect([resolved.restVolume, resolved.restPreTick, resolved.restNextExercise]).toEqual(['normal', false, true]);
    }
  });

  it('IJkset: an old back-up with on reads as Vragen, with off as Uit, and the new state travels along', async () => {
    const read = async (strengthModel: Record<string, unknown>) => {
      const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
      envelope.payload.settings.strengthModel = strengthModel;
      return resolveStrengthSettings(normalizeBackupToCurrentModel(envelope).settings?.strengthModel);
    };
    expect(await read({ calibration: true })).toMatchObject({ calibration: true, calibrationMode: 'vragen' });
    expect(await read({ calibration: false })).toMatchObject({ calibration: false, calibrationMode: 'uit' });
    expect(await read({})).toMatchObject({ calibration: true, calibrationMode: 'vragen' });
    expect(await read({ calibration: true, calibrationMode: 'automatisch' })).toMatchObject({ calibration: true, calibrationMode: 'automatisch' });
    expect(await read({ calibrationMode: 'soms' })).toMatchObject({ calibrationMode: 'vragen' });
  });
});
