// On a machine marked in pounds you type converted kilos, so a prescription in whole and half kilos never fits it.
// Storing the machine in pounds is only a proposal, never silent.

import { exerciseOf, type WorkoutExercise } from '../session/forgeWorkout/workoutRow';
import { hasStack, ownWeightsFor } from './machineWeights';
import { RANGE_LIMITS, type WeightRange } from '../program/strengthSettings/weightLists';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import { joinNL } from '../../../utils/joinNL';

const KG_PER_LB = 0.45359237;
// A typed weight is rounded to 0.1 kg, so it is this close to a whole pound.
const NEAR_POUND_KG = 0.1;
// How far a pound may be from a step of the stack (161 on a stack per 10).
const NEAR_STEP_LB = 1;
const POUND_STEPS = [10, 5];
// The proposal runs well above the heaviest weight, and at least up to 300 lb.
const END_MIN_LB = 300;
const END_ROOM = 1.3;

export interface PoundStack {
  // What you typed, in whole pounds, ascending.
  pounds: number[];
  range: WeightRange;
}

const onHalfKilo = (kg: number) => Math.abs(kg * 2 - Math.round(kg * 2)) < 1e-6;
const nearPound = (kg: number) => Math.abs(Math.round(kg / KG_PER_LB) * KG_PER_LB - kg) <= NEAR_POUND_KG + 1e-9;

/**
 * Only for a machine without own weights, and only from weights you typed: at least two different ones that are not
 * on a half kilo, and all of them close to a whole pound on one step of 10 or 5 lb.
 */
export function poundStackProposal(ex: WorkoutExercise, profile: GymProfile): PoundStack | undefined {
  const exercise = exerciseOf(ex);
  if (ex.timed || !hasStack(exercise) || ownWeightsFor(profile, exercise)) return undefined;
  const typed = [...new Set(ex.rows.filter((r) => r.edited && r.weightKg !== undefined && r.weightKg > 0).map((r) => Math.round(r.weightKg! * 100) / 100))];
  if (typed.length < 2 || typed.filter((kg) => !onHalfKilo(kg)).length < 2) return undefined;
  if (!typed.every(nearPound)) return undefined;
  const pounds = typed.map((kg) => Math.round(kg / KG_PER_LB)).sort((a, b) => a - b);
  const step = POUND_STEPS.find((s) => pounds.every((lb) => Math.abs(lb - Math.round(lb / s) * s) <= NEAR_STEP_LB));
  if (!step) return undefined;
  const maxLb = Math.floor(RANGE_LIMITS.maxKg / KG_PER_LB / step) * step;
  const end = Math.min(maxLb, Math.max(END_MIN_LB, Math.ceil((pounds[pounds.length - 1] * END_ROOM) / step) * step));
  return { pounds, range: { startKg: step, endKg: end, stepKg: step, unit: 'lb' } };
}

export function poundStackText(p: PoundStack): string {
  return `Dit toestel lijkt in ponden te werken: je vulde ${joinNL(p.pounds.map(String))} lb in. Opslaan als ${p.range.startKg} tot ${p.range.endKg} lb per ${p.range.stepKg}?`;
}
