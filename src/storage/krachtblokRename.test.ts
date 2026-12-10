import { describe, it, expect, beforeEach } from 'vitest';
import { MetaRepo, SessionTemplatesRepo, SessionLogsRepo, wipeAllData } from './database';
import { restoreKrachtblokGymNames } from './krachtblokRename';
import { migrateExport } from './migrations';
import { BOOT_MIGRATIONS, BOOT_MIGRATIONS_KEY, RETIRED_BOOT_MIGRATIONS, migrationsToRun, type BootMigrationRecord } from '../engine/bootWatch';
import { missingBootSteps, runBootMigrations } from './bootMigrations';
import type { SessionTemplate } from '../models/training';

const tpl = (id: string, name: string, focus?: string): SessionTemplate => ({ id, name, type: 'strength', durationVariants: { full: 60 }, ...(focus ? { focus } : {}) });

const kbNames = async () => new Map((await SessionTemplatesRepo.getAll()).filter((t) => t.id.startsWith('tpl_kb_')).map((t) => [t.id, t.name]));

describe('Krachtblok-namen: de gymtermen komen terug (I-373)', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('zet de namen van I-352 terug, laat id, standaardtrainingen, eigen namen en logs staan, en is idempotent', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Bovenlichaam A', 'Bovenlichaam'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Benen A', 'Benen licht'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_3', 'Hele lichaam A', 'Hele lichaam, zware benen'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_4', 'Mijn zaterdag', 'Benen'));
    await SessionTemplatesRepo.put(tpl('tpl_upper_a', 'Bovenlichaam A'));
    await SessionLogsRepo.add({ id: 'log1', templateId: 'tpl_kb_b1_1_2', name: 'Benen A', completedDate: '2026-12-10', completedAt: '2026-12-10T10:00:00.000Z' } as never);
    expect(await restoreKrachtblokGymNames()).toBe(4);
    const by = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    expect(by.get('tpl_kb_b1_1_1')).toMatchObject({ name: 'Upper A', focus: 'Upper' });
    expect(by.get('tpl_kb_b1_1_2')).toMatchObject({ name: 'Lower A', focus: 'Lower licht' });
    expect(by.get('tpl_kb_b1_1_3')).toMatchObject({ name: 'Full body A', focus: 'Full body, zware benen' });
    // Een eigen naam blijft; alleen de omschrijving van I-352 gaat terug.
    expect(by.get('tpl_kb_b1_1_4')).toMatchObject({ name: 'Mijn zaterdag', focus: 'Lower' });
    // Het standaardsjabloon blijft Nederlands.
    expect(by.get('tpl_upper_a')?.name).toBe('Bovenlichaam A');
    // Historie: het log is niet herschreven.
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ templateId: 'tpl_kb_b1_1_2', name: 'Benen A' });
    expect(await restoreKrachtblokGymNames()).toBe(0);
  });

  it('vindt ook verweesde trainingen van een eerder blok (ander blok-id, andere versie)', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_A_1_1', 'Benen A'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_B_2_1', 'Bovenlichaam B'));
    expect(await restoreKrachtblokGymNames()).toBe(2);
    expect([...(await kbNames()).values()].sort()).toEqual(['Lower A', 'Upper B']);
  });

  it('een toestel dat de stap van I-352 al draaide eindigt met gymtermen', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Bovenlichaam A', 'Bovenlichaam'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Hele lichaam B', 'Hele lichaam, lichte benen'));
    // Alles van deze versie gedaan, plus de oude stap van I-352; alleen de nieuwe stap ontbreekt.
    const done = [...BOOT_MIGRATIONS.filter((m) => m.id !== 'restoreKrachtblokGymNames').map((m) => `${m.id}@${m.version}`), ...RETIRED_BOOT_MIGRATIONS];
    const record: BootMigrationRecord = { build: 'v2', done };
    await MetaRepo.set(BOOT_MIGRATIONS_KEY, record);
    expect(migrationsToRun(record, 'v2').map((m) => m.id)).toEqual(['restoreKrachtblokGymNames']);
    await runBootMigrations({ build: 'v2' });
    expect(await kbNames()).toEqual(new Map([['tpl_kb_b1_1_1', 'Upper A'], ['tpl_kb_b1_1_2', 'Full body B']]));
  });

  it('een toestel dat de stap van I-352 nooit draaide houdt zijn gymtermen', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Upper A', 'Upper'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Lower B', 'Lower'));
    await runBootMigrations({ build: 'v1' });
    expect(await kbNames()).toEqual(new Map([['tpl_kb_b1_1_1', 'Upper A'], ['tpl_kb_b1_1_2', 'Lower B']]));
    expect((await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_kb_b1_1_2')?.focus).toBe('Lower');
  });

  it('is een opstartstap, de oude stap staat niet meer in de rij en een oude back-up blijft importeerbaar', () => {
    expect(BOOT_MIGRATIONS.some((m) => m.id === 'restoreKrachtblokGymNames')).toBe(true);
    expect(BOOT_MIGRATIONS.some((m) => m.id === 'renameKrachtblokTemplates')).toBe(false);
    expect(missingBootSteps()).toEqual([]);
    const file = { schemaVersion: 2, exportDate: '2026-12-01T00:00:00.000Z', program: null, templates: [tpl('tpl_kb_b1_1_1', 'Bovenlichaam A')], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], settings: {} };
    expect(migrateExport(file).templates).toEqual(file.templates);
  });
});
