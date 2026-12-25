// With one level, also without levelMode or with an unknown value, no screen shows anything about parts. With a level
// per part the line stands on the screen Krachtblok and the sheet has two rows.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type StrengthBlockDraft } from '../../../engine/forge/program/strengthBlockDraft';
import { acceptOn } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { strengthBlockView } from '../../../engine/forge/program/strengthBlock';
import type { LevelEntry } from '../../../engine/forge/program/strengthSettings/levelHistory';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { Wizard } from './useWizard';

const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app.value }));
vi.mock('../program/useStrengthMilestones', () => ({ useStrengthMilestones: () => ({ state: { phase: 'ready', rows: [] }, retry: () => undefined }) }));
vi.mock('../../core/stage/Stage', () => ({ Stage: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../../utils/useSheetClose', () => ({ useSheetClose: () => ({ closing: false, requestClose: () => undefined }) }));
vi.mock('../program/useLevelWrite', () => ({ useLevelWrite: () => ({ busy: false, problem: undefined, write: async () => undefined }) }));

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { BlockScreen } = await import('./BlockScreen');
const { LevelSheet } = await import('../program/LevelSheet');
const { PartLevelSheet } = await import('../program/PartLevelSheet');
const { MilestonesSheet } = await import('../program/MilestonesSheet');

const TODAY = '2026-12-09';
const NOW = '2026-12-09T10:00:00.000Z';
const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer' } };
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
    effect: undefined, runs: { gone: 0, moved: 0 }, week: undefined, busy: false, today: TODAY, view: strengthBlockView({ strategies: [], templates: made, strengthModel: model, today: TODAY }),
    set: () => undefined, setBlockChoice: () => undefined, discard: () => undefined, accept: async () => ({ saved: false, note: '' }),
  } as unknown as Wizard;
}

const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, node) as never);
// "benen en bil" in lower case also ends a list of muscle groups, so only the level line of that part counts.
const PARTS_WORDS = /Bovenlichaam|Benen en bil|bovenlichaam|benen en bil (beginner|gevorderd|ervaren)|Je romp heeft geen eigen niveau/;
const BOTH: StrengthSettings = {
  levelMode: 'onderdeel',
  levelHistory: [entry('gevorderd', '2026-12-03', 'voorstel', 'boven'), entry('beginner', '2026-12-05', 'zelf', 'benen')],
};

describe('One level: nothing about parts on any screen', () => {
  for (const [name, mode] of [['zonder levelMode', undefined], ['met een', 'een'], ['met een onbekende waarde', 'raar']] as const) {
    it(`${name}: the screen Krachtblok and the sheet Mijlpalen say nothing about parts`, () => {
      setApp({ levelHistory: [entry('beginner', '2026-11-01', 'zelf', 'benen')], ...(mode ? { levelMode: mode as 'een' } : {}) });
      const out = html(createElement(BlockScreen, { w: wizard() }));
      expect(out).not.toMatch(PARTS_WORDS);
      expect(out).toContain('Je niveau: Beginner.');
      expect(html(createElement(MilestonesSheet, { state: { phase: 'ready', rows: [] }, onRetry: () => undefined, onClose: () => undefined }))).not.toMatch(PARTS_WORDS);
    });

    it(`${name}: the sheet Je niveau shows the switch and the three rows, no rows per part`, () => {
      setApp({ ...(mode ? { levelMode: mode as 'een' } : {}) });
      const out = html(createElement(LevelSheet, { onClose: () => undefined }));
      expect(out).toContain('Eén niveau');
      expect(out).toContain('Beginner');
      expect(out).toContain('Ervaren');
      expect(out).not.toMatch(/Bovenlichaam|Benen en bil|romp/);
    });
  }
});

describe('Per part', () => {
  it('the screen says it in one line with a question and the button Aanpassen', () => {
    setApp(BOTH);
    const out = html(createElement(BlockScreen, { w: wizard() }));
    expect(out).toContain('Je niveau: bovenlichaam gevorderd, benen en bil beginner. Klopt dit?');
    expect(out).toContain('Aanpassen');
    // The screen promises no sets because of the level.
    expect(out).not.toMatch(/staan op beginner|niveau.{0,40}sets/i);
  });

  it('the sheet Je niveau shows the switch, two rows with the level on the right and the one line about the trunk', () => {
    setApp(BOTH);
    const out = html(createElement(LevelSheet, { onClose: () => undefined }));
    expect(out).toContain('Hoe de app je niveau bijhoudt');
    expect(out).toContain('aria-label="Bovenlichaam, gevorderd, sinds 3 december."');
    expect(out).toContain('aria-label="Benen en bil, beginner, dat koos je zelf op 5 december."');
    expect(out).toContain('Je romp heeft geen eigen niveau. Daar verandert het niets.');
    expect(out).toContain('data-sheet-from');
    // No row of the single level.
    expect(out).not.toContain('role="radiogroup"');
  });

  it('the second sheet has the title of the part, the empty state and three rows with a check on the chosen one', () => {
    setApp(BOTH);
    const out = html(createElement(PartLevelSheet, { part: 'benen', onClose: () => undefined }));
    expect(out).toContain('Je niveau');
    expect(out).toContain('Benen en bil');
    expect(out).toContain('Je deed hier nog geen trainingen voor, dus je begint voorzichtig als beginner.');
    expect(out).toMatch(/aria-checked="true"[^>]*>.{0,80}Beginner/s);
    expect(out).toContain('Annuleren');
    expect(out).toContain('Een nieuw blok rekent met je niveau bij Akkoord. Als Beginner krijgen rug, borst en benen een lager doel.');
  });

  it('the sheet Mijlpalen groups per part', () => {
    setApp(BOTH);
    const rows = [{ id: 'lift:squat:1|man', milestoneId: 'lift:squat:1', clearedDate: '2026-12-01', sourceSessionLogId: 'x', figure: 'man' as const, weightKg: 80, reps: 5 }];
    const out = html(createElement(MilestonesSheet, { state: { phase: 'ready', rows }, onRetry: () => undefined, onClose: () => undefined }));
    expect(out).toContain('Benen en bil');
  });
});
