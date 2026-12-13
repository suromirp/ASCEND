import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import sheetSrc from './KrachtblokSheet.tsx?raw';
import { saveBlock } from './krachtblokSave';
import { clearConcept, conceptBase, saveConcept } from '../../utils/krachtblokConcept';

// Het blad Krachtblok (docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md, randgevallen 13 tot 19). Echt gerenderd
// zonder DOM met een nagemaakte stand; vandaag is woensdag 9 december 2026.
const { templates } = buildDefaultProgramData();
const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => app.value }));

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

const { KrachtblokSheet } = await import('./KrachtblokSheet');
const { BUSY_LINE } = await import('../../engine/krachtblokWizard');
const html = (node: ReactNode) => renderToStaticMarkup(node as never);
const main = (w: ReturnType<typeof world>) => { app.value = w; return html(createElement(MemoryRouter, null, createElement(KrachtblokSheet, { onClose: () => undefined }))); };

describe('het hoofdblad', () => {
  it('I-349. deze en volgende week: het blad biedt het aan zolang ze niet kloppen met het blok, en niet bij een voorbij blok', () => {
    const lopend = main(world([strategy()]));
    expect(lopend).toContain('Deze en volgende week wijken af van je blok');
    expect(lopend).not.toContain('nieuwe blok begint');
    expect(lopend).toContain('Nu al laten ingaan');
    expect(main(world([strategy(OVER)]))).not.toContain('Nu al laten ingaan');
    expect(main(world([]))).not.toContain('Nu al laten ingaan');
  });

  it('16. een voorbij blok heet Nieuw blok en een lopend blok Krachtblok aanpassen', () => {
    expect(main(world([strategy(OVER)]))).toContain('Nieuw blok');
    const lopend = main(world([strategy()]));
    expect(lopend).toContain('Krachtblok aanpassen');
    expect(lopend).not.toContain('Nieuw blok');
    expect(lopend).toContain('3 keer per week, blok tot 28 december');
    expect(lopend).not.toContain('week 6 van 8');
  });

  it('17. fase 7: Doel en nadruk staan als feit, zonder rijen die naar een stap gaan', () => {
    const out = main(world([strategy()], { forgeMode: 'slim', strengthAim: 'kracht' }));
    expect(out).toContain('Doel: Maximale kracht');
    expect(out).not.toContain('>Doel<');
    expect(out).not.toContain('>Focus<');
    expect(out).not.toContain('>Trainingen<');
    expect(out).not.toContain('Focus telt alleen bij Slim.');
    expect(out).not.toContain('Nadruk op een spiergroep kies je');
  });

  it('17. met niveaus staat de nadruk in woorden, ook bij Vast', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps'], from: '2026-12-01', levels: { rug: 'meer', armen: 'meer', borst: 'onderhouden' } } } } };
    const out = main(world([strategy()], model));
    expect(out).toContain('Meer: rug en armen. Onderhouden: borst.');
    expect(out).toContain('focus rug en armen');
  });

  it('een bergdoel dat je net afsloot, bij Sterk voor de berg: de regel, en niets anders verandert', () => {
    const goal = { id: 'g1', name: 'Huttentocht', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', requirements: [], closing: { outcome: 'done', next: 'stop', closedAt: '2026-12-01T08:00:00.000Z' } };
    const w = { ...world([strategy()], { strengthAim: 'lopen_bergen' }) as ReturnType<typeof world> & { trainingGoals?: unknown[] }, trainingGoals: [goal] };
    expect(main(w as never)).toContain('Je bergdoel is afgesloten. Past je Krachtblok nog?');
    expect(main({ ...w, trainingGoals: [] } as never)).not.toContain('Je bergdoel is afgesloten');
  });

  it('zonder tijdsgrens zegt de regel onder Slim of vast het eerlijk', () => {
    expect(main(world([strategy()]))).toContain('Je hebt geen tijdsgrens. Forge kort nu niets in.');
  });
});

describe('opslaan', () => {
  it('18. weigert de motor het voorstel, dan is het geen opgeslagen en staat er de amber regel', async () => {
    const out = await saveBlock(async () => false);
    expect(out).toEqual({ saved: false, note: 'Dat lukte niet. Er is niets veranderd. Probeer het zo nog eens.' });
  });

  it('18. een uitkomst waar is opgeslagen, een fout en een te lange wachttijd zijn dat niet', async () => {
    expect(await saveBlock(async () => true)).toEqual({ saved: true });
    expect((await saveBlock(async () => { throw new Error('stuk'); })).saved).toBe(false);
    const slow = await saveBlock(() => new Promise<boolean>(() => undefined), 5);
    expect(slow).toMatchObject({ saved: false });
    expect((slow as { note: string }).note).toContain('duurt langer');
  });

});

describe('het blad slaat niets stil op naast de Krachtblok-pagina (Warden 4, Pathfinder 3)', () => {
  it('alleen de rij Krachtblok aanpassen gaat naar de pagina; alleen Slim of vast is een instelling hier', () => {
    expect(sheetSrc).toContain('go(FIRST_STEP)');
    expect(sheetSrc).not.toMatch(/go\('(doel|trainingen|nadruk)'\)/);
    // Geen eigen opslag van doel, focus of trainingen: geen strengthAim, geen forgePlan, geen activate.
    expect(sheetSrc).not.toMatch(/strengthAim:|forgePlan|activateStrengthProgram|saveBlock/);
    expect(sheetSrc.match(/saveModel\(\{/g)).toEqual(['saveModel({']);
    expect(sheetSrc).toContain('saveModel({ forgeMode: v })');
  });

  it('het blad houdt de feitregel, Slim of vast, Week per spier en de knop', () => {
    const out = main(world([strategy()], { forgeMode: 'slim' }));
    expect(out).toContain('3 keer per week, blok tot 28 december');
    expect(out).toContain('Slim of vast');
    expect(out).toContain('Week per spier');
    expect(out).toContain('Krachtblok aanpassen');
  });
});

describe('Je was bezig (Warden 1, 10)', () => {
  function fakeStorage() {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  }
  const CONCEPT = { draft: { aim: 'hypertrofie' as const, days: 4, layout: 'auto' as const, minutes: 60, weeks: 8, levels: {} }, notes: [] };
  afterEach(() => vi.unstubAllGlobals());

  it('met een concept van dit blok staat de regel er, na Akkoord (concept weg) niet meer', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    saveConcept(CONCEPT, conceptBase('s1'));
    expect(main(world([strategy()]))).toContain(BUSY_LINE);
    expect(BUSY_LINE).toBe('Je was bezig met je Krachtblok.');
    clearConcept();
    expect(main(world([strategy()]))).not.toContain('Je was bezig');
  });

  it('een concept van het blok van voor Akkoord telt niet bij het nieuwe blok', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    saveConcept(CONCEPT, conceptBase(undefined));
    expect(main(world([strategy()]))).not.toContain('Je was bezig');
  });
});

describe('de bron van het blad', () => {
  it('19. gebruikt geen Stepper meer en geen MAX_PER_WEEK', () => {
    expect(sheetSrc).not.toMatch(/\bStepper\b/);
    expect(sheetSrc).not.toContain('MAX_PER_WEEK');
  });

  it('gebruikt geen gedachtestreepjes en geen losse kleur', () => {
    expect(sheetSrc).not.toMatch(/[–—]/);
    expect(sheetSrc).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
