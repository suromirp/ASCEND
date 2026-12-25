import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateForgeSlim } from '../core/migrationsSettings';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { BUDGET_CHANGE_LIMITS } from '../../engine/forge/program/strengthSettings/budgetChange';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import { strengthModelKey } from '../../engine/forge/program/strengthSettings/strengthModelKey';
import { withBudgetChange } from '../../engine/forge/program/strengthSettings/strengthSettingsChange';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';

// Every field of Forge slim is optional, so the schemaVersion does not go up.

// A strengthModel from a backup without Forge slim.
const OLD: StrengthSettings = { enabled: true, progression: 'weight_first', quickRirMode: 'twijfel', restAuto: true };

describe('migrateForgeSlim', () => {
  it('an old back-up without the fields stays as it is: nothing added, nothing counted', () => {
    expect(migrateForgeSlim(OLD)).toEqual({ value: {}, skipped: 0 });
    expect(normalizeStrengthSettings(OLD)).toEqual(OLD);
    const r = resolveStrengthSettings(OLD);
    expect(r.forgeMode).toBe('vast');
    expect(r.strengthAim).toBe('hypertrofie');
  });

  it('good values stay exactly', () => {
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
    expect(value.budgetChanges!.map((c) => c.date)).toEqual(['2026-11-20', '2026-11-10']);
  });

  it('Als het niet past: an old back-up gets the advice, a good value stays, junk drops and is counted', () => {
    expect(resolveStrengthSettings(OLD).forgeWhenStuck).toBe('tijd');
    expect(migrateForgeSlim({ forgeWhenStuck: 'minimum' })).toEqual({ value: { forgeWhenStuck: 'minimum' }, skipped: 0 });
    expect(migrateForgeSlim({ forgeWhenStuck: 'altijd' })).toEqual({ value: {}, skipped: 1 });
    // It touches no estimate, so it is not in the key of the strength model.
    expect(strengthModelKey({ ...OLD, forgeWhenStuck: 'minimum' })).toBe(strengthModelKey(OLD));
    const skippedN = { n: 0 };
    const cleaned = cleanSettings({ strengthModel: { ...OLD, forgeWhenStuck: 'nooit' } }, skippedN);
    expect(skippedN.n).toBe(1);
    expect(cleaned?.strengthModel?.forgeWhenStuck).toBeUndefined();
    expect(cleanSettings({ strengthModel: { ...OLD, forgeWhenStuck: 'minimum' } }, { n: 0 })?.strengthModel?.forgeWhenStuck).toBe('minimum');
  });

  it('empty forgePlan is valid and stays empty', () => {
    expect(migrateForgeSlim({ forgePlan: {} })).toEqual({ value: { forgePlan: {} }, skipped: 0 });
    expect(normalizeStrengthSettings({ forgePlan: {} })).toEqual({ forgePlan: {} });
  });

  it('junk drops and is counted', () => {
    const { value, skipped } = migrateForgeSlim({
      forgeMode: 'soms',
      strengthAim: 7,
      forgePlan: { a: { focus: { muscles: ['glutes', 'glutes', 'vleugels'], from: '2026-12-01' } }, b: { focus: { muscles: [], from: '2026-12-01' } }, c: { focus: { muscles: ['glutes'], from: '2026-02-31' } }, d: 'kapot' },
      budgetChanges: [{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }, { date: 'gisteren', muscle: 'calves', from: 4, to: 6, reason: 'x' }, { date: '2026-11-21', muscle: 'calves', from: -1, to: 6, reason: 'x' }, null],
    });
    expect(value.forgeMode).toBeUndefined();
    expect(value.strengthAim).toBeUndefined();
    // a: without the double and the unknown muscle. b and c: the focus goes, the strategy stays. d: gone.
    expect(value.forgePlan).toEqual({ a: { focus: { muscles: ['glutes'], from: '2026-12-01' } }, b: {}, c: {} });
    expect(value.budgetChanges).toEqual([{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }]);
    expect(skipped).toBe(2 + 1 + 3);
  });
});

describe('Krachtblok wizard phase 1: levels and preferences in the back-up', () => {
  const LEVELS_MODEL = {
    ...OLD,
    forgeMode: 'slim',
    strengthAim: 'fitheid',
    focusPlaces: 2,
    setsPerSession: 14,
    spareLegs: false,
    fewerPlacesWhenRunning: true,
    repsFollowAim: false,
    forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts', 'calves'], from: '2026-12-07', levels: { rug: 'meer', kuit: 'meer', borst: 'onderhouden' }, aim: 'lopen_bergen', heavyRunDays: 2 } } },
    budgetChanges: [
      { date: '2026-12-08', muscle: 'calves', from: 8, to: 6, reason: 'Loopweek' },
      { date: '2026-12-07', muscle: 'lats', from: 10, to: 12, reason: 'Eigen doel' },
    ],
  };

  it('a back-up with levels, read and written again, is equal and counts nothing', () => {
    const { value, skipped } = migrateForgeSlim(LEVELS_MODEL);
    expect(skipped).toBe(0);
    const { enabled: _e, progression: _p, quickRirMode: _q, restAuto: _r, ...slim } = LEVELS_MODEL;
    expect(value).toEqual(slim);
    const counted = { n: 0 };
    expect(cleanSettings({ strengthModel: LEVELS_MODEL }, counted)?.strengthModel).toEqual(LEVELS_MODEL);
    expect(counted.n).toBe(0);
  });

  it('a broken number of heavy running days drops, the emphasis stays', () => {
    for (const heavyRunDays of [-1, 1.5, 8, '2', null]) {
      const focus = { ...LEVELS_MODEL.forgePlan.s1.focus, heavyRunDays };
      const kept = migrateForgeSlim({ ...LEVELS_MODEL, forgePlan: { s1: { focus } } }).value?.forgePlan?.s1.focus;
      expect(kept).toMatchObject({ aim: 'lopen_bergen' });
      expect(kept).not.toHaveProperty('heavyRunDays');
    }
  });

  it('a broken level, a fourth Meer and a broken preference drop and are counted', () => {
    const raw = {
      ...LEVELS_MODEL,
      setsPerSession: 15,
      spareLegs: 'ja',
      forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-12-07', levels: { rug: 'meer', armen: 'meer', kuit: 'meer', borst: 'meer', bil: 'heel veel', nek: 'meer' } } } },
    };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    // Two broken preferences and one repaired plan.
    expect(counted.n).toBe(3);
    expect(out?.setsPerSession).toBeUndefined();
    expect(out?.spareLegs).toBeUndefined();
    expect(out?.focusPlaces).toBe(2);
    // Of four times Meer the first three in FOCUS_ORDER stay, in the key order of the backup; the calves go. An
    // unknown level and an unknown group go too.
    const levels = out?.forgePlan?.s1?.focus?.levels;
    expect(levels).toEqual({ rug: 'meer', armen: 'meer', borst: 'meer' });
    expect(Object.keys(levels ?? {})).toEqual(['rug', 'armen', 'borst']);
  });

  it('an old focus of exactly one group stays as it was, without levels', () => {
    const raw = { ...OLD, forgeMode: 'slim', forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-11-09' } } } };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    expect(counted.n).toBe(0);
    expect(out).toEqual(raw);
    expect(out?.forgePlan?.s1?.focus?.levels).toBeUndefined();
  });

  it('budgetChanges stays in order and unchanged beside levels', () => {
    const out = cleanSettings({ strengthModel: LEVELS_MODEL }, { n: 0 })?.strengthModel;
    expect(out?.budgetChanges).toEqual(LEVELS_MODEL.budgetChanges);
    expect(out?.budgetChanges?.map((c) => c.date)).toEqual(['2026-12-08', '2026-12-07']);
  });

  it('full restore of a back-up without strengthModel also sets the preferences back to the advice', async () => {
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

describe('back-up import (backupClean) counts Forge slim per field', () => {
  it('two broken budget rows and one unknown goal count as three; the good row and the rest stay', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: { ...OLD, forgeMode: 'slim', strengthAim: 'zwemmen', budgetChanges: [{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }, { date: 'x' }, 7] } }, skipped);
    expect(skipped.n).toBe(3);
    expect(out?.strengthModel?.forgeMode).toBe('slim');
    expect(out?.strengthModel?.strengthAim).toBeUndefined();
    expect(out?.strengthModel?.budgetChanges).toEqual([{ date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'ok' }]);
  });

  it('a clean back-up counts nothing', () => {
    const skipped = { n: 0 };
    cleanSettings({ strengthModel: { ...OLD, forgeMode: 'vast', strengthAim: 'kracht', forgePlan: {}, budgetChanges: [] } }, skipped);
    expect(skipped.n).toBe(0);
  });
});

describe('budgetChanges is append-only', () => {
  it('withBudgetChange puts a row at the end and leaves the rest', () => {
    const first = withBudgetChange(OLD, { date: '2026-11-20', muscle: 'calves', from: 4, to: 6, reason: 'Bergdoel' });
    const second = withBudgetChange(first, { date: '2026-11-10', muscle: 'glutes', from: 10, to: 8, reason: 'Minder tijd' });
    expect(second.budgetChanges).toEqual([...first.budgetChanges!, { date: '2026-11-10', muscle: 'glutes', from: 10, to: 8, reason: 'Minder tijd' }]);
    expect(first.budgetChanges).toHaveLength(1);
    expect(OLD.budgetChanges).toBeUndefined();
  });

  it('normalize does not truncate and rewrites no reason; only broken rows drop', () => {
    const long = ` ${'x'.repeat(BUDGET_CHANGE_LIMITS.maxReason + 50)} `;
    const rows = Array.from({ length: BUDGET_CHANGE_LIMITS.maxRows + 5 }, (_, i) => ({ date: '2026-11-20', muscle: 'calves', from: i % 50, to: 4, reason: i === 0 ? long : 'ok' }));
    const out = normalizeStrengthSettings({ budgetChanges: [...rows, { date: '2026-11-20', muscle: 'calves', from: -1, to: 4, reason: 'kapot' }] });
    expect(out?.budgetChanges).toEqual(rows);
  });

  it('the limits apply only to the new row in withBudgetChange', () => {
    const full: StrengthSettings = { budgetChanges: Array.from({ length: BUDGET_CHANGE_LIMITS.maxRows }, (_, i) => ({ date: '2026-11-20', muscle: 'calves', from: i, to: 4, reason: ' oud ' })) };
    const next = withBudgetChange(full, { date: '2026-11-21', muscle: 'glutes', from: 8, to: 6, reason: ` ${'y'.repeat(BUDGET_CHANGE_LIMITS.maxReason + 10)} ` });
    expect(next.budgetChanges).toHaveLength(BUDGET_CHANGE_LIMITS.maxRows);
    expect(next.budgetChanges![0]).toEqual(full.budgetChanges![1]);
    expect(next.budgetChanges!.at(-1)!.reason).toBe('y'.repeat(BUDGET_CHANGE_LIMITS.maxReason));
    expect(withBudgetChange(undefined, { date: '2026-11-21', muscle: 'glutes', from: 8, to: BUDGET_CHANGE_LIMITS.maxSets + 1, reason: 'x' })).toEqual({});
  });

  it('an invalid row changes nothing', () => {
    const next = withBudgetChange(OLD, { date: 'nooit', muscle: 'calves', from: 4, to: 6, reason: 'x' });
    expect(next).toEqual(OLD);
  });
});

describe('strengthModelKey', () => {
  it('smart, goal, plan and history recalculate no exercise', () => {
    const slim: StrengthSettings = { ...OLD, forgeMode: 'slim', strengthAim: 'kracht', forgePlan: {}, budgetChanges: [] };
    expect(strengthModelKey(slim)).toBe(strengthModelKey(OLD));
  });
});

describe('export and import', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('the fields travel along; an old back-up without fields reads as fixed with the advice', async () => {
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

  // A backup without strengthModel. A full restore is the state of the backup, so Vast and Hypertrofie; a merge keeps
  // the present Slim.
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

  it('full restore of a back-up without Forge slim puts Vast and Hypertrofie back', async () => {
    const { model, preview } = await restore('full_restore');
    expect(model?.forgeMode).toBeUndefined();
    expect(model?.strengthAim).toBeUndefined();
    expect(resolveStrengthSettings(model).forgeMode).toBe('vast');
    expect(resolveStrengthSettings(model).strengthAim).toBe('hypertrofie');
    expect(model?.budgetChanges).toHaveLength(1);
    expect(JSON.stringify(preview)).toContain('strengthModel');
  });

  it('merging leaves the current Slim and the goal', async () => {
    const { model } = await restore('merge');
    expect(model?.forgeMode).toBe('slim');
    expect(model?.strengthAim).toBe('lopen_bergen');
  });
});
