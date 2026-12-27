import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import { LIFT_MILESTONES, PART_LABEL, partOfExercise, partOfExerciseId } from '../../../data/strengthMilestones';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import type { WeightEntry } from '../../../models/metrics';
import { addDays } from '../../../utils/dates';
import { bodyKgOn, bodyWeightNote, clearedLine, doneLine, exerciseProgress, FIGURE_NOTE, milestoneFigure, milestonesOfLog, newMilestoneRows, nextLiftLine, nextProgressLine, partOfRow, reachedMilestones, strengthTrainings, type MilestoneInput } from './strengthMilestones';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';

const D0 = '2026-03-02';
const TODAY = '2026-12-06';

function set(reps: number, weightKg?: number, extra: Partial<SetLog> = {}): SetLog {
  return { reps, ...(weightKg !== undefined ? { weightKg } : {}), ...extra };
}

let n = 0;
function log(date: string, entries: { id: string; name?: string; sets: SetLog[] }[], more: Partial<SessionLog> = {}): SessionLog {
  n += 1;
  return {
    id: `log-${n}`, templateId: 'kracht-a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
    strengthData: entries.map((e) => ({ exerciseId: e.id, exerciseName: e.name ?? e.id, sets: e.sets })), ...more,
  } as SessionLog;
}

const w = (date: string, kg: number): WeightEntry => ({ date, kg, source: 'manual' });
const input = (logs: SessionLog[], more: Partial<MilestoneInput> = {}): MilestoneInput => ({ logs, weights: [w(D0, 80)], figure: 'man', today: TODAY, ...more });
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('the steps', () => {
  it('fixes the numbers per exercise and column', () => {
    const table = Object.fromEntries(LIFT_MILESTONES.map((l) => [l.id, l.steps]));
    expect(table).toEqual({
      squat: { man: [1.0, 1.25, 1.5], vrouw: [0.65, 0.85, 1.1] },
      bankdrukken: { man: [0.75, 0.9, 1.1], vrouw: [0.4, 0.5, 0.65] },
      deadlift: { man: [1.25, 1.5, 1.75], vrouw: [0.85, 1.1, 1.3] },
      drukken: { man: [0.45, 0.55, 0.7], vrouw: [0.3, 0.35, 0.45] },
      roeien: { man: [0.6, 0.75, 0.9], vrouw: [0.4, 0.5, 0.6] },
      optrekken: { man: [3, 7, 12], vrouw: [1, 3, 6] },
    });
  });

  it('only barbell and dumbbells (and bodyweight pull-ups) count for a step', () => {
    for (const l of LIFT_MILESTONES) for (const id of l.exerciseIds) {
      const ex = EXERCISES.find((e) => e.id === id);
      expect(ex, id).toBeDefined();
      expect(l.measure === 'reps' ? ['bodyweight'] : ['barbell', 'dumbbell'], id).toContain(ex?.resistance);
    }
  });

  it('the column per source: own choice and connection count, the fallback does not', () => {
    expect(milestoneFigure({ setting: 'vrouw', figure: 'vrouw', source: 'chosen' })).toBe('vrouw');
    expect(milestoneFigure({ setting: 'auto', figure: 'man', source: 'linked' })).toBe('man');
    expect(milestoneFigure({ setting: 'auto', figure: 'man', source: 'fallback' })).toBeUndefined();
  });
});

describe('the part per exercise', () => {
  it('every exercise belongs to at most one part; trunk to none', () => {
    for (const e of EXERCISES) {
      const part = partOfExercise(e);
      if (e.pattern === 'core') expect(part, e.id).toBeUndefined();
      else expect(['boven', 'benen'], e.id).toContain(part);
    }
  });

  it('the deadlift belongs to Benen en bil, bench press to Bovenlichaam', () => {
    expect(partOfExerciseId('deadlift')).toBe('benen');
    expect(partOfExerciseId('romanian-deadlift')).toBe(EXERCISES.some((e) => e.id === 'romanian-deadlift') ? 'benen' : undefined);
    expect(partOfExerciseId('back-squat')).toBe('benen');
    expect(partOfExerciseId('bench-press')).toBe('boven');
    expect(partOfExerciseId('pull-up')).toBe('boven');
    expect(partOfExerciseId('naam:iets onbekends')).toBeUndefined();
    expect(PART_LABEL).toEqual({ boven: 'Bovenlichaam', benen: 'Benen en bil' });
  });

  it('every lifting milestone lies in the part of its exercises', () => {
    for (const l of LIFT_MILESTONES) for (const id of l.exerciseIds) expect(partOfExerciseId(id), id).toBe(l.part);
  });
});

describe('a lifting milestone', () => {
  const squat = (date: string, kg: number, reps = 5, extra: Partial<SetLog> = {}) => log(date, [{ id: 'back-squat', sets: [set(reps, kg, extra)] }]);

  it('two trainings, at least seven days apart, at or above the weight for 5', () => {
    const a = squat(D0, 80);
    const b = squat(addDays(D0, 7), 80);
    const rows = reachedMilestones(input([a, b]));
    const row = rows.find((r) => r.id === 'lift:squat:1|man');
    expect(row).toMatchObject({ milestoneId: 'lift:squat:1', clearedDate: addDays(D0, 7), sourceSessionLogId: b.id, weightKg: 80, reps: 5, bodyKg: 80, figure: 'man' });
  });

  it('six days apart is not enough', () => {
    expect(ids(reachedMilestones(input([squat(D0, 80), squat(addDays(D0, 6), 80)])))).not.toContain('lift:squat:1|man');
  });

  it('just under the weight does not count; 4 reps neither', () => {
    expect(ids(reachedMilestones(input([squat(D0, 79.5), squat(addDays(D0, 7), 80)])))).not.toContain('lift:squat:1|man');
    expect(ids(reachedMilestones(input([squat(D0, 80, 4), squat(addDays(D0, 7), 80)])))).not.toContain('lift:squat:1|man');
  });

  it('a warm-up set does not count', () => {
    expect(ids(reachedMilestones(input([squat(D0, 80, 5, { kind: 'warmup' }), squat(addDays(D0, 7), 80)])))).not.toContain('lift:squat:1|man');
  });

  it('a machine and another exercise do not count (Romanian deadlift, leg press)', () => {
    const rdl = (date: string) => log(date, [{ id: 'romanian-deadlift', name: 'Romanian Deadlift', sets: [set(5, 200)] }]);
    expect(ids(reachedMilestones(input([rdl(D0), rdl(addDays(D0, 7))]))).filter((x) => x.startsWith('lift:'))).toEqual([]);
    const press = (date: string) => log(date, [{ id: 'leg-press', name: 'Leg Press', sets: [set(5, 300)] }]);
    expect(ids(reachedMilestones(input([press(D0), press(addDays(D0, 7))]))).filter((x) => x.startsWith('lift:'))).toEqual([]);
  });

  it('the same exercise under another name is one series', () => {
    const a = log(D0, [{ id: 'onbekend', name: 'Back Squat', sets: [set(5, 80)] }]);
    const b = squat(addDays(D0, 7), 80);
    expect(ids(reachedMilestones(input([a, b])))).toContain('lift:squat:1|man');
  });

  it('reads the Dit was eigenlijk layer', () => {
    const a = log(D0, [{ id: 'front-squat', name: 'Front Squat', sets: [set(5, 80)] }], { exerciseCorrections: [{ entryIndex: 0, wasExerciseId: 'front-squat', nowExerciseId: 'back-squat', at: `${D0}T19:00:00.000Z` }] } as Partial<SessionLog>);
    const b = squat(addDays(D0, 7), 80);
    expect(ids(reachedMilestones(input([a, b])))).toContain('lift:squat:1|man');
  });

  it('without a known figure not a single lifting milestone, no pull-ups either', () => {
    const pull = (date: string) => log(date, [{ id: 'pull-up', sets: [set(12)] }]);
    const rows = reachedMilestones(input([squat(D0, 200), squat(addDays(D0, 7), 200), pull(D0), pull(addDays(D0, 7))], { figure: undefined }));
    expect(ids(rows).filter((x) => x.startsWith('lift:'))).toEqual([]);
  });

  it('the woman column calculates with its own steps', () => {
    const rows = reachedMilestones(input([squat(D0, 52), squat(addDays(D0, 7), 52)], { figure: 'vrouw' }));
    expect(ids(rows)).toContain('lift:squat:1|vrouw');
    expect(ids(rows)).not.toContain('lift:squat:2|vrouw');
  });

  it('without bodyweight only pull-ups, consistency and own progress', () => {
    const both = (date: string) => log(date, [{ id: 'back-squat', sets: [set(5, 200)] }, { id: 'pull-up', sets: [set(3)] }]);
    const rows = reachedMilestones(input([both(D0), both(addDays(D0, 7))], { weights: [] }));
    expect(ids(rows).filter((x) => x.startsWith('lift:'))).toEqual(['lift:optrekken:1|man']);
    expect(bodyWeightNote(undefined)).toBe('Vul je gewicht in, dan tellen ook je tilmijlpalen.');
    expect(FIGURE_NOTE).toBe('Kies man of vrouw, dan tellen je tilmijlpalen.');
  });

  it('pull-ups: with a band does not count, a hold does not count', () => {
    const pull = (date: string, extra: Partial<SetLog>) => log(date, [{ id: 'pull-up', sets: [set(12, undefined, extra)] }]);
    expect(ids(reachedMilestones(input([pull(D0, { band: 'licht' } as Partial<SetLog>), pull(addDays(D0, 7), { band: 'licht' } as Partial<SetLog>)])))).not.toContain('lift:optrekken:1|man');
    expect(ids(reachedMilestones(input([pull(D0, { seconds: 30 }), pull(addDays(D0, 7), { seconds: 30 })])))).not.toContain('lift:optrekken:1|man');
    const rows = reachedMilestones(input([pull(D0, {}), pull(addDays(D0, 7), {})]));
    expect(ids(rows)).toEqual(expect.arrayContaining(['lift:optrekken:1|man', 'lift:optrekken:2|man', 'lift:optrekken:3|man']));
  });

  it('rowing counts only with the barbell; with a dumbbell not for the step', () => {
    const row = (id: string, date: string) => log(date, [{ id, sets: [set(5, 48)] }]);
    expect(ids(reachedMilestones(input([row('barbell-row', D0), row('barbell-row', addDays(D0, 7))])))).toContain('lift:roeien:1|man');
    expect(ids(reachedMilestones(input([row('dumbbell-row', D0), row('dumbbell-row', addDays(D0, 7))])))).not.toContain('lift:roeien:1|man');
  });
});

describe('bodyweight', () => {
  it('takes the last weigh-in on or before the day, otherwise the first after it', () => {
    const weights = [w('2026-03-01', 80), w('2026-03-10', 82), w('2026-04-01', 85)];
    expect(bodyKgOn('2026-03-09', weights)).toBe(80);
    expect(bodyKgOn('2026-03-10', weights)).toBe(82);
    expect(bodyKgOn('2026-02-01', weights)).toBe(80);
    expect(bodyKgOn('2026-02-01', [])).toBeUndefined();
  });

  it('above 113 kg counts as 113', () => {
    const squat = (date: string) => log(date, [{ id: 'back-squat', sets: [set(5, 113)] }]);
    const rows = reachedMilestones(input([squat(D0), squat(addDays(D0, 7))], { weights: [w(D0, 130)] }));
    expect(rows.find((r) => r.id === 'lift:squat:1|man')?.bodyKg).toBe(113);
  });

  it('the sentence below 50 and above 113 kg, not on the limits', () => {
    expect(bodyWeightNote(49.9)).toBe('Je gewicht valt buiten waar deze treden voor gemaakt zijn.');
    expect(bodyWeightNote(113.1)).toBe('Je gewicht valt buiten waar deze treden voor gemaakt zijn.');
    expect(bodyWeightNote(50)).toBeUndefined();
    expect(bodyWeightNote(113)).toBeUndefined();
  });

  it('calculates per training with the weight of that day', () => {
    const squat = (date: string, kg: number) => log(date, [{ id: 'back-squat', sets: [set(5, kg)] }]);
    // On day 0 you weigh 80 and from day 7 on 90: 80 kg is then no longer enough.
    const weights = [w(D0, 80), w(addDays(D0, 7), 90)];
    expect(ids(reachedMilestones(input([squat(D0, 80), squat(addDays(D0, 7), 80)], { weights })))).not.toContain('lift:squat:1|man');
  });
});

describe('eigen vooruitgang (E4.8, R32, R37a)', () => {
  const press = (date: string, kg: number, reps = 5) => log(date, [{ id: 'leg-press', name: 'Leg Press', sets: [set(reps, kg)] }]);

  it('start is the middle of the first three; a quarter above it in two trainings seven days apart', () => {
    const logs = [press(D0, 100), press(addDays(D0, 3), 80), press(addDays(D0, 6), 90), press(addDays(D0, 20), 112.5), press(addDays(D0, 27), 112.5)];
    const rows = reachedMilestones(input(logs));
    const row = rows.find((r) => r.id === 'vooruitgang:leg-press');
    expect(row).toMatchObject({ startKg: 90, weightKg: 112.5, reps: 5, clearedDate: addDays(D0, 27), sourceSessionLogId: logs[4].id, exerciseKey: 'leg-press' });
  });

  it('just under a quarter does not count; the first three do not count as reaching it', () => {
    const logs = [press(D0, 90), press(addDays(D0, 3), 90), press(addDays(D0, 6), 90), press(addDays(D0, 20), 112), press(addDays(D0, 27), 112.5)];
    expect(ids(reachedMilestones(input(logs)))).not.toContain('vooruitgang:leg-press');
    const early = [press(D0, 90), press(addDays(D0, 10), 200), press(addDays(D0, 20), 90), press(addDays(D0, 30), 112.5)];
    expect(ids(reachedMilestones(input(early)))).not.toContain('vooruitgang:leg-press');
  });

  it('only on machines: no lifting milestone, but own progress and consistency', () => {
    const logs = [press(D0, 90), press(addDays(D0, 3), 90), press(addDays(D0, 6), 90), press(addDays(D0, 20), 115), press(addDays(D0, 27), 115)];
    const rows = reachedMilestones(input(logs));
    expect(ids(rows).filter((x) => x.startsWith('lift:'))).toEqual([]);
    expect(ids(rows)).toContain('vooruitgang:leg-press');
  });

  it('bodyweight and assistance do not count for own progress', () => {
    const pull = (date: string) => log(date, [{ id: 'pull-up', sets: [set(8, 10)] }]);
    expect(exerciseProgress([pull(D0), pull(addDays(D0, 7)), pull(addDays(D0, 14))], TODAY)).toEqual([]);
  });

  it('the sentence about the next step names the weight and the exercise', () => {
    const logs = [press(D0, 80), press(addDays(D0, 3), 80), press(addDays(D0, 6), 80), press(addDays(D0, 13), 95)];
    const p = exerciseProgress(logs, TODAY)[0];
    expect(p.goalKg).toBe(100);
    expect(nextProgressLine(p)).toBe('Nog 5 kg voor 5 herhalingen op Leg Press.');
  });
});

describe('volhouden', () => {
  const t = (i: number) => log(addDays(D0, i), [{ id: 'leg-press', name: 'Leg Press', sets: [set(10, 50)] }]);

  it('50 strength trainings: the fiftieth training reaches it', () => {
    const logs = Array.from({ length: 50 }, (_, i) => t(i));
    const row = reachedMilestones(input(logs)).find((r) => r.id === 'volhouden:50');
    expect(row).toMatchObject({ sourceSessionLogId: logs[49].id, clearedDate: logs[49].completedDate });
    expect(ids(reachedMilestones(input(logs.slice(0, 49))))).not.toContain('volhouden:50');
  });

  it('a log without a working set and a log after today do not count', () => {
    const warm = log(D0, [{ id: 'leg-press', sets: [set(10, 20, { kind: 'warmup' })] }]);
    const future = log(addDays(TODAY, 1), [{ id: 'leg-press', sets: [set(10, 20)] }]);
    expect(strengthTrainings([warm, future], TODAY)).toEqual([]);
  });

  it('a training counts only with at least one set with real reps', () => {
    const zero = log(D0, [{ id: 'leg-press', sets: [set(0, 40)] }]);
    const hold = log(D0, [{ id: 'plank', sets: [set(1, undefined, { seconds: 60 })] }]);
    const banded = log(D0, [{ id: 'pull-up', sets: [set(5, undefined, { band: 'licht' })] }]);
    const one = log(D0, [{ id: 'leg-press', sets: [set(0, 40), set(1, 40)] }]);
    expect(strengthTrainings([zero, hold, banded, one], TODAY).map((l) => l.id)).toEqual([one.id]);
    expect(strengthTrainings([zero, one], TODAY, 'benen').map((l) => l.id)).toEqual([one.id]);
  });

  it('your first Krachtblok completed: the first past block with a training in it', () => {
    const a = t(0);
    const b = t(10);
    const blocks = [{ startDate: addDays(D0, 100), plannedEndDate: addDays(D0, 130) }, { startDate: D0, plannedEndDate: addDays(D0, 27) }];
    const row = reachedMilestones(input([a, b], { blocks })).find((r) => r.id === 'volhouden:blok');
    expect(row).toMatchObject({ sourceSessionLogId: b.id });
    expect(ids(reachedMilestones(input([a, b], { blocks: [{ startDate: D0, plannedEndDate: addDays(TODAY, 1) }] })))).not.toContain('volhouden:blok');
  });
});

describe('reached stays reached', () => {
  const squat = (date: string, kg: number) => log(date, [{ id: 'back-squat', sets: [set(5, kg)] }]);
  const logs = [squat(D0, 80), squat(addDays(D0, 7), 80)];

  it('new rows are only what is not there yet; the list never gets shorter', () => {
    const first = newMilestoneRows([], input(logs));
    expect(ids(first)).toContain('lift:squat:1|man');
    // You weigh more later and the log is gone: nothing new, and what is there stays (the caller only adds).
    expect(newMilestoneRows(first, input([], { weights: [w(D0, 120)] }))).toEqual([]);
    expect(newMilestoneRows(first, input(logs))).toEqual([]);
  });

  it('another figure gives its own rows next to the old ones', () => {
    const asMan = newMilestoneRows([], input(logs));
    const asWoman = newMilestoneRows(asMan, input(logs, { figure: 'vrouw' }));
    expect(ids(asWoman)).toContain('lift:squat:2|vrouw');
    expect(asWoman.every((r) => !ids(asMan).includes(r.id))).toBe(true);
  });

  it('only rows of the training just finished give a notice', () => {
    const rows = newMilestoneRows([], input(logs));
    expect(milestonesOfLog(rows, logs[1].id).map((r) => r.id)).toContain('lift:squat:1|man');
    expect(milestonesOfLog(rows, 'ander-log')).toEqual([]);
  });

  it('two milestones in one training: two rows', () => {
    const both = (date: string) => log(date, [{ id: 'back-squat', sets: [set(5, 80)] }, { id: 'bench-press', sets: [set(5, 60)] }]);
    const b = both(addDays(D0, 7));
    expect(milestonesOfLog(reachedMilestones(input([both(D0), b])), b.id).map((r) => r.id)).toEqual(expect.arrayContaining(['lift:squat:1|man', 'lift:bankdrukken:1|man']));
  });

  it('the part of a row', () => {
    expect(partOfRow({ milestoneId: 'lift:squat:1' })).toBe('benen');
    expect(partOfRow({ milestoneId: 'lift:optrekken:2' })).toBe('boven');
    expect(partOfRow({ milestoneId: 'vooruitgang:deadlift' })).toBe('benen');
    expect(partOfRow({ milestoneId: 'volhouden:50' })).toBeUndefined();
  });
});

describe('the texts', () => {
  it('name the weight and the reps from a real set', () => {
    const row = { id: 'lift:squat:2|man', milestoneId: 'lift:squat:2', clearedDate: '2026-12-03', sourceSessionLogId: 'x', weightKg: 100, reps: 5, bodyKg: 80, figure: 'man' as const };
    expect(clearedLine(row, TODAY)).toBe('Squat: 100 kg voor 5, dat is 1,25 keer je gewicht. 3 december.');
    expect(clearedLine(row, '2027-01-02')).toBe('Squat: 100 kg voor 5, dat is 1,25 keer je gewicht. 3 december 2026.');
    expect(doneLine(row)).toBe('Mijlpaal: 1,25 keer je gewicht op de squat.');
    // Above 113 kg the step counts with 113: then "keer je gewicht" is not right, and the sentence names the step.
    const heavy = { ...row, weightKg: 145, bodyKg: 113 };
    expect(clearedLine(heavy, TODAY)).toBe('Squat: 145 kg voor 5, de tweede trede. 3 december.');
    expect(doneLine(heavy)).toBe('Mijlpaal: de tweede trede op de squat.');
    expect(doneLine({ ...row, bodyKg: undefined })).toBe('Mijlpaal: de tweede trede op de squat.');
    // A figure of a newer version: no error, no step.
    expect(doneLine({ ...row, figure: 'x' })).toBe('Mijlpaal gehaald.');
    expect(clearedLine({ id: 'volhouden:50', milestoneId: 'volhouden:50', clearedDate: '2026-12-03', sourceSessionLogId: 'x' }, TODAY)).toBe('50 krachttrainingen. 3 december.');
    expect(doneLine({ id: 'volhouden:blok', milestoneId: 'volhouden:blok', clearedDate: '2026-12-03', sourceSessionLogId: 'x' })).toBe('Mijlpaal: je eerste Krachtblok afgemaakt.');
  });

  it('the next step calculates with your weight of now', () => {
    const squat = LIFT_MILESTONES[0];
    expect(nextLiftLine(squat, 'man', 80, [], 72.5)).toBe('Squat: nog 7,5 kg voor 5 herhalingen.');
    expect(nextLiftLine(squat, 'man', 80, [], undefined)).toBe('Squat: 80 kg voor 5 herhalingen.');
    expect(nextLiftLine(squat, undefined, 80, [], 72.5)).toBeUndefined();
    expect(nextLiftLine(squat, 'man', undefined, [], 72.5)).toBeUndefined();
  });

  it('never an estimated maximum, a rank word or a dash', () => {
    const squat = (date: string, kg: number) => log(date, [{ id: 'back-squat', sets: [set(5, kg)] }, { id: 'pull-up', sets: [set(12)] }, { id: 'leg-press', name: 'Leg Press', sets: [set(5, kg)] }]);
    const logs = [squat(D0, 60), squat(addDays(D0, 3), 60), squat(addDays(D0, 6), 60), squat(addDays(D0, 20), 120), squat(addDays(D0, 27), 120)];
    const rows = reachedMilestones(input(logs, { blocks: [{ startDate: D0, plannedEndDate: addDays(D0, 30) }] }));
    const texts = rows.flatMap((r) => [clearedLine(r, TODAY), doneLine(r)]);
    texts.push(...LIFT_MILESTONES.flatMap((l) => [nextLiftLine(l, 'man', 80, [], 10) ?? '', nextLiftLine(l, 'vrouw', 60, [], undefined) ?? '']));
    for (const t of texts) {
      expect(t).not.toMatch(/je max|maximum|\b1RM\b|level|rang|punten|beginner|gevorderd|ervaren|gemiddeld|elite|[–—]/i);
    }
  });
});

describe('two dumbbells: a total and a weight per hand never mix', () => {
  const strength = resolveStrengthSettings(undefined);
  const press = (day: number, kg: number, source: 'manual' | 'macrofactor') => log(addDays(D0, day), [{ id: 'dumbbell-bench-press', name: 'Dumbbell Bench Press', sets: [set(8, kg), set(8, kg)] }], { source });
  const key = 'vooruitgang:dumbbell-bench-press';

  it('a total from a source after your own weights per hand is no milestone', () => {
    const logs = [press(0, 20, 'manual'), press(4, 20, 'manual'), press(8, 20, 'manual'), press(20, 40, 'macrofactor'), press(30, 40, 'macrofactor')];
    expect(ids(reachedMilestones(input(logs)))).toContain(key);
    expect(ids(reachedMilestones(input(logs, { strength })))).not.toContain(key);
  });

  it('after totals from a source your own weight per hand reaches the milestone, and "Hierna" counts per hand', () => {
    const start = [press(0, 40, 'macrofactor'), press(4, 40, 'macrofactor'), press(8, 40, 'macrofactor'), press(20, 22, 'manual')];
    const [p] = exerciseProgress(start, TODAY, strength);
    expect([p.startKg, p.goalKg, p.lastKg]).toEqual([20, 25, 22]);
    expect(nextProgressLine(p)).toContain('Nog 3 kg');
    const row = reachedMilestones(input([...start, press(40, 26, 'manual'), press(50, 26, 'manual')], { strength })).find((r) => r.id === key);
    expect(row).toMatchObject({ startKg: 20, weightKg: 26 });
  });

  it('a lighter second entry of your own total is not doubled', () => {
    const twice = (day: number) => log(addDays(D0, day), [62, 46].map((kg) => ({ id: 'dumbbell-bench-press', name: 'Dumbbell Bench Press', sets: [set(kg === 62 ? 8 : 12, kg)] })));
    const logs = [press(0, 56, 'macrofactor'), press(4, 56, 'macrofactor'), press(8, 56, 'macrofactor'), twice(20), twice(30)];
    expect(exerciseProgress(logs, TODAY, strength)[0].lastKg).toBe(62);
    expect(ids(reachedMilestones(input(logs, { strength })))).not.toContain(key);
  });

  it('a barbell and a history without such a source stay as they are', () => {
    const own = [press(0, 20, 'manual'), press(4, 20, 'manual'), press(8, 20, 'manual'), press(20, 25, 'manual'), press(30, 25, 'manual')];
    const bar = [0, 4, 8, 20, 30].map((d, i) => log(addDays(D0, d), [{ id: 'bench-press', sets: [set(5, i < 3 ? 60 : 80)] }], { source: i < 3 ? 'macrofactor' : 'manual' }));
    for (const logs of [own, bar]) expect(reachedMilestones(input(logs, { strength }))).toEqual(reachedMilestones(input(logs)));
  });
});
