// The two settings go along in the backup, and an old backup without them imports with the advice: on, the Netherlands.
// A broken value is dropped and counted, and the fetched holidays are never in the file.
import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { HOLIDAYS_KEY } from './publicHolidays';
import { resolveHolidayCountry, resolveHolidayOffers } from '../../engine/week/publicHolidays';

interface BackupFile { createdAt?: unknown; schemaVersion?: number; payload: { settings: Record<string, unknown> } }

async function restore(file: unknown) {
  const backup = normalizeBackupToCurrentModel(structuredClone(file));
  const actions = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, actions, policy);
  const snapshot = await createPreImportSnapshot();
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', actions, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
}

async function envelope(): Promise<BackupFile> {
  const e = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as BackupFile;
  e.createdAt = new Date(Date.now() + 60_000).toISOString();
  return e;
}

beforeEach(async () => {
  await wipeAllData();
});

describe('public holidays in the backup', () => {
  it('an old backup without the settings imports: the advice, and a missing preference goes back to the advice on a full restore', async () => {
    const old = await envelope();
    delete old.payload.settings.publicHolidayOffers;
    delete old.payload.settings.publicHolidayCountry;
    await restore(old);
    const s = await SettingsRepo.get();
    expect(resolveHolidayOffers(s.publicHolidayOffers)).toBe(true);
    expect(resolveHolidayCountry(s.publicHolidayCountry)).toBe('NL');
    // A full restore is the state of the backup, so a missing preference becomes the advice.
    await SettingsRepo.set({ publicHolidayOffers: false, publicHolidayCountry: 'BE' });
    await restore({ ...old, createdAt: new Date(Date.now() + 120_000).toISOString() });
    const after = await SettingsRepo.get();
    expect(after.publicHolidayOffers).toBeUndefined();
    expect(after.publicHolidayCountry).toBeUndefined();
  });

  it('the choices go along and come back', async () => {
    await SettingsRepo.set({ publicHolidayOffers: false, publicHolidayCountry: 'BE' });
    const file = await envelope();
    expect(file.payload.settings).toMatchObject({ publicHolidayOffers: false, publicHolidayCountry: 'BE' });
    await wipeAllData();
    await restore(file);
    expect(await SettingsRepo.get()).toMatchObject({ publicHolidayOffers: false, publicHolidayCountry: 'BE' });
  });

  it('a broken value drops out and is counted', () => {
    const skipped = { n: 0 };
    const s = cleanSettings({ publicHolidayOffers: 'ja', publicHolidayCountry: 'XX' }, skipped);
    expect(s).not.toHaveProperty('publicHolidayOffers');
    expect(s).not.toHaveProperty('publicHolidayCountry');
    expect(skipped.n).toBe(2);
    const fine = cleanSettings({ publicHolidayOffers: true, publicHolidayCountry: 'DE' }, { n: 0 });
    expect(fine).toMatchObject({ publicHolidayOffers: true, publicHolidayCountry: 'DE' });
  });

  it('the fetched holidays are not in the file', async () => {
    await MetaRepo.set(HOLIDAYS_KEY, { years: [{ country: 'NL', year: 2027, fetchedAt: '2027-01-02T08:00:00.000Z', holidays: [{ date: '2027-04-27', name: 'Koningsdag', country: 'NL', source: 'nager-date' }] }] });
    expect(JSON.stringify(await buildBackupEnvelope())).not.toContain('Koningsdag');
  });
});
