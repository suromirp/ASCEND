// Krachtblok-wizard fase 4: opslag en back-up van de gehaalde krachtmijlpalen (ontwerp 6.4, E4.9, R35, R36).
// Alles nagemaakt.

import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { mergeStrengthMilestoneStores, migrateStrengthMilestones, readStrengthMilestoneStore } from './migrationsStrengthMilestones';
import { STRENGTH_MILESTONES_KEY, loadStrengthMilestones, recordStrengthMilestones, type StrengthMilestonesMeta } from './strengthMilestones';
import type { SessionLog } from '../models/training';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { MilestoneInput } from '../engine/strengthMilestones';

const TODAY = '2026-12-06';
const squat = (id: string, date: string, kg: number): SessionLog => ({
  id, templateId: 'tpl_test', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Back Squat', sets: [{ reps: 5, weightKg: kg }] }],
});
const input = (logs: SessionLog[], more: Partial<MilestoneInput> = {}): MilestoneInput => ({ logs, weights: [{ date: '2026-01-01', kg: 80, source: 'manual' }], figure: 'man', today: TODAY, ...more });
const row = (id: string, over: Partial<StrengthMilestoneRow> = {}): StrengthMilestoneRow => ({ id, milestoneId: id.split('|')[0], clearedDate: '2026-11-01', sourceSessionLogId: 'l1', ...over });

function memoryMeta(): StrengthMilestonesMeta & { data: Map<string, unknown>; writes: number } {
  const data = new Map<string, unknown>();
  const meta = {
    data, writes: 0,
    get: async (k: string) => data.get(k),
    update: async (k: string, change: (stored: unknown) => unknown) => { meta.writes++; const next = change(data.get(k)); data.set(k, JSON.parse(JSON.stringify(next))); return next; },
  };
  return meta;
}

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const selections = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
  return backup;
}

describe('migrateStrengthMilestones: defensief lezen', () => {
  it('een oude back-up zonder het veld leest gelijk (R35)', () => {
    expect(migrateStrengthMilestones(undefined)).toEqual({ store: undefined, skipped: 0 });
    expect(readStrengthMilestoneStore(undefined)).toEqual({ rows: [] });
  });

  it('een kapotte rij en een dubbele id vallen weg en tellen; een onbekende mijlpaal blijft', () => {
    const read = migrateStrengthMilestones({ rows: [row('lift:squat:1|man', { figure: 'man', weightKg: 80, reps: 5, bodyKg: 80 }), row('lift:squat:1|man'), { id: 'x' }, row('nieuw:soort'), row('a', { clearedDate: 'gisteren' }), row('b', { figure: 3 as unknown as 'man' }), row('c', { weightKg: -1 }), 'rommel'] });
    expect(read.store?.rows.map((r) => r.id)).toEqual(['lift:squat:1|man', 'nieuw:soort']);
    expect(read.skipped).toBe(6);
    expect(migrateStrengthMilestones('rommel')).toEqual({ store: undefined, skipped: 1 });
  });

  it('een onbekend veld en een onbekend figuur blijven staan bij terugschrijven', () => {
    const read = migrateStrengthMilestones({ rows: [{ ...row('lift:squat:1|x'), figure: 'x', nieuw: { a: 1 } }] });
    expect(read.skipped).toBe(0);
    expect(read.store?.rows[0]).toEqual({ ...row('lift:squat:1|x'), figure: 'x', nieuw: { a: 1 } });
  });

  it('samenvoegen: het toestel wint, alleen erbij', () => {
    const device = { rows: [row('a', { clearedDate: '2026-10-01' })] };
    const incoming = { rows: [row('a', { clearedDate: '2026-09-01' }), row('b')] };
    expect(mergeStrengthMilestoneStores(device, incoming).rows).toEqual([row('a', { clearedDate: '2026-10-01' }), row('b')]);
  });
});

describe('recordStrengthMilestones: alleen toevoegen', () => {
  it('schrijft wat er bij komt en daarna niets meer', async () => {
    const meta = memoryMeta();
    const logs = [squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)];
    const first = await recordStrengthMilestones(input(logs), meta);
    expect(first.added.map((r) => r.id)).toContain('lift:squat:1|man');
    expect(meta.writes).toBe(1);
    const again = await recordStrengthMilestones(input(logs), meta);
    expect(again.added).toEqual([]);
    expect(meta.writes).toBe(1);
  });

  it('een nieuwe rij krijgt recordedAt; een rij die er al stond houdt zijn eigen (R31)', async () => {
    const meta = memoryMeta();
    const logs = [squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)];
    const first = await recordStrengthMilestones(input(logs), meta, () => '2026-11-08T18:00:00.000Z');
    expect(first.added.every((r) => r.recordedAt === '2026-11-08T18:00:00.000Z')).toBe(true);
    const more = [...logs, squat('l3', '2026-11-20', 100), squat('l4', '2026-11-27', 100)];
    const second = await recordStrengthMilestones(input(more), meta, () => '2026-11-27T18:00:00.000Z');
    expect(second.store.rows.find((r) => r.id === 'lift:squat:1|man')?.recordedAt).toBe('2026-11-08T18:00:00.000Z');
    expect(second.added.every((r) => r.recordedAt === '2026-11-27T18:00:00.000Z')).toBe(true);
  });

  it('gehaald blijft gehaald: zonder logs of met ander gewicht blijft de lijst (E4.9)', async () => {
    const meta = memoryMeta();
    const logs = [squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)];
    const { store } = await recordStrengthMilestones(input(logs), meta);
    const after = await recordStrengthMilestones(input([], { weights: [{ date: '2026-01-01', kg: 120, source: 'manual' }] }), meta);
    expect(after.store.rows).toEqual(store.rows);
  });

  it('twee gelijktijdige schrijfacties lopen achter elkaar; geen van beide valt weg', async () => {
    const meta = memoryMeta();
    const a = recordStrengthMilestones(input([squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)]), meta);
    const b = recordStrengthMilestones(input([squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)], { figure: 'vrouw' }), meta);
    await Promise.all([a, b]);
    const ids = (await loadStrengthMilestones(meta)).rows.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['lift:squat:1|man', 'lift:squat:1|vrouw']));
  });

  it('een fout bij het schrijven laat de oude lijst staan', async () => {
    const meta = memoryMeta();
    meta.data.set(STRENGTH_MILESTONES_KEY, { rows: [row('oud')] });
    const broken = { ...meta, update: async () => { throw new Error('vol'); } };
    await expect(recordStrengthMilestones(input([squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)]), broken)).rejects.toThrow('vol');
    expect((await loadStrengthMilestones(meta)).rows.map((r) => r.id)).toEqual(['oud']);
  });
});

describe('recordStrengthMilestones: tegelijk met een import', () => {
  it('een rij die een import tussen lezen en schrijven zette, blijft staan', async () => {
    const meta = memoryMeta();
    // De import schrijft net voor de transactie van de afronding: die leest in de transactie opnieuw.
    const racing = { ...meta, update: async (k: string, change: (stored: unknown) => unknown) => { meta.data.set(k, { rows: [row('uit-import')] }); return meta.update(k, change); } };
    const { store } = await recordStrengthMilestones(input([squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)]), racing);
    expect(store.rows.map((r) => r.id)).toContain('uit-import');
    expect((await loadStrengthMilestones(meta)).rows.map((r) => r.id)).toEqual(expect.arrayContaining(['uit-import', 'lift:squat:1|man']));
  });

  it('met echte IndexedDB: lezen en schrijven in één transactie', async () => {
    await wipeAllData();
    await MetaRepo.set(STRENGTH_MILESTONES_KEY, { rows: [row('a')] });
    const [, rec] = await Promise.all([
      MetaRepo.update(STRENGTH_MILESTONES_KEY, (stored) => mergeStrengthMilestoneStores(readStrengthMilestoneStore(stored), { rows: [row('b')] })),
      recordStrengthMilestones(input([squat('l1', '2026-11-01', 80), squat('l2', '2026-11-08', 80)])),
    ]);
    expect(rec.added.length).toBeGreaterThan(0);
    expect((await loadStrengthMilestones()).rows.map((r) => r.id)).toEqual(expect.arrayContaining(['a', 'b', 'lift:squat:1|man']));
  });
});

describe('back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('round trip: gaat mee bij exporteren en komt gelijk terug', async () => {
    await MetaRepo.set(STRENGTH_MILESTONES_KEY, { rows: [row('lift:squat:1|man', { figure: 'man', weightKg: 80, reps: 5, bodyKg: 80 })] });
    const env = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(env.payload.strengthMilestones.rows).toHaveLength(1);
    await wipeAllData();
    await importEnvelope(env);
    expect((await loadStrengthMilestones()).rows).toEqual([row('lift:squat:1|man', { figure: 'man', weightKg: 80, reps: 5, bodyKg: 80 })]);
  });

  it('een lege lijst gaat niet mee; een oud bestand zonder het veld laat het toestel staan', async () => {
    const env = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(env.payload.strengthMilestones).toBeUndefined();
    await MetaRepo.set(STRENGTH_MILESTONES_KEY, { rows: [row('a')] });
    await importEnvelope(env);
    expect((await loadStrengthMilestones()).rows.map((r) => r.id)).toEqual(['a']);
  });

  it('importeren voegt alleen toe: wat het toestel heeft gaat nooit weg', async () => {
    await MetaRepo.set(STRENGTH_MILESTONES_KEY, { rows: [row('b')] });
    const env = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await MetaRepo.set(STRENGTH_MILESTONES_KEY, { rows: [row('a')] });
    await importEnvelope(env);
    expect((await loadStrengthMilestones()).rows.map((r) => r.id)).toEqual(['a', 'b']);
  });
});
