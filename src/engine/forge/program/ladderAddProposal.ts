// A ladder of "Calisthenics algemeen" that is nowhere in your trainings, as a proposal with Akkoord in one strength
// training. Only the pistol squat and the L-sit, because the ladders for the upper body already come through the
// calisthenics choice per training. The step goes into `addedExercises` and not into the template, and no date or
// planned session changes. At most one proposal per ladder; after Liever niet it does not come back.

import { exerciseById } from '../../../data/exercises';
import { LADDER_PLACE, SKILL_FLOOR_REPS, SKILL_FLOOR_SECONDS, skillLadderById } from '../../../data/skillLadders';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../../models/training';
import { addedPrescription, normalizeAddedExercises, withAddedExercise, withoutAddedSlot, type AddedExercises } from '../session/addedExercises';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import { ladderState } from '../../goals/skillLadder';
import { slotExerciseId } from '../../goals/stepSwaps';
import { hasRole } from '../../planning/templateRoles';

// The ladders this proposal exists for, and where they go: the pistol squat on a leg day, the L-sit in any strength
// training with room.
const LADDER_ADD_PLACES: Readonly<Record<string, 'legs' | 'any'>> = { pistol: 'legs', 'l-sit': 'any' };

export interface LadderAddProposal {
  /** Liever niet holds for the whole ladder. */
  ladderId: string;
  ladderName: string;
  templateId: string;
  templateName: string;
  exerciseId: string;
  exerciseName: string;
  /** The bottom of the step (addedPrescription). */
  sets: number;
  reps: string;
}

export interface LadderAddInput {
  /** The setting "Stap voorstellen". */
  on: boolean;
  /** The ladders of the general goal. */
  ladderIds: readonly string[];
  logs: readonly SessionLog[];
  today: string;
  templates: readonly SessionTemplate[];
  /** The exercises of a training as Forge would plan them now (forgeSlotsFor). */
  exercisesOf: (template: SessionTemplate) => ExercisePrescription[];
  /** canAddExercise in addedExercises.ts, for that training. */
  canAdd: (templateId: string) => boolean;
  /**
   * The trainings planned from today go first, so the step does not end up in a training you no longer do. Empty or
   * absent: all strength trainings are equal.
   */
  scheduled?: ReadonlySet<string>;
  /** The ladders you said Liever niet to. */
  declined?: readonly string[];
}

// A strength training is recognised by type or role, never by id.
const isStrength = (t: SessionTemplate) => t.type === 'strength' || hasRole(t, 'strength');

/** Whether one of the steps of the ladder is in a training, also an added one. */
export function ladderInTrainings(ladderId: string, templates: readonly SessionTemplate[], exercisesOf: (t: SessionTemplate) => ExercisePrescription[]): boolean {
  return templates.some((t) => exercisesOf(t).some((s) => {
    const id = slotExerciseId(s);
    return !!id && LADDER_PLACE.get(id)?.id === ladderId;
  }));
}

function proposalFor(ladderId: string, input: LadderAddInput): LadderAddProposal | null {
  const place = LADDER_ADD_PLACES[ladderId];
  const ladder = skillLadderById(ladderId);
  if (!place || !ladder || (input.declined ?? []).includes(ladderId)) return null;
  if (ladderInTrainings(ladderId, input.templates, input.exercisesOf)) return null;
  // The step where the ladder stands by your logs, else the first.
  const step = ladderState(ladder, input.logs, input.today).current ?? 1;
  const exercise = exerciseById(ladder.steps[step - 1]?.exerciseId ?? '');
  if (!exercise) return null;
  const legWork = (t: SessionTemplate) => input.exercisesOf(t).filter((s) => exerciseById(slotExerciseId(s) ?? '')?.loadsLegs).length;
  const planned = (t: SessionTemplate) => (input.scheduled && input.scheduled.size > 0 && !input.scheduled.has(t.id) ? 1 : 0);
  const fits = input.templates.filter((t) => isStrength(t) && input.canAdd(t.id) && (place === 'any' || legWork(t) > 0));
  // Legs: first a heavy leg day, then the training with the most leg work. Trunk: first a training that is no heavy
  // leg day, then the one with the least leg work, so the leg day does not get longer.
  // The rule of 48 hours between heavy leg days (scheduler.ts) reads only the template and not `addedExercises`. So
  // the pistol squat goes to a heavy leg day first, which those 48 hours already protect. Without one it is a light
  // addition that makes no heavy leg day of a light training.
  const heavy = (t: SessionTemplate) => (isLegHeavyTemplate(t) ? 1 : 0);
  const target = [...fits].sort((a, b) => planned(a) - planned(b)
    || (place === 'legs' ? heavy(b) - heavy(a) : heavy(a) - heavy(b))
    || (place === 'legs' ? legWork(b) - legWork(a) : legWork(a) - legWork(b))
    || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))[0];
  if (!target) return null;
  return { ladderId, ladderName: ladder.name, templateId: target.id, templateName: target.name, exerciseId: exercise.id, exerciseName: exercise.name, ...addedPrescription(exercise) };
}

/** At most one proposal per ladder, in the order of the goal. */
export function ladderAddProposals(input: LadderAddInput): LadderAddProposal[] {
  if (!input.on) return [];
  return [...new Set(input.ladderIds)].map((id) => proposalFor(id, input)).filter((p): p is LadderAddProposal => p !== null);
}

/** The question, the dose in small, and what is there after Akkoord. The plain fact is already in the row above. */
export function ladderAddText(p: LadderAddProposal): { short: string; question: string; dose: string; done: string; undone: string } {
  const exercise = exerciseById(p.exerciseId);
  const dose = exercise?.measure === 'hold'
    ? `${p.sets} keer ${SKILL_FLOOR_SECONDS} seconden`
    : `${p.sets} keer ${SKILL_FLOOR_REPS}${exercise?.perSide ? ' per been' : ''}`;
  return {
    // The row on the card: what and where, without a question.
    short: `${p.exerciseName} in ${p.templateName}`,
    question: `Zet ${p.exerciseName} in ${p.templateName}?`,
    dose: `Sets en herhalingen: ${dose}, als laatste oefening.`,
    done: `${p.exerciseName} staat in ${p.templateName}. Je ziet het de volgende keer dat je die training opent.`,
    undone: `${p.templateName} is weer zoals hij was.`,
  };
}

/** Akkoord adds the step to that training by the same rule as "Spieren voor de berg". */
export function withLadderAdded<M extends { addedExercises?: AddedExercises }>(model: M | undefined, p: LadderAddProposal, templateIds: readonly string[]): M {
  return withAddedExercise(model, p.templateId, p.exerciseId, templateIds);
}

/**
 * Undo takes only the added step out of that training and never puts a snapshot back, so what you changed in the same
 * training since Akkoord stays. When the step was already there before Akkoord, neither does anything.
 */
export function withLadderAddUndone<M extends { addedExercises?: AddedExercises }>(model: M | undefined, p: LadderAddProposal, before: { addedExercises?: AddedExercises } | undefined): M {
  const base = (model ?? {}) as M;
  if ((normalizeAddedExercises(before?.addedExercises)?.[p.templateId] ?? []).includes(p.exerciseId)) return base;
  return withoutAddedSlot(base, p.templateId, p.exerciseId);
}
