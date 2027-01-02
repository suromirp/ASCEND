// @vitest-environment happy-dom
// The page stays mounted after Akkoord: going back to step 5 may not show the old draft, and a second Nieuw blok gets
// its own id.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { DEFAULT_GOAL_ENGINE_CONFIG, type Weekday } from '../../../models/goalEngineConfig';
import { DEFAULT_SETTINGS } from '../../../storage/settings/databaseSettings';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type StrengthBlockDraft } from '../../../engine/forge/program/strengthBlockDraft';
import type { StrengthBlockAcceptInput } from '../../../storage/forge/strengthBlockAccept';
import { activeRampRow } from '../../../engine/forge/program/strengthRamp';
import { strengthBlockText } from '../../../text/strengthBlock';
import { addDays } from '../../../utils/dates';
import { CONCEPT_KEY, conceptBase, hasConcept, saveConcept } from '../../../utils/strengthBlockConcept';

interface FakeApp {
  strategies: StrengthProgramStrategy[];
  templates: SessionTemplate[];
  model: StrengthSettings | undefined;
  planned?: PlannedSession[];
  allowedDays?: Weekday[];
}
const app = vi.hoisted(() => ({ state: undefined as unknown as FakeApp, fail: false, gate: undefined as Promise<void> | undefined, stored: undefined as StrengthProgramStrategy[] | undefined }));

// Akkoord as the storage does it, without IndexedDB: the block becomes the present one and any other is over.
function applyAccept(input: StrengthBlockAcceptInput): void {
  const s = app.state;
  const others = s.strategies.filter((x) => x.id !== input.strategy.id).map((x) => ({ ...x, status: 'completed' as const }));
  app.state = {
    strategies: [...others, { ...input.strategy, status: 'active' }],
    templates: [...s.templates.filter((t) => !input.templates.some((n) => n.id === t.id)), ...input.templates],
    model: input.strengthModel,
  };
}

vi.mock('../../../storage/forge/strengthBlockAccept', async (original) => {
  const real = await original<typeof import('../../../storage/forge/strengthBlockAccept')>();
  return {
    ...real,
    acceptStrengthBlock: async (input: StrengthBlockAcceptInput) => {
      if (app.gate) await app.gate;
      if (app.fail) return { saved: false, undone: false, note: real.ACCEPT_FAILED_HALF };
      applyAccept(input);
      return { saved: true };
    },
  };
});

// The block as stored after Akkoord; a merge gives another id than the proposal.
vi.mock('../../../storage/core/database', async (original) => {
  const real = await original<typeof import('../../../storage/core/database')>();
  return { ...real, StrengthProgramStrategiesRepo: { ...real.StrengthProgramStrategiesRepo, getAll: async () => app.stored ?? app.state.strategies } };
});

const NONE: PlannedSession[] = [];
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings: { ...DEFAULT_SETTINGS, strengthModel: app.state.model },
    templates: app.state.templates,
    plannedSessions: app.state.planned ?? NONE,
    sessionLogs: [],
    goalEngineConfig: app.state.allowedDays ? { ...DEFAULT_GOAL_ENGINE_CONFIG, availability: { ...DEFAULT_GOAL_ENGINE_CONFIG.availability, allowedDays: app.state.allowedDays } } : DEFAULT_GOAL_ENGINE_CONFIG,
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
const { moreDaysDraft } = await import('../../../engine/forge/program/strengthBlockWizard/wizardFocus');

const TODAY = '2026-12-09';
const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} };

// A running block that the wizard made itself.
function startWith(draft: StrengthBlockDraft): StrengthProgramStrategy {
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

describe('useWizard after Akkoord (back button to step 5)', () => {
  it('Dit blok aanpassen with a reloaded draft: afterwards no old draft, nothing kept and Akkoord off', async () => {
    const block = startWith(DRAFT);
    // A kept draft of this block, as after a reload.
    saveConcept({ draft: { ...DRAFT, minutes: 45 }, notes: [] }, conceptBase(block.id));
    const { result, rerender } = renderHook(() => useWizard());
    expect(result.current.draft?.minutes).toBe(45);

    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 75 }, 'adjust'));
    expect(result.current.canAccept).toBe(true);
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome?.saved).toBe(true);
    rerender();

    // Back at step 5: the present block of 75 minutes, not the reloaded draft of 45.
    expect(result.current.strategy?.id).toBe(block.id);
    expect(result.current.draft?.minutes).toBe(75);
    expect(result.current.changed).toBe(false);
    expect(result.current.canAccept).toBe(false);
    expect(hasConcept(conceptBase(block.id))).toBe(false);
    expect(sessionStorage.getItem(CONCEPT_KEY)).toBeNull();
  });

  it('starting Nieuw blok twice: the second block gets its own id and does not overwrite the first', async () => {
    startWith(DRAFT);
    const { result, rerender } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'new'));
    await act(async () => { await result.current.accept(); });
    rerender();
    const first = result.current.strategy?.id as string;
    expect(first).not.toBe('strength_a');
    expect(result.current.changed).toBe(false);

    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 75 }, 'new'));
    expect(result.current.proposal?.strategy.id).not.toBe(first);
    await act(async () => { await result.current.accept(); });
    rerender();
    expect(app.state.strategies.find((s) => s.id === first)?.status).toBe('completed');
    expect(result.current.strategy?.id).not.toBe(first);
  });

  it('half failed: Akkoord stays off until the page opens again, and the page does not say that nothing changes', async () => {
    startWith(DRAFT);
    const { result, unmount } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'adjust'));
    app.fail = true;
    await act(async () => { await result.current.accept(); });
    expect(result.current.changed).toBe(true);
    expect(result.current.canAccept).toBe(false);
    unmount();
    app.fail = false;
    const again = renderHook(() => useWizard());
    // The draft is still in sessionStorage; on opening again Akkoord may be used again.
    expect(again.result.current.draft?.minutes).toBe(45);
    expect(again.result.current.canAccept).toBe(true);
  });

  it('a new block keeps the running build-up for the old trainings until it starts', () => {
    const block = startWith(DRAFT);
    const ramp = { from: '2026-12-07', start: { chest: 4 }, full: { chest: 12 }, at: '2026-12-07T09:00:00.000Z' };
    app.state = { ...app.state, model: { ...app.state.model, forgePlan: { [block.id]: { ...app.state.model?.forgePlan?.[block.id], ramp } } } };
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'new'));
    const next = result.current.proposal;
    expect(next?.strategy.startDate).toBe('2026-12-21');
    expect(next?.strengthModel.forgePlan?.[next.strategy.id].rampKept).toEqual({ until: '2026-12-21', ramp });
  });

  it('the length of a new block never becomes that of the running one', () => {
    for (const length of [{ plannedBlockWeeks: 28, plannedEndDate: '2027-06-13' }, { plannedBlockWeeks: undefined, plannedEndDate: undefined }]) {
      sessionStorage.clear();
      const block = startWith(DRAFT);
      app.state = { ...app.state, strategies: [{ ...block, startDate: '2026-11-29', ...length }] };
      const { result, unmount } = renderHook(() => useWizard());
      const minutes = (n: number) => act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: n }));
      act(() => result.current.setBlockChoice('new'));
      expect(result.current.draft?.weeks).toBe(8);
      minutes(45);
      expect(result.current.proposal?.strategy).toMatchObject({ plannedBlockWeeks: 8, startDate: '2026-12-21', plannedEndDate: '2027-02-15' });
      act(() => result.current.setBlockChoice('adjust'));
      expect(result.current.canAccept).toBe(true);
      expect(result.current.proposal?.strategy.plannedBlockWeeks).toBe(length.plannedBlockWeeks);
      expect(result.current.proposal?.strategy.plannedEndDate).toBe(length.plannedEndDate);
      unmount();
    }
  });

  it('the start line of a block with six trainings stays after a choice that does not touch number and setup', () => {
    const block = startWith({ ...DRAFT, days: 5 });
    app.state = { ...app.state, strategies: [{ ...block, sessionsPerWeek: 6 }] };
    const { result } = renderHook(() => useWizard());
    const line = 'Je traint nu 6 keer. Vijf is het meeste voor een blok.';
    expect(result.current.concept?.notes).toContain(line);
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }));
    expect(result.current.concept?.notes).toContain(line);
    expect(result.current.canAccept).toBe(true);
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), days: 4 }));
    expect(result.current.concept?.notes).not.toContain(line);
  });
});

describe('adjusting a block with a fixed number of sets', () => {
  const fixedRow = { kind: 'vast' as const, weekStart: '2026-12-07', at: `${TODAY}T09:00:00.000Z`, sets: 9 };
  const fix = (own = true) => {
    const block = startWith(DRAFT);
    if (own) {
      const ids = app.state.templates.map((_, i) => `own_${i + 1}`);
      app.state.templates = app.state.templates.map((t, i) => ({ ...t, id: ids[i] }));
      app.state.strategies = app.state.strategies.map((x) => ({ ...x, sessionTemplateIds: ids, generated: false }));
    }
    const plan = app.state.model!.forgePlan![block.id];
    const ramp = { from: '2026-12-07', start: { chest: 6 }, full: { chest: 12 }, at: `${TODAY}T08:00:00.000Z` };
    app.state = { ...app.state, model: { ...app.state.model, forgePlan: { ...app.state.model!.forgePlan, [block.id]: { ...plan, acceptedAt: `${TODAY}T08:00:00.000Z`, ramp, rampRows: [fixedRow] } } } as StrengthSettings };
    return { block, before: app.state.model!.forgePlan![block.id] };
  };
  const adjust = async (over: Partial<StrengthBlockDraft>, how: 'adjust' | 'new' = 'adjust') => {
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), ...over }, how));
    const offered = result.current.ramp;
    await act(async () => { expect((await result.current.accept()).saved).toBe(true); });
    return offered;
  };

  it.each([['your own trainings', true], ['trainings the app made', false]])('%s stay the same: the fixed number stays, and no other build-up is offered', async (_name, own) => {
    const { block, before } = fix(own);
    expect(activeRampRow(before, 'vast')).toBeDefined();
    expect(await adjust({ weeks: 6 })).toBeUndefined();
    const after = app.state.model!.forgePlan![block.id];
    expect(activeRampRow(after, 'vast')).toMatchObject({ sets: 9 });
    expect(after.ramp).toEqual(before.ramp);
    // Kept beside the row, the number would hold on after Hervatten.
    expect(after.rampKept).toBeUndefined();
  });

  it('other trainings bring their own build-up', async () => {
    const { block } = fix(false);
    expect(await adjust({ days: 4 })).toBeDefined();
    expect(activeRampRow(app.state.model!.forgePlan![block.id], 'vast')).toBeUndefined();
  });

  it('a new block has no fixed number and asks for its build-up', async () => {
    fix();
    expect(await adjust({ weeks: 6 }, 'new')).toBeDefined();
    expect(Object.values(app.state.model!.forgePlan!).at(-1)?.rampRows).toBeUndefined();
  });
});

describe('second Akkoord and merging', () => {
  it('accept() twice before the next render: the second is silent and one block is made', async () => {
    startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'new'));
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

  it('merged goes to Klaar if the saved block has another id than the proposal', async () => {
    const block = startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'new'));
    app.stored = [{ ...block, id: 'strength_eerder' }];
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome).toMatchObject({ saved: true, merged: true, newBlock: false, blockId: 'strength_eerder' });
  });

  it('without merging, merged is false', async () => {
    startWith(DRAFT);
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), minutes: 45 }, 'new'));
    let outcome: Awaited<ReturnType<typeof result.current.accept>> | undefined;
    await act(async () => { outcome = await result.current.accept(); });
    expect(outcome).toMatchObject({ saved: true, merged: false, newBlock: true });
  });
});

describe('own trainings that did not fit', () => {
  const own = () => {
    // Four trainings of your own, not ones the wizard made.
    startWith({ ...DRAFT, days: 4 });
    const ids = ['own_1', 'own_2', 'own_3', 'own_4'];
    app.state.templates = app.state.templates.map((t, i) => ({ ...t, id: ids[i] }));
    app.state.strategies = app.state.strategies.map((x) => ({ ...x, sessionTemplateIds: ids, generated: false }));
    const hook = renderHook(() => useWizard());
    return hook;
  };

  it('come back when the number does, and stay away after the button for one day more', () => {
    const { result } = own();
    expect(result.current.draft?.layout).toBe('keep');
    act(() => result.current.set({ ...result.current.draft!, days: 3 }));
    expect(result.current.draft?.layout).not.toBe('keep');
    act(() => result.current.set({ ...result.current.draft!, days: 4 }));
    expect(result.current.draft?.layout).toBe('keep');

    act(() => result.current.set({ ...result.current.draft!, days: 3 }));
    act(() => result.current.set(moreDaysDraft(result.current.draft!), undefined, true));
    expect(result.current.draft).toMatchObject({ days: 4, layout: 'auto' });
  });
});

describe('useWizard in a week with one free day', () => {
  const MONDAYS = Array.from({ length: 10 }, (_, i) => addDays('2026-12-07', 7 * i));
  // A long run: without a goal the planner may give up any other run for strength.
  const RUN: SessionTemplate = { id: 'run', name: 'Lange duurloop', type: 'cardio', roles: ['long'], durationVariants: { full: 40 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'low' } };
  const on = (templateId: string, monday: string, day: number): PlannedSession => ({ id: `${templateId}_${monday}_${day}`, templateId, scheduledDate: addDays(monday, day), weekStartDate: monday, status: 'planned', order: 0 });
  // Runs on Thursday, Saturday and Sunday; only Tuesday is left.
  const full = (extra: (monday: string) => PlannedSession[] = () => []) => {
    app.state = { ...app.state, templates: [...app.state.templates, RUN], allowedDays: ['tue', 'thu', 'sat', 'sun'], planned: MONDAYS.flatMap((m) => [3, 5, 6].map((d) => on('run', m, d)).concat(extra(m))) };
  };

  it('goes down to once a week, offers no more, and says why', () => {
    startWith(DRAFT);
    full();
    const { result } = renderHook(() => useWizard());
    expect(result.current.draft?.days).toBe(1);
    expect(result.current.room).toMatchObject({ more: undefined, line: strengthBlockText.room.full(1), toTime: true });
  });

  it('keeps an unfinished draft of once a week', () => {
    const block = startWith(DRAFT);
    full();
    const first = renderHook(() => useWizard());
    act(() => first.result.current.set({ ...(first.result.current.draft as StrengthBlockDraft), minutes: 45 }));
    first.unmount();
    expect(hasConcept(conceptBase(block.id))).toBe(true);
    const { result } = renderHook(() => useWizard());
    expect(result.current.draft).toMatchObject({ days: 1, minutes: 45 });
  });

  it('never replaces your own trainings because they do not fit, and says it', () => {
    startWith({ ...DRAFT, days: 2 });
    app.state = { ...app.state, strategies: app.state.strategies.map((s) => ({ ...s, generated: false })) };
    full();
    const { result } = renderHook(() => useWizard());
    expect(result.current.draft).toMatchObject({ days: 2, layout: 'keep' });
    expect(result.current.changed).toBe(false);
    expect(result.current.room).toMatchObject({ more: undefined, line: strengthBlockText.room.own(2) });
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), weeks: 6 }, 'new'));
    expect(result.current.draft).toMatchObject({ days: 2, layout: 'keep' });
    expect(result.current.room).toMatchObject({ more: undefined, line: strengthBlockText.room.own(2) });
  });

  it('keeps the block the plan holds, and lowers it only with other trainings', () => {
    const block = startWith({ ...DRAFT, days: 2 });
    // The second one stands on a Friday you chose yourself, outside your training days.
    full((m) => [on(block.sessionTemplateIds[0], m, 1), on(block.sessionTemplateIds[1], m, 4)]);
    const { result } = renderHook(() => useWizard());
    const now = result.current.draft as StrengthBlockDraft;
    expect(now.days).toBe(2);
    expect(result.current.room?.line).toMatch(/2 keer/);
    // New trainings have no second day.
    act(() => result.current.set({ ...now, minutes: 45 }, 'adjust'));
    expect(result.current.draft).toMatchObject({ days: 1, minutes: 45 });
    expect(result.current.room?.line).toMatch(/1 keer/);
    // Back to the block of now.
    act(() => result.current.set({ ...now, days: 1 }, 'adjust'));
    expect(result.current.room?.more).toBe(2);
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), days: 2 }, 'adjust'));
    expect(result.current.changed).toBe(false);
  });

  it('opens the way back to your own trainings from any lower number', () => {
    startWith({ ...DRAFT, days: 4 });
    app.state = { ...app.state, strategies: app.state.strategies.map((s) => ({ ...s, generated: false })) };
    full();
    const { result } = renderHook(() => useWizard());
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), days: 3 }));
    expect(result.current.draft?.days).toBe(1);
    expect(result.current.room).toMatchObject({ more: 4, line: strengthBlockText.room.full(1) });
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), days: 4 }));
    expect(result.current.draft).toMatchObject({ days: 4, layout: 'keep' });
  });
});

describe('useWizard inside the goal Sterker worden (another aim, apart from the draft of the page)', () => {
  const START = { aim: 'kracht', apart: true } as const;

  it('opens on the block of now with the aim of the goal, and that counts as a change', () => {
    startWith(DRAFT);
    const { result } = renderHook(() => useWizard(START));
    expect(result.current.draft).toMatchObject({ aim: 'kracht', days: DRAFT.days, minutes: DRAFT.minutes });
    expect(result.current.changed).toBe(true);
    // A block that already has this aim has nothing to change.
    startWith({ ...DRAFT, aim: 'kracht' });
    expect(renderHook(() => useWizard(START)).result.current.changed).toBe(false);
  });

  it('neither reads nor writes the draft the page Krachtblok keeps', async () => {
    const block = startWith(DRAFT);
    saveConcept({ draft: { ...DRAFT, minutes: 45 }, notes: [] }, conceptBase(block.id));
    const kept = sessionStorage.getItem(CONCEPT_KEY);
    const { result } = renderHook(() => useWizard(START));
    expect(result.current.draft?.minutes).toBe(DRAFT.minutes);
    act(() => result.current.set({ ...(result.current.draft as StrengthBlockDraft), days: 2 }));
    expect(sessionStorage.getItem(CONCEPT_KEY)).toBe(kept);
    await act(async () => { expect((await result.current.accept('change_goal')).saved).toBe(true); });
    expect(sessionStorage.getItem(CONCEPT_KEY)).toBe(kept);
    expect(app.state.model?.strengthAim).toBe('kracht');
  });
});
