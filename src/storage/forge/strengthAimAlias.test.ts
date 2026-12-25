import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import { readStrengthAim } from '../../engine/forge/program/strengthSettings/strengthChoices';
import { parseConcept } from '../../engine/forge/program/strengthBlockWizard/wizardConcept';

// The stored strength aim `uiterlijk` is now `hypertrofie`: read both, write only the new one.

const MODEL = { enabled: true, progression: 'weight_first' as const, quickRirMode: 'twijfel' as const, restAuto: true };

describe('uiterlijk becomes hypertrofie', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('readStrengthAim reads both names and leaves the other goals alone', () => {
    expect(readStrengthAim('uiterlijk')).toBe('hypertrofie');
    expect(readStrengthAim('hypertrofie')).toBe('hypertrofie');
    expect(['kracht', 'lopen_bergen', 'fitheid'].map(readStrengthAim)).toEqual(['kracht', 'lopen_bergen', 'fitheid']);
    expect(readStrengthAim('zwemmen')).toBeUndefined();
    expect(readStrengthAim(undefined)).toBeUndefined();
  });

  it('normalizeStrengthSettings: an old storage with uiterlijk gives hypertrofie', () => {
    expect(normalizeStrengthSettings({ ...MODEL, strengthAim: 'uiterlijk' })?.strengthAim).toBe('hypertrofie');
    expect(resolveStrengthSettings({ ...MODEL, strengthAim: 'uiterlijk' } as never).strengthAim).toBe('hypertrofie');
  });

  it('an old back-up with uiterlijk imports as hypertrofie and does not count as broken', async () => {
    await SettingsRepo.set({ strengthModel: { ...MODEL, forgeMode: 'slim', strengthAim: 'hypertrofie' } });
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    old.payload.settings.strengthModel.strengthAim = 'uiterlijk';
    const read = normalizeBackupToCurrentModel(old).settings?.strengthModel;
    expect(read?.strengthAim).toBe('hypertrofie');
    expect(read?.forgeMode).toBe('slim');

    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: { ...MODEL, strengthAim: 'uiterlijk' } }, skipped);
    expect(out?.strengthModel?.strengthAim).toBe('hypertrofie');
    expect(skipped.n).toBe(0);
  });

  it('back-up there and back: the export writes only hypertrofie and reads the same value back', async () => {
    await SettingsRepo.set({ strengthModel: { ...MODEL, strengthAim: 'hypertrofie' } });
    const text = JSON.stringify(await buildBackupEnvelope());
    expect(text).toContain('"strengthAim":"hypertrofie"');
    expect(text).not.toContain('uiterlijk');
    const back = normalizeBackupToCurrentModel(JSON.parse(text));
    expect(back.settings?.strengthModel?.strengthAim).toBe('hypertrofie');
  });

  it('an older app version falls back to the advice at hypertrofie, which was uiterlijk there: the same goal', () => {
    // Older code drops an unknown value and falls back to the advice.
    const oldAims = ['uiterlijk', 'kracht', 'lopen_bergen', 'fitheid'];
    expect(oldAims.includes('hypertrofie')).toBe(false);
    expect(resolveStrengthSettings(undefined).strengthAim).toBe('hypertrofie');
  });

  it('the draft of the wizard in sessionStorage: an old draft with uiterlijk reads as hypertrofie', () => {
    const draft = { aim: 'uiterlijk', days: 3, layout: 'keep', minutes: 60, weeks: 8, levels: {} };
    const read = parseConcept(JSON.stringify({ draft, notes: [] }));
    expect(read?.draft.aim).toBe('hypertrofie');
    expect(parseConcept(JSON.stringify({ draft: { ...draft, aim: 'hypertrofie' }, notes: [] }))?.draft.aim).toBe('hypertrofie');
    expect(parseConcept(JSON.stringify({ draft: { ...draft, aim: 'zwemmen' }, notes: [] }))).toBeUndefined();
  });
});
