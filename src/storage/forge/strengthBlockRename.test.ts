import { describe, it, expect, beforeEach } from 'vitest';
import { MetaRepo, SessionTemplatesRepo, SessionLogsRepo, wipeAllData } from '../core/database';
import { restoreStrengthBlockGymNames } from './strengthBlockRename';
import { migrateExport } from '../core/migrations';
import { BOOT_MIGRATIONS, BOOT_MIGRATIONS_KEY, RETIRED_BOOT_MIGRATIONS, migrationsToRun, type BootMigrationRecord } from '../../engine/core/bootWatch';
import { missingBootSteps, runBootMigrations } from '../core/bootMigrations';
import type { SessionTemplate } from '../../models/training';

const tpl = (id: string, name: string, focus?: string): SessionTemplate => ({ id, name, type: 'strength', durationVariants: { full: 60 }, ...(focus ? { focus } : {}) });

const kbNames = async () => new Map((await SessionTemplatesRepo.getAll()).filter((t) => t.id.startsWith('tpl_kb_')).map((t) => [t.id, t.name]));

describe('Krachtblok names: the gym terms come back', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('sets back the names of I-352, leaves id, default trainings, own names and logs, and is idempotent', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Bovenlichaam A', 'Bovenlichaam'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Benen A', 'Benen licht'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_3', 'Hele lichaam A', 'Hele lichaam, zware benen'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_4', 'Mijn zaterdag', 'Benen'));
    await SessionTemplatesRepo.put(tpl('tpl_upper_a', 'Bovenlichaam A'));
    await SessionLogsRepo.add({ id: 'log1', templateId: 'tpl_kb_b1_1_2', name: 'Benen A', completedDate: '2026-12-10', completedAt: '2026-12-10T10:00:00.000Z' } as never);
    expect(await restoreStrengthBlockGymNames()).toBe(4);
    const by = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    expect(by.get('tpl_kb_b1_1_1')).toMatchObject({ name: 'Upper A', focus: 'Upper' });
    expect(by.get('tpl_kb_b1_1_2')).toMatchObject({ name: 'Lower A', focus: 'Lower licht' });
    expect(by.get('tpl_kb_b1_1_3')).toMatchObject({ name: 'Full body A', focus: 'Full body, zware benen' });
    // An own name stays; only the description from the earlier boot step goes back.
    expect(by.get('tpl_kb_b1_1_4')).toMatchObject({ name: 'Mijn zaterdag', focus: 'Lower' });
    // The built-in template stays Dutch.
    expect(by.get('tpl_upper_a')?.name).toBe('Bovenlichaam A');
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ templateId: 'tpl_kb_b1_1_2', name: 'Benen A' });
    expect(await restoreStrengthBlockGymNames()).toBe(0);
  });

  it('also finds orphaned trainings of an earlier block (other block id, other version)', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_A_1_1', 'Benen A'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_B_2_1', 'Bovenlichaam B'));
    expect(await restoreStrengthBlockGymNames()).toBe(2);
    expect([...(await kbNames()).values()].sort()).toEqual(['Lower A', 'Upper B']);
  });

  it('a device that already ran the step of I-352 ends with gym terms', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Bovenlichaam A', 'Bovenlichaam'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Hele lichaam B', 'Hele lichaam, lichte benen'));
    // Every step of this version is done, and the old Dutch step too; only the new one is missing.
    const done = [...BOOT_MIGRATIONS.filter((m) => m.id !== 'restoreKrachtblokGymNames').map((m) => `${m.id}@${m.version}`), ...RETIRED_BOOT_MIGRATIONS];
    const record: BootMigrationRecord = { build: 'v2', done };
    await MetaRepo.set(BOOT_MIGRATIONS_KEY, record);
    expect(migrationsToRun(record, 'v2').map((m) => m.id)).toEqual(['restoreKrachtblokGymNames']);
    await runBootMigrations({ build: 'v2' });
    expect(await kbNames()).toEqual(new Map([['tpl_kb_b1_1_1', 'Upper A'], ['tpl_kb_b1_1_2', 'Full body B']]));
  });

  it('a device that never ran the step of I-352 keeps its gym terms', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Upper A', 'Upper'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Lower B', 'Lower'));
    await runBootMigrations({ build: 'v1' });
    expect(await kbNames()).toEqual(new Map([['tpl_kb_b1_1_1', 'Upper A'], ['tpl_kb_b1_1_2', 'Lower B']]));
    expect((await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_kb_b1_1_2')?.focus).toBe('Lower');
  });

  it('is a start-up step, the old step is no longer in the queue and an old back-up stays importable', () => {
    expect(BOOT_MIGRATIONS.some((m) => m.id === 'restoreKrachtblokGymNames')).toBe(true);
    expect(BOOT_MIGRATIONS.some((m) => m.id === 'renameKrachtblokTemplates')).toBe(false);
    expect(missingBootSteps()).toEqual([]);
    const file = { schemaVersion: 2, exportDate: '2026-12-01T00:00:00.000Z', program: null, templates: [tpl('tpl_kb_b1_1_1', 'Bovenlichaam A')], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], settings: {} };
    expect(migrateExport(file).templates).toEqual(file.templates);
  });
});
