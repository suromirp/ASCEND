import { describe, it, expect, beforeEach } from 'vitest';
import { SessionTemplatesRepo, SessionLogsRepo, wipeAllData } from './database';
import { renameKrachtblokTemplates } from './krachtblokRename';
import { migrateExport } from './migrations';
import { BOOT_MIGRATIONS } from '../engine/bootWatch';
import { missingBootSteps } from './bootMigrations';
import type { SessionTemplate } from '../models/training';

const tpl = (id: string, name: string, focus?: string): SessionTemplate => ({ id, name, type: 'strength', durationVariants: { full: 60 }, ...(focus ? { focus } : {}) });

describe('Krachtblok-namen: opgeslagen trainingen gaan mee', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('hernoemt gemaakte trainingen, laat id, standaardtrainingen en logs staan, en is idempotent', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_1', 'Upper A', 'Upper'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_2', 'Lower A', 'Lower licht'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_b1_1_3', 'Full body A', 'Full body, zware benen'));
    await SessionTemplatesRepo.put(tpl('tpl_lower_a', 'Lower A'));
    await SessionLogsRepo.add({ id: 'log1', templateId: 'tpl_kb_b1_1_2', name: 'Lower A', completedDate: '2026-12-01', completedAt: '2026-12-01T10:00:00.000Z' } as never);
    expect(await renameKrachtblokTemplates()).toBe(3);
    const by = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    expect(by.get('tpl_kb_b1_1_1')).toMatchObject({ name: 'Bovenlichaam A', focus: 'Bovenlichaam' });
    expect(by.get('tpl_kb_b1_1_2')).toMatchObject({ name: 'Benen A', focus: 'Benen licht' });
    expect(by.get('tpl_kb_b1_1_3')).toMatchObject({ name: 'Hele lichaam A', focus: 'Hele lichaam, zware benen' });
    expect(by.get('tpl_lower_a')?.name).toBe('Lower A');
    // Historie: het log is niet herschreven.
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ templateId: 'tpl_kb_b1_1_2', name: 'Lower A' });
    expect(await renameKrachtblokTemplates()).toBe(0);
  });

  it('vindt ook verweesde trainingen van een eerder blok (ander blok-id, andere versie)', async () => {
    await SessionTemplatesRepo.put(tpl('tpl_kb_A_1_1', 'Lower A'));
    await SessionTemplatesRepo.put(tpl('tpl_kb_B_2_1', 'Upper B'));
    expect(await renameKrachtblokTemplates()).toBe(2);
    const names = (await SessionTemplatesRepo.getAll()).map((t) => t.name).sort();
    expect(names).toEqual(['Benen A', 'Bovenlichaam B']);
  });

  it('is een opstartstap, dus ook een geïmporteerde oude back-up gaat mee', () => {
    expect(BOOT_MIGRATIONS.some((m) => m.id === 'renameKrachtblokTemplates')).toBe(true);
    expect(missingBootSteps()).toEqual([]);
  });

  it('een oude back-up blijft importeerbaar, de envelop verandert niet', () => {
    const file = { schemaVersion: 2, exportDate: '2026-12-01T00:00:00.000Z', program: null, templates: [tpl('tpl_kb_b1_1_1', 'Upper A')], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], settings: {} };
    expect(migrateExport(file).templates).toEqual(file.templates);
  });
});
