// The list of target weights per exercise for the goal Sterker worden (GoalDetails.strengthTargets), while you fill
// in the form. The meter Krachttrend (strengthReadiness.ts) reads them.

import { EXERCISES } from '../../../data/exercises';
import { formatNumberNL } from '../../../utils/number';

export interface StrengthTarget {
  exercise: string;
  kg: number;
  reps: number;
}

export interface StrengthTargetInput {
  exercise: string;
  kg: number | undefined;
  reps: number | undefined;
}

/** readGoalDetails in migrations.ts reads back no more than this: a goal is about a few main exercises. */
export const MAX_STRENGTH_TARGETS = 8;
const MAX_REPS = 30;
const MAX_KG = 500;

const norm = (s: string) => s.trim().toLowerCase();

/** Everything with a weight, sorted by name. */
export function strengthTargetChoices(): string[] {
  const names = EXERCISES.filter((e) => e.resistance !== 'bodyweight').map((e) => e.name);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

const canonical = (name: string): string | undefined => strengthTargetChoices().find((n) => norm(n) === norm(name));

/** What is still missing, in plain words. Undefined when the input is fine. */
export function strengthTargetProblem(t: StrengthTargetInput): string | undefined {
  if (!t.exercise.trim()) return 'Kies een oefening.';
  if (!canonical(t.exercise)) return 'Kies een oefening uit de lijst.';
  if (t.kg === undefined || !(t.kg > 0)) return 'Vul het gewicht in.';
  if (t.kg > MAX_KG) return `Kies een gewicht tot ${MAX_KG} kg.`;
  if (t.reps === undefined || !(t.reps > 0)) return 'Vul het aantal herhalingen in.';
  if (!Number.isInteger(t.reps) || t.reps > MAX_REPS) return `Kies 1 tot ${MAX_REPS} herhalingen.`;
  return undefined;
}

/** A second target for the same exercise replaces the first. An invalid input changes nothing. */
export function addStrengthTarget(list: readonly StrengthTarget[], input: StrengthTargetInput): StrengthTarget[] {
  if (strengthTargetProblem(input)) return [...list];
  const exercise = canonical(input.exercise) as string;
  const next = { exercise, kg: input.kg as number, reps: input.reps as number };
  const at = list.findIndex((t) => norm(t.exercise) === norm(exercise));
  if (at >= 0) return list.map((t, i) => (i === at ? next : t));
  return list.length >= MAX_STRENGTH_TARGETS ? [...list] : [...list, next];
}

export function removeStrengthTarget(list: readonly StrengthTarget[], exercise: string): StrengthTarget[] {
  return list.filter((t) => norm(t.exercise) !== norm(exercise));
}

export function strengthTargetLine(t: StrengthTarget): string {
  return `${t.exercise}: ${formatNumberNL(t.kg, Number.isInteger(t.kg) ? 0 : 1)} kg voor ${t.reps} ${t.reps === 1 ? 'herhaling' : 'herhalingen'}`;
}

// Empty is no input; half filled in is a question to the user and never a silent choice.
function isBlankInput(t: StrengthTargetInput): boolean {
  return !t.exercise.trim() && t.kg === undefined && t.reps === undefined;
}

/**
 * The list when you save: a complete input goes along. When something is half filled in, or the list is full, the
 * list stays as it was and one sentence comes back, so nothing is lost in silence.
 */
export function finishStrengthTargets(list: readonly StrengthTarget[], input: StrengthTargetInput): { list: StrengthTarget[]; problem?: string } {
  if (isBlankInput(input)) return { list: [...list] };
  const why = strengthTargetProblem(input);
  if (why) return { list: [...list], problem: `Je krachtdoel is nog niet af. ${why} Of maak de velden leeg.` };
  const next = addStrengthTarget(list, input);
  const added = next.some((t) => norm(t.exercise) === norm(input.exercise) && t.kg === input.kg && t.reps === input.reps);
  if (!added) return { list: [...list], problem: `Je kunt tot ${MAX_STRENGTH_TARGETS} doelen toevoegen. Haal er eerst een weg of maak de velden leeg.` };
  return { list: next };
}
