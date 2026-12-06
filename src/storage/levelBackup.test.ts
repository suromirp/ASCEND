// Krachtblok-wizard fase 4: je niveau in de back-up (ontwerp 6.4, E4.18, E4.21, R35). Nagemaakte data.

import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { migrateForgeSlim } from './migrationsSettings';
import { cleanSettings } from './backupClean';
import type { LevelEntry, StrengthSettings } from '../engine/strengthSettings';

const OLD: StrengthSettings = { enabled: true, progression: 'weight_first' };
const e = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'zelf', part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });

describe('migratie van het niveau', () => {
  it('een oude back-up zonder niveau blijft zoals hij is (R35)', () => {
    expect(migrateForgeSlim(OLD)).toEqual({ value: {}, skipped: 0 });
    const counted = { n: 0 };
    expect(cleanSettings({ strengthModel: OLD }, counted)?.strengthModel).toEqual(OLD);
    expect(counted.n).toBe(0);
  });

  it('een kapotte regel en een onbekend part vallen weg en tellen; de volgorde blijft (E4.18)', () => {
    const raw = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), { level: 'gevorderd', from: '2026-02-01', source: 'zelf', part: 'nek' }, e('ervaren', '2026-03-01', 'zelf', 'benen'), 'rommel'], levelAsked: { 'lift:squat:1|man': '2026-04-01', x: 3 }, levelMode: 'alles' };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    expect(out?.levelHistory).toEqual([e('beginner', '2026-01-01', 'profiel'), e('ervaren', '2026-03-01', 'zelf', 'benen')]);
    expect(out?.levelAsked).toEqual({ 'lift:squat:1|man': '2026-04-01' });
    expect(out?.levelMode).toBeUndefined();
    // Twee regels, één gevraagd en de stand.
    expect(counted.n).toBe(4);
  });

  it('een schone stand telt niets', () => {
    const counted = { n: 0 };
    const clean = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel', undefined), e('gevorderd', '2026-05-01', 'voorstel', 'boven')], levelAsked: {}, levelMode: 'onderdeel' as const };
    expect(cleanSettings({ strengthModel: clean }, counted)?.strengthModel).toEqual(clean);
    expect(counted.n).toBe(0);
  });
});

describe('volledig herstellen houdt je niveau als historie', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  async function restore(backupModel: StrengthSettings | undefined, deviceModel: StrengthSettings) {
    await SettingsRepo.set({ strengthModel: backupModel ?? OLD });
    const env = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    if (!backupModel) delete env.payload.settings.strengthModel;
    await SettingsRepo.set({ strengthModel: deviceModel });
    const backup = normalizeBackupToCurrentModel(env);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return (await SettingsRepo.get()).strengthModel;
  }

  it('een back-up zonder strengthModel laat de regels van het toestel staan', async () => {
    const device = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel')], levelAsked: { a: '2026-02-01' } };
    const out = await restore(undefined, device);
    expect(out?.levelHistory).toEqual(device.levelHistory);
    expect(out?.levelAsked).toEqual(device.levelAsked);
  });

  it('een back-up met een eigen lijst: samen, het toestel wint, niets valt weg', async () => {
    const backup = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), e('gevorderd', '2026-03-01', 'voorstel')], levelAsked: { a: '2026-02-01' }, levelMode: 'onderdeel' as const };
    const device = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), e('ervaren', '2026-04-01', 'zelf')], levelAsked: { a: '2026-02-05', b: '2026-03-05' } };
    const out = await restore(backup, device);
    expect(out?.levelHistory).toEqual([e('beginner', '2026-01-01', 'profiel'), e('gevorderd', '2026-03-01', 'voorstel'), e('ervaren', '2026-04-01', 'zelf')]);
    expect(out?.levelAsked).toEqual({ a: '2026-02-05', b: '2026-03-05' });
    expect(out?.levelMode).toBe('onderdeel');
  });
});
