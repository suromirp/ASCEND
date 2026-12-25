import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type StrengthBlockDraft } from '../../../engine/forge/program/strengthBlockDraft';
import { weekBars } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { strengthBlockText } from '../../../text/strengthBlock';
import { acceptOn, initialConcept, type WizardConcept } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { groupLabel } from '../../../engine/forge/program/strengthBlockWizard/wizardFocus';
import { strengthBlockView } from '../../../engine/forge/program/strengthBlock';
import appSrc from '../../../App.tsx?raw';
import { NO_CHANGE_LINE } from '../../../engine/forge/program/strengthBlockChange';
import screenSrc from './BlockScreen.tsx?raw';
import type { Wizard } from './useWizard';

const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app.value }));
vi.mock('../../core/stage/Stage', () => ({ Stage: ({ children, hero, bar }: { children: ReactNode; hero: ReactNode; bar: ReactNode }) => createElement('div', null, hero, children, bar) }));
vi.mock('../../../utils/useSheetClose', () => ({ useSheetClose: () => ({ closing: false, requestClose: () => undefined }) }));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { BlockScreen } = await import('./BlockScreen');
const { AskTiles } = await import('./DoneStep');

const TODAY = '2026-12-09';
const NOW = '2026-12-09T10:00:00.000Z';

// A Wizard as useWizard gives it, for a block made with this draft or without a block.
function fakeWizard(draft: StrengthBlockDraft, opts: { running?: boolean; concept?: WizardConcept } = {}): Wizard {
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
  const planned = made.map((t, i) => ({ id: `p${i}`, templateId: t.id, scheduledDate: `2026-12-2${1 + i * 2}`, status: 'planned' as const }));
  return {
    ready: true, concept, draft: concept.draft, ctx,
    week: { monday: '2026-12-21', days: weekBars({ sessions: planned as never, templates: made, monday: '2026-12-21', program: undefined }) }, names: new Map(), strategy: running ? block : undefined, over: false, running,
    asNew: !running, changed, canAccept: changed, preview: draftPreview(concept.draft, ctx),
    proposal: { templates: made, strategy: block, strengthModel: model }, effect: undefined, runs: { gone: 0, moved: 0 }, busy: false, today: TODAY,
    view: strengthBlockView({ strategies: running ? [block] : [], templates: made, strengthModel: model, today: TODAY }),
    set: () => undefined, setBlockChoice: () => undefined, discard: () => undefined, accept: async () => ({ saved: false, note: '' }),
  } as unknown as Wizard;
}

const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, node) as never);
const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
const accept = (out: string) => out.match(/<button[^>]*>Akkoord<\/button>/)?.[0] ?? '';

describe('the addresses', () => {
  it('there is one screen; old step addresses replace themselves with it', () => {
    expect(appSrc).toContain('path="/forge/krachtblok" element={<StrengthBlockPage />}');
    expect(appSrc).toContain('path="/forge/krachtblok/:stap"');
  });
});

const render = (w: Wizard) => html(createElement(BlockScreen, { w }));

describe('Akkoord is only there with a change', () => {
  it('other trainings with the same choices: the screen says why, with Akkoord, and not that nothing changes', () => {
    const w = fakeWizard(DRAFT, { running: true });
    for (const why of ['runs', 'around'] as const) {
      const out = render({ ...w, changed: true, canAccept: true, why });
      expect(out).toContain(strengthBlockText.why[why]);
      expect(out).not.toContain('Er verandert niets.');
      expect(accept(out)).not.toBe('');
    }
  });

  it('a careful first block says so, and not when you keep your own trainings', () => {
    const w = fakeWizard(DRAFT);
    const careful = { ...w, ctx: { ...w.ctx, starter: true } };
    expect(render(careful)).toContain(strengthBlockText.starter.block);
    expect(render({ ...careful, draft: { ...DRAFT, layout: 'keep' } })).not.toContain(strengthBlockText.starter.block);
    expect(render(w)).not.toContain(strengthBlockText.starter.block);
  });

  const closeOnly = (out: string) => {
    expect(accept(out)).toBe('');
    expect(out).not.toContain('Liever niet');
    expect(out).toMatch(/<button[^>]*>Sluiten<\/button>/);
    expect(out).toContain('Dit is je blok van nu. Er verandert niets.');
  };

  it('a running block without a choice: one button that closes and the line that nothing changes', () => {
    closeOnly(render(fakeWizard(DRAFT, { running: true })));
  });

  it('choosing "Dit blok aanpassen" without changing anything keeps it that way', () => {
    const w = fakeWizard(DRAFT, { running: true });
    closeOnly(render(fakeWizard(DRAFT, { running: true, concept: { ...(w.concept as WizardConcept), blockChoice: 'adjust' } })));
  });

  it('with a change, on starting Nieuw blok and without a block Akkoord is on', () => {
    const w = fakeWizard(DRAFT, { running: true });
    const base = w.concept as WizardConcept;
    for (const concept of [{ ...base, draft: { ...base.draft, minutes: 75 } }, { ...base, blockChoice: 'new' as const }]) {
      const out = render(fakeWizard(DRAFT, { running: true, concept }));
      expect(accept(out)).not.toContain('disabled=""');
      expect(out).not.toContain('Er verandert niets.');
    }
    expect(accept(render(fakeWizard(DRAFT)))).not.toContain('disabled=""');
  });
});

describe('a running block', () => {
  it('shows the fact line of the current block', () => {
    const w = fakeWizard(DRAFT, { running: true });
    expect(render({ ...w, view: { ...w.view, factLine: '3 keer per week' } } as Wizard)).toContain('Nu: 3 keer per week.');
  });
});

describe('the screen shows the proposal', () => {
  const cases: StrengthBlockDraft[] = [
    DRAFT,
    { ...DRAFT, days: 2, minutes: 45, levels: {} },
    { ...DRAFT, days: 4, minutes: 75, levels: { borst: 'meer', benen: 'onderhouden' } },
    { ...DRAFT, aim: 'lopen_bergen', days: 5, levels: { rug: 'meer', schouders: 'meer' } },
  ];
  for (const d of cases) {
    it(`${d.days} times, ${d.minutes} minutes, ${d.aim}: every group is under what to expect`, () => {
      const w = fakeWizard(d);
      const out = render(w).toLowerCase();
      const lines = w.preview?.lines ?? [];
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(out, l.group).toContain(groupLabel(l.group).toLowerCase());
      expect(out).toContain(`aria-label="minder vaak"`);
    });
  }

  it('every training of the block is named with its sets and minutes, closed until you open it', () => {
    const w = fakeWizard(DRAFT);
    const out = render(w);
    const trainings = (w.proposal?.templates ?? []).slice(0, 3);
    expect(trainings.length).toBe(3);
    for (const t of trainings) expect(out).toContain(t.name);
    expect(out).toMatch(/\d+ sets, \d+ min/);
    expect(out).not.toContain('aria-expanded="true"');
  });

  it('the week has seven days, and every day says what it holds', () => {
    const out = render(fakeWizard(DRAFT));
    const sentence = out.match(/role="img" aria-label="(maandag[^"]*)"/)?.[1] ?? '';
    for (const day of ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']) expect(sentence).toContain(`${day}: `);
    expect(out.match(/data-day=/g)).toHaveLength(7);
    expect(out).toContain('3 dagen training, 4 rust. Paars is kracht. Week van 21 december.');
  });

  it('says when the block ends', () => {
    const out = render(fakeWizard(DRAFT));
    expect(out).toContain('tot 3 februari 2027');
  });

  it('with Nadruk open it keeps the lines about the glutes and the mountain', () => {
    const d: StrengthBlockDraft = { ...DRAFT, aim: 'lopen_bergen', days: 4, levels: { benen: 'meer' } };
    const out = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/forge/krachtblok?open=nadruk'] }, createElement(BlockScreen, { w: fakeWizard(d) })) as never);
    expect(out).toContain('Bil zit in benen en kost geen eigen plek.');
    expect(out).toContain('helpen je rugzak dragen');
  });

  it('says that the trainings are new ones of this block, and what Zonder benen means', () => {
    const out = render(fakeWizard({ aim: 'hypertrofie', days: 5, layout: 'auto', minutes: 75, weeks: 8, levels: {} }));
    expect(out).toContain('Dit zijn nieuwe trainingen van dit blok.');
    expect(out).toContain('Zonder benen is alleen bovenlichaam');
  });

  it('one filled button, no own colour and no storage', () => {
    expect(render(fakeWizard(DRAFT)).match(/mx-primary/g)).toHaveLength(1);
    expect(screenSrc).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(screenSrc).not.toContain('sessionStorage');
    expect(screenSrc).not.toContain('localStorage');
  });
});

describe('the steppers for the minutes per training', () => {
  const stepper = (w: Wizard) => {
    const out = render(w);
    const button = (label: string) => out.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? '';
    return { out, less: button('Minder minuten'), more: button('Meer minuten') };
  };

  it('Minder is off at 30 and Meer is off at 90', () => {
    expect(stepper(fakeWizard({ ...DRAFT, minutes: 30 })).less).toContain('disabled=""');
    expect(stepper(fakeWizard({ ...DRAFT, minutes: 30 })).more).not.toContain('disabled=""');
    expect(stepper(fakeWizard({ ...DRAFT, minutes: 90 })).more).toContain('disabled=""');
    expect(stepper(fakeWizard({ ...DRAFT, minutes: 90 })).less).not.toContain('disabled=""');
    const mid = stepper(fakeWizard({ ...DRAFT, minutes: 60 }));
    expect(mid.less).not.toContain('disabled=""');
    expect(mid.more).not.toContain('disabled=""');
    expect(mid.out).toContain('60 minuten per keer');
  });

  it('with your own trainings there is no stepper, only the line', () => {
    const keep = { ...DRAFT, layout: 'keep' as const };
    const s = stepper(fakeWizard(keep, { concept: { draft: keep, notes: [] } }));
    expect(s.less).toBe('');
    expect(s.more).toBe('');
    expect(s.out).toContain('Je eigen trainingen houden hun lengte.');
  });
});

describe('what the bar says about Akkoord', () => {
  const warning = 'In 5 weken past niet alles. Die weken krijgen minder krachttrainingen.';
  const changing = (runs: Wizard['runs'], where = '3 weken veranderen. Deze en volgende week blijven staan.') => ({
    ...fakeWizard(DRAFT), runs, effect: { where, firstWeek: [], warning, weeksChanged: 3, weeksNotFitting: 5 },
  });

  it('never says the runs stay while Akkoord takes some off', () => {
    expect(render(changing({ gone: 2, moved: 0 }))).toContain('Er vervallen 2 loopjes.');
    expect(render(changing({ gone: 2, moved: 0 }))).not.toContain('Je loopjes blijven staan.');
    expect(render(changing({ gone: 0, moved: 1 }))).toContain('Sommige loopjes verschuiven.');
  });

  it('gives the number as a ceiling when not everything fits', () => {
    expect(render(changing({ gone: 0, moved: 0 }))).toContain('Tot 3 keer kracht per week');
  });

  it('keeps the shortfall warning when no week changes', () => {
    expect(render(changing({ gone: 0, moved: 0 }, NO_CHANGE_LINE))).toContain(warning);
  });
});

describe('the question to start now', () => {
  it('says before Akkoord which week has no room, beside what does change', () => {
    const noDay = 'Je hebt geen dag voor nog een krachttraining in de week van 14 december.';
    const out = html(createElement(AskTiles, { noDay, lines: ['Erbij: wo 9 december, Benen A'] }));
    expect(out).toContain(noDay);
    expect(out).toContain('Benen A');
    expect(html(createElement(AskTiles, { lines: ['Erbij'] }))).not.toContain('geen dag');
  });
});
