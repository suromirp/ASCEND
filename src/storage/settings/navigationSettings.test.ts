import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { cleanNavigationSettings } from '../core/migrations';

describe('the back button settings and the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travel along in the settings', async () => {
    await SettingsRepo.set({ tabBack: 'previous', resumeMinutes: 480 });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.tabBack).toBe('previous');
    expect(back.settings?.resumeMinutes).toBe(480);
  });

  it('an older backup without these fields imports as before', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.tabBack;
    delete envelope.payload.settings.resumeMinutes;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.tabBack).toBeUndefined();
    expect(back.settings?.resumeMinutes).toBeUndefined();
  });

  it('a damaged value is left out instead of kept', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, tabBack: 'zijwaarts', resumeMinutes: 90 };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.tabBack).toBeUndefined();
    expect(back.settings?.resumeMinutes).toBeUndefined();
  });
});

describe('cleanNavigationSettings', () => {
  it('keeps known values, also 0 (off)', () => {
    expect(cleanNavigationSettings({ tabBack: 'today', resumeMinutes: 0 })).toEqual({ value: { tabBack: 'today', resumeMinutes: 0 }, skipped: 0 });
  });

  it('leaves missing fields missing without counting', () => {
    expect(cleanNavigationSettings({})).toEqual({ value: {}, skipped: 0 });
  });

  it('drops unknown values and counts them', () => {
    expect(cleanNavigationSettings({ tabBack: 3, resumeMinutes: '120' })).toEqual({ value: {}, skipped: 2 });
    expect(cleanNavigationSettings({ tabBack: 'previous', resumeMinutes: 61 })).toEqual({ value: { tabBack: 'previous' }, skipped: 1 });
  });
});
