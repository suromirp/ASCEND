import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { cleanSettings } from './backupClean';
import { normalizeStrengthSettings, readStrengthAim, resolveStrengthSettings } from '../engine/strengthSettings';
import { parseConcept } from '../engine/krachtblokWizard';

// I-386: het krachtdoel `uiterlijk` heet `hypertrofie`. Lees beide, schrijf alleen de nieuwe. Nagemaakte data.

const MODEL = { enabled: true, progression: 'weight_first' as const, quickRirMode: 'twijfel' as const, restAuto: true };

describe('I-386: uiterlijk wordt hypertrofie', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('readStrengthAim leest beide namen en laat de andere doelen ongemoeid', () => {
    expect(readStrengthAim('uiterlijk')).toBe('hypertrofie');
    expect(readStrengthAim('hypertrofie')).toBe('hypertrofie');
    expect(['kracht', 'lopen_bergen', 'fitheid'].map(readStrengthAim)).toEqual(['kracht', 'lopen_bergen', 'fitheid']);
    expect(readStrengthAim('zwemmen')).toBeUndefined();
    expect(readStrengthAim(undefined)).toBeUndefined();
  });

  it('normalizeStrengthSettings: een oude opslag met uiterlijk geeft hypertrofie', () => {
    expect(normalizeStrengthSettings({ ...MODEL, strengthAim: 'uiterlijk' })?.strengthAim).toBe('hypertrofie');
    expect(resolveStrengthSettings({ ...MODEL, strengthAim: 'uiterlijk' } as never).strengthAim).toBe('hypertrofie');
  });

  it('een oude back-up met uiterlijk importeert als hypertrofie en telt niet als kapot', async () => {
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

  it('back-up heen en terug: de export schrijft alleen hypertrofie en leest dezelfde waarde terug', async () => {
    await SettingsRepo.set({ strengthModel: { ...MODEL, strengthAim: 'hypertrofie' } });
    const text = JSON.stringify(await buildBackupEnvelope());
    expect(text).toContain('"strengthAim":"hypertrofie"');
    expect(text).not.toContain('uiterlijk');
    const back = normalizeBackupToCurrentModel(JSON.parse(text));
    expect(back.settings?.strengthModel?.strengthAim).toBe('hypertrofie');
  });

  it('een oudere app-versie valt bij hypertrofie terug op het advies, dat daar uiterlijk was: hetzelfde doel', () => {
    // Zo leest de oude code: een onbekende waarde valt weg en het advies geldt (STRENGTH_AIMS zonder hypertrofie).
    const oldAims = ['uiterlijk', 'kracht', 'lopen_bergen', 'fitheid'];
    expect(oldAims.includes('hypertrofie')).toBe(false);
    expect(resolveStrengthSettings(undefined).strengthAim).toBe('hypertrofie');
  });

  it('het concept van de wizard in sessionStorage: een oud concept met uiterlijk leest als hypertrofie', () => {
    const draft = { aim: 'uiterlijk', days: 3, layout: 'keep', minutes: 60, weeks: 8, levels: {} };
    const read = parseConcept(JSON.stringify({ draft, notes: [] }));
    expect(read?.draft.aim).toBe('hypertrofie');
    expect(parseConcept(JSON.stringify({ draft: { ...draft, aim: 'hypertrofie' }, notes: [] }))?.draft.aim).toBe('hypertrofie');
    expect(parseConcept(JSON.stringify({ draft: { ...draft, aim: 'zwemmen' }, notes: [] }))).toBeUndefined();
  });
});
