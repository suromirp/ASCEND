import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog } from '../../../models/sessionMeasures';
import { countsAsHardSet, muscleVolumeByWeek, muscleVolumeForWeek, weightOf } from './muscleVolume';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { EXERCISE_TRAITS } from '../../../data/exerciseTraits';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import { muscleMarks } from './muscleMap';

function log(id: string, date: string, strengthData: ExerciseSetLog[]): SessionLog {
  return { id, templateId: 'tpl', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData };
}

const squat = (sets: ExerciseSetLog['sets']): ExerciseSetLog => ({ exerciseId: 'mf_barbell_back_squat', exerciseName: 'Barbell Back Squat', sets });

describe('which sets count', () => {
  it('counts working sets with at most 4 reps in reserve, and sets without a known RIR', () => {
    expect(countsAsHardSet({ reps: 5, weightKg: 100, rir: 2 })).toBe(true);
    expect(countsAsHardSet({ reps: 5, weightKg: 100, rir: 4 })).toBe(true);
    expect(countsAsHardSet({ reps: 5, weightKg: 100, rir: 0 })).toBe(true);
    expect(countsAsHardSet({ reps: 5, weightKg: 100 })).toBe(true);
    expect(countsAsHardSet({ reps: 5, weightKg: 100, rir: 5 })).toBe(false);
    expect(countsAsHardSet({ reps: 8, weightKg: 40, kind: 'warmup' })).toBe(false);
    expect(countsAsHardSet({ reps: 8, weightKg: 40, kind: 'work' })).toBe(true);
  });
});

describe('sets per muscle group per week', () => {
  it('gives a primary muscle 1 per set, a secondary a half and a light helper a quarter', () => {
    const week = muscleVolumeByWeek([log('a', '2026-10-14', [squat([{ reps: 5, rir: 2 }, { reps: 5, rir: 1 }, { reps: 5, rir: 1 }, { reps: 5, rir: 0 }])])])[0];
    expect(week.weekStart).toBe('2026-10-12');
    expect(week.sets.quadriceps).toBe(4);
    expect(week.sets.glutes).toBe(4);
    expect(week.sets.hip_adductors).toBe(2);
    expect(week.sets.hamstrings).toBe(1);
    expect(week.sets.core).toBe(1);
    expect(week.sets.calves).toBe(0);
    expect(week.sets.biceps).toBe(0);
  });

  it('leaves out warm-ups and sets with more than 4 left, but keeps a set without RIR', () => {
    const week = muscleVolumeByWeek([
      log('a', '2026-10-14', [squat([{ reps: 8, weightKg: 40, kind: 'warmup' }, { reps: 12, rir: 6 }, { reps: 5, rir: 3 }, { reps: 5 }])]),
    ])[0];
    expect(week.sets.quadriceps).toBe(2);
  });

  it('adds trainings of the same week and keeps weeks apart (Monday to Sunday)', () => {
    const weeks = muscleVolumeByWeek([
      log('c', '2026-10-19', [squat([{ reps: 5, rir: 2 }])]),
      log('a', '2026-10-12', [squat([{ reps: 5, rir: 2 }])]),
      log('b', '2026-10-18', [squat([{ reps: 5, rir: 2 }, { reps: 5, rir: 2 }])]),
    ]);
    expect(weeks.map((w) => [w.weekStart, w.sets.quadriceps])).toEqual([['2026-10-12', 3], ['2026-10-19', 1]]);
    expect(muscleVolumeForWeek([log('a', '2026-10-12', [squat([{ reps: 5 }])])], '2026-10-26').sets.quadriceps).toBe(0);
  });

  it('finds an exercise by its own id or by its name, and counts the ones it does not know apart', () => {
    const own: ExerciseSetLog = { exerciseId: 'tibialis-raise', exerciseName: 'iets anders', sets: [{ reps: 20 }, { reps: 20 }] };
    const unknown: ExerciseSetLog = { exerciseId: 'x1', exerciseName: 'Zumba', sets: [{ reps: 20 }] };
    const week = muscleVolumeByWeek([log('a', '2026-10-14', [own, unknown, squat([{ reps: 5 }])])])[0];
    expect(week.sets.tibialis).toBe(2);
    expect(week.sets.quadriceps).toBe(1);
    expect(week.unknownSets).toBe(1);
  });

  it('shows the lack of work the mountains ask for: calves, shin muscles and hip abductors at 0', () => {
    const week = muscleVolumeByWeek([log('a', '2026-10-14', [squat([{ reps: 5 }])])])[0];
    expect([week.sets.calves, week.sets.tibialis, week.sets.hip_abductors]).toEqual([0, 0, 0]);
  });

  it('ignores a log without sets', () => {
    expect(muscleVolumeByWeek([{ ...log('a', '2026-10-14', []), strengthData: undefined }])).toEqual([]);
  });
});

describe('one source for the weight', () => {
  it('has for every exercise a line in the attributes, and no line without an exercise', () => {
    expect(Object.keys(EXERCISE_TRAITS).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  });

  it('puts a muscle in at most one list', () => {
    for (const e of EXERCISES) {
      const all = [...e.primary, ...e.secondary, ...(e.light ?? [])];
      expect(new Set(all).size, e.id).toBe(all.length);
    }
  });

  it('knows only the weights 1, 0,5, 0,25 and 0, and holds count 0', () => {
    for (const e of EXERCISES) for (const m of MUSCLE_GROUPS) expect([1, 0.5, 0.25, 0.125, 0], e.id).toContain(weightOf(e, m));
    for (const id of ['free-handstand-hold', 'support-hold', 'dead-hang', 'scapular-pull-up']) {
      for (const m of MUSCLE_GROUPS) expect(weightOf(exerciseById(id)!, m), id).toBe(0);
    }
    expect(weightOf(exerciseById('plank')!, 'core')).toBe(0.5);
  });

  it('does not count a hold in the weekly volume', () => {
    const hang: ExerciseSetLog = { exerciseId: 'dead-hang', exerciseName: 'Dead hang', sets: [{ reps: 1, seconds: 40 }, { reps: 1, seconds: 40 }] };
    const week = muscleVolumeByWeek([log('a', '2026-10-14', [hang])])[0];
    expect(Object.values(week.sets).every((n) => n === 0)).toBe(true);
  });

  it('counts an L-sit only from 10 seconds, and a set without seconds as usual', () => {
    const lsit = (seconds?: number): ExerciseSetLog => ({ exerciseId: 'l-sit', exerciseName: 'L-sit', sets: [{ reps: 1, ...(seconds === undefined ? {} : { seconds }) }] });
    const core = (e: ExerciseSetLog) => muscleVolumeByWeek([log('a', '2026-10-14', [e])])[0].sets.core;
    expect(core(lsit(6))).toBe(0);
    expect(core(lsit(10))).toBe(1);
    expect(core(lsit())).toBe(1);
  });

  it('draws the same main muscles and helpers as the weight counts', () => {
    for (const e of EXERCISES) {
      const marks = muscleMarks(e);
      expect(marks.filter((m) => m.level === 'primary').map((m) => m.group).sort(), e.id).toEqual([...e.primary].sort());
      expect(marks.filter((m) => m.level === 'secondary').map((m) => m.group).sort(), e.id).toEqual([...e.secondary].sort());
    }
  });

  // The week volume of one fixed week with the present lists. The plank counts half, squat and deadlift count light
  // for the core, and the seated calf raise is a helper for the calves.
  it('golden: a fixed week, before and after', () => {
    const entry = (id: string, n: number): ExerciseSetLog => ({ exerciseId: id, exerciseName: id, sets: Array.from({ length: n }, () => ({ reps: 8, rir: 2 })) });
    const week = muscleVolumeByWeek([
      log('a', '2026-10-13', [entry('back-squat', 4), entry('bench-press', 3), entry('pull-up', 3), entry('plank', 3)]),
      log('b', '2026-10-16', [entry('romanian-deadlift', 3), entry('standing-calf-raise', 3), entry('seated-calf-raise', 2), entry('dead-hang', 2)]),
    ])[0];
    const picked = Object.fromEntries(Object.entries(week.sets).filter(([, n]) => n > 0));
    expect(picked).toMatchInlineSnapshot(`
      {
        "biceps": 1.5,
        "calves": 4,
        "chest": 3,
        "core": 3.25,
        "forearms": 1.5,
        "front_delts": 1.5,
        "glutes": 7,
        "hamstrings": 4,
        "hip_adductors": 2,
        "lats": 3,
        "lower_back": 2.5,
        "quadriceps": 4,
        "rear_delts": 0.75,
        "traps": 0.75,
        "triceps": 1.5,
        "upper_back": 1.5,
      }
    `);
  });
});

