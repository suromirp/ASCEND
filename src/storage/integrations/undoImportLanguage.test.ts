import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_KEY } from '../../text/language';
import { SettingsRepo, wipeAllData } from '../core/database';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { buildBackupEnvelope } from './backupExport';
import { defaultActionsForMode } from './backupMerge';
import { normalizeBackupToCurrentModel } from './backupNormalize';

const held = new Map<string, string>();

async function importWith(language: unknown): Promise<string> {
  const file = await buildBackupEnvelope();
  file.payload.settings = { ...file.payload.settings, language } as typeof file.payload.settings;
  const backup = normalizeBackupToCurrentModel(file);
  const before = await createPreImportSnapshot(backup.settings);
  const plan = createImportPlan(backup, 'full_restore', defaultActionsForMode('full_restore'), 'restore_backup_plan', [], before.id);
  await applyImportPlan(backup, plan);
  return before.id;
}
const chosen = async () => (await SettingsRepo.get()).language;

beforeEach(async () => {
  held.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) });
  await wipeAllData();
});
afterEach(() => vi.unstubAllGlobals());

describe('the language of an imported file', () => {
  it('goes away with the import, also after the app opened again in that language', async () => {
    const copy = await importWith('en');
    expect(await chosen()).toBe('en');
    held.set(LANGUAGE_KEY, 'en');
    await restoreSnapshot(copy);
    expect(await chosen()).toBeUndefined();
    expect(held.get(LANGUAGE_KEY)).toBe('nl');
  });

  it('gives back the language that was chosen before the import', async () => {
    await SettingsRepo.set({ language: 'en' });
    const copy = await importWith('nl');
    await restoreSnapshot(copy);
    expect(await chosen()).toBe('en');
  });

  it.each([
    { before: undefined, files: ['nl', 'en'], back: 'nl' },
    { before: 'en', files: ['en', 'nl'], back: 'nl' },
  ] as const)('goes back past two imports to the oldest copy, with $before chosen before', async ({ before, files, back }) => {
    if (before) await SettingsRepo.set({ language: before });
    const oldest = await importWith(files[0]);
    // The copies are ordered by their moment.
    await new Promise((done) => setTimeout(done, 5));
    await importWith(files[1]);
    held.set(LANGUAGE_KEY, files[1]);
    expect(await chosen()).toBe(files[1]);
    await restoreSnapshot(oldest);
    expect(await chosen()).toBe(before);
    // With a choice the page writes the copy itself, right before it loads again.
    expect(held.get(LANGUAGE_KEY)).toBe(back);
  });

  it('is left out when the app does not know it', async () => {
    await importWith('fr');
    expect(await chosen()).toBeUndefined();
  });
});
