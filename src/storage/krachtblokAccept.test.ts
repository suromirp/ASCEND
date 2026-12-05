import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, type KrachtblokDraft } from '../engine/krachtblokDraft';
import type { StrengthSettings } from '../engine/strengthSettings';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import { buildBackupEnvelope } from './backupExport';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { runBootMigrations } from './bootMigrations';
import { ensureDefaultTemplates, MetaRepo, seedIfEmpty, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, syncTemplateAndScheduleDefinitions, wipeAllData } from './database';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, acceptKrachtblok, type KrachtblokAcceptDeps } from './krachtblokAccept';

// Krachtblok-wizard fase 2: Akkoord alles of niets (R12), de gemaakte trainingen overleven een herstart (R16) en een
// oude back-up geeft hetzelfde blok (6.3). Nagemaakte gegevens.

const TODAY = '2026-12-05';
const NOW = '2026-12-05T09:00:00.000Z';
const DRAFT: KrachtblokDraft = { aim: 'kracht', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
const OLD_MODEL: StrengthSettings = { strengthAim: 'uiterlijk', forgeMode: 'slim' };

function concept(existingIds: readonly string[] = []) {
  const preview = draftPreview(DRAFT);
  const templates = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'strength_test', existingIds });
  const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_test', now: NOW });
  return { templates, strategy, strengthModel: draftStrengthModel(OLD_MODEL, DRAFT, strategy.id, TODAY), previousModel: OLD_MODEL };
}

// Een opslag in het geheugen die bij de n-de schrijfactie faalt (een schrijfactie: training, instellingen of het blok).
function memoryStore(failAt?: number) {
  const templates = new Map<string, SessionTemplate>([['tpl_upper_a', { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', durationVariants: { full: 60 } }]]);
  const state: { model: StrengthSettings | undefined; strategies: StrengthProgramStrategy[] } = { model: OLD_MODEL, strategies: [] };
  let writes = 0;
  const write = () => {
    writes++;
    if (failAt !== undefined && writes === failAt) throw new Error('opslag vol');
  };
  const deps: KrachtblokAcceptDeps = {
    putTemplate: async (t) => {
      write();
      templates.set(t.id, t);
    },
    deleteTemplate: async (id) => {
      templates.delete(id);
    },
    writeStrengthModel: async (m) => {
      write();
      state.model = m;
    },
    activate: async (s) => {
      write();
      state.strategies.push(s);
      return true;
    },
  };
  return { templates, state, deps };
}

describe('R12: Akkoord mislukt halverwege, er staat geen half blok', () => {
  it('alles lukt: trainingen, instellingen en het blok', async () => {
    const store = memoryStore();
    const c = concept();
    expect(await acceptKrachtblok(c, store.deps)).toEqual({ saved: true });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
    expect(store.state.strategies).toEqual([c.strategy]);
  });

  // Drie trainingen, dan de instellingen, dan het blok: schrijfactie 1 tot en met 5.
  for (const failAt of [1, 2, 3, 4, 5]) {
    it(`de opslag faalt bij schrijfactie ${failAt}: alles terug zoals het was`, async () => {
      const store = memoryStore(failAt);
      const result = await acceptKrachtblok(concept(), store.deps);
      expect(result).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
      expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
      expect(store.state.model).toEqual(OLD_MODEL);
      expect(store.state.strategies).toEqual([]);
    });
  }

  it('het blok weigert (false): alles terug', async () => {
    const store = memoryStore();
    store.deps.activate = async () => false;
    expect((await acceptKrachtblok(concept(), store.deps)).saved).toBe(false);
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(store.state.model).toEqual(OLD_MODEL);
  });

  it('lukt terugzetten niet, dan zegt de uitkomst het', async () => {
    const store = memoryStore();
    store.deps.activate = async () => false;
    store.deps.deleteTemplate = async () => {
      throw new Error('weg');
    };
    expect(await acceptKrachtblok(concept(), store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
  });

  it('met de echte opslag: een fout bij de tweede training laat geen training en geen andere instellingen achter', async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: OLD_MODEL });
    const before = (await SessionTemplatesRepo.getAll()).map((t) => t.id);
    let n = 0;
    const deps: KrachtblokAcceptDeps = {
      putTemplate: async (t) => {
        if (++n === 2) throw new Error('opslag vol');
        await SessionTemplatesRepo.put(t);
      },
      deleteTemplate: (id) => SessionTemplatesRepo.delete(id),
      writeStrengthModel: (m) => SettingsRepo.set({ strengthModel: m }),
      activate: async (s) => {
        await StrengthProgramStrategiesRepo.put(s);
        return true;
      },
    };
    expect((await acceptKrachtblok(concept(), deps)).saved).toBe(false);
    expect((await SessionTemplatesRepo.getAll()).map((t) => t.id)).toEqual(before);
    expect((await SettingsRepo.get()).strengthModel).toEqual(OLD_MODEL);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
  });
});

describe('R16: de gemaakte trainingen overleven een herstart', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('na seedIfEmpty, de start met een nieuwe versie, ensureDefaultTemplates en een nieuwe inhoud van de sjablonen', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-kb-1', seedProgram: true });
    const c = concept((await SessionTemplatesRepo.getAll()).map((t) => t.id));
    for (const t of c.templates) await SessionTemplatesRepo.put(t);
    await StrengthProgramStrategiesRepo.put(c.strategy);

    await seedIfEmpty();
    await runBootMigrations({ build: 'test-kb-2', seedProgram: true });
    await ensureDefaultTemplates();
    // Een nieuwe inhoud van de ingebouwde sjablonen schrijft ze allemaal opnieuw.
    await MetaRepo.set('scheduleVersion', 0);
    await syncTemplateAndScheduleDefinitions();

    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const t of c.templates) expect(byId.get(t.id)).toEqual(t);
    expect((await StrengthProgramStrategiesRepo.getAll()).find((s) => s.id === c.strategy.id)).toEqual(c.strategy);
  });
});

describe('6.3: de back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  async function restore(envelope: unknown) {
    const backup = normalizeBackupToCurrentModel(envelope);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    const plan = createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
    await applyImportPlan(backup, plan);
  }

  it('een nieuw blok met gemaakte trainingen gaat heen en terug', async () => {
    const c = concept();
    for (const t of c.templates) await SessionTemplatesRepo.put(t);
    await StrengthProgramStrategiesRepo.put(c.strategy);
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    await restore(envelope);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([c.strategy]);
    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const t of c.templates) expect(byId.get(t.id)).toEqual(t);
  });

  it('een oude strategie zonder de nieuwe velden blijft hetzelfde blok', async () => {
    const old: StrengthProgramStrategy = {
      id: 'strength_oud', source: 'manual', startDate: '2026-09-26', plannedBlockWeeks: 8, plannedEndDate: '2026-11-21', sessionsPerWeek: 3,
      splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'], status: 'active', createdAt: NOW, updatedAt: NOW,
    };
    await StrengthProgramStrategiesRepo.put(old);
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(normalizeBackupToCurrentModel(envelope).strengthProgramStrategies).toEqual([old]);
    await wipeAllData();
    await restore(envelope);
    const back = await StrengthProgramStrategiesRepo.getAll();
    expect(back).toEqual([old]);
    expect('minutesPerSession' in back[0]).toBe(false);
    expect('generated' in back[0]).toBe(false);
  });
});
