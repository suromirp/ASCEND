import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription } from '../../../models/training';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { planExercise, planWorkout } from '../session/forgeWorkout/planExercise';
import { addRow, tickRow, updateRow } from '../session/forgeWorkout/tickRow';
import { planStateBefore, type PlanContext } from '../session/forgeWorkout/planState';
import { applyWeight } from '../session/forgeInput';
import { removeSet } from '../session/forgeRows';
import { withAutoCalibration, withCalibrationTarget } from '../session/calibration';
import { exerciseById } from '../../../data/exercises';
import { freshWithSwaps, gymSwitchLine, keptLine, regymOpen, regymWorkout } from './gymSwitch';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

const { templates, program } = buildDefaultProgramData();
const A = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
const B = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
const inA = demoStrengthLogs().map((l) => (l.strengthData ? { ...l, gymProfileId: 'a' } : l));
const ctx = (active: string): PlanContext => ({
  logs: inA, templates, program, bodyKg: demoWeights[0].kg,
  settings: resolveStrengthSettings({ profiles: [A, B], activeProfileId: active }), date: '2026-10-22', modelOn: true,
});
const cable: ExercisePrescription = { id: 'ex9', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-12', priority: 'core' };
const bar: ExercisePrescription = { id: 'ex1', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '6-8', priority: 'core' };
const work = (ex: { rows: { kind: string }[] }) => ex.rows.filter((r) => r.kind === 'work');

describe('regymWorkout', () => {
  const inGymA = planWorkout([cable, bar], ctx('a'));
  const inGymB = planWorkout([cable, bar], ctx('b'));

  it('nothing ticked: the machine gets the plan of the new gym, with the ids of the rows', () => {
    const r = regymWorkout(inGymA, inGymB);
    expect(r.kept).toEqual([]);
    const [c] = r.workout;
    expect(c.gymLine).toBe(inGymB[0].gymLine);
    expect(c.rows.map((x) => x.id)).toEqual(inGymA[0].rows.map((x) => x.id));
    expect(c.rows.map((x) => x.weightKg)).toEqual(inGymB[0].rows.map((x) => x.weightKg));
    expect(c.rows.find((x) => x.measure)).toBeDefined();
  });

  it('a barbell or bodyweight stays exactly the same object', () => {
    const r = regymWorkout(inGymA, inGymB);
    expect(r.workout[1]).toBe(inGymA[1]);
  });

  it('a done set stays, the sets still to do calculate again', () => {
    const firstId = work(inGymA[0])[0] && inGymA[0].rows.find((x) => x.kind === 'work')!.id;
    const ticked = tickRow(inGymA, inGymA[0].slot, firstId, 1_000).workout;
    const doneRow = ticked[0].rows.find((x) => x.id === firstId)!;
    expect(doneRow.done).toBe(true);
    const r = regymWorkout(ticked, inGymB);
    const after = r.workout[0].rows.find((x) => x.id === firstId)!;
    expect(after).toBe(doneRow);
    for (const row of r.workout[0].rows.filter((x) => x.id !== firstId)) {
      expect(row.weightKg).toBe(inGymB[0].rows.find((x) => x.id === row.id)!.weightKg);
      expect(row.done).toBe(false);
    }
    // The new gym has another number for it than the old one.
    expect(r.workout[0].rows.filter((x) => x.id !== firstId).map((x) => x.weightKg)).not.toEqual(ticked[0].rows.filter((x) => x.id !== firstId).map((x) => x.weightKg));
    expect(r.workout[0].gymLine).toBe(inGymB[0].gymLine);
    expect(r.workout[0].raise).toBeUndefined();
  });

  it('a set you adjusted yourself keeps its weight, on the plan of the new gym', () => {
    const second = inGymA[0].rows.filter((x) => x.kind === 'work')[1];
    const own = updateRow(inGymA[0], second.id, { weightKg: 41 });
    const edited = [{ ...own, rows: own.rows.map((x) => (x.id === second.id ? { ...x, edited: true } : x)) }, inGymA[1]];
    const r = regymWorkout(edited, inGymB);
    const row = r.workout[0].rows.find((x) => x.id === second.id)!;
    expect(row).toMatchObject({ weightKg: 41, edited: true });
    expect(row.target).toEqual(inGymB[0].rows.filter((x) => x.kind === 'work')[1].target);
  });

  it('sets you removed or added: the exercise does not calculate again and is in kept', () => {
    const shorter = { ...inGymA[0], rows: inGymA[0].rows.slice(0, -1) };
    const r = regymWorkout([shorter, inGymA[1]], inGymB);
    expect(r.kept).toEqual([shorter.slot]);
    expect(r.workout[0]).toBe(shorter);
  });

  it('a swapped exercise stays as it is', () => {
    const swapped = { ...inGymA[0], swappedFrom: 'Seated Cable Row' };
    expect(regymWorkout([swapped], inGymB).kept).toEqual([swapped.slot]);
  });

  it('switching back to the same gym does not change the weights', () => {
    const r = regymWorkout(inGymA, planWorkout([cable, bar], ctx('a')));
    expect(r.workout[0].rows.map((x) => x.weightKg)).toEqual(inGymA[0].rows.map((x) => x.weightKg));
  });
});

describe('regymOpen: nothing ticked yet (I-512)', () => {
  const inGymA = planWorkout([cable, bar], ctx('a'));
  const inGymB = planWorkout([cable, bar], ctx('b'));
  const first = (ex: (typeof inGymA)[number]) => ex.rows.find((r) => r.kind === 'work')!.id;

  it('untouched exercises get the whole new plan', () => {
    expect(regymOpen(inGymA, inGymB)).toEqual({ workout: inGymB, kept: [] });
  });

  it('a weight you typed stays, on a machine and on a barbell; the other machine sets calculate again', () => {
    const typed = inGymA.map((e) => applyWeight(e, first(e), 41, false));
    const { workout, kept } = regymOpen(typed, inGymB);
    expect(kept).toEqual([]);
    for (const [i, e] of workout.entries()) expect(e.rows.find((r) => r.id === first(inGymA[i]))!.weightKg).toBe(41);
    expect(work(workout[0]).slice(1).map((r) => (r as { weightKg?: number }).weightKg)).toEqual(work(inGymB[0]).slice(1).map((r) => (r as { weightKg?: number }).weightKg));
  });

  it('a removed set stays away and the line names the machine', () => {
    const { ex } = removeSet(inGymA[0], first(inGymA[0]));
    const { workout, kept } = regymOpen([ex, inGymA[1]], inGymB);
    expect(workout[0]).toEqual(ex);
    expect(keptLine(workout, kept)).toBe(`${ex.name} rekent niet opnieuw, want je paste de sets aan.`);
    expect(keptLine(workout, [])).toBe('');
  });

  // A gym with a much lighter history gives fewer warm-up sets.
  const lighter = inGymB.map((e, i) => (i === 0 ? { ...e, rows: [e.rows.find((r) => r.kind === 'work')!, ...e.rows.filter((r) => r.kind === 'work').slice(1)] } : e));
  const warm = inGymA.map((e, i) => (i === 0 && !e.rows.some((r) => r.kind === 'warmup') ? { ...e, rows: [{ ...e.rows[0], id: `${e.slot}:w0`, kind: 'warmup' as const, weightKg: 20 }, ...e.rows] } : e));

  it('another number of warm-up sets is no change of yours, ticked or not', () => {
    expect(regymOpen(warm, lighter)).toEqual({ workout: lighter, kept: [] });
    const r = regymWorkout(warm, lighter);
    expect(r.kept).toEqual([]);
    expect(work(r.workout[0]).map((x) => (x as { weightKg?: number }).weightKg)).toEqual(work(lighter[0]).map((x) => (x as { weightKg?: number }).weightKg));
  });

  it('a warm-up set you took away stays away, one you added and took away again says nothing', () => {
    const id = `${inGymA[0].slot}:w0`;
    const without = [{ ...warm[0], rows: warm[0].rows.filter((r) => r.id !== id) }, warm[1]];
    expect(regymOpen(without, inGymB, [id]).kept).toEqual([inGymA[0].slot]);
    expect(regymOpen(warm, inGymB, [id]).kept).toEqual([]);
    expect(regymOpen(inGymA, inGymB, [`${inGymA[0].slot}:c12`])).toEqual({ workout: inGymB, kept: [] });
  });

  it('the warm-up sets under a first set you typed stay with that weight', () => {
    const typed = [applyWeight(warm[0], first(warm[0]), 25, false), warm[1]];
    const { workout } = regymOpen(typed, inGymB);
    expect(workout[0].rows.filter((r) => r.kind === 'warmup')).toEqual(typed[0].rows.filter((r) => r.kind === 'warmup'));
  });

  it('the calibration set of Forge is not a set of yours', () => {
    const cal = { ...inGymA[0], rows: [...inGymA[0].rows, { ...inGymA[0].rows.at(-1)!, id: `${inGymA[0].slot}:aijk` }] };
    expect(regymOpen([cal, inGymA[1]], inGymB).kept).toEqual([]);
  });

  it('a calibration set you are typing in keeps its weight', () => {
    const added = withAutoCalibration([inGymA[0]])!;
    const typed = { ...added.workout[0], rows: added.workout[0].rows.map((r) => (r.id === added.rowId ? { ...r, weightKg: 10, edited: true } : r)) };
    const { workout, kept } = regymOpen([typed, inGymA[1]], inGymB);
    expect(kept).toEqual([]);
    expect(workout[0].rows.find((r) => r.id === added.rowId)).toMatchObject({ weightKg: 10, edited: true });
    // The other sets follow the new gym.
    expect(work({ rows: workout[0].rows.filter((r) => r.id !== added.rowId) }).map((r) => (r as { weightKg?: number }).weightKg)).toEqual(work(inGymB[0]).map((r) => (r as { weightKg?: number }).weightKg));
  });
});

describe('a gym switch with a swap or a typed weight', () => {
  const machine = (id: string, gymProfileId: string, date: string, kg: number) => ({
    ...inA[0], id, completedDate: date, completedAt: `${date}T18:00:00.000Z`, gymProfileId, source: 'manual' as const,
    strengthData: [{ exerciseId: 'machine-row', exerciseName: exerciseById('machine-row')!.name, sets: [1, 2, 3].map(() => ({ reps: 10, weightKg: kg, rir: 2, kind: 'work' as const })) }],
  });
  const logs = [...inA, machine('m1', 'a', '2026-10-01', 80), machine('m2', 'a', '2026-10-08', 80), machine('m3', 'b', '2026-10-02', 30), machine('m4', 'b', '2026-10-09', 30)];
  const at = (gym: string): PlanContext => ({ ...ctx(gym), logs });
  const sets = (e: ReturnType<typeof planWorkout>[number]) => e.rows.filter((r) => r.kind === 'work');
  const planA = planWorkout([cable, bar], at('a'));
  const planB = planWorkout([cable, bar], at('b'));
  const swapped = planExercise(cable, at('a'), planStateBefore(at('a'), planA, cable.id), exerciseById('machine-row'));

  it('a machine you swapped to takes the numbers of the new gym, ticked or not', () => {
    expect(sets(swapped).every((r) => r.weightKg! > 60)).toBe(true);
    const now = [swapped, planA[1]];
    const fresh = freshWithSwaps(now, planB, [cable, bar], at('b'));
    for (const r of [regymOpen(now, fresh), regymWorkout(now, fresh)]) {
      expect(r.kept).toEqual([]);
      expect(r.workout[0].exerciseId).toBe('machine-row');
      expect(r.workout[0].swappedFrom).toBe(swapped.swappedFrom);
      for (const row of sets(r.workout[0])) expect(row.weightKg!).toBeLessThan(40);
    }
    // Swapped away and back to the exercise of the plan: planned again too.
    const back = planExercise(cable, at('a'), planStateBefore(at('a'), planA, cable.id), exerciseById('seated-cable-row'));
    const again = regymOpen([back, planA[1]], freshWithSwaps([back, planA[1]], planB, [cable, bar], at('b')));
    expect(again.kept).toEqual([]);
    const asSwap = planExercise(cable, at('b'), planStateBefore(at('b'), planB, cable.id), exerciseById('seated-cable-row'));
    expect(sets(again.workout[0]).map((r) => r.weightKg)).toEqual(sets(asSwap).map((r) => r.weightKg));
    expect(sets(asSwap)[0].weightKg).not.toBe(sets(back)[0].weightKg);
    // Without a plan for it, at least the line names it.
    expect(regymWorkout(now, planB).kept).toEqual([cable.id]);
  });

  it('a typed weight keeps its number, but the plan and what Forge asks are those of the new gym', () => {
    const second = sets(swapped)[1];
    const typed = { ...swapped, rows: swapped.rows.map((r) => (r.id === second.id ? { ...r, weightKg: 35, reps: 12, forgeReps: 12, edited: true, repsEstimated: true } : r)) };
    const s = at('b').settings;
    const reckon = { bodyKg: 80, profile: s.profile, workSets: s.workSets, maxToFailure: s.estimateUpTo, stackWeights: s.stackWeights, on: true };
    const fresh = freshWithSwaps([typed, planA[1]], planB, [cable, bar], at('b'));
    const row = regymOpen([typed, planA[1]], fresh, [], reckon).workout[0].rows.find((r) => r.id === second.id)!;
    expect(row.weightKg).toBe(35);
    expect(row.target.weightKg).toBeLessThan(40);
    expect(row.reps).toBe(row.forgeReps);
    expect(row.reps).toBeLessThan(12);
    const own = { ...typed, rows: typed.rows.map((r) => (r.id === second.id ? { ...r, reps: 7, repsEstimated: false } : r)) };
    expect(regymOpen([own, planA[1]], fresh, [], reckon).workout[0].rows.find((r) => r.id === second.id)).toMatchObject({ weightKg: 35, reps: 7, forgeReps: row.forgeReps });
  });
});

describe('what stays yours in an open set at a gym switch', () => {
  const inGymA = planWorkout([cable, bar], ctx('a'));
  const inGymB = planWorkout([cable, bar], ctx('b'));
  const first = inGymA[0].rows.find((r) => r.kind === 'work')!;
  const planB = inGymB[0].rows.find((r) => r.kind === 'work')!;
  const after = (over: Partial<typeof first>) => regymWorkout([{ ...inGymA[0], rows: inGymA[0].rows.map((r) => (r.id === first.id ? { ...r, ...over } : r)) }, inGymA[1]], inGymB).workout[0].rows.find((r) => r.id === first.id)!;

  it('a set you ticked and unticked is just open again', () => {
    expect(first.weightKg).not.toBe(planB.weightKg);
    expect(after({ firstDoneAt: 5 })).toMatchObject({ weightKg: planB.weightKg, target: planB.target, firstDoneAt: 5 });
  });

  it('after Plan overnemen, or with only reps of yours, the weight was Forge\'s and follows the gym', () => {
    expect(after({ edited: true })).toEqual({ ...planB, id: first.id });
    expect(after({ edited: true, reps: 4 })).toMatchObject({ weightKg: planB.weightKg, reps: 4, forgeReps: planB.forgeReps, edited: true });
  });

  it('the warm-up sets go along when the weight of set 1 was not typed', () => {
    const warm = inGymA[0].rows.filter((r) => r.kind === 'warmup');
    const next = inGymB[0].rows.filter((r) => r.kind === 'warmup');
    expect(warm.length).toBeGreaterThan(0);
    expect(next.map((r) => r.weightKg)).not.toEqual(warm.map((r) => r.weightKg));
    for (const over of [{ edited: true }, { edited: true, reps: 4 }, { firstDoneAt: 5 }]) {
      const rows = inGymA[0].rows.map((r) => (r.id === first.id ? { ...r, ...over } : r.kind === 'warmup' ? { ...r, firstDoneAt: 3 } : r));
      const got = regymWorkout([{ ...inGymA[0], rows }], inGymB).workout[0].rows.filter((r) => r.kind === 'warmup');
      expect(got.map((r) => r.weightKg)).toEqual(next.map((r) => r.weightKg));
      expect(got[0].firstDoneAt).toBe(3);
    }
  });

  it('the calibration set is the one Forge would add in the new gym, with every way of filling in the reserve', () => {
    for (const rirPrefill of ['hint', 'target'] as const) {
      const of = (gym: string) => planWorkout([cable], { ...ctx(gym), settings: { ...ctx(gym).settings, rirPrefill } });
      const switched = regymWorkout(withAutoCalibration(of('a'))!.workout, of('b')).workout[0].rows.at(-1);
      // Its history in B is too short for Forge to add the set there by itself, so by the two steps it takes.
      expect(switched, rirPrefill).toEqual({ ...withCalibrationTarget(addRow(of('b')[0], 'work')).rows.at(-1)!, id: switched!.id });
      expect(switched).not.toHaveProperty('forgeReps');
      const id = switched!.id;
      const ticked = tickRow([{ ...of('b')[0], rows: [...of('b')[0].rows, switched!] }], cable.id, id, 1_000).workout[0].rows.at(-1)!;
      expect(ticked.rir, rirPrefill).toBe(switched!.target.rir);
    }
  });

  it('an open calibration set goes along and keeps its own reserve; a ticked one stays', () => {
    const added = withAutoCalibration([inGymA[0]])!;
    const row = (ex: (typeof inGymA)[number]) => ex.rows.find((r) => r.id === added.rowId)!;
    const last = work(inGymB[0]).at(-1) as typeof planB;
    const open = row(regymWorkout(added.workout, inGymB).workout[0]);
    expect(open).toMatchObject({ weightKg: last.weightKg, target: { weightKg: last.weightKg, rir: row(added.workout[0]).target.rir } });
    const done = [{ ...added.workout[0], rows: added.workout[0].rows.map((r) => (r.id === added.rowId ? { ...r, done: true } : r)) }];
    expect(row(regymWorkout(done, inGymB).workout[0])).toBe(row(done[0]));
  });

  // Each open row next to its own counterpart in the new plan, so that a number both gyms happen to have hides nothing.
  it('whatever happened to a row, an open one you did not type holds the plan of the new gym', () => {
    const did = [{}, { firstDoneAt: 5 }, { edited: true }, { edited: true, reps: 4 }, { edited: true, repsEstimated: true }, { rir: 1, rirAssumed: false }, { forgeKg: 25, weightKg: 25, planReps: 3 }, { done: true }];
    const base = withAutoCalibration([inGymA[0]])!.workout[0];
    const works = inGymB[0].rows.filter((r) => r.kind === 'work');
    const warm = inGymB[0].rows.filter((r) => r.kind === 'warmup');
    const at = base.rows.findIndex((r) => r.kind === 'work');
    for (const a of did) for (const b of did) for (const c of did) {
      const put: Record<number, object> = { [at]: a, [at + 1]: b, [base.rows.length - 1]: c };
      const ex = { ...base, rows: base.rows.map((r, i) => ({ ...r, ...(put[i] ?? {}) })) };
      const { workout, kept } = regymWorkout([ex], inGymB);
      expect(kept).toEqual([]);
      const label = JSON.stringify([a, b, c]);
      workout[0].rows.filter((r) => r.kind === 'work').forEach((row, i) => {
        if (row.done) return;
        const next = works[Math.min(i, works.length - 1)];
        expect(row.weightKg, label).toBe(next.weightKg);
        expect(row.target.weightKg, label).toBe(next.target.weightKg);
        expect(row.forgeReps, label).toBe(row.id.endsWith(':aijk') ? undefined : next.forgeReps);
        expect([row.forgeKg, row.planReps], label).toEqual([undefined, undefined]);
      });
      if (![a, b, c].some((x) => 'done' in x)) expect(workout[0].rows.filter((r) => r.kind === 'warmup').map((r) => r.weightKg), label).toEqual(warm.map((r) => r.weightKg));
    }
  });

  it('a reserve you chose stays, and the measuring mark is that of the new gym', () => {
    const row = after({ rir: 1, rirAssumed: false, edited: true, weightKg: 41 });
    expect(row).toMatchObject({ weightKg: 41, rir: 1, rirAssumed: false });
    expect(row.measure).toBe(planB.measure);
  });
});

describe('gymSwitchLine', () => {
  it('says during the training what happens, without dashes', () => {
    const line = gymSwitchLine(true, 'Sportschool Noord');
    expect(line).toContain('Je gedane sets blijven staan');
    expect(line).toContain('Sportschool Noord');
    expect(line).not.toMatch(/[–—]/);
    expect(gymSwitchLine(false)).not.toContain('gedane');
  });
});
