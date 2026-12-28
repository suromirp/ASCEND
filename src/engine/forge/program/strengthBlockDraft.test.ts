import { isGeneratedTemplateId } from './generatedTemplate';
import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import { isGymStrengthTemplate } from '../../planning/templateRoles';
import {
  DRAFT_MINUTES, NO_LENGTH, GENERATED_MINIMUM_MINUTES, estimatedMinutesOf, shortMinutesOf, draftLayouts, draftPreview, draftStrategy, draftStrengthModel, draftTemplates, draftWeekInput, keepAvailable, lengthChoices, nextRevision, settledWeeks, weeksLeftToChoose, type StrengthBlockDraft,
} from './strengthBlockDraft';
import { weekFromRules } from './weekFromRules';
import { addDays } from '../../../utils/dates';

const DRAFT: StrengthBlockDraft = { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { borst: 'meer' } };
const NOW = '2026-12-05T09:00:00.000Z';
const TODAY = '2026-12-05';
const CURRENT: StrengthProgramStrategy = {
  id: 'strength_oud', source: 'manual', startDate: '2026-11-23', plannedBlockWeeks: 8, plannedEndDate: '2027-01-18',
  sessionsPerWeek: 3, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'],
  status: 'active', createdAt: '2026-11-23T08:00:00.000Z', updatedAt: '2026-11-23T08:00:00.000Z',
};
const EXISTING = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'];

const build = (draft: StrengthBlockDraft, existing: readonly string[] = EXISTING) => {
  const preview = draftPreview(draft);
  const templates = draftTemplates({ draft, week: preview.week, blockId: 'strength_nieuw', existingIds: existing });
  const strategy = draftStrategy({ draft, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: TODAY, id: 'strength_nieuw', now: NOW });
  return { preview, templates, strategy };
};

describe('to example', () => {
  it('the input of the rule: levels, layout and the settings; without a setting the advice (reps from your goal)', () => {
    const input = draftWeekInput(DRAFT, { phaseId: 'phase_3', setsPerSession: 14 });
    expect(input).toMatchObject({ days: 3, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer' }, layout: 'auto', repsFollowAim: true, phaseId: 'phase_3', setsPerSession: 14 });
    expect(draftWeekInput(DRAFT, { repsFollowAim: false }).repsFollowAim).toBe(false);
    expect(draftWeekInput({ ...DRAFT, layout: 'keep' }).layout).toBe('auto');
  });

  it('per group what is really planned, with the verdict of focusPlan', () => {
    const { lines } = draftPreview(DRAFT);
    const chest = lines.find((l) => l.group === 'borst')!;
    // With the advice (16 sets per hour) three trainings give about 11 of the 15 chest sets: below 80 percent, so
    // "meer past niet" in amber. With room for 20 sets in an hour it does fit.
    expect(chest).toMatchObject({ sets: 11, asked: 15, short: true, warn: true, text: '11 sets per week, meer past niet' });
    const roomy = draftPreview(DRAFT, { setsPerSession: 20 }).lines.find((l) => l.group === 'borst')!;
    expect(roomy).toMatchObject({ short: false, warn: false });
    expect(lines.map((l) => l.group)).toEqual(['rug', 'borst', 'schouders', 'armen', 'benen', 'bil', 'kuit']);
  });

  it('what does not fit says "meer past niet" and is in amber', () => {
    const { lines, week } = draftPreview({ aim: 'lopen_bergen', days: 2, layout: 'auto', minutes: 45, weeks: 8, levels: {} });
    expect(week.short).toContain('quadriceps');
    const legs = lines.find((l) => l.group === 'benen')!;
    expect(legs.short).toBe(true);
    expect(legs.warn).toBe(true);
    expect(legs.text).toMatch(/meer past niet$/);
    expect(legs.sets).toBeLessThan(legs.asked);
  });
});

describe('to trainings', () => {
  it('calculating twice gives the same trainings and the same ids', () => {
    const a = build(DRAFT);
    const b = build(DRAFT);
    expect(a.templates).toEqual(b.templates);
    expect(a.strategy).toEqual(b.strategy);
    expect(a.templates.map((t) => t.id)).toEqual(['tpl_kb_strength_nieuw_1_1', 'tpl_kb_strength_nieuw_1_2', 'tpl_kb_strength_nieuw_1_3']);
  });

  it('an adjusted block gets new ids: a generated training is never overwritten', () => {
    const first = build(DRAFT).templates.map((t) => t.id);
    const again = build({ ...DRAFT, minutes: 75 }, [...EXISTING, ...first]).templates.map((t) => t.id);
    expect(again.some((id) => first.includes(id))).toBe(false);
    expect(again[0]).toBe('tpl_kb_strength_nieuw_2_1');
    expect(nextRevision('strength_nieuw', ['tpl_kb_strength_nieuw_7_2', 'tpl_kb_strength_nieuwer_9_1', 'tpl_kb_strength_nieuw_x_1'])).toBe(8);
    expect(isGeneratedTemplateId(again[0])).toBe(true);
    expect(isGeneratedTemplateId('tpl_upper_a')).toBe(false);
  });

  it('an adjusted block keeps plain names: no revision number behind them, the ids tell them apart (I-464)', () => {
    const first = build(DRAFT).templates;
    const again = build({ ...DRAFT, minutes: 75 }, [...EXISTING, ...first.map((t) => t.id)]).templates;
    expect(again.map((t) => t.name)).toEqual(['Full body A', 'Full body B', 'Full body C']);
    expect(again.map((t) => t.name)).toEqual(first.map((t) => t.name));
    expect(again.some((t) => first.some((f) => f.id === t.id))).toBe(false);
  });

  it('every training is strength, has a load and fits in the minutes', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of DRAFT_MINUTES) {
          const draft: StrengthBlockDraft = { aim, days, layout: 'auto', minutes, weeks: 8, levels: {} };
          const { preview, templates } = build(draft);
          expect(templates).toHaveLength(days);
          templates.forEach((t, i) => {
            expect(t.type).toBe('strength');
            expect(isGymStrengthTemplate(t)).toBe(true);
            expect(t.baseStressProfile).toBeDefined();
            // The duration is what the rule plans (rounded up to 5); the chosen minutes are the ceiling.
            const full = estimatedMinutesOf(preview.week.days[i].minutes, minutes);
            expect(full).toBeLessThanOrEqual(minutes);
            expect(t.durationVariants).toEqual({ full, short: shortMinutesOf(full), minimum: Math.min(GENERATED_MINIMUM_MINUTES, shortMinutesOf(full)) });
            expect(preview.week.days[i].minutes, `${aim} ${days}x${minutes}`).toBeLessThanOrEqual(minutes);
            expect(t.exercises!.length).toBeGreaterThan(0);
            expect(new Set(t.exercises!.map((e) => e.id)).size).toBe(t.exercises!.length);
            expect(t.warmup!.length).toBeGreaterThan(0);
            expect(t.cooldown!.length).toBeGreaterThan(0);
            expect(t.defaultDayOfWeek).toBeUndefined();
          });
        }
      }
    }
  });

  it('names per family and a heavy leg day is heavy for the planner', () => {
    // In the order of the week (Monday first), as the example shows them.
    const { templates: four, preview } = build({ ...DRAFT, days: 4, levels: {} });
    expect(preview.week.days.map((d) => d.kind)).toEqual(['boven', 'boven', 'onder', 'onder']);
    expect(four.map((t) => t.name)).toEqual(['Upper A', 'Upper B', 'Lower A', 'Lower B']);
    expect(four.map((t) => isLegHeavyTemplate(t))).toEqual([false, false, true, true]);
    const three = build({ ...DRAFT, layout: 'full_body' }).templates;
    expect(three.map((t) => t.name)).toEqual(['Full body A', 'Full body B', 'Full body C']);
    expect(three.every((t) => t.baseStressProfile!.lowerBodyLoad === 'heavy')).toBe(true);
  });

  it('the short version: 75 percent rounded to 5, minimum 20', () => {
    expect([30, 45, 60, 75, 90].map(shortMinutesOf)).toEqual([25, 35, 45, 55, 70]);
    expect(GENERATED_MINIMUM_MINUTES).toBeLessThanOrEqual(shortMinutesOf(30));
    expect(GENERATED_MINIMUM_MINUTES).toBe(20);
  });

  // weekRepair.ts and raceBlock.ts only shorten a leg day that has `durationVariants.short`; without it they would
  // skip a made training in silence.
  it('a generated heavy leg day can be shortened by the planner and the race block', () => {
    for (const draft of [{ ...DRAFT, days: 4, levels: {} }, { ...DRAFT, layout: 'full_body' as const }, { ...DRAFT, days: 2, minutes: 45 }]) {
      const legs = build(draft).templates.filter((t) => isLegHeavyTemplate(t));
      expect(legs.length).toBeGreaterThan(0);
      for (const t of legs) {
        const short = t.durationVariants.short;
        const canShort = t.type === 'strength' && isLegHeavyTemplate(t) && !!short;
        expect(canShort).toBe(true);
        expect(short!).toBeLessThan(t.durationVariants.full);
        expect(short!).toBeGreaterThanOrEqual(t.durationVariants.minimum!);
      }
    }
  });

  it('a light leg day next to running is moderate for the legs', () => {
    const draft: StrengthBlockDraft = { aim: 'lopen_bergen', days: 4, layout: 'auto', minutes: 60, weeks: 8, levels: {} };
    const ctx = { runs: [{ weekday: 1, kind: 'interval' as const }, { weekday: 5, kind: 'tocht' as const }] };
    const preview = draftPreview(draft, ctx);
    const t = draftTemplates({ draft, week: preview.week, blockId: 'b', existingIds: [] });
    const light = preview.week.days.findIndex((d) => d.kind === 'onder_licht');
    expect(light).toBeGreaterThanOrEqual(0);
    expect(t[light].baseStressProfile!.lowerBodyLoad).toBe('moderate');
    expect(isLegHeavyTemplate(t[light])).toBe(false);
  });

  it('the exercises are those of the example, with the reps from your goal', () => {
    const { preview, templates } = build({ ...DRAFT, aim: 'kracht' });
    templates.forEach((t, i) => {
      expect(t.exercises!.map((e) => [e.exerciseName, e.sets, e.reps, e.priority])).toEqual(preview.week.days[i].slots.map((s) => [s.exerciseName, s.sets, s.reps, s.priority]));
      expect(t.exercises!.find((e) => e.priority === 'core')!.reps).toBe('3-6');
    });
  });
});

describe('keeping your current trainings', () => {
  it('exactly the current list in the same order, no new trainings', () => {
    const draft: StrengthBlockDraft = { ...DRAFT, layout: 'keep' };
    const preview = draftPreview(draft);
    expect(draftTemplates({ draft, week: preview.week, blockId: CURRENT.id, existingIds: EXISTING })).toEqual([]);
    const s = draftStrategy({ draft, current: CURRENT, over: false, templateIds: ['iets_anders'], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect(s.sessionTemplateIds).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']);
    expect(s.splitType).toBe('upper_lower');
    expect(s.generated).toBeUndefined();
    expect(s.id).toBe(CURRENT.id);
    expect(s.sessionsPerWeek).toBe(3);
    // Keeping the block writes no minutes: it had none, so it stays without.
    expect('minutesPerSession' in s).toBe(false);
    // A length that would already be over today is not taken, or the block would stop at once.
    const long = { ...CURRENT, startDate: addDays(TODAY, -35), plannedBlockWeeks: 8, plannedEndDate: addDays(TODAY, 21) };
    expect(weeksLeftToChoose(long.startDate, TODAY)).toEqual([6, 8]);
    expect(draftStrategy({ draft: { ...draft, weeks: 4 }, current: long, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW })).toMatchObject({ plannedBlockWeeks: 8, plannedEndDate: long.plannedEndDate });
    expect(settledWeeks(4, long, TODAY)).toBe(8);
    expect(settledWeeks(6, long, TODAY)).toBe(6);
    expect(settledWeeks(4, undefined, TODAY)).toBe(4);
    // No length and no end: nothing is stored. Only an end: its own length holds and stays a choice. An end between
    // two weeks, after Liever niet, does not move.
    const { plannedBlockWeeks: _w, plannedEndDate: _e, ...noEnd } = { ...CURRENT, startDate: addDays(TODAY, -107) };
    void _w; void _e;
    const kept = (current: StrengthProgramStrategy, weeks: number) => draftStrategy({ draft: { ...draft, weeks }, current, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW });
    expect(lengthChoices(noEnd, TODAY)).toEqual([NO_LENGTH]);
    expect(lengthChoices({ ...noEnd, startDate: TODAY }, TODAY)).toEqual([NO_LENGTH, 4, 6, 8]);
    expect(kept(noEnd, 8).plannedEndDate).toBeUndefined();
    // Young too: untouched or with other minutes it gets no length, and choosing one stores it.
    for (const days of [0, 10, 45]) {
      const young = { ...noEnd, startDate: addDays(TODAY, -days) };
      expect(settledWeeks(NO_LENGTH, young, TODAY)).toBe(NO_LENGTH);
      expect(kept(young, NO_LENGTH).plannedBlockWeeks).toBeUndefined();
      expect(kept(young, NO_LENGTH).plannedEndDate).toBeUndefined();
      expect(kept(young, 8).plannedEndDate).toBe(addDays(young.startDate, 56));
    }
    expect(settledWeeks(28, undefined, TODAY)).toBe(8);
    const onlyEnd = { ...noEnd, startDate: addDays(TODAY, -14), plannedEndDate: addDays(TODAY, 70) };
    expect(lengthChoices(onlyEnd, TODAY)).toEqual([4, 6, 8, 12]);
    expect(kept(onlyEnd, 12).plannedEndDate).toBe(onlyEnd.plannedEndDate);
    const declined = { ...noEnd, startDate: addDays(TODAY, -60), plannedBlockWeeks: 9, plannedEndDate: addDays(TODAY, 5) };
    expect(settledWeeks(8, declined, TODAY)).toBe(9);
    expect(kept(declined, 9).plannedEndDate).toBe(declined.plannedEndDate);
    expect(draftStrategy({ draft: { ...draft, weeks: 6 }, current: long, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW }).plannedEndDate).toBe(addDays(TODAY, 7));
    const fresh = draftStrategy({ draft, current: CURRENT, over: true, templateIds: [], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect('minutesPerSession' in fresh).toBe(false);
    // When the block did have minutes they stay, also when you chose others in the wizard.
    const withMinutes = draftStrategy({ draft: { ...draft, minutes: 45 }, current: { ...CURRENT, minutesPerSession: 75 }, over: false, templateIds: [], today: TODAY, id: 'x', now: NOW });
    expect(withMinutes.minutesPerSession).toBe(75);
  });

  it('also with a past block: a new block with the same list', () => {
    const s = draftStrategy({ draft: { ...DRAFT, layout: 'keep' }, current: CURRENT, over: true, templateIds: [], today: TODAY, id: 'strength_nieuw', now: NOW });
    expect(s.id).toBe('strength_nieuw');
    expect(s.sessionTemplateIds).toEqual(CURRENT.sessionTemplateIds);
    expect(s.startDate).toBe(TODAY);
  });

  it('only possible if the number matches: "Je hebt er 3 en kiest 4 keer."', () => {
    expect(keepAvailable(CURRENT, EXISTING, 3)).toEqual({ ok: true });
    expect(keepAvailable(CURRENT, EXISTING, 4)).toEqual({ ok: false, reason: 'Je hebt er 3 en kiest 4 keer.' });
    expect(keepAvailable(CURRENT, ['tpl_upper_a', 'tpl_lower_a'], 3)).toEqual({ ok: false, reason: 'Je hebt er 2 en kiest 3 keer.' });
    expect(keepAvailable(undefined, EXISTING, 3).ok).toBe(false);
    expect(draftLayouts(3, true)).toEqual(['auto', 'full_body', 'upper_lower_upper', 'push_pull_lower', 'keep']);
    expect(draftLayouts(4, false)).toEqual(['auto', 'upper_lower']);
  });
});

describe('to the block', () => {
  it('a new block: today, the length you chose, the minutes, from the rule', () => {
    const { strategy, templates } = build({ ...DRAFT, weeks: 6, layout: 'upper_lower_upper' });
    expect(strategy).toEqual({
      id: 'strength_nieuw', source: 'manual', startDate: TODAY, plannedBlockWeeks: 6, plannedEndDate: '2027-01-16', status: 'active', createdAt: NOW, updatedAt: NOW,
      sessionsPerWeek: 3, sessionTemplateIds: templates.map((t) => t.id), splitType: 'upper_lower_upper', minutesPerSession: 60, generated: true,
    });
  });

  it('adjusting a running block keeps id and start; the end only shifts with a different length', () => {
    const same = draftStrategy({ draft: DRAFT, current: CURRENT, over: false, templateIds: ['a', 'b', 'c'], today: TODAY, id: 'x', now: NOW });
    expect([same.id, same.startDate, same.plannedEndDate, same.createdAt]).toEqual([CURRENT.id, CURRENT.startDate, CURRENT.plannedEndDate, CURRENT.createdAt]);
    expect(same.sessionTemplateIds).toEqual(['a', 'b', 'c']);
    const shorter = draftStrategy({ draft: { ...DRAFT, weeks: 4 }, current: CURRENT, over: false, templateIds: ['a'], today: TODAY, id: 'x', now: NOW });
    expect([shorter.startDate, shorter.plannedBlockWeeks, shorter.plannedEndDate]).toEqual([CURRENT.startDate, 4, '2026-12-21']);
  });

  it('the settings: your goal and the levels in forgePlan of this block, with the muscles of Meer', () => {
    const model = draftStrengthModel({ strengthAim: 'hypertrofie', forgeMode: 'slim', forgePlan: { ander: { focus: { muscles: ['chest'], from: '2026-10-01' } } } }, { ...DRAFT, aim: 'lopen_bergen', levels: { rug: 'meer', romp: 'meer', benen: 'onderhouden' } }, 'blok', TODAY);
    expect(model.strengthAim).toBe('lopen_bergen');
    expect(model.forgeMode).toBe('slim');
    expect(model.forgePlan!.ander).toEqual({ focus: { muscles: ['chest'], from: '2026-10-01' } });
    expect(model.forgePlan!.blok.focus).toEqual({ muscles: ['lats', 'upper_back', 'rear_delts', 'core'], from: TODAY, levels: { rug: 'meer', romp: 'meer', benen: 'onderhouden' }, aim: 'lopen_bergen' });
  });

  it('the same levels keep their day of choosing; everything Normaal is no focus', () => {
    const before: StrengthSettings = { forgePlan: { blok: { focus: { muscles: ['chest'], from: '2026-11-01', levels: { borst: 'meer' } } } } };
    expect(draftStrengthModel(before, DRAFT, 'blok', TODAY).forgePlan!.blok.focus!.from).toBe('2026-11-01');
    expect(draftStrengthModel(before, { ...DRAFT, levels: { rug: 'meer' } }, 'blok', TODAY).forgePlan!.blok.focus!.from).toBe(TODAY);
    expect(draftStrengthModel(before, { ...DRAFT, levels: {} }, 'blok', TODAY).forgePlan!.blok).toEqual({});
  });

  it('the example and the rule are the same week', () => {
    expect(draftPreview(DRAFT).week).toEqual(weekFromRules(draftWeekInput(DRAFT)));
  });
});
