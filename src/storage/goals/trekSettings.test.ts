import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { resolveDescentClock } from '../../engine/route/descentClock';
import { resolveCalibrationHike } from '../../engine/route/calibrationTrek';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';

describe('the switches for treks and the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travel along in the settings', async () => {
    await SettingsRepo.set({ showNextTrek: false, trekLegRest: 'strict' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.showNextTrek).toBe(false);
    expect(back.settings?.trekLegRest).toBe('strict');
  });

  it('an older back-up without these fields imports as before', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.showNextTrek;
    delete envelope.payload.settings.trekLegRest;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.showNextTrek).toBeUndefined();
    expect(back.settings?.trekLegRest).toBeUndefined();
  });

  it('a damaged value is left out instead of saved', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, showNextTrek: 'nee', trekLegRest: 'zacht' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.showNextTrek).toBeUndefined();
    expect(back.settings?.trekLegRest).toBeUndefined();
  });
});

describe('the descent clock and the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('the choice travels along', async () => {
    await SettingsRepo.set({ descentClock: 'altijd' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.descentClock).toBe('altijd');
  });

  it('an old back-up without the field imports as before and reads as the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.descentClock;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.descentClock).toBeUndefined();
    expect(resolveDescentClock(back.settings?.descentClock)).toBe('advies');
  });

  it('a damaged value is left out', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, descentClock: 'soms' };
    expect(normalizeBackupToCurrentModel(envelope).settings?.descentClock).toBeUndefined();
  });
});

describe('a damaged descent clock counts as skipped', () => {
  it('cleanSettings removes the value and counts it', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ descentClock: 'soms' }, skipped)?.descentClock).toBeUndefined();
    expect(skipped.n).toBe(1);
    const fine = { n: 0 };
    expect(cleanSettings({ descentClock: 'uit' }, fine)?.descentClock).toBe('uit');
    expect(fine.n).toBe(0);
  });
});

describe('the calibration trek and the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('the choice travels along', async () => {
    await SettingsRepo.set({ calibrationHike: 'acht' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.calibrationHike).toBe('acht');
  });

  it('an old back-up without the field imports as before and reads as the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.calibrationHike;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.calibrationHike).toBeUndefined();
    expect(resolveCalibrationHike(back.settings?.calibrationHike)).toBe('zes');
  });

  it('a damaged value is left out and counted', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ calibrationHike: 'soms' }, skipped)?.calibrationHike).toBeUndefined();
    expect(skipped.n).toBe(1);
    const fine = { n: 0 };
    expect(cleanSettings({ calibrationHike: 'uit' }, fine)?.calibrationHike).toBe('uit');
    expect(fine.n).toBe(0);
  });
});
