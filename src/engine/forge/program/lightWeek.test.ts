import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { planWorkout } from '../session/forgeWorkout/planExercise';
import type { PlanContext } from '../session/forgeWorkout/planState';
import {
  LIGHT_RIR_EXTRA, LIGHT_WORD, lastLightEnd, lightDefaultOn, lightOffered, lightPlanOn, lightRow, lightRows, lightSets, lightSlot,
  lightQuietWeek, lightQuietWeeks, lightWeekDue, lightWeekOn, lightWeekStartFrom, withLightAsked, withLightUndone, withLightWeek, type LightLevels,
} from './lightWeek';
import { cleanForgePlan } from './strengthSettings/forgePlan';
import { normalizeStrengthSettings, resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { migrateForgeSlim } from '../../../storage/core/migrationsSettings';
import { calibrationBlock } from '../session/calibration';

const AT = '2026-12-07T09:00:00.000Z';
const one = (level: 'beginner' | 'gevorderd' | 'ervaren'): LightLevels => ({ mode: 'een', boven: level, benen: level });

describe('hoeveel', () => {
  it('half rounded up, never less than 1', () => {
    expect(lightSets(4, 0.5)).toBe(2);
    expect(lightSets(3, 0.5)).toBe(2);
    expect(lightSets(1, 0.5)).toBe(1);
    expect(lightSets(2, 0.33)).toBe(1);
    expect(lightSets(3, 0.67)).toBe(3);
    expect(lightSets(0, 0.5)).toBe(0);
  });

  it('a prescription in a light week has the same sets as Forge gives', () => {
    expect(lightSlot({ id: 'a', exerciseName: 'Squat', sets: 3, reps: '5-8', priority: 'core' }, 0.5).sets).toBe(2);
    const program = lightSlot({ id: 'b', exerciseName: 'Row', sets: 3, reps: '8', priority: 'core', setTargets: [{ repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 1 }] }, 0.5);
    expect(program.setTargets).toHaveLength(2);
    expect(program.sets).toBe(2);
  });

  it('rows: warm-up sets stay, the weight stays, two more repetitions left', () => {
    const rows = lightRows([
      { id: 'x:w0', kind: 'warmup', target: { weightKg: 40, repsLow: 5, repsHigh: 5 }, weightKg: 40, reps: 5, done: false },
      { id: 'x:s0', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 7, forgeReps: 7, done: false },
      { id: 'x:s1', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 7, forgeReps: 7, done: false },
      { id: 'x:s2', kind: 'work', target: { weightKg: 100, repsLow: 9, repsHigh: 9, rir: 0, failure: true }, weightKg: 100, reps: 9, done: false },
    ], { setsFactor: 0.5, rirExtra: LIGHT_RIR_EXTRA });
    expect(rows.map((r) => r.id)).toEqual(['x:w0', 'x:s0', 'x:s1']);
    expect(rows[1].weightKg).toBe(100);
    expect(rows[1].target).toEqual({ weightKg: 100, repsLow: 3, repsHigh: 6, rir: 4 });
    expect(rows[1].reps).toBe(5);
    expect(rows[1].forgeReps).toBe(5);
  });

  it('to failure becomes two left', () => {
    const [row] = lightRows([{ id: 'x:s0', kind: 'work', target: { weightKg: 60, repsLow: 9, repsHigh: 9, rir: 0, failure: true }, weightKg: 60, reps: 9, done: false }], { setsFactor: 0.5, rirExtra: 2 });
    expect(row.target.failure).toBeUndefined();
    expect(row.target.rir).toBe(2);
    expect(row.target.repsLow).toBe(7);
  });
});

// Three trainings, with and without the mark.
describe('Forge in a light week', () => {
  const { templates, program } = buildDefaultProgramData();
  const logs = demoStrengthLogs();
  const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: demoWeights[0].kg, settings: resolveStrengthSettings(undefined), date: '2026-10-22', modelOn: true, ...over });
  const three = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].map((id) => templates.find((t) => t.id === id)!);

  it('every exercise half of the working sets (rounded up, at least 1), the same weight', () => {
    for (const t of three) {
      const normal = planWorkout(t.exercises ?? [], ctx());
      const light = planWorkout(t.exercises ?? [], ctx({ light: { setsFactor: 0.5, rirExtra: LIGHT_RIR_EXTRA } }));
      expect(light).toHaveLength(normal.length);
      normal.forEach((ex, i) => {
        const work = ex.rows.filter((r) => r.kind === 'work');
        const lightWork = light[i].rows.filter((r) => r.kind === 'work');
        expect(lightWork).toHaveLength(Math.max(1, Math.ceil(work.length / 2)));
        lightWork.forEach((r, k) => {
          expect(r.weightKg).toBe(work[k].weightKg);
          if (work[k].target.rir !== undefined) expect(r.target.rir).toBe(work[k].target.rir! + LIGHT_RIR_EXTRA);
        });
      });
    }
  });

  // A fixed expectation from before the light week existed. Per exercise the rows as o (warm-up set), weight, x reps
  // and @ the RIR of the target.
  const BEFORE_LIGHT: Record<string, [string, string][]> = {
    tpl_upper_a: [
      ['bench-press', 'o22.5x10@ o35x8@ o50x4@ 70x6@2 67.5x7@2 65x7@2 65x7@2'],
      ['barbell-row', 'ox5@ x9@2 x9@2 x9@2 x9@2'],
      ['overhead-press', 'ox5@ x9@2 x9@2 x9@2'],
      ['lat-pulldown', 'ox5@ x11@2 x11@2 x11@2'],
      ['lateral-raise', 'x14@2 x14@2 x14@2'],
      ['triceps-pushdown', 'x14@2 x14@2 x14@2'],
      ['dumbbell-preacher-curl', 'x14@2 x14@2 x14@2'],
    ],
    tpl_lower_a: [
      ['back-squat', 'o27.5x10@ o40x8@ o57.5x4@ 80x5@2 77.5x7@2 75x7@2 75x7@2'],
      ['romanian-deadlift', 'o50x5@ 77.5x8@2 75x9@2 72.5x9@2'],
      ['seated-leg-curl', 'x11@2 x11@2 x11@2'],
      ['bulgarian-split-squat', 'x9@2 x9@2 x9@2'],
      ['step-down', 'x9@2 x9@2 x9@2'],
      ['leg-press-calf-raise', 'x14@2 x14@2 x14@2'],
      ['plank', 'x@ x@ x@'],
    ],
    tpl_upper_b: [
      ['machine-chest-press', 'ox8@ ox3@ x7@2 x7@2 x7@2 x7@2'],
      // A press you never did starts from the one most like it (relatedStart.ts), here the bench press.
      ['incline-dumbbell-press', 'o12.5x4@ 17.5x8@2 17.5x8@2 15x9@2'],
      ['chest-supported-row', 'ox5@ x9@2 x9@2 x9@2 x9@2'],
      ['assisted-pull-up', '-30x8@2 -35x9@2 -35x9@2'],
      ['lateral-raise', 'x14@2 x14@2 x14@2'],
      ['incline-hammer-curl', 'x14@2 x14@2 x14@2'],
      ['overhead-triceps-extension', 'x14@2 x14@2 x14@2'],
    ],
  };
  const fingerprint = (rows: ReturnType<typeof planWorkout>) => rows.map((e) => [e.exerciseId, e.rows.map((r) => `${r.kind === 'work' ? '' : 'o'}${r.weightKg ?? ''}x${r.reps ?? ''}@${r.target.rir ?? ''}`).join(' ')]);

  it('without a mark exactly the same training as before phase 5', () => {
    for (const t of three) expect(fingerprint(planWorkout(t.exercises ?? [], ctx()))).toEqual(BEFORE_LIGHT[t.id]);
  });

  // Starting again gently gives the same sets as without the mark, only fewer working sets and no extra reserve.
  // Every working set is one that Forge also gives without the mark. With fewer sets before it, the first set of a
  // later exercise can miss the lighter adjustment for fatigue, as in the light week.
  it('returning calmly leaves the prescription of every set, only fewer sets', () => {
    for (const t of three) {
      const normal = fingerprint(planWorkout(t.exercises ?? [], ctx()));
      const restart = fingerprint(planWorkout(t.exercises ?? [], ctx({ light: { setsFactor: 0.5, rirExtra: 0, restart: true } })));
      expect(restart.map(([id]) => id)).toEqual(normal.map(([id]) => id));
      restart.forEach(([, rows], i) => {
        const all = normal[i][1].split(' ');
        const work = all.filter((r) => !r.startsWith('o'));
        const got = rows.split(' ');
        const gotWork = got.filter((r) => !r.startsWith('o'));
        expect(got.filter((r) => r.startsWith('o'))).toEqual(all.filter((r) => r.startsWith('o')));
        expect(gotWork).toHaveLength(Math.max(1, Math.ceil(work.length / 2)));
        for (const r of gotWork) expect(work).toContain(r);
      });
    }
  });
});

describe('the mark', () => {
  const model = withLightWeek(undefined, 'blok1', lightRow({ weekStart: '2026-12-09', from: 'blokeinde', at: AT })!);

  it('applies the whole week from Monday to Sunday', () => {
    expect(lightWeekOn(model, '2026-12-07', undefined)?.blockId).toBe('blok1');
    expect(lightWeekOn(model, '2026-12-13', undefined)).toBeDefined();
    expect(lightWeekOn(model, '2026-12-14', undefined)).toBeUndefined();
    expect(lightPlanOn(model, '2026-12-10', undefined)).toEqual({ setsFactor: 0.5, rirExtra: 2 });
    expect(lightPlanOn(undefined, '2026-12-10', undefined)).toBeUndefined();
  });

  // In a light week no calibration set close to failure is added automatically.
  it('counts for the calibration set as a quiet week, only that week and not reverted', () => {
    expect(lightQuietWeeks(model, '2026-12-10', undefined)).toEqual([{ from: '2026-12-07', until: '2026-12-13' }]);
    expect(lightQuietWeeks(model, '2026-12-14', undefined)).toEqual([]);
    expect(lightQuietWeek('2026-12-13')).toEqual({ from: '2026-12-07', until: '2026-12-13' });
    const cal = (date: string, m: StrengthSettings) => calibrationBlock({ date, planned: [], templates: [], quietWeeks: lightQuietWeeks(m, date, undefined) });
    expect(cal('2026-12-10', model)).toBe('quiet');
    expect(cal('2026-12-15', model)).toBeUndefined();
    expect(cal('2026-12-10', withLightUndone(model, 'blok1', '2026-12-07', AT))).toBeUndefined();
  });

  it('reverting sets undoneAt on the same row, nothing else changes', () => {
    const undone = withLightUndone(model, 'blok1', '2026-12-07', '2026-12-08T10:00:00.000Z');
    expect(undone.forgePlan?.blok1.lightWeeks).toHaveLength(1);
    expect(undone.forgePlan?.blok1.lightWeeks?.[0]).toEqual({ ...model.forgePlan!.blok1.lightWeeks![0], undoneAt: '2026-12-08T10:00:00.000Z' });
    expect(lightWeekOn(undone, '2026-12-08', undefined)).toBeUndefined();
  });

  it('a new light week comes at the end; the old row stays as it was', () => {
    const next = withLightWeek(model, 'blok2', lightRow({ weekStart: '2027-02-01', from: 'blokeinde', at: AT })!);
    expect(next.forgePlan?.blok1).toEqual(model.forgePlan?.blok1);
    expect(lastLightEnd(next)).toBe('2027-02-08');
  });

  it('the Monday of the light week: this week up to and including Wednesday, otherwise the next', () => {
    expect(lightWeekStartFrom('2026-12-07')).toBe('2026-12-07');
    expect(lightWeekStartFrom('2026-12-09')).toBe('2026-12-07');
    expect(lightWeekStartFrom('2026-12-10')).toBe('2026-12-14');
    expect(lightWeekStartFrom('2026-12-13')).toBe('2026-12-14');
  });
});

// Per length, level and choice.
describe('when at the end of the block', () => {
  it('offered with 6 and 8 weeks, not with 4, not with the setting off', () => {
    expect(lightOffered(4)).toBe(false);
    expect(lightOffered(6)).toBe(true);
    expect(lightOffered(8)).toBe(true);
    expect(lightOffered(8, false)).toBe(false);
    expect(lightOffered(undefined)).toBe(false);
  });

  it('off for Beginner, otherwise on', () => {
    expect(lightDefaultOn(one('beginner'))).toBe(false);
    expect(lightDefaultOn(one('gevorderd'))).toBe(true);
    expect(lightDefaultOn(one('ervaren'))).toBe(true);
    expect(lightDefaultOn(one('ervaren'), false)).toBe(false);
  });

  it('Per onderdeel: on as soon as one part is Gevorderd or higher', () => {
    expect(lightDefaultOn({ mode: 'onderdeel', boven: 'beginner', benen: 'beginner' })).toBe(false);
    expect(lightDefaultOn({ mode: 'onderdeel', boven: 'beginner', benen: 'gevorderd' })).toBe(true);
    expect(lightDefaultOn({ mode: 'onderdeel', boven: 'ervaren', benen: 'beginner' })).toBe(true);
  });
});

describe('the maximum', () => {
  const block = (over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
    id: 'blok1', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 12, plannedEndDate: '2026-12-28', sessionsPerWeek: 3, splitType: 'upper_lower', sessionTemplateIds: [], status: 'active', createdAt: AT, updatedAt: AT, ...over,
  });
  const due = (model: StrengthSettings | undefined, today: string, levels = one('gevorderd')) =>
    lightWeekDue({ program: undefined, model, strategies: [block()], running: block(), over: false, levels, today });

  it('after the set number of weeks without a light week the proposal comes loose', () => {
    expect(due(undefined, '2026-11-29')).toBe(false);
    expect(due(undefined, '2026-11-30')).toBe(true);
    expect(due({ lightWeekMax: 10 }, '2026-11-30')).toBe(false);
    expect(due({ lightWeekMax: 10 }, '2026-12-14')).toBe(true);
  });

  it('counts from the last light week', () => {
    const model = withLightWeek(undefined, 'oud', lightRow({ weekStart: '2026-10-12', from: 'blokeinde', at: AT })!);
    expect(due(model, '2026-12-13')).toBe(false);
    expect(due(model, '2026-12-14')).toBe(true);
  });

  it('not for Beginner, not with the setting off, not after Liever niet, not when there already is one', () => {
    expect(due(undefined, '2026-12-01', one('beginner'))).toBe(false);
    expect(due({ lightWeek: false }, '2026-12-01')).toBe(false);
    expect(due(withLightAsked(undefined, 'blok1', '2026-11-20'), '2026-12-01')).toBe(false);
    expect(due(withLightAsked(undefined, 'blok1', '2026-11-01'), '2026-12-01')).toBe(true);
    expect(due(withLightWeek(undefined, 'blok1', lightRow({ weekStart: '2026-12-07', from: 'blokeinde', at: AT })!), '2026-12-01')).toBe(false);
  });

  it('not when the block is over: then the proposal comes at the end of the block', () => {
    expect(lightWeekDue({ program: undefined, model: undefined, strategies: [block()], running: block(), over: true, levels: one('gevorderd'), today: '2026-12-01' })).toBe(false);
  });
});

// An old backup without lightWeeks stays the same; a broken row falls away and is counted.
describe('opslag', () => {
  it('an old back-up without lightWeeks: behaviour of now', () => {
    const raw = { blok1: { focus: { muscles: ['quadriceps'], from: '2026-10-05' } } };
    expect(cleanForgePlan(raw)).toEqual(raw);
    expect(migrateForgeSlim({ forgePlan: raw }).skipped).toBe(0);
    expect(lightWeekOn({ forgePlan: raw }, '2026-10-06', undefined)).toBeUndefined();
  });

  it('a broken row drops out and counts, per row', () => {
    const good = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde', at: AT };
    const raw = { blok1: { lightWeeks: [good, { ...good, setsFactor: 2 }, { ...good, from: 'raar' }, 'kapot'], lightAsked: '2026-11-01' } };
    const out = migrateForgeSlim({ forgePlan: raw });
    expect(out.value.forgePlan?.blok1.lightWeeks).toEqual([good]);
    expect(out.value.forgePlan?.blok1.lightAsked).toBe('2026-11-01');
    expect(out.skipped).toBe(3);
  });

  it('the three choices: only a known value, otherwise the advice', () => {
    expect(normalizeStrengthSettings({ lightWeek: false, lightWeekMax: 10, lightWeekSets: 0.67 })).toMatchObject({ lightWeek: false, lightWeekMax: 10, lightWeekSets: 0.67 });
    const r = resolveStrengthSettings({ lightWeekMax: 9, lightWeekSets: 0.4 } as StrengthSettings);
    expect([r.lightWeek, r.lightWeekMax, r.lightWeekSets]).toEqual([true, 8, 0.5]);
    expect(migrateForgeSlim({ lightWeekMax: 9 }).skipped).toBe(1);
  });

  it('the word is lichte week', () => {
    expect(LIGHT_WORD).toBe('lichte week');
  });
});
