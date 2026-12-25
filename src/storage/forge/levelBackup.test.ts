import { beforeEach, describe, expect, it } from 'vitest';
import { SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateForgeSlim } from '../core/migrationsSettings';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import type { LevelEntry } from '../../engine/forge/program/strengthSettings/levelHistory';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';

const OLD: StrengthSettings = { enabled: true, progression: 'weight_first' };
const e = (level: LevelEntry['level'], from: string, source: LevelEntry['source'] = 'zelf', part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });

describe('migration of the level', () => {
  it('an old back-up without level stays as it is', () => {
    expect(migrateForgeSlim(OLD)).toEqual({ value: {}, skipped: 0 });
    const counted = { n: 0 };
    expect(cleanSettings({ strengthModel: OLD }, counted)?.strengthModel).toEqual(OLD);
    expect(counted.n).toBe(0);
  });

  it('a broken line and an unknown part drop and are counted; the order stays', () => {
    const raw = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), { level: 'gevorderd', from: '2026-02-01', source: 'zelf', part: 'nek' }, e('ervaren', '2026-03-01', 'zelf', 'benen'), 'rommel'], levelAsked: { 'lift:squat:1|man': '2026-04-01', x: 3 }, levelMode: 'alles' };
    const counted = { n: 0 };
    const out = cleanSettings({ strengthModel: raw }, counted)?.strengthModel;
    expect(out?.levelHistory).toEqual([e('beginner', '2026-01-01', 'profiel'), e('ervaren', '2026-03-01', 'zelf', 'benen')]);
    expect(out?.levelAsked).toEqual({ 'lift:squat:1|man': '2026-04-01' });
    expect(out?.levelMode).toBeUndefined();
    // Two lines, one asked and the mode.
    expect(counted.n).toBe(4);
  });

  it('a clean state counts nothing', () => {
    const counted = { n: 0 };
    const clean = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel', undefined), e('gevorderd', '2026-05-01', 'voorstel', 'boven')], levelAsked: {}, levelMode: 'onderdeel' as const };
    expect(cleanSettings({ strengthModel: clean }, counted)?.strengthModel).toEqual(clean);
    expect(counted.n).toBe(0);
  });
});

describe('full restore keeps your level as history', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  async function restore(backupModel: StrengthSettings | undefined, deviceModel: StrengthSettings) {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: backupModel ?? OLD });
    const env = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    if (!backupModel) delete env.payload.settings.strengthModel;
    // Another phone: a write keeps every line of the level that is already there.
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: deviceModel });
    const backup = normalizeBackupToCurrentModel(env);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
    return (await SettingsRepo.get()).strengthModel;
  }

  it('a back-up without strengthModel leaves the lines of the device', async () => {
    const device = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel')], levelAsked: { a: '2026-02-01' } };
    const out = await restore(undefined, device);
    expect(out?.levelHistory).toEqual(device.levelHistory);
    expect(out?.levelAsked).toEqual(device.levelAsked);
  });

  it('a back-up with an own list: together, the device wins, nothing drops', async () => {
    const backup = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), e('gevorderd', '2026-03-01', 'voorstel')], levelAsked: { a: '2026-02-01' }, levelMode: 'onderdeel' as const };
    const device = { ...OLD, levelHistory: [e('beginner', '2026-01-01', 'profiel'), e('ervaren', '2026-04-01', 'zelf')], levelAsked: { a: '2026-02-05', b: '2026-03-05' } };
    const out = await restore(backup, device);
    expect(out?.levelHistory).toEqual([e('beginner', '2026-01-01', 'profiel'), e('gevorderd', '2026-03-01', 'voorstel'), e('ervaren', '2026-04-01', 'zelf')]);
    expect(out?.levelAsked).toEqual({ a: '2026-02-05', b: '2026-03-05' });
    expect(out?.levelMode).toBe('onderdeel');
  });

  // Choosing a level, accepting a proposal and choosing the first level again, all on one day.
  const DAY = '2026-03-01';
  const timed = (level: LevelEntry['level'], source: LevelEntry['source'], hour: number): LevelEntry => ({ ...e(level, DAY, source), at: `${DAY}T${hour}:00:00.000Z` });
  const [first, proposal, again] = [timed('beginner', 'zelf', 10), timed('gevorderd', 'voorstel', 11), timed('beginner', 'zelf', 12)];
  const levels = async (backup: LevelEntry[], device: LevelEntry[]) => (await restore({ ...OLD, levelHistory: backup }, { ...OLD, levelHistory: device }))?.levelHistory;

  it('the last choice of a day survives on a new phone that already asked for your level', async () => {
    const start = e('gevorderd', '2026-02-20', 'profiel');
    expect(await levels([first, proposal, again], [start])).toEqual([start, first, proposal, again]);
    expect(await levels([first, proposal, again], [])).toEqual([first, proposal, again]);
  });

  it('a phone that is behind or ahead ends on the choice made last, and a second restore adds nothing', async () => {
    const all = [first, proposal, again];
    for (const [backup, device] of [[all, [first]], [[first], all], [all, [first, proposal]], [[first, proposal], [again]], [all, all]]) expect(await levels(backup, device)).toEqual(all);
  });

  it('lines from before the moment was kept: the same choice twice stays twice, and the device keeps the last word', async () => {
    const [a, b] = [e('beginner', DAY), e('gevorderd', DAY, 'voorstel')];
    expect(await levels([a, b, a], [e('ervaren', '2026-01-01')])).toEqual([e('ervaren', '2026-01-01'), a, b, a]);
    expect(await levels([a, b, a], [a, b, a])).toEqual([a, b, a]);
    expect(await levels([b], [a])).toEqual([b, a]);
    // The device is behind: what followed in the backup still follows.
    expect(await levels([a, b], [a])).toEqual([a, b]);
    expect(await levels([a, b, a], [a, b])).toEqual([a, b, a]);
    // Two phones went apart after an old line: the later choice counts.
    expect(await levels([b, again], [b, first])).toEqual([b, first, again]);
    // The same line, stored once with and once without its moment, keeps the moment.
    expect(await levels([a], [first])).toEqual([first]);
    expect(await levels([first, proposal], [a])).toEqual([first, proposal]);
  });

  it('a line without a moment for legs or upper body does not touch the order of the others', async () => {
    const upper = e('ervaren', DAY, 'zelf', 'boven');
    const out = await levels([upper, first, proposal, again], [first]);
    expect(out?.filter((l) => !l.part)).toEqual([first, proposal, again]);
    expect(out).toContainEqual(upper);
  });
});
