import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { migrateCardsAboveMission } from '../core/migrations';

describe('Kaarten boven de missie and the backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels along in the settings', async () => {
    await SettingsRepo.set({ cardsAboveMission: 'all' });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.cardsAboveMission).toBe('all');
  });

  it('an older backup without this field imports as before: the advice applies', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.cardsAboveMission;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.cardsAboveMission).toBeUndefined();
  });

  it('a damaged value is left out instead of kept', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, cardsAboveMission: 'veel' };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.cardsAboveMission).toBeUndefined();
  });
});

describe('migrateCardsAboveMission', () => {
  it('keeps 1, 2 and all, and drops the rest', () => {
    expect(migrateCardsAboveMission(1)).toBe(1);
    expect(migrateCardsAboveMission(2)).toBe(2);
    expect(migrateCardsAboveMission('all')).toBe('all');
    expect(migrateCardsAboveMission(3)).toBeUndefined();
    expect(migrateCardsAboveMission('1')).toBeUndefined();
    expect(migrateCardsAboveMission(undefined)).toBeUndefined();
  });
});
