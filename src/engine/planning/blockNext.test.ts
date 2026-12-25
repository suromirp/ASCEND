import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { SessionLog } from '../../models/training';
import type { BlockReview, ReviewGroup, ReviewGroupId, ReviewState } from '../forge/program/blockReview';
import { draftPreview, draftTemplates, groupSetsPerWeek, presentBlock, type DraftContext, type StrengthBlockDraft } from '../forge/program/strengthBlockDraft';
import { PHASE_MOUNTAIN } from './programLayout';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';
import { blockEndAcceptChange } from '../../storage/planning/blockEndWrite';
import { focusNow, nextBlock, nextDraft, nextFocusAdvice, nextFocusOptions, type NextFocus } from './blockNext';

const AT = '2026-12-07T09:00:00.000Z';
const TODAY = '2026-12-07';
const ctx: DraftContext = { blockLevel: { boven: 'gevorderd', benen: 'gevorderd' } };
const { templates: own } = buildDefaultProgramData();
const base: StrengthBlockDraft = { aim: 'hypertrofie', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: { rug: 'meer', kuit: 'normaal' } };
const made = draftTemplates({ draft: base, week: draftPreview(base, ctx).week, blockId: 'oud', existingIds: [] });
const templates = [...own, ...made];
const old = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id: 'oud', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 4, splitType: 'upper_lower',
  sessionTemplateIds: made.map((t) => t.id), minutesPerSession: 60, generated: true, status: 'active', createdAt: AT, updatedAt: AT, ...over,
});
const model: StrengthSettings = { strengthAim: 'hypertrofie', forgePlan: { oud: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-10-05', levels: { rug: 'meer' }, aim: 'hypertrofie' }, level: { boven: 'beginner', benen: 'beginner' } } } };
const draft = nextDraft({ old: old(), templates, model, ctx });
const next = (choice: NextFocus, over: Partial<StrengthProgramStrategy> = {}) => nextBlock({ choice, now: 'rug', old: old(over), draft: nextDraft({ old: old(over), templates, model, ctx }), ctx, templates, id: 'nieuw', today: TODAY, at: AT, planned: [] });

describe('the focus of now', () => {
  it('one group, two groups, own muscles or none', () => {
    expect(focusNow(model.forgePlan?.oud)).toBe('rug');
    expect(focusNow({ focus: { muscles: ['lats', 'biceps'], from: TODAY, levels: { rug: 'meer', armen: 'meer' } } })).toBe('same');
    expect(focusNow({ focus: { muscles: ['lats'], from: TODAY } })).toBe('same');
    expect(focusNow({ focus: { muscles: [], from: TODAY } })).toBe('none');
    expect(focusNow(undefined)).toBe('none');
  });
});

describe('the next block', () => {
  it('the same focus keeps the trainings', () => {
    const n = next('rug');
    expect(n).toMatchObject({ kind: 'same', templates: [] });
    expect(n.strategy.sessionTemplateIds).toEqual(made.map((t) => t.id));
  });

  it('another focus makes new trainings with more sets for that group, on the same days and minutes', () => {
    const n = next('schouders');
    expect(n.kind).toBe('made');
    expect(n.strategy).toMatchObject({ id: 'nieuw', startDate: '2026-12-21', sessionsPerWeek: 4, minutesPerSession: 60, plannedBlockWeeks: 8, generated: true });
    expect(n.templates).toHaveLength(4);
    expect(n.templates.every((t) => t.id.startsWith('tpl_kb_nieuw_'))).toBe(true);
    const sets = (d: StrengthBlockDraft, g: string) => draftPreview(d, ctx).lines.find((l) => l.group === g)?.sets ?? 0;
    expect(sets(n.draft, 'schouders')).toBeGreaterThan(sets(draft, 'schouders'));
    expect(sets(n.draft, 'rug')).toBeLessThan(sets(draft, 'rug'));
  });

  it('none takes the focus away', () => {
    expect(next('none').draft.levels.rug).toBeUndefined();
    expect(next('none').kind).toBe('made');
  });

  it('makes fewer trainings when the plan has no day for the old number, also with the same focus', () => {
    const fits = nextDraft({ old: old(), templates, model, ctx, hasRoom: (d) => d.days <= 1 });
    expect(fits.days).toBe(1);
    const n = nextBlock({ choice: 'rug', now: 'rug', old: old(), draft: fits, ctx, templates, id: 'nieuw', today: TODAY, at: AT, planned: [] });
    expect(n).toMatchObject({ kind: 'made', noRoom: true, rhythm: { days: 1, wasDays: 4 } });
    expect(n.preview?.week.days.map((d) => d.kind)).toEqual(['heel_zwaar']);
    expect(n.strategy).toMatchObject({ sessionsPerWeek: 1, sessionTemplateIds: [n.templates[0].id] });
  });

  it('an old block the plan holds goes on with the same focus; another focus fits its new trainings', () => {
    const fits = nextDraft({ old: old(), templates, model, ctx, hasRoom: (d) => d.days <= 2 });
    const held = (choice: NextFocus) => nextBlock({ choice, now: 'rug', old: old(), draft: fits, ctx, templates, id: 'nieuw', today: TODAY, at: AT, planned: [], held: true });
    expect(held('rug')).toMatchObject({ kind: 'same', strategy: { sessionsPerWeek: 4 } });
    expect(held('schouders')).toMatchObject({ kind: 'made', noRoom: true, strategy: { sessionsPerWeek: 2 } });
  });

  it('your own trainings stay, also without a day for all of them', () => {
    const keep = nextDraft({ old: old({ generated: false }), templates, model, ctx, hasRoom: () => false });
    expect(keep).toMatchObject({ layout: 'keep', days: 4 });
    expect(nextBlock({ choice: 'rug', now: 'rug', old: old({ generated: false }), draft: keep, ctx, templates, id: 'nieuw', today: TODAY, at: AT, planned: [] }).kind).toBe('same');
  });

  it('trainings the app did not make always stay', () => {
    const n = next('schouders', { generated: undefined, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], sessionsPerWeek: 2 });
    expect(n).toMatchObject({ kind: 'mark', templates: [] });
    expect(n.strategy.sessionTemplateIds).toEqual(['tpl_upper_a', 'tpl_lower_a']);
  });
});

describe('what Akkoord writes', () => {
  const change = (choice: NextFocus, logs: SessionLog[] = [], stored: StrengthSettings = model) => {
    const n = next(choice);
    return blockEndAcceptChange({ oldId: 'oud', newId: 'nieuw', light: false, start: TODAY, today: TODAY, now: AT, logs, ...(n.kind === 'same' ? {} : { chosen: { draft: n.draft, made: n.kind === 'made' } }) })(stored).forgePlan;
  };

  it('the same focus counts from today again, another one takes its place, and the old block stays', () => {
    expect(change('rug')?.nieuw.focus).toMatchObject({ levels: { rug: 'meer' }, from: TODAY });
    expect(change('schouders')?.nieuw.focus).toMatchObject({ levels: { schouders: 'meer' }, from: TODAY });
    expect(change('none')?.nieuw.focus).toBeUndefined();
    expect(change('schouders')?.oud).toEqual(model.forgePlan?.oud);
  });

  it('the level goes along, as it is now', () => {
    const beginner: StrengthSettings = { ...model, levelHistory: [{ level: 'beginner', from: '2026-10-05', source: 'zelf' }] };
    expect(change('rug', [], beginner)?.nieuw.level).toEqual({ boven: 'beginner', benen: 'beginner' });
    expect(change('schouders', [], beginner)?.nieuw.level).toEqual({ boven: 'beginner', benen: 'beginner' });
  });

  it('a block from before the level gets the level of today, so an unknown one starts careful', () => {
    const { level: _level, ...without } = model.forgePlan?.oud ?? {};
    void _level;
    expect(change('rug', [], { ...model, forgePlan: { oud: without } })?.nieuw.level).toEqual({ boven: 'beginner', benen: 'beginner' });
  });

  it('new trainings remember the heavy running days they were made with, your own trainings those they had', () => {
    const accept = (chosen: { draft: StrengthBlockDraft; made: boolean; heavyRunDays?: number }) =>
      blockEndAcceptChange({ oldId: 'oud', newId: 'nieuw', light: false, start: TODAY, today: TODAY, now: AT, logs: [], chosen })(
        { ...model, forgePlan: { oud: { ...model.forgePlan?.oud, focus: { muscles: [], from: '2026-10-05', levels: { rug: 'meer' }, heavyRunDays: 2 } } } }).forgePlan?.nieuw.focus?.heavyRunDays;
    const other = next('schouders').draft;
    expect(accept({ draft: other, made: true, heavyRunDays: 1 })).toBe(1);
    expect(accept({ draft: { ...other, layout: 'keep' }, made: false })).toBe(2);
  });
});

describe('the choices and the advice', () => {
  const options = nextFocusOptions({ now: 'rug', old: old(), templates, draft, ctx });
  const group = (g: ReviewGroupId, state: ReviewState): ReviewGroup => ({ group: g, state, up: 0, down: 0, measured: 1, unmeasured: { few: 0, apart: 0, fresh: 0 } });
  const review = (others: ReviewGroup[], hardSets: BlockReview['hardSets'] = {}, done = 24): BlockReview => ({
    from: '', to: '', weeks: [], trainings: { done, planned: 24, noSets: 0 }, sets: { done: 0, planned: 0 }, silentWeeks: 0, short: false, others, milestones: [], tiredWeeks: 0, hardSets,
  });
  const advice = (r: BlockReview, now: NextFocus = 'rug', o = options) => nextFocusAdvice({ review: r, now, options: o, draft, ctx });

  it('every group once, and none at the end; two groups at once stay possible as they are', () => {
    expect(options.map((o) => o.choice)).toEqual(['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit', 'none']);
    expect(nextFocusOptions({ now: 'same', old: old(), templates, draft, ctx })[0].choice).toBe('same');
  });

  it('no focus on the legs in a mountain phase, with the reason', () => {
    const berg = nextFocusOptions({ now: 'rug', old: old(), templates, draft, ctx: { ...ctx, phaseId: PHASE_MOUNTAIN } });
    expect(berg.find((o) => o.choice === 'benen')?.refused).toBeTruthy();
    expect(berg.find((o) => o.choice === 'schouders')?.refused).toBeUndefined();
  });

  it('too little done: the same focus again', () => {
    expect(advice(review([group('borst', 'same')], {}, 17))).toEqual({ choice: 'rug', why: 'again' });
    expect(advice(review([group('borst', 'same')], {}, 18)).why).toBe('behind');
    expect(advice(review([], {}, 3), 'none')).toEqual({ choice: 'none', why: 'none' });
  });

  it('the group behind that got too few sets, the smallest share first', () => {
    expect(advice(review([group('borst', 'same'), group('schouders', 'down'), group('armen', 'up')], { borst: 9, schouders: 2, armen: 1 }))).toEqual({ choice: 'schouders', why: 'behind', state: 'down' });
  });

  it('everything up, or only unmeasured: no advice', () => {
    expect(advice(review([group('borst', 'up'), group('armen', 'few'), group('kuit', 'gym')]))).toEqual({ choice: 'none', why: 'none' });
  });

  it('never a group the rules refuse', () => {
    const refused = options.map((o) => (o.choice === 'borst' ? { ...o, refused: 'Geen plek meer.' } : o));
    expect(advice(review([group('borst', 'same')]), 'rug', refused).choice).toBe('none');
  });

  it('a group that had its sets and stayed level gets no advice for more', () => {
    expect(advice(review([group('borst', 'same')], { borst: 30 }))).toEqual({ choice: 'none', why: 'none' });
  });
});

describe('a promise of more sets', () => {
  it('counts with the trainings of the block that ends: they make room for a group that would else get no more', () => {
    const chest: StrengthBlockDraft = { aim: 'kracht', days: 4, layout: 'auto', minutes: 45, weeks: 8, levels: { borst: 'meer' } };
    const trainings = draftTemplates({ draft: chest, week: draftPreview(chest, ctx).week, blockId: 'oud', existingIds: [] });
    const strategy = old({ sessionTemplateIds: trainings.map((t) => t.id), minutesPerSession: 45 });
    const settings: StrengthSettings = { strengthAim: 'kracht', forgePlan: { oud: { focus: { muscles: ['chest'], from: '2026-10-05', levels: { borst: 'meer' }, aim: 'kracht' } } } };
    const back = (c: DraftContext) => nextFocusOptions({ now: 'borst', old: strategy, templates: trainings, draft: nextDraft({ old: strategy, templates: trainings, model: settings, ctx: c }), ctx: c }).find((o) => o.choice === 'rug');
    expect(back(ctx)?.refused).toBeDefined();
    expect(back({ ...ctx, ...presentBlock({ strategy, over: true, templates: trainings, model: settings }) })).toEqual({ choice: 'rug' });
  });

  // Every group from every emphasis, over the days and minutes the wizard knows.
  const cases = [2, 3, 4, 5].flatMap((days) => [30, 45, 60, 90].flatMap((minutes) => (['rug', 'benen', 'armen'] as const).map((from) => [days, minutes, from] as const)));
  it.each(cases)('%i days of %i minutes, from %s: what you can choose really gets more', (days, minutes, from) => {
    const start: StrengthBlockDraft = { ...base, days, minutes, levels: { [from]: 'meer' } };
    const week = draftPreview(start, ctx).week;
    const mine = draftTemplates({ draft: start, week, blockId: 'oud', existingIds: [] });
    const block = old({ sessionsPerWeek: days, minutesPerSession: minutes, sessionTemplateIds: mine.map((t) => t.id) });
    const all = [...own, ...mine];
    const now = nextDraft({ old: block, templates: all, model, ctx });
    for (const o of nextFocusOptions({ now: from, old: block, templates: all, draft: { ...now, levels: start.levels }, ctx })) {
      if (o.refused !== undefined || o.choice === from || o.choice === 'none' || o.choice === 'same') continue;
      const made = nextBlock({ choice: o.choice, now: from, old: block, draft: { ...now, levels: start.levels }, ctx, templates: all, id: 'nieuw', today: TODAY, at: AT, planned: [] });
      const sets = (list: typeof mine) => groupSetsPerWeek(list.map((t) => t.exercises ?? []), o.choice as ReviewGroupId);
      expect(sets(made.templates), `${o.choice}`).toBeGreaterThan(sets(mine));
    }
  });

  it('says it when the rules cannot keep your days or minutes', () => {
    const six = old({ sessionsPerWeek: 6, minutesPerSession: 40 });
    const made = nextBlock({ choice: 'none', now: 'rug', old: six, draft: nextDraft({ old: six, templates, model, ctx }), ctx, templates, id: 'nieuw', today: TODAY, at: AT, planned: [] });
    expect(made.rhythm).toMatchObject({ days: 5, wasDays: 6, wasMinutes: 40 });
    expect(next('schouders').rhythm).toBeUndefined();
  });
});
