import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';

// The setting `dropOnTraining` and the backup.
describe('dropping onto a training and the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a valid value travels along in the settings', async () => {
    await SettingsRepo.set({ dropOnTraining: 'together' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.dropOnTraining).toBe('together');
  });

  it('an older backup without this field imports as before, with the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.dropOnTraining;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.dropOnTraining).toBeUndefined();
  });

  it('a broken value drops out instead of being kept', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, dropOnTraining: 'wisselen' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.dropOnTraining).toBeUndefined();
  });
});
