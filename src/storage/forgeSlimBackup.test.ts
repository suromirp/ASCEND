import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { migrateForgeSlim } from './migrationsSettings';
import { normalizeStrengthSettings, resolveStrengthSettings, strengthModelKey, withBudgetChange, type StrengthSettings } from '../engine/strengthSettings';

// Forge slim (docs/beslissingen/2026-12-03-forge-slim-keuzes.md): slim of vast, het doel, het plan per
// strategie en de append-only budgethistorie. Alles optioneel; geen hogere schemaVersion. Nagemaakte data.

// Een strengthModel zoals een back-up van voor Forge slim hem had.
const OLD: StrengthSettings = { enabled: true, progression: 'weight_first', quickRirMode: 'twijfel', restAuto: true };

describe('migrateForgeSlim', () => {
  it('een oude back-up zonder de velden blijft zoals hij is: niets erbij, niets geteld', () => {
    expect(migrateForgeSlim(OLD)).toEqual({ value: {}, skipped: 0 });
    expect(normalizeStrengthSettings(OLD)).toEqual(OLD);
    const r = resolveStrengthSettings(OLD);
    expect(r.forgeMode).toBe('vast');
    expect(r.strengthAim).toBe('uiterlijk');
  });

  it('goede waarden blijven precies staan', () => {
    const raw = {
      forgeMode: 'slim',
      strengthAim: 'lopen_bergen',
      forgePlan: { 'strategie-1': { focus: { muscles: ['glutes', 'calves'], from: '2026-12-01' } }, 'strategie-0': {} },
      budgetChanges: [
        { date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'Bergdoel' },
        { date: '2026-11-10', muscle: 'glutes', from: 10, to: 8, reason: 'Minder tijd' },
      ],
    };
    const { value, skipped } = migrateForgeSlim(raw);
    expect(skipped).toBe(0);
    expect(value).toEqual(raw);
    // De volgorde van de historie blijft, ook als die niet op datum staat.
    expect(value.budgetChanges!.map((c) => c.date)).toEqual(['2026-11-20', '2026-11-10']);
  });

  it('leeg forgePlan is geldig en blijft leeg', () => {
    expect(migrateForgeSlim({ forgePlan: {} })).toEqual({ value: { forgePlan: {} }, skipped: 0 });
    expect(normalizeStrengthSettings({ forgePlan: {} })).toEqual({ forgePlan: {} });
  });

  it('rommel valt weg en telt', () => {
    const { value, skipped } = migrateForgeSlim({
      forgeMode: 'soms',
      strengthAim: 7,
      forgePlan: { a: { focus: { muscles: ['glutes', 'glutes', 'vleugels'], from: '2026-12-01' } }, b: { focus: { muscles: [], from: '2026-12-01' } }, c: { focus: { muscles: ['glutes'], from: '2026-02-31' } }, d: 'kapot' },
      budgetChanges: [{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }, { date: 'gisteren', muscle: 'calves', from: 4, to: 6, reason: 'x' }, { date: '2026-11-21', muscle: 'calves', from: -1, to: 6, reason: 'x' }, null],
    });
    expect(value.forgeMode).toBeUndefined();
    expect(value.strengthAim).toBeUndefined();
    // a: ontdubbeld en zonder onbekende spier; b en c: focus weg, strategie blijft; d: weg.
    expect(value.forgePlan).toEqual({ a: { focus: { muscles: ['glutes'], from: '2026-12-01' } }, b: {}, c: {} });
    expect(value.budgetChanges).toEqual([{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }]);
    expect(skipped).toBe(2 + 1 + 3);
  });
});

describe('budgetChanges is append-only', () => {
  it('withBudgetChange zet een rij achteraan en laat de rest staan', () => {
    const first = withBudgetChange(OLD, { date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'Bergdoel' });
    const second = withBudgetChange(first, { date: '2026-11-10', muscle: 'glutes', from: 10, to: 8, reason: 'Minder tijd' });
    expect(second.budgetChanges).toEqual([...first.budgetChanges!, { date: '2026-11-10', muscle: 'glutes', from: 10, to: 8, reason: 'Minder tijd' }]);
    expect(first.budgetChanges).toHaveLength(1);
    expect(OLD.budgetChanges).toBeUndefined();
  });

  it('een ongeldige rij verandert niets', () => {
    const next = withBudgetChange(OLD, { date: 'nooit', muscle: 'calves', from: 4, to: 6, reason: 'x' });
    expect(next).toEqual(OLD);
  });
});

describe('strengthModelKey', () => {
  it('slim, doel, plan en historie rekenen geen oefening opnieuw uit', () => {
    const slim: StrengthSettings = { ...OLD, forgeMode: 'slim', strengthAim: 'kracht', forgePlan: {}, budgetChanges: [] };
    expect(strengthModelKey(slim)).toBe(strengthModelKey(OLD));
  });
});

describe('export en import', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('de velden reizen mee; een oude back-up zonder velden leest als vast met het advies', async () => {
    await SettingsRepo.set({ strengthModel: { ...OLD, forgeMode: 'slim', strengthAim: 'kracht', forgePlan: { s1: { focus: { muscles: ['chest'], from: '2026-12-02' } } }, budgetChanges: [{ date: '2026-12-02', muscle: 'chest', from: 10, to: 12, reason: 'Focus' }] } });
    const good = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(good.settings?.strengthModel?.forgeMode).toBe('slim');
    expect(good.settings?.strengthModel?.strengthAim).toBe('kracht');
    expect(good.settings?.strengthModel?.forgePlan).toEqual({ s1: { focus: { muscles: ['chest'], from: '2026-12-02' } } });
    expect(good.settings?.strengthModel?.budgetChanges).toHaveLength(1);

    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    old.payload.settings.strengthModel = { ...OLD };
    const read = normalizeBackupToCurrentModel(old).settings?.strengthModel;
    expect(read).toEqual(OLD);
    expect(resolveStrengthSettings(read).forgeMode).toBe('vast');

    const bad = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    bad.payload.settings.strengthModel.forgeMode = 'turbo';
    bad.payload.settings.strengthModel.budgetChanges.push({ date: 'x' });
    const fixed = normalizeBackupToCurrentModel(bad).settings?.strengthModel;
    expect(fixed?.forgeMode).toBeUndefined();
    expect(fixed?.budgetChanges).toHaveLength(1);
  });
});
