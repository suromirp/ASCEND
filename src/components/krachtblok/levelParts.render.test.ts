// ASCEND: je niveau per onderdeel echt getekend, zonder DOM (Krachtblok-wizard fase 4b). E4b.1 in de stand Eén niveau
// (ook zonder levelMode of met een onbekende waarde) is er op geen scherm iets van onderdelen te zien; E4b.5 en E4b.8
// in de stand Per onderdeel staan de regels op stap 1, 4 en 5 en het blad met de twee rijen. Alles nagemaakt.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft } from '../../engine/krachtblokDraft';
import { acceptOn } from '../../engine/krachtblokWizard';
import { strengthBlockView } from '../../engine/strengthBlock';
import type { LevelEntry, StrengthSettings } from '../../engine/strengthSettings';
import type { Wizard } from './useWizard';

const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => app.value }));
vi.mock('../forge/useStrengthMilestones', () => ({ useStrengthMilestones: () => ({ state: { phase: 'ready', rows: [] }, retry: () => undefined }) }));
vi.mock('../forge/useLevelWrite', () => ({ useLevelWrite: () => ({ busy: false, problem: undefined, write: async () => undefined }) }));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { AimStep } = await import('./AimStep');
const { FocusStep } = await import('./FocusStep');
const { OverviewStep } = await import('./OverviewStep');
const { LevelSheet } = await import('../forge/LevelSheet');
const { PartLevelSheet } = await import('../forge/PartLevelSheet');
const { MilestonesSheet } = await import('../forge/MilestonesSheet');

const TODAY = '2026-12-09';
const NOW = '2026-12-09T10:00:00.000Z';
const DRAFT: KrachtblokDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
const entry = (level: LevelEntry['level'], from: string, source: LevelEntry['source'], part?: LevelEntry['part']): LevelEntry => ({ level, from, source, ...(part ? { part } : {}) });

function setApp(model: StrengthSettings | undefined) {
  app.value = {
    sessionLogs: [], templates: [], settings: { strengthModel: model ?? {} }, strengthProgramStrategies: [], loading: false, updateSettings: async () => ({}),
  };
}

function wizard(): Wizard {
  const ctx = {};
  const preview = draftPreview(DRAFT, ctx);
  const made = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'strength_a', existingIds: [] });
  const layout = resolveLayout(DRAFT, ctx);
  const block = draftStrategy({ draft: DRAFT, current: undefined, over: true, templateIds: made.map((t) => t.id), today: TODAY, id: 'strength_a', now: NOW, ...(layout ? { layout } : {}) });
  const model = draftStrengthModel(undefined, DRAFT, block.id, TODAY);
  const concept = { draft: DRAFT, notes: [] };
  return {
    ready: true, concept, draft: DRAFT, ctx, names: new Map(), strategy: undefined, over: false, running: false, asNew: true,
    changed: acceptOn({ concept, initial: concept, ctx, running: false }), canAccept: true, preview, proposal: { templates: made, strategy: block, strengthModel: model },
    effect: undefined, busy: false, today: TODAY, view: strengthBlockView({ strategies: [], templates: made, strengthModel: model, today: TODAY }),
    set: () => undefined, setBlockChoice: () => undefined, discard: () => undefined, accept: async () => ({ saved: false, note: '' }),
  } as unknown as Wizard;
}

const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, node) as never);
const PARTS_WORDS = /Bovenlichaam|Benen en bil|bovenlichaam|benen en bil|Je romp heeft geen eigen niveau/;
const BOTH: StrengthSettings = {
  levelMode: 'onderdeel',
  levelHistory: [entry('gevorderd', '2026-12-03', 'voorstel', 'boven'), entry('beginner', '2026-12-05', 'zelf', 'benen')],
};

describe('E4b.1 Eén niveau: op geen scherm iets van onderdelen', () => {
  for (const [naam, mode] of [['zonder levelMode', undefined], ['met een', 'een'], ['met een onbekende waarde', 'raar']] as const) {
    it(`${naam}: stap 1, 4 en 5 en het blad Mijlpalen zeggen niets over onderdelen`, () => {
      setApp({ levelHistory: [entry('beginner', '2026-11-01', 'zelf', 'benen')], ...(mode ? { levelMode: mode as 'een' } : {}) });
      const w = wizard();
      for (const step of [AimStep, FocusStep, OverviewStep]) expect(html(createElement(step, { w })), naam).not.toMatch(PARTS_WORDS);
      expect(html(createElement(AimStep, { w }))).toContain('Je niveau: Gevorderd.');
      expect(html(createElement(MilestonesSheet, { state: { phase: 'ready', rows: [] }, onRetry: () => undefined, onClose: () => undefined }))).not.toMatch(PARTS_WORDS);
    });

    it(`${naam}: het blad Je niveau toont de schakelaar en de drie rijen, geen rijen per onderdeel`, () => {
      setApp({ ...(mode ? { levelMode: mode as 'een' } : {}) });
      const out = html(createElement(LevelSheet, { onClose: () => undefined }));
      expect(out).toContain('Eén niveau');
      expect(out).toContain('Beginner');
      expect(out).toContain('Ervaren');
      expect(out).not.toMatch(/Bovenlichaam|Benen en bil|romp/);
    });
  }
});

describe('E4b.5 en E4b.8 Per onderdeel', () => {
  it('stap 1 zegt het in een regel met een vraag en de knop Aanpassen; stap 4 het feit; stap 5 achter het doel', () => {
    setApp(BOTH);
    const w = wizard();
    expect(html(createElement(AimStep, { w }))).toContain('Je niveau: bovenlichaam gevorderd, benen en bil beginner. Klopt dit?');
    expect(html(createElement(AimStep, { w }))).toContain('Aanpassen');
    const focus = html(createElement(FocusStep, { w }));
    expect(focus).toContain('Je niveau: bovenlichaam gevorderd, benen en bil beginner.');
    // Stap 4 belooft geen sets door het niveau.
    expect(focus).not.toMatch(/staan op beginner|niveau.{0,40}sets/i);
    expect(html(createElement(OverviewStep, { w }))).toContain('Doel: hypertrofie. Niveau: bovenlichaam gevorderd, benen en bil beginner.');
  });

  it('het blad Je niveau toont de schakelaar, twee rijen met het niveau rechts en de ene regel over de romp', () => {
    setApp(BOTH);
    const out = html(createElement(LevelSheet, { onClose: () => undefined }));
    expect(out).toContain('Hoe de app je niveau bijhoudt');
    expect(out).toContain('aria-label="Bovenlichaam, gevorderd, sinds 3 december."');
    expect(out).toContain('aria-label="Benen en bil, beginner, dat koos je zelf op 5 december."');
    expect(out).toContain('Je romp heeft geen eigen niveau. Daar verandert het niets.');
    expect(out).toContain('data-sheet-from');
    // Geen rij Beginner/Gevorderd/Ervaren van het ene niveau.
    expect(out).not.toContain('role="radiogroup"');
  });

  it('het tweede blad heeft de titel van het onderdeel, de lege stand en drie rijen met een vinkje bij de gekozen', () => {
    setApp(BOTH);
    const out = html(createElement(PartLevelSheet, { part: 'benen', onClose: () => undefined }));
    expect(out).toContain('Je niveau');
    expect(out).toContain('Benen en bil');
    expect(out).toContain('Nog geen trainingen. De app neemt gevorderd aan.');
    expect(out).toMatch(/aria-checked="true"[^>]*>.{0,80}Beginner/s);
    expect(out).toContain('Annuleren');
    expect(out).toContain('Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.');
  });

  it('het blad Mijlpalen groepeert per onderdeel', () => {
    setApp(BOTH);
    const rows = [{ id: 'lift:squat:1|man', milestoneId: 'lift:squat:1', clearedDate: '2026-12-01', sourceSessionLogId: 'x', figure: 'man' as const, weightKg: 80, reps: 5 }];
    const out = html(createElement(MilestonesSheet, { state: { phase: 'ready', rows }, onRetry: () => undefined, onClose: () => undefined }));
    expect(out).toContain('Benen en bil');
  });
});
