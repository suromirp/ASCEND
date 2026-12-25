import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import type { SessionLog } from '../../../models/training';
import { migrateLogSetSuperset } from '../../../storage/core/migrations';
import { exerciseHistories, exerciseViews } from '../program/strengthHistory';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { learnFatigue } from '../program/strengthModel/setFatigue';
import { normalizeBackupToCurrentModel } from '../../../storage/integrations/backupNormalize';
import { calibrate } from './forgeCalibration';
import { crossHistory } from './forgeCrossFatigue';
import { planWithExtras } from './sessionExtras';
import { tiredByPartner } from './supersetFatigue';

// Made-up trainings: the bench press in turns with another exercise.
const BENCH = 'dumbbell-bench-press';
const FLY = 'incline-dumbbell-press';
const ROW = 'seated-cable-row';
const DATES = ['2026-10-01', '2026-10-05', '2026-10-09', '2026-10-13'];
const sets = (reps: number, extra: Partial<SetLog> = {}): SetLog[] => [1, 2, 3].map(() => ({ reps, weightKg: 30, rir: 2, rirAsked: 2, repsAsked: 10, weightKgAsked: 30, kind: 'work' as const, ...extra }));
const entry = (id: string, s: SetLog[]): ExerciseSetLog => ({ exerciseId: id, exerciseName: exerciseById(id)!.name, sets: s });
const log = (date: string, strengthData: ExerciseSetLog[]): SessionLog => ({ id: `l${date}`, templateId: 't', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual', strengthData });
// Three ordinary trainings, and a last one with fewer reps.
const series = (partner?: string): SessionLog[] => DATES.map((d, i) => (i < 3 ? log(d, [entry(BENCH, sets(10))]) : log(d, [entry(BENCH, sets(6, partner ? { superset: partner } : {})), ...(partner ? [entry(partner, sets(8, { superset: BENCH }))] : [])])));
const deps = (logs: SessionLog[]) => ({ logs, templates: [], bodyKg: 80 });
const strength = (logs: SessionLog[]) => {
  const view = exerciseViews(exerciseHistories(logs, [], deps(logs)), resolveStrengthSettings(undefined), 80, '2026-10-14').find((v) => v.history.exercise?.id === BENCH)!;
  return view.strengthKg!;
};

describe('a superset in the calculation', () => {
  it('counts as tiring only with the same muscles, on a work set', () => {
    const bench = exerciseById(BENCH);
    const l = series(FLY)[3];
    expect(tiredByPartner(l, bench, l.strengthData![0].sets[0])).toBe(true);
    const r = series(ROW)[3];
    expect(tiredByPartner(r, bench, r.strengthData![0].sets[0])).toBe(false);
    expect(tiredByPartner(l, bench, { ...l.strengthData![0].sets[0], kind: 'warmup' })).toBe(false);
  });

  it('follows "Dit was eigenlijk" for the other exercise', () => {
    const l = series(ROW)[3];
    const corrected: SessionLog = { ...l, exerciseCorrections: [{ entryIndex: 1, wasExerciseId: ROW, nowExerciseId: FLY, at: `${l.completedDate}T19:00:00.000Z` }] };
    expect(tiredByPartner(corrected, exerciseById(BENCH), l.strengthData![0].sets[0])).toBe(true);
  });

  it('fewer reps next to the same muscles hardly lower your strength; with other muscles they count as always', () => {
    const loose = strength(series());
    expect(strength(series(FLY))).toBeGreaterThan(loose);
    expect(strength(series(ROW))).toBeCloseTo(loose, 6);
  });

  it('a superset every time: from the second training on the strength follows', () => {
    const late = (partner: string | undefined, n: number, reps = 6, rir = 2) => Array.from({ length: n }, (_, i) => log(`2026-10-${14 + i * 3}`, [entry(BENCH, sets(reps, { rir, ...(partner ? { superset: partner } : {}) })), ...(partner ? [entry(partner, sets(8, { superset: BENCH }))] : [])]));
    const base = series().slice(0, 3);
    const gap = (n: number) => strength([...base, ...late(FLY, n)]) - strength([...base, ...late(undefined, n)]);
    expect(gap(1)).toBeGreaterThan(0.5);
    expect(gap(5)).toBeLessThan(gap(1) / 2);
    // The first time the weight stays; a superset that comes back every time lets it follow.
    const first = (n: number, partner?: string) => planWithExtras([{ id: BENCH, exerciseName: 'Dumbbell Bench Press', sets: 3, reps: '8-10', priority: 'core' }], [], { logs: [...base, ...late(partner, n, 7, 0)], templates: [], bodyKg: 80, settings: resolveStrengthSettings(undefined), date: '2026-10-29', modelOn: true })[0].rows.find((r) => r.kind === 'work')!.weightKg;
    expect([first(1, FLY), first(5, FLY), first(5)]).toEqual([30, 27.5, 27.5]);
  });

  it('two sets of a superset are no pair for the fatigue per set', () => {
    const falling = (extra: Partial<SetLog>) => DATES.map((date) => ({ date, sets: [10, 8, 6].map((reps) => ({ reps, weightKg: 30, rir: 2, kind: 'work' as const, ...extra })) }));
    const learned = (extra: Partial<SetLog>) => learnFatigue(falling(extra), { exercise: exerciseById(BENCH), bodyKg: 80 }, true);
    expect(learned({ superset: ROW })).toEqual(learnFatigue([], { exercise: exerciseById(BENCH), bodyKg: 80 }, true));
    expect(learned({})).not.toEqual(learned({ superset: ROW }));
  });

  it('the fatigue from the exercise before it is unknown next to the same muscles', () => {
    const before = (partner: string, id: string) => crossHistory([series(partner)[3]], false).get('l2026-10-13')!.get(id);
    expect([before(FLY, BENCH), before(FLY, FLY)]).toEqual([undefined, undefined]);
    expect([before(ROW, BENCH), before(ROW, ROW)]).toEqual([0, 0]);
  });

  it('"Hoe goed kent Forge je" leaves those sets out', () => {
    const count = (logs: SessionLog[]) => calibrate({ logs, today: '2026-10-14', bodyKg: 80 }).perExercise.find((e) => e.key === BENCH)!.sets;
    expect(count(series(ROW))).toBe(12);
    expect(count(series(FLY))).toBe(9);
  });
});

describe('reading a back-up', () => {
  it('keeps a good mark, drops a damaged one, and leaves an older log as it is', () => {
    const good = series(FLY)[3];
    expect(migrateLogSetSuperset(good)).toBe(good);
    const old = series()[0];
    expect(migrateLogSetSuperset(old)).toBe(old);
    const bad = log('2026-10-01', [entry(BENCH, [{ reps: 8, weightKg: 30, superset: 5 } as unknown as SetLog, { reps: 8, weightKg: 30, superset: '' }])]);
    expect(normalizeBackupToCurrentModel({ backupSchemaVersion: 5, createdAt: '2026-10-01T08:00:00.000Z', payload: { version: 5, sessionLogs: [bad] } }).sessionLogs![0].strengthData![0].sets.some((s) => 'superset' in s)).toBe(false);
    expect(migrateLogSetSuperset(bad).strengthData![0].sets).toEqual([{ reps: 8, weightKg: 30 }, { reps: 8, weightKg: 30 }]);
  });
});
