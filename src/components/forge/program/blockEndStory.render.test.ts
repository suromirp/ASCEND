// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, useState } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { BlockReview } from '../../../engine/forge/program/blockReview';
import type { VarietyRow } from '../../../engine/forge/program/blockVariety';
import { focusNow, nextBlock, nextDraft, nextFocusOptions, type FocusAdvice, type NextFocus } from '../../../engine/planning/blockNext';
import { blockEndLight, blockEndView, type BlockEndInput } from '../../../engine/planning/blockEnd';
import { conceptBase, hasConcept, clearConcept, loadConcept, saveConcept } from '../../../utils/strengthBlockConcept';
import type { BlockEnd, BlockEndOutcome } from './useBlockEnd';

const data = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('./useBlockReview', () => ({ useBlockReview: () => data.current }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: {} } }) }));
const { BlockEndStory } = await import('./BlockEndStory');

const TODAY = '2026-12-07';
vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T09:00:00.000Z`) });
const { templates } = buildDefaultProgramData();
const old: StrengthProgramStrategy = {
  id: 'strength_old', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], generated: true, status: 'active', createdAt: '2026-10-05T08:00:00.000Z', updatedAt: '2026-10-05T08:00:00.000Z',
};
const model = { forgePlan: { strength_old: { focus: { muscles: ['lats' as const], from: '2026-10-05', levels: { rug: 'meer' as const } } } } };
const ctx = { blockLevel: { boven: 'gevorderd' as const, benen: 'gevorderd' as const } };
const draft = nextDraft({ old, templates, model, ctx });
const now = focusNow(model.forgePlan.strength_old);
const review: BlockReview = {
  from: '2026-10-05', to: '2026-11-30', weeks: Array.from({ length: 8 }, (_, i) => ({ start: `w${i}`, trainings: 2, done: 20, planned: 24 })), trainings: { done: 15, planned: 16, noSets: 0 }, sets: { done: 160, planned: 192 },
  silentWeeks: 0, short: false, milestones: [], tiredWeeks: 0, hardSets: {},
  focus: { group: 'rug', groups: ['rug'], ownMuscles: false, state: 'up', up: 1, down: 0, measured: 1, unmeasured: { few: 0, apart: 0, fresh: 0 }, row: { key: 'k', name: 'Lat Pulldown', group: 'rug', state: 'up', sessions: 8, kind: 'weight', from: { kg: 50, reps: 8 }, to: { kg: 55, reps: 8 }, change: { unit: 'kg', by: 5 } } },
  others: [{ group: 'benen', state: 'few', up: 0, down: 0, measured: 0, unmeasured: { few: 1, apart: 0, fresh: 0 }, row: { key: 'l', name: 'Leg Press', group: 'benen', state: 'few', sessions: 2, kind: 'weight' } }],
};
const swap: VarietyRow = { templateId: 'tpl_upper_a', trainingName: 'Upper A', slot: 's1', base: 'lat-pulldown', from: 'lat-pulldown', to: 'assisted-pull-up', fromName: 'Lat Pulldown', toName: 'Machine-Assisted Pull-Up' };

interface Setup { advice?: FocusAdvice; reviewed?: BlockReview | undefined; variety?: VarietyRow[]; outcome?: BlockEndOutcome; busy?: boolean; over?: Partial<BlockEndInput>; locked?: boolean; gone?: boolean; more?: Partial<Record<'effect' | 'level' | 'ramp', unknown>> }
function open(setup: Setup = {}) {
  data.current = { review: 'reviewed' in setup ? setup.reviewed : review, options: nextFocusOptions({ now, old, templates, draft, ctx }), advice: setup.advice, beginner: false };
  const view = blockEndView({ strategies: [old], templates, model, logs: [], levels: { mode: 'een', boven: 'gevorderd', benen: 'gevorderd' }, today: TODAY, conceptOpen: false, ...setup.over })!;
  const accept = vi.fn(async (_light: boolean, _swaps?: readonly VarietyRow[]): Promise<BlockEndOutcome> => setup.outcome ?? { done: true });
  const decline = vi.fn(async (): Promise<BlockEndOutcome> => setup.outcome ?? { done: true });
  const onClose = vi.fn();
  const Host = () => {
    const [picked, chooseFocus] = useState<NextFocus | undefined>(undefined);
    const choice = picked ?? now;
    const path = useLocation().pathname;
    const block = nextBlock({ choice, now, old, draft, ctx, templates, id: 'strength_new', today: TODAY, at: `${TODAY}T09:00:00.000Z`, planned: [] });
    const blockEnd = { view: setup.gone ? undefined : view, locked: setup.locked ?? false, strategy: old, model, draft, ctx, now, choice, chosen: picked !== undefined, chooseFocus, block, next: block.strategy, variety: setup.variety ?? [], planned: [{ templateId: 'tpl_upper_a', status: 'planned', scheduledDate: '2026-12-01' }, { templateId: 'tpl_upper_a', status: 'planned', scheduledDate: '2026-12-22' }], level: undefined, ramp: undefined, effect: undefined, logs: [], light: blockEndLight({ start: block.strategy.startDate, model, today: TODAY }), busy: setup.busy ?? false, accept, decline, ...setup.more } as unknown as BlockEnd;
    return createElement('div', { 'data-path': path }, createElement(BlockEndStory, { view, blockEnd, onClose }));
  };
  render(createElement(MemoryRouter, null, createElement(Host)));
  const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name || b.querySelector('span > span')?.textContent === name || b.getAttribute('aria-label') === name);
  const press = (name: string) => { const b = button(name); if (!b) throw new Error(`no button ${name}`); fireEvent.click(b); };
  const words = () => document.querySelector('[role="dialog"]')?.textContent?.replaceAll('\u00a0', ' ') ?? '';
  const toEnd = () => { while (!button('Akkoord') && !button('Bezig…')) press(button('Verder') ? 'Verder' : 'Kies je volgende blok'); };
  return { button, press, words, toEnd, accept, decline, onClose };
}

afterEach(() => { cleanup(); clearConcept(); });

describe('the story at the end of a block', () => {
  it('one fact per page, and back again', () => {
    const s = open();
    expect(s.words()).toContain('Je blok is klaar');
    expect(s.words()).toContain('15van 16');
    expect(s.button('Terug')).toBeUndefined();
    s.press('Verder');
    expect(s.words()).toContain('+5kg');
    s.press('Verder');
    expect(s.words()).toContain('Te weinig gemeten');
    s.press('Kies je volgende blok');
    expect(s.words()).toContain('Kies je nadruk');
    s.press('Terug');
    expect(s.words()).toContain('Te weinig gemeten');
  });

  it('nothing is written before Akkoord, and closing writes nothing either', async () => {
    const s = open();
    s.toEnd();
    s.press('Schouders');
    s.press('Sluiten');
    await waitFor(() => expect(s.onClose).toHaveBeenCalledTimes(1));
    expect(s.accept).not.toHaveBeenCalled();
    expect(s.decline).not.toHaveBeenCalled();
  });

  it('another group says that new trainings come, and the choice survives going back', () => {
    const s = open();
    s.toEnd();
    expect(s.words()).toContain('Je houdt dezelfde dagen.');
    expect(s.words()).not.toContain('Wat verandert er');
    expect(s.words()).toContain('Akkoord: dezelfde trainingen, eerst een lichte week. Liever niet: je blok loopt 4 weken door.');
    s.press('Schouders');
    expect(s.words()).toContain('Nieuwe trainingenJe krijgt meer sets voor je schouders.');
    expect(s.words()).toContain('Je traint even vaak.');
    expect(s.words()).toContain('Akkoord: nieuwe trainingen vanaf 21 december, eerst een lichte week.');
    s.press('Terug');
    s.press('Kies je volgende blok');
    expect(s.button('Schouders')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('the advice stands beside the group with its reason, and does not choose for you', () => {
    const s = open({ advice: { choice: 'benen', why: 'behind', state: 'same' } as FocusAdvice });
    s.toEnd();
    expect(s.button('Benenadvies')?.getAttribute('aria-pressed')).toBe('false');
    expect(s.words()).toContain('Benen bleef gelijk en kreeg minder sets dan bij je doel hoort.');
  });

  it('after a pause the switch is the calm return, with what it does', async () => {
    const s = open({ over: {
      logs: [{ id: 'l-oud', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-26', completedAt: '2026-10-26T10:00:00.000Z', variant: 'full', durationMinutes: 60 }] as unknown as BlockEndInput['logs'],
      planned: [{ id: 'p-next', templateId: 'tpl_upper_a', scheduledDate: '2026-12-08', status: 'planned' }] as unknown as NonNullable<BlockEndInput['planned']>,
      slotsFor: () => [{ id: 's1', exerciseName: 'Squat', sets: 4, reps: '5-8' }] as unknown as ReturnType<NonNullable<BlockEndInput['slotsFor']>>,
    } });
    s.toEnd();
    for (const line of ['Begin rustig terug', 'Je laatste krachttraining was 6 weken geleden.', 'Squat: 2 sets in plaats van 4.']) expect(s.words()).toContain(line);
    expect(s.words()).not.toContain('Begin met een lichte week');
    s.press('Akkoord');
    await waitFor(() => expect(s.words()).toMatch(/Rustig terug(Deze week|\d weken, vanaf deze week)/));
  });

  it('a beginner starts without the light week, and a block of 4 weeks has no switch', () => {
    const s = open({ over: { levels: { mode: 'een', boven: 'beginner', benen: 'beginner' } } });
    s.toEnd();
    expect(document.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('false');
    expect(s.words()).not.toContain('de helft van je sets');
    cleanup();
    const short = open({ over: { strategies: [{ ...old, plannedBlockWeeks: 4, plannedEndDate: '2026-11-02' }] } });
    short.toEnd();
    expect(document.querySelector('[role="switch"]')).toBeNull();
  });

  it('Akkoord takes the light week and the exercises you left on, and says what stands now', async () => {
    const s = open({ variety: [swap, { ...swap, slot: 's2', to: 'face-pull', toName: 'Face Pull' }] });
    s.toEnd();
    s.press('Per oefening');
    fireEvent.click([...document.querySelectorAll('[role="switch"]')].find((b) => b.textContent?.startsWith('Face Pull'))!);
    s.press('Akkoord');
    await waitFor(() => expect(s.words()).toContain('Je blok staat'));
    expect(s.accept).toHaveBeenCalledWith(true, [swap]);
    for (const line of ['Je nadruk ligt op je rug.', 'Eerste trainingDinsdag 22 december', 'Lichte week1 week, vanaf maandag 21 december', 'Je blok loopt van 21 december tot 15 februari 2027.']) expect(s.words()).toContain(line);
    expect(s.onClose).not.toHaveBeenCalled();
    s.press('Klaar');
    await waitFor(() => expect(s.onClose).toHaveBeenCalledTimes(1));
  });

  it('when saving fails you stay on the page and read why', async () => {
    const s = open({ outcome: { done: false, note: 'Opslaan lukte niet. Er is niets veranderd.' } });
    s.toEnd();
    s.press('Akkoord');
    await waitFor(() => expect(document.querySelector('[role="alert"]')?.textContent).toBe('Opslaan lukte niet. Er is niets veranderd.'));
    expect(s.words()).not.toContain('Je blok staat');
    expect(s.onClose).not.toHaveBeenCalled();
  });

  it('Liever niet says what it does and closes', async () => {
    const s = open();
    s.toEnd();
    expect(s.words()).toContain('Liever niet: je blok loopt 4 weken door.');
    s.press('Liever niet');
    await waitFor(() => expect(s.onClose).toHaveBeenCalledTimes(1));
    expect(s.decline).toHaveBeenCalledTimes(1);
  });

  it('while saving no button and no close works', () => {
    const s = open({ busy: true });
    s.toEnd();
    expect(s.button('Bezig…')?.hasAttribute('disabled')).toBe(true);
    expect(s.button('Sluiten')?.hasAttribute('disabled')).toBe(true);
  });

  it('Zelf samenstellen opens the wizard with your choice filled in', () => {
    const s = open();
    s.toEnd();
    s.press('Schouders');
    s.press('Zelf samenstellen');
    expect(hasConcept(conceptBase('strength_old'))).toBe(true);
    expect(document.querySelector('[data-path]')?.getAttribute('data-path')).not.toBe('/');
    expect(s.accept).not.toHaveBeenCalled();
  });

  it('opening it again keeps what you changed in the wizard, until you choose another emphasis', () => {
    const base = conceptBase('strength_old');
    const own = (choice?: string) => { const s = open(); s.toEnd(); if (choice) s.press(choice); s.press('Zelf samenstellen'); cleanup(); };
    own('Schouders');
    const mine = loadConcept(base)!;
    saveConcept({ ...mine, draft: { ...mine.draft, minutes: 45 } }, base);
    own('Schouders');
    expect(loadConcept(base)?.draft.minutes).toBe(45);
    // Without a tap the emphasis stands on the one of the old block again; that is no choice.
    own();
    expect(loadConcept(base)?.draft.minutes).toBe(45);
    own('Borst');
    expect(loadConcept(base)?.draft.minutes).not.toBe(45);
  });

  it('without a review you can still choose', () => {
    const s = open({ reviewed: undefined });
    expect(s.words()).toContain('Je terugblik kon niet worden gemaakt.');
    expect(s.button('Akkoord')).toBeDefined();
  });

  it('shows what the planning, the level and the build-up do before Akkoord', () => {
    const s = open({ more: {
      effect: { headline: 'Vanaf ma 14 december: Full body A erbij.', where: '7 weken veranderen.', firstWeek: ['Weg: di 15 december, Upper A'], warning: 'In 1 week past niet alles.', weeksChanged: 7, weeksNotFitting: 1, others: { gone: [{ name: 'Rustige duurloop', count: 6 }], moved: [{ name: 'Lange duurloop', count: 1 }] } },
      level: { proposal: {}, text: { title: 'Je niveau wordt Gevorderd', changes: ['Meer sets per spier.'] } },
      ramp: { from: TODAY },
    } });
    s.toEnd();
    s.press('Schouders');
    for (const line of ['Vanaf ma 14 december: Full body A erbij.', '7 weken veranderen.', 'Vervalt: Rustige duurloop (6 keer). Andere dag: Lange duurloop.', 'In 1 week past niet alles.', 'Je niveau wordt Gevorderd', 'Meer sets per spier.', 'Je begint op je aantal sets van nu.', 'andere trainingen vervallen. Liever niet: je blok loopt 4 weken door.']) expect(s.words()).toContain(line);
    // Fewer trainings in one week contradicts it.
    expect(s.words()).not.toContain('Je traint even vaak.');
  });

  it('when the block changed in the meantime there is nothing left to answer', async () => {
    const s = open({ gone: true });
    while (!s.button('Sluiten') || s.button('Verder') || s.button('Kies je volgende blok')) s.press(s.button('Verder') ? 'Verder' : 'Kies je volgende blok');
    expect(s.words()).toContain('Je blok is intussen veranderd.');
    expect(s.button('Akkoord')).toBeUndefined();
    expect(s.button('Liever niet')).toBeUndefined();
  });

  it('after a half write no second Akkoord', () => {
    const s = open({ locked: true });
    while (s.button('Verder') || s.button('Kies je volgende blok')) s.press(s.button('Verder') ? 'Verder' : 'Kies je volgende blok');
    expect(s.button('Akkoord')).toBeUndefined();
  });
});
