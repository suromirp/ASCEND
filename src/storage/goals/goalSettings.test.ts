import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';

describe('the choices for "Klaar voor je doel" and the target time in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travel along in the settings', async () => {
    await SettingsRepo.set({ readinessWeighting: 'equal', proposeTargetTime: false, goalGrowth: 'careful', limitMargin: 'five' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.readinessWeighting).toBe('equal');
    expect(back.settings?.proposeTargetTime).toBe(false);
    expect(back.settings?.goalGrowth).toBe('careful');
    expect(back.settings?.limitMargin).toBe('five');
  });

  it('an older back-up without these fields imports as before', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.readinessWeighting;
    delete envelope.payload.settings.proposeTargetTime;
    delete envelope.payload.settings.goalGrowth;
    delete envelope.payload.settings.limitMargin;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.readinessWeighting).toBeUndefined();
    expect(back.settings?.proposeTargetTime).toBeUndefined();
    expect(back.settings?.goalGrowth).toBeUndefined();
    expect(back.settings?.limitMargin).toBeUndefined();
  });

  it('a damaged value is left out instead of saved', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, readinessWeighting: 'zwaar', proposeTargetTime: 'nee', goalGrowth: 'wild', limitMargin: 7 };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.readinessWeighting).toBeUndefined();
    expect(back.settings?.proposeTargetTime).toBeUndefined();
    expect(back.settings?.goalGrowth).toBeUndefined();
    expect(back.settings?.limitMargin).toBeUndefined();
  });
});
