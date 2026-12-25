import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import {
  BLOCK_END_RUN_REST, blockEndDeclined, blockEndLight, blockEnded, blockEndModel, blockEndNext, blockEndView, firstTrainingOn, lightAccepted, lightDeclined, nextBlockWeeks, type BlockEndInput,
} from './blockEnd';
import { lightPlanOn, lightWeekOn, type LightLevels } from '../forge/program/lightWeek';
import { withRestWeekSkipped } from '../week/restWeek';
import { strengthBlockView } from '../forge/program/strengthBlock';
import { computeStrengthPlacementPlan } from '../forge/program/strengthScheduling';
import { blockEffect } from '../forge/program/strengthBlockChange';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import { normalizeStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';

const AT = '2026-12-07T09:00:00.000Z';
const one = (level: 'beginner' | 'gevorderd' | 'ervaren'): LightLevels => ({ mode: 'een', boven: level, benen: level });
// The default program moves along with the calendar, so the clock must stand still.
vi.useFakeTimers({ toFake: ['Date'], now: new Date(AT) });
const { templates, program, plannedSessions } = buildDefaultProgramData();

const block = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id: 'strength_old',
  source: 'manual',
  startDate: '2026-10-05',
  plannedBlockWeeks: 8,
  plannedEndDate: '2026-11-30',
  sessionsPerWeek: 2,
  splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'],
  minutesPerSession: 60,
  status: 'active',
  createdAt: '2026-10-05T08:00:00.000Z',
  updatedAt: '2026-10-05T08:00:00.000Z',
  ...over,
});

const input = (over: Partial<BlockEndInput> = {}): BlockEndInput => ({
  strategies: [block()],
  templates,
  model: undefined,
  logs: [],
  levels: one('gevorderd'),
  today: '2026-12-07',
  conceptOpen: false,
  ...over,
});

describe('the proposal at the end of the block', () => {
  it('appears only the day after the end day', () => {
    expect(blockEndView(input({ today: '2026-11-30' }))).toBeUndefined();
    const v = blockEndView(input({ today: '2026-12-01' }));
    expect(v?.kind).toBe('blokeinde');
    expect(v?.title).toBe('Je blok is klaar');
  });

  it('stays while the wizard has a draft, because the review is only here; the separate proposals wait', () => {
    expect(blockEndView(input({ conceptOpen: true }))?.kind).toBe('blokeinde');
    const due = { strategies: [block({ startDate: '2026-10-05', plannedBlockWeeks: 16, plannedEndDate: '2027-01-25' })] };
    expect(blockEndView(input(due))?.kind).toBe('licht');
    expect(blockEndView(input({ ...due, conceptOpen: true }))).toBeUndefined();
  });

  it('the other tabs know that it waits, until a block runs again', () => {
    const at = (over: Partial<BlockEndInput>) => blockEnded(input(over));
    expect(at({ today: '2026-11-30' })).toBe(false);
    expect(at({ today: '2026-12-01' })).toBe(true);
    expect(at({ strategies: [] })).toBe(false);
    expect(at({ strategies: [blockEndDeclined(block(), '2026-12-07', AT)] })).toBe(false);
  });

  it('a light week you switched off is not asked again at once', () => {
    const model = (lightRefused: boolean) => blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'b', light: false, lightRefused, start: '2026-12-07', today: '2026-12-07', now: AT });
    const strategies = [{ ...block(), status: 'completed' as const }, block({ id: 'b', startDate: '2026-12-07', plannedEndDate: '2027-02-01' })];
    expect(blockEndView(input({ strategies, model: model(false) }))?.kind).toBe('licht');
    expect(blockEndView(input({ strategies, model: model(true) }))).toBeUndefined();
  });

  it('the switch at 6 and 8 weeks, not at 4; off with Beginner', () => {
    const at = (weeks: number, levels: LightLevels) => {
      const s = block({ plannedBlockWeeks: weeks, plannedEndDate: undefined });
      const today = strengthBlockView({ strategies: [s], templates, strengthModel: undefined, today: '2027-06-01' }).overSince ? '2027-06-01' : '';
      return blockEndView(input({ strategies: [s], levels, today }))!;
    };
    expect(at(8, one('gevorderd'))).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(6, one('ervaren'))).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(4, one('ervaren'))).toMatchObject({ lightOffered: false, lightDefault: false });
    expect(at(8, one('beginner'))).toMatchObject({ lightOffered: true, lightDefault: false });
    expect(at(8, { mode: 'onderdeel', boven: 'beginner', benen: 'gevorderd' })).toMatchObject({ lightOffered: true, lightDefault: true });
    expect(at(8, { mode: 'onderdeel', boven: 'beginner', benen: 'beginner' })).toMatchObject({ lightOffered: true, lightDefault: false });
    expect(at(8, { mode: 'een', boven: 'beginner', benen: 'gevorderd' })).toMatchObject({ lightDefault: false });
  });

  it('with the setting Lichte week off no switch', () => {
    expect(blockEndView(input({ model: { lightWeek: false } }))).toMatchObject({ lightOffered: false, lightDefault: false });
  });

  it('the line with what light means follows the setting', () => {
    expect(blockEndView(input())!.lightLine).toBe('De week van 7 december: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over.');
    expect(blockEndView(input({ model: { lightWeekSets: 0.33 } }))!.lightLine).toContain('een derde van je sets');
  });

  it('the focus goes along without a tap', () => {
    const model: StrengthSettings = { forgePlan: { strength_old: { focus: { muscles: ['lats', 'biceps'], from: '2026-10-05', levels: { rug: 'meer', armen: 'meer' } } } } };
    const after = blockEndModel({ model, oldId: 'strength_old', newId: 'strength_new', light: false, start: '2026-12-07', today: '2026-12-07', now: AT });
    expect(after.forgePlan?.strength_new?.focus).toEqual({ muscles: ['lats', 'biceps'], from: '2026-12-07', levels: { rug: 'meer', armen: 'meer' } });
    expect(after.forgePlan?.strength_old).toEqual(model.forgePlan?.strength_old);
  });

  it('if the light week falls on a rest week of the running programme, the sheet says so', () => {
    // The default program starts on the Monday of the fixed clock, so its fourth week is the rest week.
    expect(blockEndView(input({ program, today: '2026-12-28' }))?.runRestLine).toBe(BLOCK_END_RUN_REST);
    expect(blockEndView(input({ program, today: '2026-12-21' }))?.runRestLine).toBeUndefined();
    // Without the switch, in a block of 4 weeks, there is no line either.
    expect(blockEndView(input({ program, strategies: [block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-02' })], today: '2026-12-28' }))?.runRestLine).toBeUndefined();
  });

  it('a growing week of a beginner build-up and a rest week you train through are no rest week', () => {
    const calm = { ...program, phases: program.phases.map((p) => ({ ...p, racePhase: 'calm' as const })) };
    expect(blockEndView(input({ program: calm, today: '2026-12-28' }))?.runRestLine).toBeUndefined();
    expect(blockEndView(input({ program: withRestWeekSkipped(program, '2026-12-28', true), today: '2026-12-28' }))?.runRestLine).toBeUndefined();
  });
});

describe('Akkoord at the end of the block', () => {
  it('a new block with the same trainings, from today', () => {
    const next = blockEndNext({ old: block(), templates, id: 'strength_new', today: '2026-12-07', now: AT });
    expect(next).toMatchObject({
      id: 'strength_new', startDate: '2026-12-07', plannedBlockWeeks: 8, plannedEndDate: '2027-02-01', sessionsPerWeek: 2,
      sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], splitType: 'upper_lower', minutesPerSession: 60, status: 'active',
    });
  });

  it('keeps your weekdays, also when one training is gone', () => {
    const old = block({ sessionTemplateIds: ['tpl_upper_a', 'weg', 'tpl_lower_a'], preferredWeekdays: [1, 3, 5] });
    expect(blockEndNext({ old, templates, id: 'n', today: '2026-12-07', now: AT }).preferredWeekdays).toEqual([1, 5]);
    expect(blockEndNext({ old: { ...old, preferredWeekdays: [1] }, templates, id: 'n', today: '2026-12-07', now: AT })).not.toHaveProperty('preferredWeekdays');
  });

  it('a block that starts later has its light week then, in the sentence and in what is stored', () => {
    expect(blockEndLight({ start: '2026-12-21', model: undefined, today: '2026-12-07' })).toMatchObject({ lightWeekStart: '2026-12-21', lightLine: expect.stringContaining('De week van 21 december') });
    const next = blockEndModel({ model: undefined, oldId: 'a', newId: 'b', light: true, start: '2026-12-21', today: '2026-12-07', now: AT });
    expect(next.forgePlan?.b.lightWeeks?.map((w) => w.weekStart)).toEqual(['2026-12-21']);
  });

  it('the first training is the first still to do, also one you moved', () => {
    const at = (id: string, scheduledDate: string, status = 'planned') => ({ id, templateId: 'tpl_upper_a', scheduledDate, status }) as unknown as Parameters<typeof firstTrainingOn>[1][number];
    const planned = [at('a', '2026-12-07'), at('b', '2026-12-08', 'skipped'), at('c', '2026-12-09', 'moved'), at('d', '2026-12-14')];
    const logs = [{ plannedSessionId: 'a' }] as unknown as Parameters<typeof firstTrainingOn>[2];
    expect(firstTrainingOn(block({ startDate: '2026-12-07' }), planned, logs)).toBe('2026-12-09');
    expect(firstTrainingOn(block({ startDate: '2026-12-07' }), planned, [])).toBe('2026-12-07');
    expect(firstTrainingOn(block({ startDate: '2026-12-21' }), planned, [])).toBeUndefined();
  });

  it('the length stays at 4, 6 or 8 weeks, otherwise 8', () => {
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 6 }))).toBe(6);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 4 }))).toBe(4);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: 12 }))).toBe(8);
    expect(nextBlockWeeks(block({ plannedBlockWeeks: undefined }))).toBe(8);
  });

  it('with the switch on a light week in the new block, in the first whole week', () => {
    const after = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, start: '2026-12-07', today: '2026-12-07', now: AT });
    expect(after.forgePlan?.strength_new?.lightWeeks).toEqual([{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde', at: AT }]);
    expect(lightPlanOn(after, '2026-12-09', undefined)).toEqual({ setsFactor: 0.5, rirExtra: 2 });
    expect(lightPlanOn(after, '2026-12-14', undefined)).toBeUndefined();
    // On a Thursday the light week begins the Monday after.
    const thu = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, start: '2026-12-10', today: '2026-12-10', now: AT });
    expect(lightWeekOn(thu, '2026-12-14', undefined)?.weekStart).toBe('2026-12-14');
  });

  it('with the switch off no light week, and the rest stays the same', () => {
    const model: StrengthSettings = { forgeMode: 'slim' };
    expect(blockEndModel({ model, oldId: 'strength_old', newId: 'strength_new', light: false, start: '2026-12-07', today: '2026-12-07', now: AT })).toEqual(model);
  });
});

describe('Liever niet', () => {
  it('the block runs on for four weeks and the proposal is gone; only the block changes', () => {
    const old = block();
    const later = blockEndDeclined(old, '2026-12-01', AT);
    expect(later.plannedEndDate).toBe('2026-12-28');
    expect(later.plannedBlockWeeks).toBe(12);
    expect({ ...later, plannedEndDate: old.plannedEndDate, plannedBlockWeeks: old.plannedBlockWeeks, updatedAt: old.updatedAt }).toEqual(old);
    const model = lightDeclined(undefined, old.id, '2026-12-01');
    expect(blockEndView(input({ strategies: [later], model, today: '2026-12-01' }))).toBeUndefined();
    const v = strengthBlockView({ strategies: [later], templates, strengthModel: undefined, today: '2026-12-07' });
    expect(v.factLine).toBe('2 keer per week, blok tot 28 december');
    expect(v.week).toBe(10);
  });

  it('long past: four weeks from today', () => {
    const later = blockEndDeclined(block(), '2027-01-20', AT);
    expect(later.plannedEndDate).toBe('2027-02-16');
  });

  it('the light week then stays away for four weeks', () => {
    const model = lightDeclined(undefined, 'strength_old', '2026-12-07');
    expect(normalizeStrengthSettings(model)?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-07');
  });
});

describe('the separate proposal (the maximum)', () => {
  const running = block({ startDate: '2026-08-03', plannedBlockWeeks: 20, plannedEndDate: '2026-12-21' });

  it('comes separately after 8 weeks without a light week, while the block runs', () => {
    const v = blockEndView(input({ strategies: [running], today: '2026-09-28' }));
    expect(v?.kind).toBe('licht');
    expect(v?.lightLine).toBe('De week van 28 september: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over.');
    expect(blockEndView(input({ strategies: [running], today: '2026-09-27' }))).toBeUndefined();
  });

  it('Akkoord writes one row; after that no proposal', () => {
    const model = lightAccepted(undefined, 'strength_old', '2026-09-28', AT);
    expect(model.forgePlan?.strength_old?.lightWeeks).toHaveLength(1);
    expect(blockEndView(input({ strategies: [running], model, today: '2026-09-30' }))).toBeUndefined();
  });

  it('not if the block ends before the light week is over: the block end does that', () => {
    expect(blockEndView(input({ strategies: [block()], today: '2026-11-30' }))).toBeUndefined();
  });

  it('not with Beginner', () => {
    expect(blockEndView(input({ strategies: [running], today: '2026-10-05', levels: one('beginner') }))).toBeUndefined();
  });
});

// A plan that fits the old block changes nothing, so the sheet shows no "Erbij". Such a line only comes when the
// plan already differed from the old block.
describe('what the new block does with a fitting planning', () => {
  const old = block({ startDate: '2026-12-07', plannedEndDate: '2027-02-01', sessionsPerWeek: 3, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'] });
  for (const today of ['2026-10-31', '2027-02-01', '2027-02-04']) {
    it(`on ${today} nothing changes`, () => {
      const next = blockEndNext({ old, templates, id: 'strength_new', today, now: AT });
      const plan = computeStrengthPlacementPlan(next, plannedSessions, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, today, [], program, DEFAULT_GOAL_ENGINE_CONFIG.strategy.sameDayPairingPreference);
      const effect = blockEffect({ changes: plan.changes, sessions: plannedSessions, templates, pickedIds: next.sessionTemplateIds.slice(0, next.sessionsPerWeek), addedIds: [], removedIds: [], asOf: today });
      expect(plan.changes).toEqual([]);
      expect(effect.firstWeek).toEqual([]);
      expect(effect.weeksNotFitting).toBe(0);
    });
  }
});

// A made-up break of six weeks.
describe('Rustig terug beginnen', () => {
  const pauseLog = { id: 'l-oud', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-26', completedAt: '2026-10-26T10:00:00.000Z', variant: 'full', durationMinutes: 60 } as unknown as BlockEndInput['logs'][number];
  const next = [{ id: 'p-next', templateId: 'tpl_upper_a', scheduledDate: '2026-12-08', status: 'planned' }] as unknown as NonNullable<BlockEndInput['planned']>;
  const running = block({ plannedEndDate: '2027-01-31', plannedBlockWeeks: 17 });

  it('if the block still runs, then its own sheet with the pause and the plan', () => {
    const v = blockEndView(input({ strategies: [running], logs: [pauseLog], planned: next }))!;
    expect(v.kind).toBe('herstart');
    expect(v.title).toBe('Rustig terug beginnen');
    expect(v.factLine).toBe('Je laatste krachttraining was 6 weken geleden.');
    expect(v.restart?.weeks).toEqual([0.5, 0.75]);
    expect(v.lightLine).toContain('de helft van je sets');
  });

  it('without planned sessions or without a pause no restart', () => {
    expect(blockEndView(input({ strategies: [running], logs: [pauseLog] }))?.kind).not.toBe('herstart');
    const recent = { ...pauseLog, completedDate: '2026-11-30' } as typeof pauseLog;
    expect(blockEndView(input({ strategies: [running], logs: [recent], planned: next }))?.kind).not.toBe('herstart');
  });

  it('if the block ended during the pause, the switch at the block end is the restart, also with 4 weeks', () => {
    const four = block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-30' });
    const v = blockEndView(input({ strategies: [four], logs: [pauseLog], planned: next, levels: one('beginner') }))!;
    expect(v).toMatchObject({ kind: 'blokeinde', lightOffered: true, lightDefault: true, lightToggle: 'Begin rustig terug', lightWeekStart: '2026-12-07' });
    expect(v.runRestLine).toBeUndefined();
    const after = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: true, start: '2026-12-07', today: '2026-12-07', now: AT, restart: v.restart! });
    expect(after.forgePlan?.strength_new?.lightWeeks?.map((r) => [r.weekStart, r.setsFactor, r.from])).toEqual([['2026-12-07', 0.5, 'pauze'], ['2026-12-14', 0.75, 'pauze']]);
    expect(lightPlanOn(after, '2026-12-15', undefined)).toEqual({ setsFactor: 0.75, rirExtra: 0, restart: true });
    // With the switch off there are no rows, but the break does count as answered.
    const off = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: false, start: '2026-12-07', today: '2026-12-07', now: AT, restart: v.restart! });
    expect(off.forgePlan?.strength_new).toBeUndefined();
    expect(off.forgePlan?.strength_old).toEqual({ restartAsked: '2026-10-26' });
  });

  it('after Akkoord with the switch off the new block does not come with Rustig terug', () => {
    const four = block({ plannedBlockWeeks: 4, plannedEndDate: '2026-11-30' });
    const v = blockEndView(input({ strategies: [four], logs: [pauseLog], planned: next }))!;
    const off = blockEndModel({ model: undefined, oldId: 'strength_old', newId: 'strength_new', light: false, start: '2026-12-07', today: '2026-12-07', now: AT, restart: v.restart! });
    const fresh = blockEndNext({ old: four, templates, id: 'strength_new', today: '2026-12-07', now: AT })!;
    const after = blockEndView(input({ strategies: [{ ...four, status: 'completed' }, fresh], model: off, logs: [pauseLog], planned: next }));
    expect(after?.kind).not.toBe('herstart');
    expect(after?.restart).toBeUndefined();
  });

  it('at the block end no light week as long as a restart week is running', () => {
    const model: StrengthSettings = { forgePlan: { strength_old: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'pauze', at: '2026-12-01T09:00:00.000Z' }] } } };
    const v = blockEndView(input({ model }))!;
    expect(v.kind).toBe('blokeinde');
    expect(v.lightOffered).toBe(false);
    // A stopped week no longer counts.
    const stopped: StrengthSettings = { forgePlan: { strength_old: { lightWeeks: [{ weekStart: '2026-12-07', setsFactor: 0.5, from: 'pauze', at: '2026-12-01T09:00:00.000Z', undoneAt: '2026-12-02T09:00:00.000Z' }] } } };
    expect(blockEndView(input({ model: stopped }))!.lightOffered).toBe(true);
  });

  it('without a pause the switch stays the light week', () => {
    expect(blockEndView(input())!.lightToggle).toBe('Begin met een lichte week');
  });
});
