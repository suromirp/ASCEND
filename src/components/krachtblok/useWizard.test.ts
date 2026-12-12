// @vitest-environment happy-dom
// ASCEND: useWizard echt gerenderd (renderHook), met een nagemaakte app-stand. Na Akkoord blijft de pagina gemonteerd:
// de terugknop naar stap 5 mag dan geen oud concept tonen, en een tweede Nieuw blok krijgt een eigen id (Warden
// hercontrole fase 3). Nagemaakte invoer.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { SessionTemplate } from '../../models/training';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import { DEFAULT_SETTINGS } from '../../storage/databaseSettings';
import type { StrengthSettings } from '../../engine/strengthSettings';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft } from '../../engine/krachtblokDraft';
import type { KrachtblokAcceptInput } from '../../storage/krachtblokAccept';
import { CONCEPT_KEY, conceptBase, hasConcept, saveConcept } from '../../utils/krachtblokConcept';

interface FakeApp {
  strategies: StrengthProgramStrategy[];
  templates: SessionTemplate[];
  model: StrengthSettings | undefined;
}
const app = vi.hoisted(() => ({ state: undefined as unknown as FakeApp, fail: false, gate: undefined as Promise<void> | undefined, stored: undefined as StrengthProgramStrategy[] | undefined }));

// Akkoord zoals de opslag het doet, zonder IndexedDB: het blok wordt het blok van nu, een ander blok is voorbij.
function applyAccept(input: KrachtblokAcceptInput): void {
  const s = app.state;
  const others = s.strategies.filter((x) => x.id !== input.strategy.id).map((x) => ({ ...x, status: 'completed' as const }));
  app.state = {
    strategies: [...others, { ...input.strategy, status: 'active' }],
    templates: [...s.templates.filter((t) => !input.templates.some((n) => n.id === t.id)), ...input.templates],
    model: input.strengthModel,
  };
}

vi.mock('../../storage/krachtblokAccept', async (original) => {
  const real = await original<typeof import('../../storage/krachtblokAccept')>();
  return {
    ...real,
    acceptKrachtblok: async (input: KrachtblokAcceptInput) => {
      if (app.gate) await app.gate;
      if (app.fail) return { saved: false, undone: false, note: real.ACCEPT_FAILED_HALF };
      applyAccept(input);
      return { saved: true };
    },
  };
});

// Het blok zoals de opslag het na Akkoord heeft (bij samenvoegen een ander id dan het voorstel).
vi.mock('../../storage/database', async (original) => {
  const real = await original<typeof import('../../storage/database')>();
  return { ...real, StrengthProgramStrategiesRepo: { ...real.StrengthProgramStrategiesRepo, getAll: async () => app.stored ?? app.state.strategies } };
});

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings: { ...DEFAULT_SETTINGS, strengthModel: app.state.model },
    templates: app.state.templates,
    plannedSessions: [],
    sessionLogs: [],
    goalEngineConfig: DEFAULT_GOAL_ENGINE_CONFIG,
    goalOverviews: [],
    program: undefined,
    strengthProgramStrategies: app.state.strategies,
    activateStrengthProgram: async () => true,
    updateSettings: async () => undefined,
    loading: false,
    bootError: null,
    refresh: async () => undefined,
  }),
}));

const { useWizard } = await import('./useWizard');

const TODAY = '2026-12-09';
const DRAFT: KrachtblokDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} };

// Een lopend blok dat de wizard zelf gemaakt heeft.
function startWith(draft: KrachtblokDraft): StrengthProgramStrategy {
  const preview = draftPreview(draft, {});
  const made = draftTemplates({ draft, week: preview.week, blockId: 'strength_a', existingIds: [] });
  const layout = resolveLayout(draft, {});
  const block = draftStrategy({ draft, current: undefined, over: true, templateIds: made.map((t) => t.id), today: TODAY, id: 'strength_a', now: `${TODAY}T08:00:00.000Z`, ...(layout ? { layout } : {}) });
  app.state = { strategies: [block], templates: made, model: draftStrengthModel(undefined, draft, block.id, TODAY) };
  return block;
}

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  sessionStorage.clear();
  app.fail = false;
  app.gate = undefined;
  app.stored = undefined;
});

describe('useWizard na Akkoord (terugknop naar stap 5)', () => {
  it('Dit blok aanpassen met een herladen concept: daarna geen oud concept, niets bewaard en Akkoord uit', async () => {
    const block = startWith(DRAFT);
    // Een bewaard concept van dit blok, zoals na herladen.
    saveConcept({ draft: { ...DRAFT, minutes: 45 }, notes: [] }, conceptBase(block.id));
    const { result, rerender } = renderHook(() => useWizard());
    expect(result.current.draft?.minutes).toBe(45);

    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 75 }, 'adjust'));
    expect(result.current.canAccept).toBe(true);
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome?.saved).toBe(true);
    rerender();

    // Terug naar stap 5: het blok van nu, met 75 minuten; niet het herladen concept van 45.
    expect(result.current.strategy?.id).toBe(block.id);
    expect(result.current.draft?.minutes).toBe(75);
    expect(result.current.changed).toBe(false);
    expect(result.current.canAccept).toBe(false);
    expect(hasConcept(conceptBase(block.id))).toBe(false);
    expect(sessionStorage.getItem(CONCEPT_KEY)).toBeNull();
  });

  it('twee keer Nieuw blok starten: het tweede blok krijgt een eigen id en overschrijft het eerste niet', async () => {
    startWith(DRAFT);
    const { result, rerender } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }, 'new'));
    await act(async () => { await result.current.accept(); });
    rerender();
    const first = result.current.strategy?.id as string;
    expect(first).not.toBe('strength_a');
    expect(result.current.changed).toBe(false);

    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 75 }, 'new'));
    expect(result.current.proposal?.strategy.id).not.toBe(first);
    await act(async () => { await result.current.accept(); });
    rerender();
    expect(app.state.strategies.find((s) => s.id === first)?.status).toBe('completed');
    expect(result.current.strategy?.id).not.toBe(first);
  });

  it('half mislukt: Akkoord blijft uit tot de pagina opnieuw opent, en de pagina zegt niet dat er niets verandert', async () => {
    startWith(DRAFT);
    const { result, unmount } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }, 'adjust'));
    app.fail = true;
    await act(async () => { await result.current.accept(); });
    expect(result.current.changed).toBe(true);
    expect(result.current.canAccept).toBe(false);
    unmount();
    app.fail = false;
    const again = renderHook(() => useWizard());
    // Het concept staat nog in sessionStorage; opnieuw geopend mag Akkoord weer.
    expect(again.result.current.draft?.minutes).toBe(45);
    expect(again.result.current.canAccept).toBe(true);
  });

  it('de startregel van een blok met zes trainingen blijft na een keuze die aantal en opzet niet raakt', () => {
    const block = startWith({ ...DRAFT, days: 5 });
    app.state = { ...app.state, strategies: [{ ...block, sessionsPerWeek: 6 }] };
    const { result } = renderHook(() => useWizard());
    const line = 'Je traint nu 6 keer. Vijf is het meeste voor een blok.';
    expect(result.current.concept?.notes).toContain(line);
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }));
    expect(result.current.concept?.notes).toContain(line);
    expect(result.current.canAccept).toBe(true);
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), days: 4 }));
    expect(result.current.concept?.notes).not.toContain(line);
  });
});

describe('I-350: tweede Akkoord en samenvoegen', () => {
  it('twee keer accept() voor de volgende render: de tweede is stil en er komt een blok', async () => {
    startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }, 'new'));
    let release: () => void = () => undefined;
    app.gate = new Promise<void>((r) => { release = r; });
    const outcomes: Awaited<ReturnType<typeof result.current.accept>>[] = [];
    await act(async () => {
      const first = result.current.accept();
      const second = result.current.accept();
      outcomes.push(await second);
      release();
      outcomes.push(await first);
    });
    expect(outcomes[0]).toEqual({ saved: false, note: '', silent: true });
    expect(outcomes[1].saved).toBe(true);
  });

  it('merged gaat naar Klaar als het opgeslagen blok een ander id heeft dan het voorstel', async () => {
    const block = startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }, 'new'));
    app.stored = [{ ...block, id: 'strength_eerder' }];
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome).toMatchObject({ saved: true, merged: true, newBlock: false, blockId: 'strength_eerder' });
  });

  it('zonder samenvoegen is merged false', async () => {
    startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as KrachtblokDraft), minutes: 45 }, 'new'));
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome).toMatchObject({ saved: true, merged: false, newBlock: true });
  });
});
