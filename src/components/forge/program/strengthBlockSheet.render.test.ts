import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import sheetSrc from './StrengthBlockSheet.tsx?raw';
import { saveBlock } from './strengthBlockSave';
import { clearConcept, conceptBase, saveConcept } from '../../../utils/strengthBlockConcept';

// Really rendered without a DOM; today is a Wednesday.
const { templates } = buildDefaultProgramData();
const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app.value }));

const IDS = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'];
const strategy = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id: 's1', source: 'manual', startDate: '2026-11-02', plannedBlockWeeks: 8, plannedEndDate: '2026-12-28', sessionsPerWeek: 3, splitType: 'upper_lower',
  sessionTemplateIds: IDS, status: 'active', createdAt: '2026-11-02T08:00:00.000Z', updatedAt: '2026-11-02T08:00:00.000Z', ...over,
});
const OVER = { plannedEndDate: '2026-11-30' };

const world = (strategies: StrengthProgramStrategy[], strengthModel: Record<string, unknown> = {}) => ({
  settings: { strengthModel },
  templates,
  strengthProgramStrategies: strategies,
  plannedSessions: [],
  planChangeLog: [],
  sessionLogs: [],
  goalOverviews: [],
  program: undefined,
  goalEngineConfig: { availability: { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] }, strategy: {} },
  updateSettings: async () => undefined,
  activateStrengthProgram: async () => true,
});

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { StrengthBlockSheet } = await import('./StrengthBlockSheet');
const { BUSY_LINE } = await import('../../../engine/forge/program/strengthBlockWizard/wizardConcept');
const html = (node: ReactNode) => renderToStaticMarkup(node as never);
const main = (w: ReturnType<typeof world>) => { app.value = w; return html(createElement(MemoryRouter, null, createElement(StrengthBlockSheet, { onClose: () => undefined }))); };

describe('the main sheet', () => {
  it('this and next week: the sheet offers it as long as they do not match the block, and not for a past block', () => {
    const running = main(world([strategy()]));
    expect(running).toContain('Deze en volgende week wijken af van je blok');
    expect(running).not.toContain('nieuwe blok begint');
    expect(running).toContain('Nu al laten ingaan');
    expect(main(world([strategy(OVER)]))).not.toContain('Nu al laten ingaan');
    expect(main(world([]))).not.toContain('Nu al laten ingaan');
  });

  it('says that the trainings go on after the end when the plan holds them', () => {
    const after = { id: 'p', templateId: 'tpl_upper_a', scheduledDate: '2026-12-30', weekStartDate: '2026-12-28', status: 'planned', order: 0 };
    const line = 'krachttrainingen lopen door';
    expect(main({ ...world([strategy()]), plannedSessions: [after] as never })).toContain('Na dit blok lopen je krachttrainingen door');
    expect(main({ ...world([strategy(OVER)]), plannedSessions: [after] as never })).toContain(line);
    expect(main(world([strategy()]))).not.toContain('krachttrainingen door');
  });

  it('16. a past block opens its review first and then the choice to build it yourself; a current block Krachtblok aanpassen', () => {
    const past = main(world([strategy(OVER)]));
    expect(past.indexOf('Je blok is klaar')).toBeGreaterThan(-1);
    expect(past.indexOf('Zelf samenstellen')).toBeGreaterThan(past.indexOf('Je blok is klaar'));
    const running = main(world([strategy()]));
    expect(running).toContain('Krachtblok aanpassen');
    expect(running).not.toContain('Je blok is klaar');
    expect(running).not.toContain('Zelf samenstellen');
    expect(running).toContain('3 keer per week, blok tot 28 december');
    expect(running).not.toContain('week 6 van 8');
  });

  it('17. phase 7: goal and focus are stated as fact, without rows that go to a step', () => {
    const out = main(world([strategy()], { forgeMode: 'slim', strengthAim: 'kracht' }));
    expect(out).toContain('Doel: Maximale kracht');
    expect(out).not.toContain('>Doel<');
    expect(out).not.toContain('>Focus<');
    expect(out).not.toContain('>Trainingen<');
    expect(out).not.toContain('Focus telt alleen bij Slim.');
    expect(out).not.toContain('Nadruk op een spiergroep kies je');
  });

  it('17. with levels the focus is stated in words, also with Vast', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps'], from: '2026-12-01', levels: { rug: 'meer', armen: 'meer', borst: 'onderhouden' } } } } };
    const out = main(world([strategy()], model));
    expect(out).toContain('Meer: rug en armen. Onderhouden: borst.');
    expect(out).toContain('focus rug en armen');
  });

  it('a mountain goal that you just closed, with Sterk voor de berg: the line, and nothing else changes', () => {
    const goal = { id: 'g1', name: 'Huttentocht', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', requirements: [], closing: { outcome: 'done', next: 'stop', closedAt: '2026-12-01T08:00:00.000Z' } };
    const w = { ...world([strategy()], { strengthAim: 'lopen_bergen' }) as ReturnType<typeof world> & { trainingGoals?: unknown[] }, trainingGoals: [goal] };
    expect(main(w as never)).toContain('Je bergdoel is afgesloten. Past je Krachtblok nog?');
    expect(main({ ...w, trainingGoals: [] } as never)).not.toContain('Je bergdoel is afgesloten');
  });

  it('without a time limit the line under Slim or vast says it honestly', () => {
    expect(main(world([strategy()]))).toContain('Je hebt geen tijdsgrens. Forge kort nu niets in.');
  });
});

describe('opslaan', () => {
  it('18. if the engine refuses the proposal, it is none saved and the amber line is there', async () => {
    const out = await saveBlock(async () => false);
    expect(out).toEqual({ saved: false, note: 'Dat lukte niet. Er is niets veranderd. Probeer het zo nog eens.' });
  });

  it('18. a true outcome is saved, an error and a too long wait are not', async () => {
    expect(await saveBlock(async () => true)).toEqual({ saved: true });
    expect((await saveBlock(async () => { throw new Error('stuk'); })).saved).toBe(false);
    const slow = await saveBlock(() => new Promise<boolean>(() => undefined), 5);
    expect(slow).toMatchObject({ saved: false });
    expect((slow as { note: string }).note).toContain('duurt langer');
  });

});

describe('the sheet saves nothing silently next to the Krachtblok page', () => {
  it('only the row Krachtblok aanpassen goes to the page; only Slim or vast is a setting here', () => {
    expect(sheetSrc).toContain('go(FIRST_STEP)');
    expect(sheetSrc).not.toMatch(/go\('(doel|trainingen|nadruk)'\)/);
    // The sheet itself never stores goal, focus or trainings.
    expect(sheetSrc).not.toMatch(/strengthAim:|forgePlan|activateStrengthProgram|saveBlock/);
    expect(sheetSrc.match(/saveModel\(\{/g)).toEqual(['saveModel({']);
    expect(sheetSrc).toContain('saveModel({ forgeMode: v })');
  });

  it('the sheet keeps the fact line, Slim or vast, Week per spier and the button', () => {
    const out = main(world([strategy()], { forgeMode: 'slim' }));
    expect(out).toContain('3 keer per week, blok tot 28 december');
    expect(out).toContain('Slim of vast');
    expect(out).toContain('Week per spier');
    expect(out).toContain('Krachtblok aanpassen');
  });
});

describe('Je was bezig', () => {
  function fakeStorage() {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  }
  const CONCEPT = { draft: { aim: 'hypertrofie' as const, days: 4, layout: 'auto' as const, minutes: 60, weeks: 8, levels: {} }, notes: [] };
  afterEach(() => vi.unstubAllGlobals());

  it('with a draft of this block the line is there, after Akkoord (draft gone) no longer', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    saveConcept(CONCEPT, conceptBase('s1'));
    expect(main(world([strategy()]))).toContain(BUSY_LINE);
    expect(BUSY_LINE).toBe('Je was bezig met je Krachtblok.');
    clearConcept();
    expect(main(world([strategy()]))).not.toContain('Je was bezig');
  });

  it('a draft of the block from before Akkoord does not count for the new block', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    saveConcept(CONCEPT, conceptBase(undefined));
    expect(main(world([strategy()]))).not.toContain('Je was bezig');
  });
});

describe('the source of the sheet', () => {
  it('19. no longer uses a Stepper and no MAX_PER_WEEK', () => {
    expect(sheetSrc).not.toMatch(/\bStepper\b/);
    expect(sheetSrc).not.toContain('MAX_PER_WEEK');
  });

  it('uses no dashes and no loose colour', () => {
    expect(sheetSrc).not.toMatch(/[–—]/);
    expect(sheetSrc).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
