import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExercisePrescription } from '../../../models/training';
import { demoStrengthLogs, demoWeights } from '../../../test/fixtures/strengthLogs';
import { asksReserve } from '../session/forgeReckon';
import { planWorkout } from '../session/forgeWorkout/planExercise';
import { tickRow } from '../session/forgeWorkout/tickRow';
import type { PlanContext } from '../session/forgeWorkout/planState';
import { DEFAULT_PROFILE } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';

// All trainings are in gym A.
const { templates, program } = buildDefaultProgramData();
const A = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A' };
const B = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };
const inA = demoStrengthLogs().map((l) => (l.strengthData ? { ...l, gymProfileId: 'a' } : l));
const ctx = (active: string, logs = inA, margin?: number): PlanContext => ({
  logs,
  templates,
  program,
  bodyKg: demoWeights[0].kg,
  settings: resolveStrengthSettings({ profiles: [A, B], activeProfileId: active, ...(margin !== undefined ? { gymMarginPct: margin } : {}) }),
  date: '2026-10-22',
  modelOn: true,
});
const rowSlot: ExercisePrescription = { id: 'ex9', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-12', priority: 'core' };
const benchSlot: ExercisePrescription = { id: 'ex1', exerciseName: 'Bench Press (Barbell)', sets: 3, reps: '6-8', priority: 'core' };
const firstWork = (ex: ReturnType<typeof planWorkout>[number]) => ex.rows.find((r) => r.kind === 'work')!;

describe('planExercise per gym', () => {
  it('in the own gym the same as without gyms', () => {
    const [own] = planWorkout([rowSlot], ctx('a'));
    const [plain] = planWorkout([rowSlot], { ...ctx('a', demoStrengthLogs()), settings: resolveStrengthSettings(undefined) });
    expect(own.rows.map((r) => r.weightKg)).toEqual(plain.rows.map((r) => r.weightKg));
    expect(own.gymLine).toBeUndefined();
    expect(firstWork(own).measure).toBeUndefined();
  });

  it('in a new gym: visible estimate, lighter, measuring set, no Vorige', () => {
    const [own] = planWorkout([rowSlot], ctx('a'));
    const [fresh] = planWorkout([rowSlot], ctx('b'));
    expect(fresh.gymLine).toBe('Schatting uit Sportschool A, 10 procent lichter. Set 1 is een meetset: zeg na de set hoeveel je over had, dan rekent Forge de rest om.');
    expect(firstWork(fresh).measure).toBe(true);
    expect(fresh.rows.filter((r) => r.measure)).toHaveLength(1);
    expect(fresh.trainings).toBe(0);
    expect(fresh.previous).toBeUndefined();
    expect(firstWork(fresh).weightKg!).toBeLessThan(firstWork(own).weightKg!);
    expect(firstWork(fresh).weightKg!).toBeGreaterThanOrEqual(firstWork(own).weightKg! * 0.8);
  });

  it('without a margin about the weight of the other gym', () => {
    const [own] = planWorkout([rowSlot], ctx('a'));
    const [fresh] = planWorkout([rowSlot], ctx('b', inA, 0));
    expect(Math.abs(firstWork(fresh).weightKg! - firstWork(own).weightKg!)).toBeLessThanOrEqual(5);
  });

  it('a barbell does not change with the gym', () => {
    const [a] = planWorkout([benchSlot], ctx('a'));
    const [b] = planWorkout([benchSlot], ctx('b'));
    expect(b.rows.map((r) => r.weightKg)).toEqual(a.rows.map((r) => r.weightKg));
    expect(b.gymLine).toBeUndefined();
  });

  it('after the measuring set Forge always asks how much you had left', () => {
    const [fresh] = planWorkout([rowSlot], ctx('b'));
    const id = firstWork(fresh).id;
    const ticked = tickRow([{ ...fresh, trainings: 9 }], fresh.slot, id).workout[0];
    expect(asksReserve(ticked, id)).toBe(true);
    const plainId = ticked.rows.filter((r) => r.kind === 'work')[1].id;
    const second = tickRow([ticked], fresh.slot, plainId).workout[0];
    expect(asksReserve(second, plainId)).toBe(false);
  });
});
