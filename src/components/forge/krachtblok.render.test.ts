import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import sheetSrc from './KrachtblokSheet.tsx?raw';
import { saveBlock } from './krachtblokSave';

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

const { KrachtblokSheet, TrainingsStep } = await import('./KrachtblokSheet');
const { strengthBlockView } = await import('../../engine/strengthBlock');
const html = (node: ReactNode) => renderToStaticMarkup(node as never);
const main = (w: ReturnType<typeof world>) => { app.value = w; return html(createElement(MemoryRouter, null, createElement(KrachtblokSheet, { onClose: () => undefined }))); };
const step = (w: ReturnType<typeof world>) => {
  app.value = w;
  const view = strengthBlockView({ strategies: w.strengthProgramStrategies, templates, strengthModel: w.settings.strengthModel, today: '2026-12-09' });
  return html(createElement(TrainingsStep, { view, onBack: () => undefined, onSaved: () => undefined }));
};

describe('stap Trainingen', () => {
  it('13. niets aangeraakt: geen Akkoord en geen Liever niet, wel Terug, en geen "Die weken kloppen"', () => {
    const out = step(world([strategy()]));
    expect(out).toContain('3 keer per week');
    expect(out).toContain('>Terug<');
    expect(out).not.toContain('Akkoord');
    expect(out).not.toContain('Liever niet');
    expect(out).not.toContain('Die weken kloppen');
  });

  it('16. een voorbij blok: de stap zegt dat dit een nieuw blok start, met Akkoord en Liever niet', () => {
    const out = step(world([strategy(OVER)]));
    expect(out).toContain('Dit start een nieuw blok van 8 weken, tot 3 februari 2027.');
    expect(out).toContain('>Akkoord<');
    expect(out).toContain('>Liever niet<');
    expect(out).not.toContain('>Terug<');
  });

  it('zonder blok staat er niets aan en komt er geen Akkoord', () => {
    const out = step(world([]));
    expect(out).toContain('0 keer per week');
    expect(out).toContain('Kies minstens één training.');
    expect(out).not.toContain('Akkoord');
  });
});

describe('het hoofdblad', () => {
  it('16. een voorbij blok heet Nieuw blok en een lopend blok Trainingen', () => {
    expect(main(world([strategy(OVER)]))).toContain('Nieuw blok');
    const lopend = main(world([strategy()]));
    expect(lopend).toContain('Trainingen');
    expect(lopend).toContain('3 keer per week, blok tot 28 december');
    expect(lopend).not.toContain('week 6 van 8');
  });

  it('17. Vast: de rij Doel staat er (het doel geldt ook bij Vast, Krachtblok-wizard 5.1), zonder focus geen regel', () => {
    // Was: geen rij Doel en de regel "Doel en focus tellen alleen bij Slim."
    const out = main(world([strategy()]));
    expect(out).toContain('Als je training te lang is');
    expect(out).toContain('>Doel<');
    expect(out).not.toContain('Focus telt alleen bij Slim.');
    expect(out).not.toContain('>Focus<');
  });

  it('17. Slim: de rij Doel en de rij Focus', () => {
    const out = main(world([strategy()], { forgeMode: 'slim', strengthAim: 'kracht' }));
    expect(out).toContain('>Doel<');
    // Krachtblok-wizard E1.1: het label van 'kracht' is nu Maximale kracht.
    expect(out).toContain('>Maximale kracht<');
    expect(out).toContain('>Focus<');
    expect(out).not.toContain('Focus telt alleen bij Slim.');
  });

  it('17. Vast met een opgeslagen focus: de rij Focus staat er wel', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-12-01' } } } };
    const out = main(world([strategy()], model));
    expect(out).toContain('>Focus<');
    // Was: geen rij Doel. Nu staat Doel er altijd, en de regel zegt dat de focus alleen bij Slim telt.
    expect(out).toContain('>Doel<');
    expect(out).toContain('Focus telt alleen bij Slim.');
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

  it('de stap Opgeslagen komt alleen uit onSaved, en het blad bewaakt het resultaat van activate', () => {
    expect(sheetSrc).toContain('saveBlock(() => activateStrengthProgram(draft))');
    expect(sheetSrc).toContain('Opgeslagen.');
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
