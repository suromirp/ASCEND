import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { migrateForgeSlim } from './migrationsSettings';
import { cleanSettings } from './backupClean';
import { BUDGET_CHANGE_LIMITS, normalizeStrengthSettings, resolveStrengthSettings, strengthModelKey, withBudgetChange, type StrengthSettings } from '../engine/strengthSettings';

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
    expect(r.strengthAim).toBe('hypertrofie');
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

  it('Als het niet past: een oude back-up krijgt het advies, een goede waarde blijft, rommel valt weg en telt', () => {
    expect(resolveStrengthSettings(OLD).forgeWhenStuck).toBe('tijd');
    expect(migrateForgeSlim({ forgeWhenStuck: 'minimum' })).toEqual({ value: { forgeWhenStuck: 'minimum' }, skipped: 0 });
    expect(migrateForgeSlim({ forgeWhenStuck: 'altijd' })).toEqual({ value: {}, skipped: 1 });
    // Raakt geen schatting: niet in de sleutel van het krachtmodel.
    expect(strengthModelKey({ ...OLD, forgeWhenStuck: 'minimum' })).toBe(strengthModelKey(OLD));
    const skippedN = { n: 0 };
    const cleaned = cleanSettings({ strengthModel: { ...OLD, forgeWhenStuck: 'nooit' } }, skippedN);
    expect(skippedN.n).toBe(1);
    expect(cleaned?.strengthModel?.forgeWhenStuck).toBeUndefined();
    expect(cleanSettings({ strengthModel: { ...OLD, forgeWhenStuck: 'minimum' } }, { n: 0 })?.strengthModel?.forgeWhenStuck).toBe('minimum');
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

describe('Krachtblok-wizard fase 1: niveaus en voorkeuren in de back-up', () => {
  const LEVELS_MODEL = {
    ...OLD,
    forgeMode: 'slim',
    strengthAim: 'fitheid',
    focusPlaces: 2,
    setsPerSession: 14,
    spareLegs: false,
    fewerPlacesWhenRunning: true,
    repsFollowAim: false,
    forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts', 'calves'], from: '2026-12-07', levels: { rug: 'meer', kuit: 'meer', borst: 'onderhouden' } } } },
    budgetChanges: [
      { date: '2026-12-08', muscle: 'calves', from: 8, to: 6, reason: 'Loopweek' },
      { date: '2026-12-07', muscle: 'lats', from: 10, to: 12, reason: 'Eigen doel' },
    ],
  };

  it('R8: een back-up met niveaus, gelezen en weer geschreven, is gelijk en telt niets', () => {
    const { value, skipped } = migrateForgeSlim(LEVELS_MODEL);
    expect(skipped).toBe(0);
    const { enabled: _e, progression: _p, quickRirMode: _q, restAuto: _r, ...slim } = LEVELS_MODEL;
    expect(value).toEqual(slim);
    const counted = { n: 0 };
    expect(cleanSettings({ strengthModel: LEVELS_MODEL }, counted)?.strengthModel).toEqual(LEVELS_MODEL);
    expect(counted.n).toBe(0);
  });

  it('R8: een kapot niveau, een vierde Meer en een kapotte voorkeur vallen weg en tellen', () => {
    const raw = {
      ...LEVELS_MODEL,
      setsPerSession: 15,
      spareLegs: 'ja',
      forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-12-07', levels: { rug: 'meer', armen: 'meer', kuit: 'meer', borst: 'meer', bil: 'heel veel', nek: 'meer' } } } },
    };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    // Twee kapotte voorkeuren en een verbeterd plan.
    expect(counted.n).toBe(3);
    expect(out?.setsPerSession).toBeUndefined();
    expect(out?.spareLegs).toBeUndefined();
    expect(out?.focusPlaces).toBe(2);
    // Van de vier keer Meer blijven de eerste drie in FOCUS_ORDER (rug, borst, armen), met de sleutelvolgorde van de
    // back-up; kuit valt weg. Een onbekend niveau en een onbekende groep vallen ook weg.
    const levels = out?.forgePlan?.s1?.focus?.levels;
    expect(levels).toEqual({ rug: 'meer', armen: 'meer', borst: 'meer' });
    expect(Object.keys(levels ?? {})).toEqual(['rug', 'armen', 'borst']);
  });

  it('R7: een oude focus van precies één groep blijft zoals hij was, zonder niveaus', () => {
    const raw = { ...OLD, forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-11-09' } } } };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    expect(counted.n).toBe(0);
    expect(out).toEqual(raw);
    expect(out?.forgePlan?.s1?.focus?.levels).toBeUndefined();
  });

  it('R9: budgetChanges blijft in volgorde en ongewijzigd naast niveaus', () => {
    const out = cleanSettings({ strengthModel: LEVELS_MODEL }, { n: 0 })?.strengthModel;
    expect(out?.budgetChanges).toEqual(LEVELS_MODEL.budgetChanges);
    expect(out?.budgetChanges?.map((c) => c.date)).toEqual(['2026-12-08', '2026-12-07']);
  });

  it('volledig herstellen van een back-up zonder strengthModel zet ook de voorkeuren terug op het advies', async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: { ...OLD } });
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete old.payload.settings.strengthModel;
    await SettingsRepo.set({ strengthModel: { ...OLD, focusPlaces: 3, setsPerSession: 20, spareLegs: false, fewerPlacesWhenRunning: true, repsFollowAim: false } });
    const backup = normalizeBackupToCurrentModel(old);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    const r = resolveStrengthSettings((await SettingsRepo.get()).strengthModel);
    expect([r.focusPlaces, r.setsPerSession, r.spareLegs, r.fewerPlacesWhenRunning, r.repsFollowAim]).toEqual(['auto', 16, true, false, true]);
  });
});

describe('back-up-import (backupClean) telt Forge slim per veld', () => {
  it('twee kapotte budgetrijen en een onbekend doel tellen als drie; de goede rij en de rest blijven', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: { ...OLD, forgeMode: 'slim', strengthAim: 'zwemmen', budgetChanges: [{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }, { date: 'x' }, 7] } }, skipped);
    expect(skipped.n).toBe(3);
    expect(out?.strengthModel?.forgeMode).toBe('slim');
    expect(out?.strengthModel?.strengthAim).toBeUndefined();
    expect(out?.strengthModel?.budgetChanges).toEqual([{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }]);
  });

  it('een schone back-up telt niets', () => {
    const skipped = { n: 0 };
    cleanSettings({ strengthModel: { ...OLD, forgeMode: 'vast', strengthAim: 'kracht', forgePlan: {}, budgetChanges: [] } }, skipped);
    expect(skipped.n).toBe(0);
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

  it('normalize kapt niet af en herschrijft geen reden; alleen kapotte rijen vallen weg (Warden ronde 8)', () => {
    const long = ` ${'x'.repeat(BUDGET_CHANGE_LIMITS.maxReason + 50)} `;
    const rows = Array.from({ length: BUDGET_CHANGE_LIMITS.maxRows + 5 }, (_, i) => ({ date: '2026-11-20', muscle: 'calves', from: i % 50, to: 4, reason: i === 0 ? long : 'ok' }));
    const out = normalizeStrengthSettings({ budgetChanges: [...rows, { date: '2026-11-20', muscle: 'calves', from: -1, to: 4, reason: 'kapot' }] });
    expect(out?.budgetChanges).toEqual(rows);
  });

  it('de grenzen gelden alleen voor de nieuwe rij in withBudgetChange', () => {
    const full: StrengthSettings = { budgetChanges: Array.from({ length: BUDGET_CHANGE_LIMITS.maxRows }, (_, i) => ({ date: '2026-11-20', muscle: 'calves', from: i, to: 4, reason: ' oud ' })) };
    const next = withBudgetChange(full, { date: '2026-11-21', muscle: 'glutes', from: 8, to: 6, reason: ` ${'y'.repeat(BUDGET_CHANGE_LIMITS.maxReason + 10)} ` });
    expect(next.budgetChanges).toHaveLength(BUDGET_CHANGE_LIMITS.maxRows);
    expect(next.budgetChanges![0]).toEqual(full.budgetChanges![1]);
    expect(next.budgetChanges!.at(-1)!.reason).toBe('y'.repeat(BUDGET_CHANGE_LIMITS.maxReason));
    expect(withBudgetChange(undefined, { date: '2026-11-21', muscle: 'glutes', from: 8, to: BUDGET_CHANGE_LIMITS.maxSets + 1, reason: 'x' })).toEqual({});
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

  // Lookout r9: een oude back-up zonder strengthModel. Volledig herstellen is de stand van de back-up, dus Vast en
  // Hypertrofie; samenvoegen laat de huidige Slim staan.
  const restore = async (mode: 'full_restore' | 'merge') => {
    await SettingsRepo.set({ strengthModel: { ...OLD } });
    const old = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete old.payload.settings.strengthModel;
    await SettingsRepo.set({ strengthModel: { ...OLD, forgeMode: 'slim', strengthAim: 'lopen_bergen', budgetChanges: [{ date: '2026-12-02', muscle: 'calves', from: 8, to: 6, reason: 'Loopweek' }] } });
    const backup = normalizeBackupToCurrentModel(old);
    const selections = defaultActionsForMode(mode);
    const policy = defaultPlanPolicyForMode(mode);
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, mode, selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return { model: (await SettingsRepo.get()).strengthModel, preview };
  };

  it('volledig herstellen van een back-up zonder Forge slim zet Vast en Hypertrofie terug', async () => {
    const { model, preview } = await restore('full_restore');
    expect(model?.forgeMode).toBeUndefined();
    expect(model?.strengthAim).toBeUndefined();
    expect(resolveStrengthSettings(model).forgeMode).toBe('vast');
    expect(resolveStrengthSettings(model).strengthAim).toBe('hypertrofie');
    // De rest van het huidige model (de historie) blijft, en de preview laat de wijziging zien.
    expect(model?.budgetChanges).toHaveLength(1);
    expect(JSON.stringify(preview)).toContain('strengthModel');
  });

  it('samenvoegen laat de huidige Slim en het doel staan', async () => {
    const { model } = await restore('merge');
    expect(model?.forgeMode).toBe('slim');
    expect(model?.strengthAim).toBe('lopen_bergen');
  });
});
