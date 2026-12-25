import { describe, expect, it } from 'vitest';
import { buildTemplates } from '../../data/defaultProgram';
import { exerciseKey } from '../forge/program/strengthHistory';
import { STRENGTH_START } from '../../data/strengthStart';
import type { Exercise } from '../../models/exercise';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { atStrengthStage, beforeBarbell, beginsLight, isHeavyLegDay, parseStrengthStart, strengthStageOf, strengthStartFor, strengthStartView, withStrengthStart } from './strengthStart';
import { isLegHeavyTemplate } from './scheduler';
import { swapGroups } from '../forge/session/forgeWorkout/exerciseSwap';
import { DEFAULT_PROFILE } from '../forge/program/strengthSettings/gymProfile';
import { EXERCISES } from '../../data/exercises';
import { predictDuration } from '../history/durationLearning';
import { buildWorkoutPlan } from '../forge/session/workoutPlan';
import { templatesAfter } from '../forge/program/strengthStartNow';

const FROM = '2027-02-01';
const templates = buildTemplates();
const done = (templateId: string, n: number, from = FROM) => Array.from({ length: n }, (_, i) => ({ templateId, completedDate: addDays(from, 7 * i), type: 'strength' }) as SessionLog);
const setsOf = (id: string, logs: SessionLog[], start: { from: string; heavier?: string }) => withStrengthStart(templates, start, logs).find((t) => t.id === id)!.exercises!.reduce((n, e) => n + e.sets, 0);

describe('the light start with strength', () => {
  it('counts the step per training, and the barbell waits for the Akkoord', () => {
    const start = { from: FROM };
    expect([0, 3, 4, 8, 30].map((n) => strengthStageOf('tpl_lower_a', start, done('tpl_lower_a', n)))).toEqual([1, 1, 2, 2, 2]);
    // Another training does not count along, and neither does one from before the start.
    expect(strengthStageOf('tpl_lower_a', start, done('tpl_upper_a', 9))).toBe(1);
    expect(strengthStageOf('tpl_lower_a', start, done('tpl_lower_a', 9, addDays(FROM, -90)))).toBe(1);
    const heavier = { from: FROM, heavier: '2027-04-05' };
    expect([0, 3, 4].map((n) => strengthStageOf('tpl_lower_a', heavier, done('tpl_lower_a', n, '2027-04-06')))).toEqual([3, 3, undefined]);
  });

  it('leaves everything as it is without a light start', () => {
    expect(withStrengthStart(templates, undefined, [])).toBe(templates);
    for (const t of withStrengthStart(templates, { from: FROM }, [])) if (!STRENGTH_START[t.id]) expect(t).toBe(templates.find((x) => x.id === t.id));
  });

  it('knows every exercise, keeps the days of the planner, and grows step by step', () => {
    for (const [id, own] of Object.entries(STRENGTH_START)) {
      const ordinary = templates.find((t) => t.id === id)!;
      const sets = [1, 2, 3].flatMap((s) => own.stages[s as 1 | 2 | 3] ? [own.stages[s as 1 | 2 | 3]!.exercises.reduce((n, e) => n + e.sets, 0)] : []);
      expect([...sets, ordinary.exercises!.reduce((n, e) => n + e.sets, 0)]).toEqual([...sets, ordinary.exercises!.reduce((n, e) => n + e.sets, 0)].sort((a, b) => a - b));
      for (const stage of [1, 2, 3] as const) {
        const t = atStrengthStage(ordinary, stage);
        for (const e of t.exercises!) expect(exerciseKey(e.id, e.exerciseName).exercise, e.exerciseName).toBeDefined();
        expect(isLegHeavyTemplate(t)).toBe(isLegHeavyTemplate(ordinary));
      }
    }
  });

  it('has no barbell and never the word zwaar before the Akkoord', () => {
    for (const n of [0, 4, 20]) {
      const light = withStrengthStart(templates, { from: FROM }, Object.keys(STRENGTH_START).flatMap((id) => done(id, n))).filter((t) => t.startStage);
      expect(light.length).toBeGreaterThanOrEqual(4);
      for (const t of light) {
        expect(JSON.stringify(t)).not.toMatch(/barbell|zwaar/i);
        expect(isHeavyLegDay(t)).toBe(false);
        expect(Math.max(0, ...(buildWorkoutPlan(t, FROM, undefined)?.load ?? []).map((l) => l.level)), t.id).toBeLessThan(3);
      }
    }
    expect(setsOf('tpl_lower_a', [], { from: FROM })).toBe(10);
    expect(setsOf('tpl_lower_a', done('tpl_lower_a', 4), { from: FROM })).toBe(14);
  });

  it('begins light only on the own answer, or for a beginner with hardly any strength', () => {
    expect(beginsLight({ strength: true, strengthExperience: 'beginner' }, [])).toBe(true);
    expect(beginsLight({ strength: true, beginner: true }, [])).toBe(true);
    expect(beginsLight({ strength: true, strengthExperience: 'gevorderd', beginner: true }, [])).toBe(false);
    expect(beginsLight({ strength: true, beginner: true }, done('tpl_upper_a', 4))).toBe(false);
    expect(beginsLight({ strength: true }, [])).toBe(false);
    expect(beginsLight({ strength: false, strengthExperience: 'beginner' }, [])).toBe(false);
  });

  it('reads only a real day', () => {
    expect(parseStrengthStart({ from: FROM, heavier: '2027-04-05', other: 1 })).toEqual({ from: FROM, heavier: '2027-04-05' });
    expect(parseStrengthStart({ from: FROM, heavier: 'soon' })).toEqual({ from: FROM });
    for (const wrong of [undefined, null, 'x', {}, { from: '2027-02-31' }, { from: 5 }]) expect(parseStrengthStart(wrong)).toBeUndefined();
  });
});

describe('what Forge shows about it', () => {
  const upcoming = new Set(['tpl_upper_a', 'tpl_lower_a']);
  const view = (start: { from: string; heavier?: string } | undefined, logs: SessionLog[], beginner = true) =>
    strengthStartView({ start, templates: withStrengthStart(templates, start, logs), ordinary: templates, upcoming, logs, beginner });
  const both = (n: number, from = FROM) => [...done('tpl_upper_a', n, from), ...done('tpl_lower_a', n, from)];

  it('offers it to a beginner whose plan already runs, and to nobody else', () => {
    expect(view(undefined, [])?.kind).toBe('offer');
    expect(view(undefined, [])?.changes.map((c) => c.name)).toEqual(['Bovenlichaam A', 'Benen A']);
    expect(view(undefined, [], false)).toBeUndefined();
    expect(view(undefined, both(2))).toBeUndefined();
  });

  it('asks for the barbell once every training was done eight times', () => {
    const start = { from: FROM };
    expect(view(start, [])).toMatchObject({ kind: 'running', sub: 'Stap 1 van 3' });
    // The next step first; the barbell only when you ask for it.
    expect(view(start, [])?.changes.flatMap((c) => c.lines)).toContain('Pin-Loaded Leg Press wordt Goblet Squat');
    expect(view(start, [])?.ahead?.flatMap((c) => c.lines)).toContain('Pin-Loaded Leg Press wordt Barbell Back Squat');
    expect(view(start, both(4))).toMatchObject({ kind: 'running', sub: 'Stap 2 van 3' });
    expect(view(start, [...both(7), ...done('tpl_upper_a', 5, '2027-06-01')])?.kind).toBe('running');
    const ready = view(start, both(8))!;
    expect(ready.kind).toBe('ready');
    expect(ready.changes.flatMap((c) => c.lines)).toContain('Goblet Squat wordt Barbell Back Squat');
  });

  it('goes away once the ordinary trainings are back', () => {
    const heavier = { from: FROM, heavier: '2027-04-05' };
    expect(view(heavier, both(8))?.kind).toBe('last');
    expect(view(heavier, [...both(8), ...both(4, '2027-04-06')])).toBeUndefined();
  });
});

describe('the names a proposal shows', () => {
  const name = (ts: ReturnType<typeof buildTemplates>) => ts.find((t) => t.id === 'tpl_lower_a')?.name;

  it('are those after the Akkoord, both into and out of the light start', () => {
    const ordinary = buildTemplates();
    const light = templatesAfter(ordinary, { strengthStart: { from: '2027-01-04' } }, []);
    expect(name(light)).toBe('Benen A');
    expect(name(templatesAfter(light, { strengthStart: undefined }, []))).toBe(name(ordinary));
  });

  it('stay as they are when the proposal does not touch the start', () => {
    const ordinary = buildTemplates();
    expect(templatesAfter(ordinary, undefined, [])).toBe(ordinary);
    expect(templatesAfter(ordinary, {}, [])).toBe(ordinary);
  });
});

describe('a new start', () => {
  const TODAY = '2027-02-01';
  const stored = { from: '2027-01-04' };
  const start = (strengthExperience: 'beginner' | 'gevorderd' | 'ervaren' | undefined, strength = true) => strengthStartFor({ strength, strengthExperience, beginner: true }, stored, [], TODAY);

  it('goes on where the light start was without an answer, after "Nog weinig" and without strength', () => {
    expect(start(undefined)).toBe(stored);
    expect(start('beginner')).toBe(stored);
    expect(start(undefined, false)).toBe(stored);
  });

  it('"Nog weinig" begins again once every step is done, and goes on while one is left', () => {
    const heavier = { from: '2027-01-04', heavier: '2027-03-01' };
    const logs = (n: number) => Array.from({ length: n }, (_, i) => ({ type: 'strength' as const, templateId: 'tpl_lower_a', completedDate: addDays('2027-03-02', i) }));
    expect(strengthStartFor({ strength: true, strengthExperience: 'beginner' }, heavier, logs(2), TODAY)).toBe(heavier);
    expect(strengthStartFor({ strength: true, strengthExperience: 'beginner' }, heavier, logs(4), TODAY)).toEqual({ from: TODAY });
  });

  it('ends it only by your own answer that you have done this before', () => {
    expect(start('gevorderd')).toBeUndefined();
    expect(start('ervaren')).toBeUndefined();
  });
});

describe('around the light start', () => {
  const at = (dates: string[], minutes = 35): SessionLog[] => dates.map((completedDate, i) => ({ id: `l${i}`, templateId: 'tpl_lower_a', type: 'strength', variant: 'full', completedDate, durationMinutes: minutes }) as unknown as SessionLog);
  const FROM = '2027-01-04';
  const days = (n: number) => Array.from({ length: n }, (_, i) => addDays(FROM, 7 * i));
  const legs = (logs: SessionLog[], filled?: ReadonlySet<string>) => withStrengthStart(buildTemplates(), { from: FROM }, logs, filled).find((t) => t.id === 'tpl_lower_a')!;

  it('the time of a step comes from that step', () => {
    const before = at(['2026-12-01', '2026-12-08', '2026-12-15'], 70);
    expect(predictDuration(legs(before), before, undefined).minutes).toBe(35);
    const four = at(days(4));
    expect(predictDuration(legs(four), four, undefined).minutes).toBe(50);
    const seven = [...four, ...at(days(7).slice(4), 45)];
    expect(predictDuration(legs(seven), seven, undefined)).toMatchObject({ minutes: 45, source: 'learned' });
  });

  it('the ordinary training after the last step does not learn from the steps', () => {
    const start = { from: FROM, heavier: '2027-03-01' };
    const last = (id: string, logs: SessionLog[]) => predictDuration(withStrengthStart(buildTemplates(), start, logs).find((t) => t.id === id)!, logs, undefined);
    const of = (id: string, dates: string[]) => at(dates).map((l) => ({ ...l, templateId: id }));
    const lowerB = buildTemplates().find((t) => t.id === 'tpl_lower_b')!;
    expect(last('tpl_lower_b', of('tpl_lower_b', days(8)))).toMatchObject({ minutes: lowerB.durationVariants.full, source: 'default' });
    const lowerA = buildTemplates().find((t) => t.id === 'tpl_lower_a')!;
    expect(last('tpl_lower_a', of('tpl_lower_a', [...days(8), '2027-03-02', '2027-03-09', '2027-03-16', '2027-03-23']))).toMatchObject({ minutes: lowerA.durationVariants.full, source: 'default' });
  });

  it('a training on the day of the Akkoord still belongs to the step before', () => {
    const start = { from: FROM, heavier: '2027-04-05' };
    expect(strengthStageOf('tpl_lower_a', start, at(['2027-04-05', '2027-04-12', '2027-04-19', '2027-04-26']))).toBe(3);
    expect(strengthStageOf('tpl_lower_a', start, at(['2027-04-12', '2027-04-19', '2027-04-26', '2027-05-03']))).toBeUndefined();
  });

  it('leaves a training alone that an imported program fills', () => {
    expect(legs([], new Set(['tpl_lower_a'])).startStage).toBeUndefined();
  });

  it('never offers a barbell to swap to before the Akkoord, and what needs no machine goes first', () => {
    const byName = new Map(EXERCISES.map((e) => [e.name, e]));
    for (const [id, own] of Object.entries(STRENGTH_START)) {
      for (const stage of [1, 2] as const) {
        for (const row of own.stages[stage]?.exercises ?? []) {
          const groups = swapGroups(byName.get(row.exerciseName), DEFAULT_PROFILE, [], 8, [], true);
          const options = [...groups.same.map((s) => s.exercise), ...groups.other];
          expect(options.filter((e) => /barbell|nordic/i.test(e.name) || e.resistance === 'barbell'), `${id} ${row.exerciseName}`).toEqual([]);
          const free = (e: Exercise) => e.resistance === 'dumbbell' || e.resistance === 'bodyweight';
          const mine = byName.get(row.exerciseName);
          if (mine && !free(mine)) expect(options.some(free), `${id} ${row.exerciseName}`).toBe(true);
        }
      }
    }
    expect(beforeBarbell(legs([]))).toBe(true);
    // Per training: an imported program or a strength block of your own keeps every choice.
    expect(beforeBarbell(legs([], new Set(['tpl_lower_a'])))).toBe(false);
    expect(beforeBarbell(buildTemplates()[0])).toBe(false);
  });
});
