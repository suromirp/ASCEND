import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';

// The setting `leaveCrowding` and the backup.
describe('moving aside for a vacation and the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels along in the settings', async () => {
    await SettingsRepo.set({ leaveCrowding: 'shift' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.leaveCrowding).toBe('shift');
  });

  it('an older backup without this field imports as before, with the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.leaveCrowding;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.leaveCrowding).toBeUndefined();
  });

  it('a damaged value is left out instead of kept', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, leaveCrowding: 'altijd' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.leaveCrowding).toBeUndefined();
  });
});
