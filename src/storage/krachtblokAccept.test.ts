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
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptKrachtblok, deleteGeneratedTemplate, krachtblokStorageDeps, type KrachtblokAcceptDeps } from './krachtblokAccept';

// Krachtblok-wizard fase 2: Akkoord alles of niets (R12), de gemaakte trainingen overleven een herstart (R16) en een
// oude back-up geeft hetzelfde blok (6.3). Nagemaakte gegevens.

const TODAY = '2026-12-05';
const NOW = '2026-12-05T09:00:00.000Z';
const DRAFT: KrachtblokDraft = { aim: 'kracht', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
const OLD_MODEL: StrengthSettings = { strengthAim: 'hypertrofie', forgeMode: 'slim' };

function concept(existingIds: readonly string[] = []) {
  const preview = draftPreview(DRAFT);
  const templates = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'strength_test', existingIds });
  const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_test', now: NOW });
  return { templates, strategy, strengthModel: draftStrengthModel(OLD_MODEL, DRAFT, strategy.id, TODAY), previousModel: OLD_MODEL };
}

// Een opslag in het geheugen die bij de n-de schrijfactie faalt (een schrijfactie: training, instellingen of het blok).
function memoryStore(failAt?: number) {
  const templates = new Map<string, SessionTemplate>([['tpl_upper_a', { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', durationVariants: { full: 60 } }]]);
  const state: { model: StrengthSettings | undefined; strategies: StrengthProgramStrategy[]; sessions: string[] } = { model: OLD_MODEL, strategies: [], sessions: [] };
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

describe('R12: Akkoord mislukt halverwege, er staat geen half blok', () => {
  it('alles lukt: trainingen, instellingen en het blok', async () => {
    const store = memoryStore();
    const c = concept();
    expect(await acceptKrachtblok(c, store.deps)).toEqual({ saved: true });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
    expect(store.state.strategies).toEqual([c.strategy]);
  });

  // Drie trainingen, dan de instellingen: schrijfactie 1 tot en met 4. Daar wijst nog niets naar de trainingen.
  for (const failAt of [1, 2, 3, 4]) {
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

  // Warden fase 2: gooit het blok, dan kan het al geschreven zijn. Niets verwijderen, eerlijk half.
  it('het blok schrijft eerst en gooit dan: niets verwijderd, een half resultaat', async () => {
    const store = memoryStore();
    const c = concept();
    store.deps.activate = async (s) => {
      store.state.strategies.push(s);
      throw new Error('planning vol');
    };
    expect(await acceptKrachtblok(c, store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
    expect(store.state.strategies).toEqual([c.strategy]);
  });

  it('refresh gooit nadat blok en planning geschreven zijn: niets verwijderd, een half resultaat', async () => {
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
    expect(await acceptKrachtblok(c, store.deps)).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect(store.state.sessions).toEqual([`ps_${c.templates[0].id}`]);
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
    expect(store.state.model).toEqual(c.strengthModel);
  });

  it('een tussentijdse wijziging van de instellingen blijft staan bij terugzetten', async () => {
    const store = memoryStore();
    store.deps.activate = async () => {
      store.state.model = { ...store.state.model, strengthAim: 'fitheid', forgeMode: 'vast' };
      return false;
    };
    const c = concept();
    expect((await acceptKrachtblok(c, store.deps)).saved).toBe(false);
    // Het doel veranderde ondertussen en blijft; forgePlan van dit Akkoord gaat terug (OLD_MODEL had er geen).
    expect(store.state.model).toEqual({ strengthAim: 'fitheid', forgeMode: 'vast' });
  });

  it('een training die niet gemaakt is schrijft en verwijdert het nooit', async () => {
    const store = memoryStore();
    const c = concept();
    const deleted: string[] = [];
    store.deps.deleteTemplate = async (id) => {
      deleted.push(id);
    };
    const own = { ...c.templates[0], id: 'tpl_upper_a', name: 'Iets anders' };
    expect(await acceptKrachtblok({ ...c, templates: [own, ...c.templates.slice(1)] }, store.deps)).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    expect(store.templates.get('tpl_upper_a')!.name).toBe('Bovenlichaam A');
    expect(deleted).toEqual([]);
    await expect(deleteGeneratedTemplate('tpl_upper_a')).rejects.toThrow();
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
      deleteTemplate: deleteGeneratedTemplate,
      readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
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

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('E3.7: Akkoord heeft een tijdsgrens', () => {
  it('I-350: een late stap van Akkoord A zet na het slagen van Akkoord B nooit de keuze van B terug', async () => {
    const store = memoryStore();
    const a = concept();
    const hang = deferred();
    const write = store.deps.writeStrengthModel;
    let n = 0;
    store.deps.writeStrengthModel = async (m) => {
      await write(m);
      if (++n === 1) await hang.promise;
    };
    expect((await acceptKrachtblok(a, store.deps, { timeoutMs: 20 })).saved).toBe(false);

    const draftB: KrachtblokDraft = { ...DRAFT, levels: { borst: 'meer' } };
    const templatesB = draftTemplates({ draft: draftB, week: draftPreview(draftB).week, blockId: 'strength_b', existingIds: [] });
    const strategyB = draftStrategy({ draft: draftB, current: undefined, over: false, templateIds: templatesB.map((t) => t.id), today: TODAY, id: 'strength_b', now: NOW });
    const before = store.state.model;
    const modelB = draftStrengthModel(before, draftB, strategyB.id, TODAY);
    expect((await acceptKrachtblok({ templates: templatesB, strategy: strategyB, strengthModel: modelB, previousModel: before }, store.deps)).saved).toBe(true);
    const afterB = structuredClone(store.state.model);
    expect(afterB?.forgePlan?.strength_b?.focus).toBeDefined();

    hang.resolve();
    await new Promise((r) => setTimeout(r, 30));
    expect(store.state.model).toEqual(afterB);
  });

  it('een training die hangt: na de grens niets meer, en komt hij later toch, dan gaat hij weg', async () => {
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
    expect(await acceptKrachtblok(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_PENDING });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    hang.resolve();
    await vi.waitFor(() => expect(store.templates.has(c.templates[1].id)).toBe(false));
    await new Promise((r) => setTimeout(r, 10));
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(activated).toBe(false);
    expect(store.state.model).toEqual(OLD_MODEL);
  });

  it('de instellingen hangen: komen ze later toch, dan gaan ze terug', async () => {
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
    // Lookout fase 5: het terugzetten loopt nog, dus niet 'Er is niets veranderd'.
    expect(await acceptKrachtblok(concept(), store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_PENDING });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    hang.resolve();
    await vi.waitFor(() => expect(store.state.model).toEqual(OLD_MODEL));
    expect(store.state.strategies).toEqual([]);
  });

  it('het blok hangt: een half resultaat, niets verwijderd', async () => {
    const store = memoryStore();
    const c = concept();
    store.deps.activate = () => new Promise<boolean>(() => {});
    expect(await acceptKrachtblok(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: false, note: ACCEPT_FAILED_HALF });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a', ...c.templates.map((t) => t.id)]);
  });

  // Lookout fase 5: het lezen van de instellingen staat ook onder de grens.
  it('de lees hangt: na de grens een uitkomst, niets geschreven, trainingen weg', async () => {
    const store = memoryStore();
    store.deps.readStrengthModel = () => new Promise(() => {});
    const c = concept();
    expect(await acceptKrachtblok(c, store.deps, { timeoutMs: 20 })).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    expect([...store.templates.keys()]).toEqual(['tpl_upper_a']);
    expect(store.state.model).toEqual(OLD_MODEL);
    expect(store.state.strategies).toEqual([]);
  });

  // Warden fase 5: forgePlan draagt historie; een blok dat dit Akkoord niet raakt blijft zoals het in de opslag staat.
  it('forgePlan: een lichte week die intussen in de opslag kwam blijft staan', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_other: { lightWeeks: [light] } } };
    const c = concept();
    expect((await acceptKrachtblok(c, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_other?.lightWeeks).toEqual([light]);
    expect(store.state.model?.forgePlan?.strength_test).toEqual(c.strengthModel.forgePlan?.strength_test);
  });

  // Warden fase 5 (tweede ronde): de wizard zet nadruk op het lopende blok terwijl de opslag intussen een lichte week
  // voor datzelfde blok kreeg. Alleen `focus` gaat over wat er vers staat; lightWeeks en lightAsked blijven.
  it('forgePlan: nadruk op het lopende blok laat een intussen geschreven lichte week van dat blok staan', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW, undoneAt: '2026-12-08T10:00:00.000Z' };
    const before: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' } } } };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' }, lightWeeks: [light], lightAsked: '2026-12-06' } } };
    // Het concept zag de lichte week niet: de nadruk verandert, zonder lightWeeks en lightAsked.
    const after: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['chest'], from: TODAY } } } };
    const c = concept();
    expect((await acceptKrachtblok({ templates: [], strategy: c.strategy, strengthModel: after, previousModel: before }, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_run).toEqual({ focus: { muscles: ['chest'], from: TODAY }, lightWeeks: [light], lightAsked: '2026-12-06' });
  });

  it('forgePlan: een blok dat het concept weghaalt houdt zijn historie', async () => {
    const store = memoryStore();
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: NOW };
    const before: StrengthSettings = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' } } } };
    store.state.model = { ...OLD_MODEL, forgePlan: { strength_run: { focus: { muscles: ['lats'], from: '2026-11-01' }, lightWeeks: [light] } } };
    const c = concept();
    expect((await acceptKrachtblok({ templates: [], strategy: c.strategy, strengthModel: OLD_MODEL, previousModel: before }, store.deps)).saved).toBe(true);
    expect(store.state.model?.forgePlan?.strength_run).toEqual({ lightWeeks: [light] });
  });

  it('met een change-functie: draait op wat vers in de opslag staat', async () => {
    const store = memoryStore();
    store.state.model = { ...OLD_MODEL, forgeMode: 'vast' };
    const c = concept();
    const result = await acceptKrachtblok({ templates: [], strategy: c.strategy, change: (fresh) => ({ ...(fresh ?? {}), strengthAim: 'kracht' }) }, store.deps);
    expect(result.saved).toBe(true);
    expect(store.state.model).toEqual({ strengthAim: 'kracht', forgeMode: 'vast' });
  });
});

// Een training verwijderen mag alleen bij het terugzetten van een mislukt Akkoord: de enige aanroep van
// SessionTemplatesRepo.delete staat in deleteGeneratedTemplate, die alleen een tpl_kb_-id aanneemt.
const SOURCES = import.meta.glob<string>('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

describe('scan: een training verwijderen', () => {
  it('SessionTemplatesRepo.delete wordt buiten tests alleen in deleteGeneratedTemplate aangeroepen', () => {
    const calls = Object.entries(SOURCES)
      .filter(([p]) => !/\.test\.tsx?$/.test(p))
      .flatMap(([p, text]) => [...text.matchAll(/SessionTemplatesRepo\.delete\(/g)].map(() => p));
    expect(calls).toEqual(['./krachtblokAccept.ts']);
    const src = SOURCES['./krachtblokAccept.ts'];
    const fn = src.slice(src.indexOf('export async function deleteGeneratedTemplate'));
    expect(fn.slice(0, fn.indexOf('\n}'))).toMatch(/if \(!isGeneratedTemplateId\(id\)\) throw[\s\S]*SessionTemplatesRepo\.delete\(id\)/);
  });
});

describe('F: je doel gaat via updateSettings', () => {
  it('krachtblokStorageDeps schrijft het doel via updateSettings en leest het uit de opslag', async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: OLD_MODEL });
    const patches: unknown[] = [];
    const deps = krachtblokStorageDeps({
      updateSettings: async (patch) => {
        patches.push(patch);
        return SettingsRepo.set(patch);
      },
      activate: async () => false,
    });
    const c = concept();
    expect(await acceptKrachtblok(c, deps)).toEqual({ saved: false, undone: true, note: ACCEPT_FAILED });
    // Heen en terug, allebei via updateSettings; terug naar hoe het was.
    expect(patches).toEqual([{ strengthModel: c.strengthModel }, { strengthModel: OLD_MODEL }]);
    expect((await SettingsRepo.get()).strengthModel).toEqual(OLD_MODEL);
    for (const t of c.templates) expect((await SessionTemplatesRepo.getAll()).some((x) => x.id === t.id)).toBe(false);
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

describe('I-385: de opbouw hoort bij het Akkoord, de getikte weken zijn historie', () => {
  it('de opbouw gaat mee, rampFull komt altijd uit de opslag', async () => {
    const { mergeForgePlan } = await import('./krachtblokAccept');
    const ramp = { from: '2026-12-07', start: { chest: 4 }, full: { chest: 10 }, at: NOW };
    const fresh = { blok: { rampFull: ['2026-11-30'] } };
    const before = { blok: { rampFull: [] } };
    const after = { blok: { ramp, rampFull: [] } };
    expect(mergeForgePlan(fresh, before, after)).toEqual({ blok: { rampFull: ['2026-11-30'], ramp } });
  });
});
