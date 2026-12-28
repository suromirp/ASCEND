import { inDoingOrder } from '../exerciseOrder';
import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../../models/strengthProgram';
import type { SessionLog, SessionTemplate } from '../../../../models/training';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type DraftContext, type StrengthBlockDraft, DRAFT_MINUTES } from '../strengthBlockDraft';
import { PHASE_BASE, PHASE_MOUNTAIN, layoutPhasesForGoal } from '../../../planning/programLayout';
import { FIRST_STEP, stepPath } from './wizardSteps';
import { FIVE_DAYS_LINE, fiveDaysAdvice, layoutRows, minutesLine, runLoadLine, settleLayout, attendanceAdvice, strengthAttendance } from './wizardTrainings';
import { TEN_SETS_LINE, THREE_MORE_LINE, levelOptions, moreDaysDraft, draftFocusPlan, placesView, settleLevels } from './wizardFocus';
import { UPPER_HEAVY_GONE_LINE, conceptDiffers, conceptStore, initialConcept, parseConcept, sameDraft, startNotes, type HeldConcept } from './wizardConcept';
import { addDays } from '../../../../utils/dates';
import { isRestWeekAt } from '../../../week/weekLoadChange';
import { runDaysOfWeek, wizardContext } from './wizardContext';
import { overviewView, FULL_BODY_LINE } from './wizardOverview';
import { MUSCLE_GROUPS } from '../../../../models/exercise';
import { weekValue } from '../../muscles/muscleBudget';
import { rampEntryFor, rampWeek } from '../strengthRamp';

const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} };
const draft = (patch: Partial<StrengthBlockDraft>): StrengthBlockDraft => ({ ...DRAFT, ...patch });
const CURRENT: StrengthProgramStrategy = {
  id: 'strength_oud', source: 'manual', startDate: '2026-11-23', plannedBlockWeeks: 8, plannedEndDate: '2027-01-18',
  sessionsPerWeek: 3, splitType: 'upper_lower', sessionTemplateIds: ['t1', 't2', 't3'], minutesPerSession: 75,
  status: 'active', createdAt: '2026-11-23T08:00:00.000Z', updatedAt: '2026-11-23T08:00:00.000Z',
};
const TEMPLATES = ['t1', 't2', 't3', 't4'].map((id) => ({ id, durationVariants: { full: 60 } }));

describe('the addresses', () => {
  it('the screen has one address; the emphasis and the screen after Akkoord have their own', () => {
    expect(FIRST_STEP).toBe('doel');
    expect(stepPath('doel')).toBe('/forge/krachtblok');
    expect(stepPath('nadruk')).toBe('/forge/krachtblok?open=nadruk');
    expect(stepPath('klaar')).toBe('/forge/krachtblok/klaar');
  });

  it('what the page shows after an adjustment is always something the rule allows', () => {
    for (const days of [2, 3, 4, 5]) for (const minutes of [45, 60, 75]) {
      for (const levels of [{}, { rug: 'meer' }, { rug: 'meer', borst: 'meer', armen: 'meer' }, { benen: 'onderhouden' }] as const) {
        const d = draft({ days, minutes, levels });
        const settled = settleLevels(d, {});
        expect(draftFocusPlan({ ...d, levels: settled.levels }, {}).refused).toEqual([]);
      }
    }
  });
});

describe('the start state', () => {
  const base = { aim: 'hypertrofie' as const, over: false, templates: TEMPLATES, model: undefined };

  it('without a block: the advice, a new block', () => {
    const c = initialConcept({ ...base, strategy: undefined });
    expect(c.draft).toEqual({ aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} });
    expect(c.notes).toEqual([]);
  });

  it('with an own block: what the block is now, and keep your current trainings (Akkoord stays off until something changes)', () => {
    const c = initialConcept({ ...base, strategy: CURRENT });
    expect(c.draft).toMatchObject({ days: 3, layout: 'keep', minutes: 75, weeks: 8 });
    // Without a length and end it opens without one: other minutes add none, and 8 weeks is a change. Only an end counts.
    const { plannedBlockWeeks: _w, plannedEndDate: _e, ...open } = CURRENT;
    void _w; void _e;
    const o = initialConcept({ ...base, strategy: open });
    expect(o.draft.weeks).toBe(0);
    expect(parseConcept(JSON.stringify(o))?.draft.weeks).toBe(0);
    expect(conceptDiffers({ concept: o, initial: o })).toBe(false);
    expect(conceptDiffers({ concept: { ...o, draft: { ...o.draft, weeks: 8 } }, initial: o })).toBe(true);
    expect(initialConcept({ ...base, strategy: { ...open, plannedEndDate: addDays(open.startDate, 84) } }).draft.weeks).toBe(12);
  });

  const made: StrengthProgramStrategy = { ...CURRENT, generated: true, splitType: 'upper_heavy', sessionsPerWeek: 4, minutesPerSession: 60, sessionTemplateIds: ['t1', 't2', 't3', 't4'] };
  const heavyModel = { forgePlan: { strength_oud: { focus: { muscles: [], from: '2026-11-23', levels: { rug: 'meer', borst: 'meer' } as never } } } };

  it('a saved heavy upper week that Automatisch also picks now opens as Automatisch, without a line', () => {
    const c = initialConcept({ ...base, strategy: made, model: heavyModel });
    expect(c.draft).toMatchObject({ days: 4, layout: 'auto' });
    expect(c.notes).toEqual([]);
    expect(c.adjusted).toBeUndefined();
  });

  it('chest on Meer from another goal opens on Normaal with the mountain goal, as Forge counts it', () => {
    const withAim = (aim?: 'hypertrofie' | 'lopen_bergen') => ({ forgePlan: { strength_oud: { focus: { muscles: [], from: '2026-11-23', levels: { rug: 'meer', borst: 'meer' } as never, ...(aim ? { aim } : {}) } } } });
    const levelsOf = (aim: 'hypertrofie' | 'lopen_bergen', stored?: 'hypertrofie' | 'lopen_bergen') => initialConcept({ ...base, aim, strategy: made, model: withAim(stored) }).draft.levels;
    expect(levelsOf('lopen_bergen')).toEqual({ rug: 'meer' });
    expect(levelsOf('lopen_bergen', 'hypertrofie')).toEqual({ rug: 'meer' });
    expect(levelsOf('lopen_bergen', 'lopen_bergen')).toEqual({ rug: 'meer', borst: 'meer' });
    expect(levelsOf('hypertrofie')).toEqual({ rug: 'meer', borst: 'meer' });
  });

  it('if Automatisch no longer picks it, Boven en onder is ready with a true line, and Akkoord changes something', () => {
    const c = initialConcept({ ...base, strategy: made });
    expect(c.draft).toMatchObject({ days: 4, layout: 'upper_lower' });
    expect(c.notes).toEqual([UPPER_HEAVY_GONE_LINE]);
    expect(c.notes.join(' ')).not.toContain('Automatisch gekozen');
    expect(conceptDiffers({ concept: c, initial: c })).toBe(true);
  });

  it('a fixed layout that Automatisch does not pick stays', () => {
    const three: StrengthProgramStrategy = { ...CURRENT, generated: true, splitType: 'upper_lower_upper' };
    expect(initialConcept({ ...base, strategy: three }).draft.layout).toBe('upper_lower_upper');
    expect(initialConcept({ ...base, strategy: { ...three, splitType: 'full_body' } }).draft.layout).toBe('auto');
  });

  it('a past block gives the advice as start', () => {
    const c = initialConcept({ ...base, strategy: CURRENT, over: true });
    expect(c.draft).toMatchObject({ days: 3, layout: 'auto', minutes: 60 });
  });

  it('a block with one training opens at 2 with the line', () => {
    const c = initialConcept({ ...base, strategy: { ...CURRENT, sessionsPerWeek: 1, sessionTemplateIds: ['t1'] } });
    expect(c.draft.days).toBe(2);
    expect(c.notes).toEqual(['Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt.']);
    // Without a choice Akkoord changes the number, so the page does not say that nothing changes.
    expect(conceptDiffers({ concept: c, initial: c })).toBe(true);
  });

  it('a block with six trainings opens at 5 with the line, and counts as a change', () => {
    const six = initialConcept({ ...base, strategy: { ...CURRENT, sessionsPerWeek: 6 } });
    expect(six.draft.days).toBe(5);
    expect(six.notes).toEqual(['Je traint nu 6 keer. Vijf is het meeste voor een blok.']);
    expect(conceptDiffers({ concept: six, initial: six })).toBe(true);
    const normal = initialConcept({ ...base, strategy: CURRENT });
    expect(conceptDiffers({ concept: normal, initial: normal })).toBe(false);
  });

  it('the start line stays as long as count and layout have not really been chosen', () => {
    const six = initialConcept({ ...base, strategy: { ...CURRENT, sessionsPerWeek: 6 } });
    expect(startNotes(six, { ...six.draft, minutes: 45 })).toEqual(six.notes);
    expect(startNotes(six, { ...six.draft, levels: { rug: 'meer' } })).toEqual(six.notes);
    expect(startNotes(six, { ...six.draft, days: 4 })).toEqual([]);
    const gone = initialConcept({ ...base, strategy: made });
    expect(startNotes(gone, { ...gone.draft, minutes: 75 })).toEqual([UPPER_HEAVY_GONE_LINE]);
    expect(startNotes(gone, { ...gone.draft, layout: 'auto' })).toEqual([]);
    // A block without an adjustment has no starting line to keep.
    const normal = initialConcept({ ...base, strategy: CURRENT });
    expect(startNotes(normal, { ...normal.draft, minutes: 45 })).toEqual([]);
  });

  it('an old block with only a focus on one group shows that group on Meer as a proposal', () => {
    const model = { forgePlan: { strength_oud: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'] as never, from: '2026-11-23' } } } };
    const c = initialConcept({ ...base, strategy: CURRENT, model });
    expect(c.draft.levels).toEqual({ rug: 'meer' });
  });

  it('levels from the block come along', () => {
    const model = { forgePlan: { strength_oud: { focus: { muscles: [], from: '2026-11-23', levels: { borst: 'meer', kuit: 'normaal' } as never } } } };
    expect(initialConcept({ ...base, strategy: CURRENT, model }).draft.levels).toEqual({ borst: 'meer', kuit: 'normaal' });
  });

  it('sameDraft counts levels by content, not by order or empty values', () => {
    expect(sameDraft(draft({ levels: { rug: 'meer', borst: 'meer' } }), draft({ levels: { borst: 'meer', rug: 'meer' } }))).toBe(true);
    expect(sameDraft(draft({}), draft({ minutes: 75 }))).toBe(false);
  });

  it('sameDraft: Automatisch equals the layout it resolves to, and not another', () => {
    expect(sameDraft(draft({ days: 3 }), draft({ days: 3, layout: 'full_body' }))).toBe(true);
    expect(sameDraft(draft({ days: 3 }), draft({ days: 3, layout: 'upper_lower_upper' }))).toBe(false);
    expect(sameDraft(draft({ days: 4 }), draft({ days: 4, layout: 'upper_lower' }))).toBe(true);
    const heavy = { rug: 'meer', borst: 'meer' } as const;
    expect(sameDraft(draft({ days: 4, levels: heavy }), draft({ days: 4, levels: heavy, layout: 'upper_heavy' }))).toBe(true);
    expect(sameDraft(draft({ days: 4, levels: heavy }), draft({ days: 4, levels: heavy, layout: 'upper_lower' }))).toBe(false);
  });
});

describe('after Akkoord', () => {
  const TODAY = '2026-12-09';
  const NOW = '2026-12-09T10:00:00.000Z';
  // What useWizard stores at Akkoord: the trainings, the block with the resolved layout and the settings.
  function accepted(d: StrengthBlockDraft, ctx: DraftContext, current?: StrengthProgramStrategy) {
    const preview = draftPreview(d, ctx);
    const made = draftTemplates({ draft: d, week: preview.week, blockId: 'strength_nieuw', existingIds: [] });
    const layout = resolveLayout(d, ctx);
    const block = draftStrategy({ draft: d, current, over: true, templateIds: made.map((t) => t.id), today: TODAY, id: 'strength_nieuw', now: NOW, ...(layout ? { layout } : {}) });
    return { made, block, model: draftStrengthModel(undefined, d, block.id, TODAY) };
  }
  const RUNS = [{ weekday: 2, kind: 'lang' as const }, { weekday: 5, kind: 'tocht' as const }];
  const cases: [string, StrengthBlockDraft, DraftContext][] = [
    ...[2, 3, 4, 5].map((days) => [`${days} keer, Automatisch`, draft({ days }), {}] as [string, StrengthBlockDraft, DraftContext]),
    ...[2, 3, 4, 5].map((days) => [`${days} keer, Automatisch, zware loopweek`, draft({ days, minutes: 75 }), { runs: RUNS }] as [string, StrengthBlockDraft, DraftContext]),
    ['4 keer, Automatisch, zwaar bovenlichaam', draft({ days: 4, levels: { rug: 'meer', borst: 'meer' } }), {}],
    ['3 keer, Boven, onder, boven', draft({ days: 3, layout: 'upper_lower_upper', aim: 'kracht', weeks: 6 }), {}],
  ];

  for (const [name, d, ctx] of cases) {
    it(`the start state of the saved block is the draft it was made with: ${name}`, () => {
      const { made, block, model } = accepted(d, ctx);
      expect(block.splitType).not.toBe('auto');
      const after = initialConcept({ strategy: block, over: false, aim: d.aim, templates: made, model, ctx });
      expect(sameDraft(after.draft, d, ctx)).toBe(true);
      expect(conceptDiffers({ concept: { draft: d, notes: [] }, initial: after, ctx })).toBe(false);
      expect(after.adjusted).toBeUndefined();
    });
  }

  it('also with Nieuw blok starten next to a running block', () => {
    for (const days of [2, 3, 4, 5]) {
      const d = draft({ days });
      const { made, block, model } = accepted(d, {}, CURRENT);
      expect(block.id).toBe('strength_nieuw');
      const after = initialConcept({ strategy: block, over: false, aim: d.aim, templates: made, model });
      expect(conceptDiffers({ concept: { draft: d, notes: [] }, initial: after })).toBe(false);
    }
  });

  it('a draft of another block is never stored; after Akkoord there is nothing left to store', () => {
    const held: HeldConcept = { base: '', concept: { draft: DRAFT, notes: [] } };
    expect(conceptStore(held, '', true)).toBe('save');
    expect(conceptStore(held, '', false)).toBe('clear');
    // The block after Akkoord has another id: the old draft does not belong to it.
    expect(conceptStore(held, 'strength_nieuw', true)).toBe('none');
    // After Akkoord the memory is empty.
    expect(conceptStore(undefined, 'strength_nieuw', true)).toBe('none');
  });
});

describe('the draft in sessionStorage', () => {
  const concept = { draft: draft({ levels: { rug: 'meer' } }), notes: ['een regel'], blockChoice: 'new' as const };

  it('there and back gives the same', () => {
    expect(parseConcept(JSON.stringify(concept))).toEqual(concept);
  });

  it('unknown or broken shapes are not a draft', () => {
    for (const raw of [null, '', '{', '[]', '{"draft":{}}', JSON.stringify({ draft: { ...DRAFT, days: 9 } }), JSON.stringify({ draft: { ...DRAFT, minutes: 50 } }), JSON.stringify({ draft: { ...DRAFT, layout: 'raar' } })]) {
      expect(parseConcept(raw)).toBeUndefined();
    }
  });

  it('more than three groups on Meer from a broken draft is reduced to three', () => {
    const raw = JSON.stringify({ draft: { ...DRAFT, levels: { rug: 'meer', borst: 'meer', schouders: 'meer', armen: 'meer' } }, notes: [] });
    expect(Object.values(parseConcept(raw)?.draft.levels ?? {}).filter((l) => l === 'meer')).toHaveLength(3);
  });
});

describe('the running days', () => {
  const run = (id: string, kind: 'lang' | 'rustig'): SessionTemplate => ({
    id, name: id, type: 'cardio', focus: '', durationVariants: { full: 60 }, exercises: [], warmup: [], cooldown: [],
    baseStressProfile: kind === 'lang'
      ? { lowerBodyLoad: 'heavy', impact: 'heavy', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'high' }
      : { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'light', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
  } as SessionTemplate);
  const templates = [run('lang', 'lang'), run('rustig', 'rustig')];
  const plan = (templateId: string, scheduledDate: string, status = 'planned') => ({ templateId, scheduledDate, status }) as never;

  it('only a leg-heavy run of this week counts, with its day of the week', () => {
    // Today is a Saturday, so the week runs from the Monday before it up to and including tomorrow.
    const runs = runDaysOfWeek({
      planned: [plan('lang', '2026-12-01'), plan('rustig', '2026-12-02'), plan('lang', '2026-12-04'), plan('lang', '2026-12-08'), plan('lang', '2026-12-03', 'skipped')],
      templates,
      today: '2026-12-05',
    });
    expect(runs.map((r) => r.weekday)).toEqual([1, 4]);
  });

  it('the running days come from the first week the block reaches, and not from a rest week of the plan', () => {
    // A base of four weeks whose rest week is two weeks ahead of today.
    const program = { id: 'p', name: 'P', startDate: '2026-10-05', phases: layoutPhasesForGoal('2026-10-05', '2027-08-01', { [PHASE_BASE]: 4 })! };
    const planned = [plan('lang', '2026-10-13'), plan('lang', '2026-10-29'), plan('lang', '2026-11-04'), plan('lang', '2026-11-06')];
    expect(isRestWeekAt(program, '2026-10-26')).toBe(true);
    expect(runDaysOfWeek({ planned, templates, today: '2026-10-14' }).map((r) => r.weekday)).toEqual([3]);
    expect(runDaysOfWeek({ planned, templates, today: '2026-10-14', program }).map((r) => r.weekday)).toEqual([2, 4]);
  });

  it('an empty week gives no running days', () => {
    expect(runDaysOfWeek({ planned: [], templates, today: '2026-12-05' })).toEqual([]);
  });

  it('the lines with it: five times is only a lot with a heavy run, and heavy running days make a leg training light', () => {
    const heavy = [{ weekday: 1, kind: 'lang' as const }, { weekday: 4, kind: 'interval' as const }];
    expect(fiveDaysAdvice(5, [])).toBeUndefined();
    expect(fiveDaysAdvice(5, heavy)).toBe(FIVE_DAYS_LINE);
    expect(fiveDaysAdvice(4, heavy)).toBeUndefined();
    expect(runLoadLine(heavy, ['boven', 'onder', 'boven', 'onder_licht'])).toBe('Je loopt 2 keer zwaar. Eén beentraining wordt daarom licht.');
    // Three trainings have no light leg day at all, so the line says what is really there.
    expect(runLoadLine(heavy, ['boven', 'onder', 'boven'])).toBe('Je loopt 2 keer zwaar. Daarom heeft je week één beendag.');
    expect(runLoadLine(heavy, ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'])).toBeUndefined();
    expect(runLoadLine(heavy.slice(0, 1), ['boven', 'onder', 'boven'])).toBeUndefined();
  });

  it('wizardContext takes the settings along and lets the advice apply without a setting', () => {
    const ctx = wizardContext({ model: { setsPerSession: 14, spareLegs: false }, runs: [], today: '2026-12-05' });
    expect(ctx).toMatchObject({ setsPerSession: 14, spareLegs: false, repsFollowAim: true, fewerPlacesWhenRunning: false });
    expect(ctx.phaseId).toBeUndefined();
  });
});

describe('step 2', () => {
  const ctx = {};
  const rows = (d: StrengthBlockDraft, current?: StrengthProgramStrategy) => layoutRows({ draft: d, ctx, current, over: false, names: new Map([['t1', 'Boven A'], ['t2', 'Onder A'], ['t3', 'Boven B']]) });

  it('the rows follow the count, and Automatisch names what it picks now from the calculation rule', () => {
    expect(rows(draft({ days: 2 })).map((r) => r.title)).toEqual(['Automatisch', 'Full body, 2 keer']);
    expect(rows(draft({ days: 3 })).map((r) => r.title)).toEqual(['Automatisch', 'Full body, 3 keer', 'Upper, lower, upper', 'Push, pull, lower']);
    expect(rows(draft({ days: 4 })).map((r) => r.title)).toEqual(['Automatisch', 'Upper/lower, 2 keer']);
    expect(rows(draft({ days: 5 })).map((r) => r.title)).toEqual(['Automatisch', 'Upper/lower, 2 keer, plus een dag zonder benen', 'Upper, lower, push, pull, lower']);
    expect(rows(draft({ days: 3 }))[0].sub).toBe('Het advies. Nu: full body, 3 keer.');
  });

  it('every layout says how often it trains you, and push and pull count per half', () => {
    expect(rows(draft({ days: 3 })).slice(1).map((r) => r.sub)).toEqual(['Elke spier 3 keer per week.', 'Bovenlichaam 2 keer, benen 1 keer per week.', 'Elke spier 1 keer per week.']);
    expect(rows(draft({ days: 5 })).slice(1).map((r) => r.sub)).toEqual(['Bovenlichaam 3 keer, benen 2 keer per week.', 'Elke spier 2 keer per week.']);
  });

  it('with a heavy upper body at 4 trainings Automatisch says the layout focusDayKinds picks, not that of dayKindsFor', () => {
    const heavy = draft({ days: 4, levels: { rug: 'meer', borst: 'meer' } });
    expect(rows(heavy)[0].sub).toBe('Het advies. Nu: upper, lower, upper, zonder benen.');
    expect(rows(draft({ days: 4 }))[0].sub).toBe('Het advies. Nu: upper/lower, 2 keer.');
  });

  it('keep your current trainings is there with an own block, and off if the count does not fit', () => {
    const ok = rows(draft({ days: 3 }), CURRENT).find((r) => r.value === 'keep');
    expect(ok).toMatchObject({ title: 'Je huidige trainingen houden', sub: 'Boven A, Onder A, Boven B' });
    expect(ok?.disabled).toBeUndefined();
    const no = rows(draft({ days: 4 }), CURRENT).find((r) => r.value === 'keep');
    expect(no).toMatchObject({ disabled: true, sub: 'Je hebt er 3 en kiest 4 keer.' });
    expect(rows(draft({ days: 3 })).find((r) => r.value === 'keep')).toBeUndefined();
  });

  it('a row that does not exist at another count jumps to Automatisch, with one line', () => {
    const available = rows(draft({ days: 4 })).map((r) => r.value);
    expect(settleLayout(draft({ days: 4, layout: 'full_body' }), available)).toEqual({ layout: 'auto', note: 'Bij 4 keer past Full body niet. Automatisch gekozen.' });
    expect(settleLayout(draft({ days: 4, layout: 'upper_lower' }), available)).toEqual({ layout: 'upper_lower' });
  });

  it('"naar 4 keer" raises the count and sets the layout to Automatisch', () => {
    expect(moreDaysDraft(draft({ days: 3, layout: 'full_body' }))).toMatchObject({ days: 4, layout: 'auto' });
    expect(moreDaysDraft(draft({ days: 5 })).days).toBe(5);
  });
});

describe('step 4', () => {
  it('the number of places is that of focusPlan, and the text says so honestly', () => {
    for (const [days, minutes] of [[2, 45], [2, 60], [3, 45], [3, 60], [3, 75], [4, 45], [4, 60], [5, 75]] as const) {
      const d = draft({ days, minutes });
      const view = placesView(d, {});
      expect(view.places).toBe(draftFocusPlan(d, {}).places);
      expect(view.line.startsWith(view.places > 0 ? `Met ${days} trainingen van ${minutes} minuten is er ruimte voor nadruk op` : `Bij ${days} trainingen van ${minutes} minuten is er geen ruimte voor extra nadruk.`)).toBe(true);
    }
    expect(placesView(draft({ days: 2, minutes: 60 }), {}).usedText).toBe('');
    expect(placesView(draft({ days: 3, minutes: 75 }), {}).line).toBe('Met 3 trainingen van 75 minuten is er ruimte voor nadruk op 2 spiergroepen.');
  });

  it('Benen on Meer does not fit on one leg day, with the reason in the choice', () => {
    const runs = [{ weekday: 3, kind: 'heuvel' as const }, { weekday: 5, kind: 'lang' as const }];
    const d = draft({ aim: 'hypertrofie', days: 3, minutes: 75, layout: 'auto', levels: {} });
    const more = levelOptions(d, { runs, spareLegs: false }, 'benen').find((o) => o.value === 'meer');
    expect(more).toMatchObject({ disabled: true, reason: 'Benen op Meer past niet op één beendag. Meer vraagt een tweede beenmoment.' });
  });
  it('when the places are used up, Meer is off for the other groups and it says what you can do', () => {
    const d = draft({ days: 3, minutes: 60, levels: { rug: 'meer' } });
    const view = placesView(d, {});
    expect(view).toMatchObject({ places: 1, used: 1, full: true, moreDays: true, usedText: '1 van 1 plek gebruikt' });
    expect(view.fullLine).toBe('Geen plek meer. Zet een groep op Onderhouden of train een keer vaker.');
    const chest = levelOptions(d, {}, 'borst').find((o) => o.value === 'meer');
    expect(chest).toMatchObject({ disabled: true, reason: 'Geen plek meer.' });
    // The group that is already on Meer can always be taken off and put on again.
    expect(levelOptions(d, {}, 'rug').every((o) => !o.disabled)).toBe(true);
    // With 5 trainings there is no higher number any more.
    expect(placesView(draft({ days: 5, minutes: 45, levels: { rug: 'meer' } }), {}).moreDays).toBe(false);
  });

  it('a group on Onderhouden can add a place, and the line names that group', () => {
    const plain = placesView(draft({ days: 3, minutes: 60 }), {});
    const keeping = placesView(draft({ days: 3, minutes: 60, levels: { borst: 'onderhouden', schouders: 'onderhouden', armen: 'onderhouden', kuit: 'normaal' } }), {});
    if (keeping.places > plain.places) expect(keeping.gainLine).toMatch(/^Borst op Onderhouden maakt ruimte: je hebt nu \d plekken?\.$/);
    else expect(keeping.gainLine).toBeUndefined();
  });

  it('Kuit has no Onderhouden: that segment is off with the reason', () => {
    const calf = levelOptions(draft({}), {}, 'kuit');
    expect(calf.find((o) => o.value === 'onderhouden')).toMatchObject({ disabled: true, reason: 'Kuit staat al op het minimum.' });
  });

  it('legs and glutes on Meer are off with two heavy running days, with the reason (running)', () => {
    const ctx = { runs: [{ weekday: 1, kind: 'lang' as const }, { weekday: 4, kind: 'interval' as const }] };
    expect(levelOptions(draft({ days: 4 }), ctx, 'benen').find((o) => o.value === 'meer')).toMatchObject({ disabled: true, reason: 'Je loopt 2 keer zwaar. Je benen krijgen daar al genoeg van.' });
    expect(levelOptions(draft({ days: 4 }), ctx, 'bil').find((o) => o.value === 'meer')?.disabled).toBe(true);
    expect(levelOptions(draft({ days: 4 }), {}, 'benen').find((o) => o.value === 'meer')?.disabled).toBe(false);
  });

  it('legs and glutes on Meer are off in a phase that does not allow it', () => {
    const opt = levelOptions(draft({ days: 4 }), { phaseId: PHASE_MOUNTAIN }, 'benen').find((o) => o.value === 'meer');
    expect(opt).toMatchObject({ disabled: true, reason: 'Niet in deze fase van je bergdoel.' });
    expect(levelOptions(draft({ days: 4 }), { phaseId: 'een_andere_fase' }, 'benen').find((o) => o.value === 'meer')?.disabled).toBe(false);
  });

  it('with the mountain goal glutes on Meer are off with the reason, and chest is possible', () => {
    const more = (group: 'bil' | 'borst') => levelOptions(draft({ aim: 'lopen_bergen', days: 4 }), {}, group).find((o) => o.value === 'meer');
    expect(more('bil')).toMatchObject({ disabled: true, reason: 'Bij dit doel blijft bil op peil.' });
    expect(more('borst')).toMatchObject({ disabled: false });
  });

  it('a choice that no longer fits visibly goes to Normaal, with the group named', () => {
    const settled = settleLevels(draft({ days: 2, minutes: 45, levels: { rug: 'meer', armen: 'meer' } }), {});
    expect(settled.levels).toEqual({ rug: 'normaal', armen: 'normaal' });
    expect(settled.notes).toHaveLength(2);
    expect(settled.notes[0].startsWith('Rug past niet meer op Meer en staat op Normaal.')).toBe(true);
    expect(settleLevels(draft({ days: 3, minutes: 60, levels: { rug: 'meer' } }), {})).toEqual({ levels: { rug: 'meer' }, notes: [] });
  });

  it('with Hypertrofie and a group on 6 to 9 sets the line about 10 sets is there; at 10 or more it is not', () => {
    // 4 times 60 with the back on Meer: the shoulders end at 6, so the line is there.
    const six = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer' } }), {});
    expect(six.aimLine).toBe(TEN_SETS_LINE);
    // Not with another goal, also not when a group ends between 6 and 9.
    expect(placesView(draft({ aim: 'kracht', days: 4, minutes: 60, levels: { rug: 'meer' } }), {}).aimLine).toBeUndefined();
  });

  it('at 4 trainings and three groups on Meer the calm line is there, without a block', () => {
    const three = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', schouders: 'meer' } }), {});
    expect(three.used).toBe(3);
    expect(three.threeLine).toBe(THREE_MORE_LINE);
    const two = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer' } }), {});
    expect(two.threeLine).toBeUndefined();
    // With 3 trainings three groups are not possible, and with 5 the line of 4 does not show.
    expect(placesView(draft({ days: 5, minutes: 75, levels: { rug: 'meer', borst: 'meer', schouders: 'meer' } }), {}).threeLine).toBeUndefined();
  });
});

describe('the advice on the real attendance', () => {
  const strengthLog = (id: string, date: string): SessionLog => ({
    id, templateId: 'tpl', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
    strengthData: [{ exerciseId: 'mf_barbell_back_squat', exerciseName: 'Barbell Back Squat', sets: [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 60 }] }],
  });

  it('counts the strength trainings per week, median over the weeks with a training', () => {
    const logs = [strengthLog('a', '2026-11-17'), strengthLog('b', '2026-11-19'), strengthLog('c', '2026-11-24'), strengthLog('d', '2026-12-01'), strengthLog('e', '2026-12-03')];
    expect(strengthAttendance(logs, '2026-12-09')).toBe(2);
    // This week does not count, and without logs there is no advice.
    expect(strengthAttendance([strengthLog('x', '2026-12-08')], '2026-12-09')).toBeUndefined();
  });

  it('only text, and only if you did less than you choose', () => {
    expect(attendanceAdvice(4, 2)).toBe('Je trainde de laatste weken 2 keer per week kracht. Advies: 2 keer. Meer kan in een volgend blok.');
    expect(attendanceAdvice(3, 1)).toBe('Je trainde de laatste weken 1 keer per week kracht. Advies: 2 keer, het minimum voor een blok dat werkt.');
    expect(attendanceAdvice(3, 3)).toBeUndefined();
    expect(attendanceAdvice(3, undefined)).toBeUndefined();
    expect(attendanceAdvice(2, 1.5)).toBeUndefined();
  });
});

describe('minutes per training from 30 to 90', () => {
  it('the options are 30 to 90 in steps of 15 and an old block of 45, 60 or 75 stays valid', () => {
    expect([...DRAFT_MINUTES]).toEqual([30, 45, 60, 75, 90]);
    for (const minutes of [45, 60, 75]) {
      const draft = { aim: 'kracht' as const, days: 3, layout: 'auto' as const, minutes, weeks: 8, levels: {} };
      expect(parseConcept(JSON.stringify({ draft, notes: [] }))?.draft.minutes).toBe(minutes);
    }
    expect(parseConcept(JSON.stringify({ draft: { aim: 'kracht', days: 3, layout: 'auto', minutes: 120, weeks: 8, levels: {} }, notes: [] }))).toBeUndefined();
  });

  it('the start state puts the minutes of a running block on the nearest step between 30 and 90', () => {
    const base = { aim: 'hypertrofie' as const, over: false, templates: [], model: undefined };
    const block = (minutesPerSession: number): StrengthProgramStrategy => ({ ...CURRENT, generated: true, splitType: 'upper_heavy', sessionsPerWeek: 3, minutesPerSession, sessionTemplateIds: [] });
    expect(initialConcept({ ...base, strategy: block(100) }).draft.minutes).toBe(90);
    expect(initialConcept({ ...base, strategy: block(120) }).draft.minutes).toBe(90);
    expect(initialConcept({ ...base, strategy: block(35) }).draft.minutes).toBe(30);
  });

  it('the line says how long the longest training really lasts if the week is full sooner', () => {
    const days = (m: number[]) => m.map((minutes) => ({ slots: [1, 2, 3], minutes }));
    expect(minutesLine(days([58, 54]), 60)).toBe('In 60 minuten doe je 3 oefeningen.');
    expect(minutesLine(days([58, 54]), 90)).toBe('In 90 minuten doe je 3 oefeningen. Je langste training duurt ongeveer 58 minuten.');
    expect(minutesLine([], 60)).toBe('');
    expect(minutesLine([{ slots: [1], minutes: 30 }], 30)).toBe('In 30 minuten doe je 1 oefening.');
  });

  it('every chosen length gives a week that fits and at 30 minutes no empty day', () => {
    for (const minutes of DRAFT_MINUTES) for (const days of [2, 3, 4, 5]) {
      const week = draftPreview({ aim: 'kracht', days, layout: 'auto', minutes, weeks: 8, levels: {} }, {}).week;
      expect(week.days.length).toBe(days);
      for (const d of week.days) { expect(d.slots.length).toBeGreaterThan(0); expect(d.minutes).toBeLessThanOrEqual(minutes); }
    }
  });
});


describe('the overview shows the whole block, with one count', () => {
  const made = (d: StrengthBlockDraft) => {
    const preview = draftPreview(d, {});
    const templates = draftTemplates({ draft: d, week: preview.week, blockId: 'b', existingIds: [] });
    return { preview, templates, kinds: preview.week.days.map((x) => x.kind) };
  };
  const cases: StrengthBlockDraft[] = [
    DRAFT,
    draft({ days: 2, minutes: 45 }),
    draft({ days: 4, minutes: 75, levels: { borst: 'meer', benen: 'onderhouden' } }),
    draft({ aim: 'lopen_bergen', days: 5 }),
    draft({ layout: 'full_body' }),
  ];

  for (const d of cases) {
    it(`${d.days} times, ${d.minutes} min, ${d.layout}: every exercise is in it and the sets per muscle come from the same example`, () => {
      const { preview, templates, kinds } = made(d);
      const v = overviewView({ templates, kinds });
      expect(v.trainings).toHaveLength(preview.week.days.length);
      v.trainings.forEach((t, i) => {
        expect(t.exercises.map((e) => e.name)).toEqual(inDoingOrder(templates[i].id, templates[i].exercises ?? []).map((e) => e.exerciseName));
        expect(t.sets).toBe(t.exercises.reduce((n, e) => n + e.sets, 0));
        expect(t.totalLine).toBe(`${t.sets} ${t.sets === 1 ? 'set' : 'sets'}, ${templates[i].durationVariants.full} min`);
      });
      // One count: the sets per muscle of the trainings are what `draftPreview` had as the week.
      const sum = weekValue(templates.map((t) => t.exercises ?? []));
      for (const m of MUSCLE_GROUPS) expect(sum[m]).toBeCloseTo(preview.week.week[m], 6);
      expect(v.totalSets).toBe(v.trainings.reduce((n, t) => n + t.sets, 0));
    });
  }

  it('the upper and lower split follows the day kinds and says so for full body', () => {
    const upperLower = made(draft({ days: 3, layout: 'upper_lower_upper' }));
    const v = overviewView({ templates: upperLower.templates, kinds: upperLower.kinds });
    expect(v.regions?.upperDays).toBe(2);
    expect(v.regions?.lowerDays).toBe(1);
    expect(v.regions?.daysLine).toBe('Boven 2 trainingen, onder 1 training.');
    expect(v.regions?.fullBodyLine).toBeUndefined();
    expect(v.regions?.upperSets).toBeGreaterThan(0);
    expect(v.regions?.lowerSets).toBeGreaterThan(0);
    const full = made(draft({ days: 3, layout: 'full_body' }));
    expect(overviewView({ templates: full.templates, kinds: full.kinds }).regions?.fullBodyLine).toBe(FULL_BODY_LINE);
  });

  it('a block you keep has no day kinds: no split, but all exercises', () => {
    const { templates } = made(DRAFT);
    const v = overviewView({ templates });
    expect(v.regions).toBeUndefined();
    expect(v.trainings.every((t) => t.kind === undefined && t.exercises.length > 0)).toBe(true);
  });

  it('with a ramp week 1 comes first and it is less than the full block', () => {
    const { preview, templates, kinds } = made(DRAFT);
    const entry = rampEntryFor({ weeks: [], today: '2026-12-09', full: weekValue(preview.week.days.map((x) => x.slots)), at: '2026-12-09T10:00:00.000Z' });
    expect(entry).toBeDefined();
    const ratio = rampWeek({ entry: entry as NonNullable<typeof entry>, weeks: [], date: '2026-12-09', step: 0.1 })?.ratio;
    const v = overviewView({ templates, kinds, ...(ratio ? { ratio } : {}) });
    for (const t of v.trainings) {
      expect(t.week1Sets).toBeDefined();
      expect(t.week1Sets as number).toBeLessThan(t.sets);
      expect(t.week1Line).toBe(`Week 1: ${t.week1Sets} ${t.week1Sets === 1 ? 'set' : 'sets'}.`);
    }
    // Without a build-up there is no week 1.
    expect(overviewView({ templates, kinds }).trainings.every((t) => t.week1Line === undefined)).toBe(true);
  });
});

describe('own trainings that do not fit a number', () => {
  it('say so in a sentence about them', () => {
    expect(settleLayout(draft({ days: 3, layout: 'keep' }), ['auto']).note).toBe('Bij 3 keer passen je eigen trainingen niet. De app maakt nieuwe trainingen.');
  });
});
