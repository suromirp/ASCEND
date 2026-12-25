import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { resolveTestRest } from '../../engine/running/testRest';

// "Rust voor een test" (AppSettings.testRest) and the backup: the field is optional, so no migration and an old
// backup reads as 72 hours.
describe('rest before a test and the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels along in the settings', async () => {
    await SettingsRepo.set({ testRest: 48 });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.testRest).toBe(48);
  });

  it('an older backup without this field imports as before, with the advice', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.testRest;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.testRest).toBeUndefined();
    expect(resolveTestRest(back.settings?.testRest)).toBe(72);
  });

  it('a damaged value is left out instead of kept', async () => {
    for (const bad of [24, '48', 'altijd', null]) {
      const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
      envelope.payload.settings = { ...envelope.payload.settings, testRest: bad };
      const back = normalizeBackupToCurrentModel(envelope);
      expect(back.settings?.testRest).toBeUndefined();
    }
  });
});
