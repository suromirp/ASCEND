// A step up or down on a calisthenics ladder, as a proposal with Akkoord. skillLadder.ts#ladderState decides whether
// there is a step; this finds the strength sessions that contain the current one and says what Akkoord writes
// (stepSwaps.ts). At most one proposal per ladder. It touches no log and no planned session.

import { exerciseById } from '../../data/exercises';
import { SKILL_FLOOR_REPS, SKILL_FLOOR_SECONDS, SKILL_LADDERS, type SkillLadder } from '../../data/skillLadders';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../models/training';
import { ladderState } from './skillLadder';
import { canHoldStep, slotExerciseId, stepSwapAt, stepSwapsLanded, withStepSwapsSet, type StepSwap, type StepSwaps } from './stepSwaps';
import { hasRole } from '../planning/templateRoles';

interface StepTarget {
  templateId: string;
  templateName: string;
  /** `ExercisePrescription.id`. */
  slot: string;
}

export interface StepProposal {
  /** Ladder, from and to: after "Liever niet" only a proposal for another step comes back. */
  id: string;
  ladderId: string;
  kind: 'harder' | 'lighter';
  fromExerciseId: string;
  fromName: string;
  toExerciseId: string;
  toName: string;
  /** Every session with the exercise. Akkoord writes all of them or none. */
  targets: StepTarget[];
}

export interface StepProposalInput {
  on: boolean;
  logs: readonly SessionLog[];
  today: string;
  templates: readonly SessionTemplate[];
  /** The exercises as Forge would plan them now, with the steps you already chose. */
  exercisesOf: (template: SessionTemplate) => ExercisePrescription[];
  /** The ids you answered with "Liever niet". */
  declined?: readonly string[];
  ladders?: readonly SkillLadder[];
}

export const stepProposalId = (ladderId: string, from: string, to: string) => `${ladderId}:${from}>${to}`;

// Recognised by type or role, never by id. Bodyweight sessions without a gym are included.
const isStrength = (t: SessionTemplate) => t.type === 'strength' || hasRole(t, 'strength');

// A place that Forge adds after the session is no place in the template. forgeSlotsFor applies stepSwaps only to
// places in the template, so a step on a "plus:" place would never take effect.
const ADDED_PREFIX = 'plus:';

function proposalFor(ladder: SkillLadder, input: StepProposalInput): StepProposal | null {
  const state = ladderState(ladder, input.logs, input.today);
  const p = state.proposal;
  if (!p) return null;
  // Harder goes from the current step. Lighter goes from the step you missed three times, one above the proposed one.
  const fromStep = p.kind === 'harder' ? state.current : p.step + 1;
  const from = fromStep === null ? undefined : ladder.steps[fromStep - 1]?.exerciseId;
  const to = p.exerciseId;
  const fromEx = from ? exerciseById(from) : undefined;
  const toEx = exerciseById(to);
  if (!from || !fromEx || !toEx) return null;
  const id = stepProposalId(ladder.id, from, to);
  if ((input.declined ?? []).includes(id)) return null;
  const targets: StepTarget[] = [];
  for (const t of [...input.templates].filter(isStrength).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))) {
    const slots = input.exercisesOf(t);
    const ids = slots.map(slotExerciseId);
    // Akkoord would put the step in this session twice.
    if (ids.includes(to)) continue;
    slots.forEach((s, i) => {
      if (ids[i] === from && !s.id.startsWith(ADDED_PREFIX) && canHoldStep(s)) targets.push({ templateId: t.id, templateName: t.name, slot: s.id });
    });
  }
  if (targets.length === 0) return null;
  return { id, ladderId: ladder.id, kind: p.kind, fromExerciseId: from, fromName: fromEx.name, toExerciseId: to, toName: toEx.name, targets };
}

/** In the order of data/skillLadders.ts. */
export function stepProposals(input: StepProposalInput): StepProposal[] {
  if (!input.on) return [];
  return (input.ladders ?? SKILL_LADDERS).map((l) => proposalFor(l, input)).filter((p): p is StepProposal => p !== null);
}

/** `keeps` says what happens to sets and reps (see withStepAccepted). */
export function stepProposalText(p: StepProposal): { fact: string; question: string; where: string; keeps: string } {
  const names = [...new Set(p.targets.map((t) => t.templateName))];
  const where = names.length === 1 ? `In ${names[0]}.` : `In ${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}.`;
  const sets = floorSets(p);
  const keeps = isHold(p.fromExerciseId) === isHold(p.toExerciseId)
    ? 'Sets en herhalingen blijven.'
    : isHold(p.toExerciseId) ? `Je begint op ${sets} keer ${SKILL_FLOOR_SECONDS} seconden.` : `Je begint op ${sets} keer ${SKILL_FLOOR_REPS}.`;
  return p.kind === 'harder'
    ? { fact: `Je toets op ${p.fromName} is gehaald. Volgende stap: ${p.toName}.`, question: `Zet je plan op ${p.toName}?`, where, keeps }
    : { fact: `Drie trainingen onder de onderkant van ${p.fromName}.`, question: `Zet je plan op de lichtere stap ${p.toName}?`, where, keeps };
}

// The sets of the test of the new step, as withStepAccepted writes them.
function floorSets(p: Pick<StepProposal, 'ladderId' | 'toExerciseId'>): number {
  const ladder = SKILL_LADDERS.find((l) => l.id === p.ladderId);
  return ladder?.steps.find((s) => s.exerciseId === p.toExerciseId)?.test.sets ?? 3;
}

function isHold(exerciseId: string): boolean {
  return exerciseById(exerciseId)?.measure === 'hold';
}

/**
 * Puts every place of the proposal on the new step in one go. `from` stays the exercise of the template, so you can
 * always go back to it. Sets and reps stay, except between reps and a hold: then the floor of the new step comes in.
 * When the step is the exercise of the template again, the swap goes away.
 */
export function withStepAccepted<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, p: StepProposal): M {
  return withStepSwapsSet(model, stepChanges(model, p));
}

/**
 * The same, but null when a place does not fit within the limits of stepSwaps.ts. The card then stores nothing and
 * says so.
 */
export function withStepAcceptedIfRoom<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, p: StepProposal): M | null {
  const changes = stepChanges(model, p);
  const next = withStepSwapsSet(model, changes);
  return stepSwapsLanded(model, next, changes) ? next : null;
}

function stepChanges(model: { stepSwaps?: StepSwaps } | undefined, p: StepProposal): { templateId: string; slot: string; swap: StepSwap | undefined }[] {
  return p.targets.map((t) => {
    const before = stepSwapAt(model, t.templateId, t.slot);
    const from = before?.from ?? p.fromExerciseId;
    if (from === p.toExerciseId) return { templateId: t.templateId, slot: t.slot, swap: undefined };
    const swap: StepSwap = { from, to: p.toExerciseId };
    if (isHold(p.fromExerciseId) !== isHold(p.toExerciseId)) {
      swap.sets = floorSets(p);
      swap.reps = isHold(p.toExerciseId) ? `${SKILL_FLOOR_SECONDS}s` : `${SKILL_FLOOR_REPS}`;
    } else if (before?.reps !== undefined && before.sets !== undefined) {
      // An earlier change between reps and a hold already set the floor. It stays for a step with the same measure.
      swap.sets = before.sets;
      swap.reps = before.reps;
    }
    return { templateId: t.templateId, slot: t.slot, swap };
  });
}

/** Gives the places exactly what they had before Akkoord. */
export function withStepUndone<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, p: StepProposal, before: { stepSwaps?: StepSwaps } | undefined): M {
  return withStepSwapsSet(model, p.targets.map((t) => ({ templateId: t.templateId, slot: t.slot, swap: stepSwapAt(before, t.templateId, t.slot) })));
}
