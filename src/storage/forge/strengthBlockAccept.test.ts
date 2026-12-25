import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, type StrengthBlockDraft } from '../../engine/forge/program/strengthBlockDraft';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { SessionTemplate } from '../../models/training';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { runBootMigrations } from '../core/bootMigrations';
import { ensureDefaultTemplates, MetaRepo, seedIfEmpty, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, syncTemplateAndScheduleDefinitions, wipeAllData } from '../core/database';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptStrengthBlock, deleteGeneratedTemplate, strengthBlockStorageDeps, type StrengthBlockAcceptDeps } from './strengthBlockAccept';

const TODAY = '2026-12-05';
const NOW = '2026-12-05T09:00:00.000Z';
const DRAFT: StrengthBlockDraft = { aim: 'kracht', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
const OLD_MODEL: StrengthSettings = { strengthAim: 'hypertrofie', forgeMode: 'slim' };

function concept(existingIds: readonly string[] = []) {
  const preview = draftPreview(DRAFT);
  const templates = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'strength_test', existingIds });
  const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_test', now: NOW });
  return { templates, strategy, strengthModel: draftStrengthModel(OLD_MODEL, DRAFT, strategy.id, TODAY), previousModel: OLD_MODEL };
}

// Fails at the nth write; a write is a training, the settings or the block.
function memoryStore(failAt?: number) {
  const templates = new Map<string, SessionTemplate>([['tpl_upper_a', { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', durationVariants: { full: 60 } }]]);
  const state: { model: StrengthSettings | undefined; strategies: StrengthProgramStrategy[]; sessions: string[] } = { model: OLD_MODEL, strategies: [], sessions: [] };
  let writes = 0;
  const write = () => {
    writes++;
    if (failAt !== undefined && writes === failAt) throw new Error('opslag vol');
  };
  const deps: StrengthBlockAcceptDeps = {
    putTemplate: async (t) => {
      write();
      templates.set(t.id, t);
    },
    deleteTemplate: async (id) => {
      templates.delete(id);
    },
    readStrengthModel: async () => state.model,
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

describe('Akkoord fails halfway, there is no half block', () => {
  it('all succeeds: trainings, settings and the block', async () => {
    const store = memoryStore();
    const c = concept();
    expect(await acceptStrengthBlock(c, store.deps)).toEqual({ saved: true });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
    expect(store.state.strategies).toEqual([c.strategy]);
  });

  // Three trainings and then the settings are writes 1 to 4. Nothing points at the trainings yet.
  for (const failAt of [1, 2, 3, 4]) {
    it(`storage fails at write ${failAt}: everything back as it was`, async () => {
      const store = memoryStore(failAt);
      const result = await acceptStrengthBlock(concept(), store.deps);
      expect(result).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
      expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
      expect(store.state.model).toEqual(OLD_MODEL);
      expect(store.state.strategies).toEqual([]);
    });
  }

  it('the block refuses (false): everything back', async () => {
    const store = memoryStore();
    store.deps.activate = async () => false;
    expect((await acceptStrengthBlock(concept(), store.deps)).saved).toBe(false);
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(store.state.model).toEqual(OLD_MODEL);
  });

  it('if restoring fails, the outcome says so', async () => {
    const store = memoryStore();
    store.deps.activate = async () => false;
    store.deps.deleteTemplate = async () => {
      throw new Error('weg');
    };
    expect(await acceptStrengthBlock(concept(), store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
  });

  it('the block writes first and then throws: nothing removed, a half result', async () => {
    const store = memoryStore();
    const c = concept();
    store.deps.activate = async (s) => {
      store.state.strategies.push(s);
      throw new Error('planning vol');
    };
    expect(await acceptStrengthBlock(c, store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
    expect(store.state.strategies).toEqual([c.strategy]);
  });

  it('refresh throws after block and planning are written: nothing removed, a half result', async () => {
    const store = memoryStore();
    const c = concept();
    const refresh = async () => {
      throw new Error('verversen mislukt');
    };
    store.deps.activate = async (s) => {
      store.state.strategies.push(s);
      store.state.sessions.push(`ps_${c.templates[0].id}`);
      await refresh();
      return true;
    };
    expect(await acceptStrengthBlock(c, store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect(store.state.sessions).toEqual([`ps_${c.templates[0].id}`]);
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
  });

  it('a change to the settings in between stays on restoring', async () => {
    const store = memoryStore();
    store.deps.activate = async () => {
      store.state.model = { ...store.state.model, strengthAim: 'fitheid', forgeMode: 'vast' };
      return false;
    };
    const c = concept();
    expect((await acceptStrengthBlock(c, store.deps)).saved).toBe(false);
    // The goal changed in the meantime and stays; the forgePlan of this Akkoord goes back.
    expect(store.state.model).toEqual({ strengthAim: 'fitheid', forgeMode: 'vast' });
  });

  it('a training that was not made is never written or removed', async () => {
    const store = memoryStore();
    const c = concept();
    const deleted: string[] = [];
    store.deps.deleteTemplate = async (id) => {
      deleted.push(id);
    };
    const own = { ...c.templates[0], id: 'tpl_upper_a', name: 'Iets anders' };
    expect(await acceptStrengthBlock({ ...c, templates: [own, ...c.templates.slice(1)] }, store.deps)).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    expect(store.templates.get('tpl_upper_a')!.name).toBe('Bovenlichaam A');
    expect(deleted).toEqual([]);
    await expect(deleteGeneratedTemplate('tpl_upper_a')).rejects.toThrow();
  });

  it('with real storage: an error at the second training leaves no training and no other settings behind', async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: OLD_MODEL });
    const before = (await SessionTemplatesRepo.getAll()).map((t) => t.id);
    let n = 0;
    const deps: StrengthBlockAcceptDeps = {
      putTemplate: async (t) => {
        if (++n === 2) throw new Error('opslag vol');
        await SessionTemplatesRepo.put(t);
      },
      deleteTemplate: deleteGeneratedTemplate,
      readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
      writeStrengthModel: (m) => SettingsRepo.set({ strengthModel: m }),
      activate: async (s) => {
        await StrengthProgramStrategiesRepo.put(s);
        return true;
      },
    };
    expect((await acceptStrengthBlock(concept(), deps)).saved).toBe(false);
    expect((await SessionTemplatesRepo.getAll()).map((t) => t.id)).toEqual(before);
    expect((await SettingsRepo.get()).strengthModel).toEqual(OLD_MODEL);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
  });
});

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('Akkoord has a time limit', () => {
  it('a late step of Akkoord A never restores B\'s choice after Akkoord B succeeded', async () => {
    const store = memoryStore();
    const a = concept();
    const hang = deferred();
    const write = store.deps.writeStrengthModel;
    let n = 0;
    store.deps.writeStrengthModel = async (m) => {
      await write(m);
      if (++n === 1) await hang.promise;
    };
    expect((await acceptStrengthBlock(a, store.deps, { timeoutMs: 20 })).saved).toBe(false);

    const draftB: StrengthBlockDraft = { ...DRAFT, levels: { borst: 'meer' } };
    const templatesB = draftTemplates({ draft: draftB, week: draftPreview(draftB).week, blockId: 'strength_b', existingIds: [] });
    const strategyB = draftStrategy({ draft: draftB, current: undefined, over: false, templateIds: templatesB.map((t) => t.id), today: TODAY, id: 'strength_b', now: NOW });
    const before = store.state.model;
    const modelB = draftStrengthModel(before, draftB, strategyB.id, TODAY);
    expect((await acceptStrengthBlock({ templates: templatesB, strategy: strategyB, strengthModel: modelB, previousModel: before }, store.deps)).saved).toBe(true);
    const afterB = structuredClone(store.state.model);
    expect(afterB?.forgePlan?.strength_b?.focus).toBeDefined();

    hang.resolve();
    await new Promise((r) => setTimeout(r, 30));
    expect(store.state.model).toEqual(afterB);
  });

  it('a training that hangs: after the limit nothing more, and if it comes later anyway, it is removed', async () => {
    const store = memoryStore();
    const c = concept();
    const hang = deferred();
    const put = store.deps.putTemplate;
    let n = 0;
    store.deps.putTemplate = async (t) => {
      if (++n === 2) {
        await hang.promise;
      }
      return put(t);
    };
    let activated = false;
    store.deps.activate = async () => {
      activated = true;
      return true;
    };
    expect(await acceptStrengthBlock(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_PENDING });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    hang.resolve();
    await vi.waitFor(() => expect(store.templates.has(c.templates[1].id)).toBe(false));
    await new Promise((r) => setTimeout(r, 10));
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(activated).toBe(false);
    expect(store.state.model).toEqual(OLD_MODEL);
  });

  it('the settings hang: if they come later anyway, they go back', async () => {
    const store = memoryStore();
    const hang = deferred();
    const write = store.deps.writeStrengthModel;
    let first = true;
    store.deps.writeStrengthModel = async (m) => {
      if (first) {
        first = false;
        await hang.promise;
      }
      return write(m);
    };
    // Putting back still runs, so the text cannot be 'Er is niets veranderd'.
    expect(await acceptStrengthBlock(concept(), store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_PENDING });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    hang.resolve();
    await vi.waitFor(() => expect(store.state.model).toEqual(OLD_MODEL));
    expect(store.state.strategies).toEqual([]);
  });

  it('the block hangs: a half result, nothing removed', async () => {
    const store = memoryStore();
    const c = concept();
    store.deps.activate = () => new Promise<boolean>(() => {});
    expect(await acceptStrengthBlock(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
  });

  it('the read hangs: after the limit an outcome, nothing written, trainings gone', async () => {
    const store = memoryStore();
    store.deps.readStrengthModel = () => new Promise(() => {});
    const c = concept();
    expect(await acceptStrengthBlock(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(store.state.model).toEqual(OLD_MODEL);
    expect(store.state.strategies).toEqual([]);
  });

  it('forgePlan: a light week that came into storage meanwhile stays', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_other: { lightWeeks: [light] } } };
    const c = concept();
    expect((await acceptStrengthBlock(c, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_other?.lightWeeks).toEqual([light]);
    expect(store.state.model?.forgePlan?.strength_test).toEqual(c.strengthModel.forgePlan?.strength_test);
  });

  // The wizard puts emphasis on the running block while the storage got a light week for it. Only `focus` goes over
  // what is stored.
  it('forgePlan: focus on the running block leaves a light week of that block written meanwhile', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW, undoneAt: '2026-12-08T10:00:00.000Z' };
    const before: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' } } } };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' }, lightWeeks: [light], lightAsked: '2026-12-06' } } };
    // The draft did not see the light week.
    const after: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['chest'], from: TODAY } } } };
    const c = concept();
    expect((await acceptStrengthBlock({ templates: [], strategy: c.strategy, strengthModel: after, previousModel: before }, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_run).toEqual({ focus: { muscles: ['chest'], from: TODAY }, lightWeeks: [light], lightAsked: '2026-12-06' });
  });

  it('forgePlan: a block that removes the draft keeps its history', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW };
    const before: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' } } } };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' }, lightWeeks: [light] } } };
    const c = concept();
    expect((await acceptStrengthBlock({ templates: [], strategy: c.strategy, strengthModel: OLD_MODEL, previousModel: before }, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_run).toEqual({ lightWeeks: [light] });
  });

  it('with a change function: runs on what is fresh in storage', async () => {
    const store = memoryStore();
    store.state.model = { ...OLD_MODEL, forgeMode: 'vast' };
    const c = concept();
    const result = await acceptStrengthBlock({ templates: [], strategy: c.strategy, change: (fresh) => ({ ...(fresh ?? {}), strengthAim: 'kracht' }) }, store.deps);
    expect(result.saved).toBe(true);
    expect(store.state.model).toEqual({ strengthAim: 'kracht', forgeMode: 'vast' });
  });
});

// The only call of SessionTemplatesRepo.delete stands in deleteGeneratedTemplate, which accepts only a tpl_kb_ id.
const SOURCES = import.meta.glob<string>('../../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

describe('scan: removing a training', () => {
  it('SessionTemplatesRepo.delete is only called in deleteGeneratedTemplate outside tests', () => {
    const calls = Object.entries(SOURCES)
      .filter(([p]) => !/\.test\.tsx?$/.test(p))
      .flatMap(([p, text]) => [...text.matchAll(/SessionTemplatesRepo\.delete\(/g)].map(() => p));
    expect(calls).toEqual(['./strengthBlockAccept.ts']);
    const src = SOURCES['./strengthBlockAccept.ts'];
    const fn = src.slice(src.indexOf('export async function deleteGeneratedTemplate'));
    expect(fn.slice(0, fn.indexOf('\n}'))).toMatch(/if \(!isGeneratedTemplateId\(id\)\) throw[\s\S]*SessionTemplatesRepo\.delete\(id\)/);
  });
});

describe('F: your goal goes via updateSettings', () => {
  it('strengthBlockStorageDeps writes the goal via updateSettings and reads it from storage', async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: OLD_MODEL });
    const patches: unknown[] = [];
    const deps = strengthBlockStorageDeps({
      updateSettings: async (patch) => {
        patches.push(patch);
        return SettingsRepo.set(patch);
      },
      activate: async () => false,
    });
    const c = concept();
    expect(await acceptStrengthBlock(c, deps)).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    expect(patches).toEqual([{ strengthModel: c.strengthModel }, { strengthModel: OLD_MODEL }]);
    expect((await SettingsRepo.get()).strengthModel).toEqual(OLD_MODEL);
    for (const t of c.templates) expect((await SessionTemplatesRepo.getAll()).some((x) => x.id === t.id)).toBe(false);
  });
});

describe('the trainings made survive a restart', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('after seedIfEmpty, the start with a new version, ensureDefaultTemplates and new content of the templates', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-kb-1', seedProgram: true });
    const c = concept((await SessionTemplatesRepo.getAll()).map((t) => t.id));
    for (const t of c.templates) await SessionTemplatesRepo.put(t);
    await StrengthProgramStrategiesRepo.put(c.strategy);

    await seedIfEmpty();
    await runBootMigrations({ build: 'test-kb-2', seedProgram: true });
    await ensureDefaultTemplates();
    // A new version of the built-in templates writes them all again.
    await MetaRepo.set('scheduleVersion', 0);
    await syncTemplateAndScheduleDefinitions();

    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const t of c.templates) expect(byId.get(t.id)).toEqual(t);
    expect((await StrengthProgramStrategiesRepo.getAll()).find((s) => s.id === c.strategy.id)).toEqual(c.strategy);
  });
});

describe('6.3: the back-up', () => {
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

  it('a new block with made trainings goes there and back', async () => {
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

  it('an old strategy without the new fields stays the same block', async () => {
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

describe('the build belongs to the Akkoord, the ticked weeks are history', () => {
  it('the build comes along, rampFull always comes from storage', async () => {
    const { mergeForgePlan } = await import('./strengthBlockAccept');
    const ramp = { from: '2026-12-07', start: { chest: 4 }, full: { chest: 10 }, at: NOW };
    const fresh = { blok: { rampFull: ['2026-11-30'] } };
    const before = { blok: { rampFull: [] } };
    const after = { blok: { ramp, rampFull: [] } };
    expect(mergeForgePlan(fresh, before, after)).toEqual({ blok: { rampFull: ['2026-11-30'], ramp } });
  });
});
