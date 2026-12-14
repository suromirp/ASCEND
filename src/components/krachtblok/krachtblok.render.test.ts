// ASCEND: de Krachtblok-pagina echt getekend, zonder DOM, met een nagemaakte stand (fase 3, Warden punt 5). E3.1 de
// terugknop, E3.6 Akkoord uit zonder wijziging, E3.11 stap 4 en stap 5 zeggen per groep hetzelfde.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, createMemoryRouter } from 'react-router-dom';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft } from '../../engine/krachtblokDraft';
import {
  WIZARD_STEPS, acceptOn, groupLabel, initialConcept, stepAfter, stepPath, type WizardConcept, type WizardStep,
} from '../../engine/krachtblokWizard';
import { strengthBlockView } from '../../engine/strengthBlock';
import appSrc from '../../App.tsx?raw';
import frameSrc from './StepFrame.tsx?raw';
import type { Wizard } from './useWizard';

const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => app.value }));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { AimStep } = await import('./AimStep');
const { FocusStep } = await import('./FocusStep');
const { OverviewStep } = await import('./OverviewStep');
const { TimeStep } = await import('./TimeStep');
const STEP_SRC = import.meta.glob<string>(['./AimStep.tsx', './DaysStep.tsx', './TimeStep.tsx', './FocusStep.tsx', './OverviewStep.tsx'], { query: '?raw', import: 'default', eager: true });

const TODAY = '2026-12-09';
const NOW = '2026-12-09T10:00:00.000Z';

// Een nagemaakte Wizard zoals useWizard hem geeft, voor een blok dat met dit concept gemaakt is (of zonder blok).
function fakeWizard(draft: KrachtblokDraft, opts: { running?: boolean; concept?: WizardConcept } = {}): Wizard {
  const ctx = {};
  const preview = draftPreview(draft, ctx);
  const made = draftTemplates({ draft, week: preview.week, blockId: 'strength_a', existingIds: [] });
  const layout = resolveLayout(draft, ctx);
  const block: StrengthProgramStrategy = draftStrategy({ draft, current: undefined, over: true, templateIds: made.map((t) => t.id), today: TODAY, id: 'strength_a', now: NOW, ...(layout ? { layout } : {}) });
  const model = draftStrengthModel(undefined, draft, block.id, TODAY);
  const running = opts.running ?? false;
  const initial = running ? initialConcept({ strategy: block, over: false, aim: draft.aim, templates: made, model, ctx }) : { draft, notes: [] };
  const concept = opts.concept ?? initial;
  app.value = { sessionLogs: [], templates: running ? made : [], settings: { strengthModel: running ? model : {} } };
  const changed = acceptOn({ concept, initial, ctx, running });
  return {
    ready: true, concept, draft: concept.draft, ctx, names: new Map(), strategy: running ? block : undefined, over: false, running,
    asNew: !running, changed, canAccept: changed, preview: draftPreview(concept.draft, ctx),
    proposal: { templates: made, strategy: block, strengthModel: model }, effect: undefined, busy: false, today: TODAY,
    view: strengthBlockView({ strategies: running ? [block] : [], templates: made, strengthModel: model, today: TODAY }),
    set: () => undefined, setBlockChoice: () => undefined, discard: () => undefined, accept: async () => ({ saved: false, note: '' }),
  } as unknown as Wizard;
}

const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, node) as never);
const DRAFT: KrachtblokDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
// De knop Akkoord: uit heeft het attribuut disabled.
const akkoord = (out: string) => out.match(/<button[^>]*>Akkoord<\/button>/)?.[0] ?? '';

describe('E3.1 de terugknop: één stap terug, en van stap 1 naar Forge', () => {
  it('Verder zet de volgende stap bovenop (geen replace), dus terug is de stap ervoor', () => {
    for (const [file, src] of Object.entries(STEP_SRC)) {
      for (const call of src.match(/navigate\(stepPath\([^\n]*/g) ?? []) expect(call, file).not.toContain('replace');
    }
  });

  it('de terugknop in de kop valt terug op de stap ervoor, en op stap 1 op Forge; /forge/krachtblok vervangt zichzelf', () => {
    expect(frameSrc).toContain("fallback={before ? stepPath(before) : '/forge'}");
    expect(appSrc).toMatch(/path="\/forge\/krachtblok" element=\{<Navigate to="\/forge\/krachtblok\/doel" replace \/>\}/);
  });

  it('met de router: van Forge door de vijf stappen en terug komt elke stap één keer terug, en dan Forge', async () => {
    const routes = [{ path: '/forge', element: null }, { path: '/forge/krachtblok/:stap', element: null }];
    const router = createMemoryRouter(routes, { initialEntries: ['/forge', stepPath('doel')], initialIndex: 1 });
    const steps: WizardStep[] = ['doel'];
    for (let s = stepAfter('doel'); s && s !== 'klaar'; s = stepAfter(s)) {
      await router.navigate(stepPath(s));
      steps.push(s);
    }
    expect(steps).toEqual(WIZARD_STEPS.filter((s) => s !== 'klaar'));
    for (const s of [...steps].reverse()) {
      expect(router.state.location.pathname).toBe(stepPath(s));
      await router.navigate(-1);
    }
    expect(router.state.location.pathname).toBe('/forge');
    router.dispose();
  });
});

describe('E3.6 Akkoord is uit zonder wijziging', () => {
  it('een lopend blok zonder keuze: Akkoord uit en de regel dat er niets verandert', () => {
    const out = html(createElement(OverviewStep, { w: fakeWizard(DRAFT, { running: true }) }));
    expect(akkoord(out)).toContain('disabled=""');
    expect(out).toContain('Dit is je blok van nu. Er verandert niets.');
  });

  it('"Dit blok aanpassen" kiezen zonder iets te veranderen houdt Akkoord uit', () => {
    const w = fakeWizard(DRAFT, { running: true });
    const out = html(createElement(OverviewStep, { w: fakeWizard(DRAFT, { running: true, concept: { ...(w.concept as WizardConcept), blockChoice: 'adjust' } }) }));
    expect(akkoord(out)).toContain('disabled=""');
  });

  it('met een wijziging, bij Nieuw blok starten en zonder blok staat Akkoord aan', () => {
    const w = fakeWizard(DRAFT, { running: true });
    const base = w.concept as WizardConcept;
    for (const concept of [{ ...base, draft: { ...base.draft, minutes: 75 } }, { ...base, blockChoice: 'new' as const }]) {
      const out = html(createElement(OverviewStep, { w: fakeWizard(DRAFT, { running: true, concept }) }));
      expect(akkoord(out)).not.toContain('disabled=""');
      expect(out).not.toContain('Er verandert niets.');
    }
    expect(akkoord(html(createElement(OverviewStep, { w: fakeWizard(DRAFT) })))).not.toContain('disabled=""');
  });
});

describe('E3.8 de feitregel op stap 5', () => {
  it('zonder wijziging is het de feitregel van het blok van nu, niet die van het voorstel (een blok zonder einddatum)', () => {
    const w = fakeWizard(DRAFT, { running: true });
    const out = html(createElement(OverviewStep, { w: { ...w, view: { ...w.view, factLine: '3 keer per week' } } as Wizard }));
    expect(out).toContain('3 keer per week.');
    expect(out).not.toContain('blok tot');
  });

  it('met een wijziging is het de feitregel van het voorstel', () => {
    const w = fakeWizard(DRAFT, { running: true });
    const base = w.concept as WizardConcept;
    const changed = fakeWizard(DRAFT, { running: true, concept: { ...base, blockChoice: 'new' } });
    const out = html(createElement(OverviewStep, { w: { ...changed, view: { ...changed.view, factLine: '3 keer per week' } } as Wizard }));
    expect(out).toContain('blok tot');
  });
});

describe('E3.11 stap 4 en stap 5 zeggen per groep hetzelfde', () => {
  const cases: KrachtblokDraft[] = [
    DRAFT,
    { ...DRAFT, days: 2, minutes: 45, levels: {} },
    { ...DRAFT, days: 4, minutes: 75, levels: { borst: 'meer', benen: 'onderhouden' } },
    { ...DRAFT, aim: 'lopen_bergen', days: 5, levels: { rug: 'meer', schouders: 'meer' } },
  ];
  for (const d of cases) {
    it(`${d.days} keer, ${d.minutes} minuten, ${d.aim}`, () => {
      const w = fakeWizard(d);
      const four = html(createElement(FocusStep, { w }));
      const five = html(createElement(OverviewStep, { w }));
      const lines = w.preview?.lines ?? [];
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) {
        // Het oordeel (getal en woord) staat letterlijk op allebei, onder dezelfde groep.
        expect(four, `stap 4, ${l.group}`).toContain(l.text);
        expect(five, `stap 5, ${l.group}`).toContain(l.text);
        const label = groupLabel(l.group);
        expect(four.indexOf(l.text, four.indexOf(`>${label}<`))).toBeGreaterThan(-1);
        expect(five.indexOf(l.text, five.indexOf(`>${label}<`))).toBeGreaterThan(-1);
      }
    });
  }
});

describe('I-431: stap 5 toont het hele blok', () => {
  it('elke oefening van elke training staat in de tekst, met sets en herhalingen en een totaal per training', () => {
    const w = fakeWizard(DRAFT);
    const out = html(createElement(OverviewStep, { w }));
    const trainings = (w.proposal?.templates ?? []).slice(0, 3);
    expect(trainings.length).toBe(3);
    for (const t of trainings) {
      for (const e of t.exercises ?? []) {
        expect(out, `${t.name}: ${e.exerciseName}`).toContain(e.exerciseName);
        expect(out).toContain(`${e.sets} × ${e.reps}`);
      }
      expect(out).toContain(t.name);
    }
    expect(out).toMatch(/\d+ sets, \d+ min/);
    expect(out).toMatch(/Boven \d trainingen?, onder \d trainingen?\./);
    expect(out).toMatch(/Sets per week: \d+ boven, \d+ onder\./);
  });

  it('alleen de eerste training staat open, de rest is ingeklapt maar wel in de pagina', () => {
    const out = html(createElement(OverviewStep, { w: fakeWizard(DRAFT) }));
    expect(out.match(/aria-expanded="true"/g)).toHaveLength(1);
    expect(out.match(/aria-expanded="false"/g)).toHaveLength(2);
    expect(out.match(/<ul[^>]*hidden=""/g)).toHaveLength(2);
  });

  it('het overzicht schrijft niets en gebruikt geen eigen kleur', () => {
    const src = STEP_SRC['./OverviewStep.tsx'];
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(src).not.toContain('sessionStorage');
    expect(src).not.toContain('localStorage');
  });
});

describe('Lookout fase 3', () => {
  it('stap 1: de rij van het advies zegt "Het advies" één keer, als label', () => {
    const out = html(createElement(AimStep, { w: fakeWizard(DRAFT) }));
    expect(out.match(/Het advies/g)).toHaveLength(1);
    // De rij zegt nu 'Past bij jou als ...' en wat het doel doet (I-342 a), niet meer de oude korte notitie.
    expect(out).toContain('Past bij jou als je spieren wilt opbouwen.');
    expect(out).toContain('6 tot 10 herhalingen');
  });

  it('één mint per stap: eyebrow, voortgang en balken zijn rustig, en de vaste balk dekt de strook eronder af', () => {
    expect(frameSrc).toContain("['--color-page' as string]: 'var(--color-ink-dim)'");
    expect(frameSrc).toContain("['--color-progress' as string]: 'var(--color-ink-dim)'");
    expect(frameSrc).toContain('[&_*]:scroll-mb-28');
    const out = html(createElement(OverviewStep, { w: fakeWizard(DRAFT) }));
    expect(out.match(/--color-action-fill/g)).toHaveLength(1);
  });
});

describe('I-343: de stepper voor de minuten per training', () => {
  const stepper = (minutes: number) => {
    const out = html(createElement(TimeStep, { w: fakeWizard({ ...DRAFT, minutes }) }));
    const button = (label: string) => out.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? '';
    return { out, less: button('Minder minuten'), more: button('Meer minuten') };
  };

  it('Minder is uit bij 30 en Meer is uit bij 90', () => {
    expect(stepper(30).less).toContain('disabled=""');
    expect(stepper(30).more).not.toContain('disabled=""');
    expect(stepper(90).more).toContain('disabled=""');
    expect(stepper(90).less).not.toContain('disabled=""');
    const mid = stepper(60);
    expect(mid.less).not.toContain('disabled=""');
    expect(mid.more).not.toContain('disabled=""');
    expect(mid.out).toContain('60 min');
  });

  it('bij je eigen trainingen houden zijn beide knoppen uit', () => {
    const keep = { ...DRAFT, layout: 'keep' as const };
    const out = html(createElement(TimeStep, { w: fakeWizard(keep, { concept: { draft: keep, notes: [] } }) }));
    expect(out.match(/<button[^>]*aria-label="Minder minuten"[^>]*>/)?.[0]).toContain('disabled=""');
    expect(out.match(/<button[^>]*aria-label="Meer minuten"[^>]*>/)?.[0]).toContain('disabled=""');
    expect(out).toContain('Je eigen trainingen houden hun lengte.');
  });
});
