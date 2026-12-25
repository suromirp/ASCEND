// The style of a strength training is never stored: it follows from the ladder steps in
// `StrengthSettings.stepSwaps`, so an older backup without steps reads as strength everywhere.
// Another style is a proposal with "Akkoord", written in full or not at all, and undone exactly. The planning does
// not notice, because the load and the roles of the template stay.

import { LADDERS_FOR_FAMILY } from '../../data/calisthenicsStyle';
import { exerciseById } from '../../data/exercises';
import { LADDER_PLACE, SKILL_FLOOR_SECONDS, skillLadderById } from '../../data/skillLadders';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../models/training';
import { baseSlotsFor } from '../forge/session/forgeSlots';
import { ladderState } from '../goals/skillLadder';
import type { StoredStrengthProgram } from '../forge/program/strengthProgramStore';
import { isGymStrengthTemplate } from './templateRoles';
import { canHoldStep, normalizeStepSwaps, slotExerciseId, stepSwapAt, withStepSwapsSet, type StepSwap, type StepSwaps } from '../goals/stepSwaps';
import { PROPOSAL_LINE } from '../../data/proposalLine';

export type TrainingStyle = 'strength' | 'calisthenics' | 'mixed';

export const STYLE_LABEL: Record<TrainingStyle, string> = { strength: 'Kracht', calisthenics: 'Calisthenics', mixed: 'Samen' };

export interface StyleSlot {
  slot: string;
  from: string;
  fromName: string;
  ladderId: string;
}

// A slot Forge adds behind the training, so it is not a slot of the template.
const ADDED_PREFIX = 'plus:';

/**
 * In the order of the training. An exercise that already stands on a ladder belongs to the step proposal, and each
 * ladder comes at most once per training.
 */
export function styleSlots(slots: readonly ExercisePrescription[]): StyleSlot[] {
  const used = new Set<string>();
  for (const s of slots) {
    const id = slotExerciseId(s);
    const place = id ? LADDER_PLACE.get(id) : undefined;
    if (place) used.add(place.id);
  }
  const out: StyleSlot[] = [];
  for (const s of slots) {
    if (s.id.startsWith(ADDED_PREFIX) || !canHoldStep(s)) continue;
    const id = slotExerciseId(s);
    const ex = id ? exerciseById(id) : undefined;
    if (!ex || ex.ladder || !ex.family) continue;
    const ladderId = (LADDERS_FOR_FAMILY[ex.family] ?? []).find((l) => !used.has(l) && skillLadderById(l));
    if (!ladderId) continue;
    used.add(ladderId);
    out.push({ slot: s.id, from: ex.id, fromName: s.exerciseName, ladderId });
  }
  return out;
}

/** A mix needs at least two slots. */
export function stylesOffered(slots: readonly ExercisePrescription[]): TrainingStyle[] {
  const n = styleSlots(slots).length;
  if (n === 0) return [];
  return n >= 2 ? ['strength', 'calisthenics', 'mixed'] : ['strength', 'calisthenics'];
}

// A step only counts while it still fits the exercise of the template.
function liveSwap(model: { stepSwaps?: StepSwaps } | undefined, templateId: string, c: StyleSlot): StepSwap | undefined {
  const swap = stepSwapAt(model, templateId, c.slot);
  return swap && swap.from === c.from && LADDER_PLACE.get(swap.to)?.id === c.ladderId ? swap : undefined;
}

/** No step is strength, all of them is calisthenics and a part is a mix, also when you put one slot back yourself. */
export function trainingStyleOf(slots: readonly ExercisePrescription[], model: { stepSwaps?: StepSwaps } | undefined, templateId: string): TrainingStyle {
  const cands = styleSlots(slots);
  const on = cands.filter((c) => liveSwap(model, templateId, c)).length;
  if (on === 0) return 'strength';
  return on === cands.length ? 'calisthenics' : 'mixed';
}

// A mix keeps the first half with weights, because the heavy basic exercises come first.
function ladderSlots(style: TrainingStyle, cands: StyleSlot[]): Set<string> {
  if (style === 'strength') return new Set();
  if (style === 'calisthenics') return new Set(cands.map((c) => c.slot));
  return new Set(cands.slice(Math.ceil(cands.length / 2)).map((c) => c.slot));
}

interface StyleStep {
  slot: string;
  nowName: string;
  nextName: string;
  // Only when a ladder is added.
  step?: number;
  steps?: number;
  hold?: boolean;
  // Undefined takes the step away, back to the template.
  swap: StepSwap | undefined;
}

export interface StyleChange {
  templateId: string;
  templateName: string;
  style: TrainingStyle;
  steps: StyleStep[];
}

export interface StyleChangeInput {
  template: Pick<SessionTemplate, 'id' | 'name'>;
  // The slots without steps.
  slots: readonly ExercisePrescription[];
  model: { stepSwaps?: StepSwaps } | undefined;
  style: TrainingStyle;
  logs: readonly SessionLog[];
  // Logs count up to and including this day.
  today: string;
}

// From your logs by the same rules as Forge; without any it is step 1.
function startStep(ladderId: string, logs: readonly SessionLog[], today: string): { exerciseId: string; step: number; steps: number } | undefined {
  const ladder = skillLadderById(ladderId);
  if (!ladder) return undefined;
  const step = ladderState(ladder, logs, today).current ?? 1;
  const exerciseId = ladder.steps[step - 1]?.exerciseId;
  return exerciseId ? { exerciseId, step, steps: ladder.steps.length } : undefined;
}

const isHold = (exerciseId: string) => exerciseById(exerciseId)?.measure === 'hold';

/**
 * A slot that already stands on its ladder stays, so a step you earned does not fall back to the start. Null when
 * nothing changes or it cannot be done.
 */
export function styleChange(input: StyleChangeInput): StyleChange | null {
  const cands = styleSlots(input.slots);
  if (cands.length === 0 || (input.style === 'mixed' && cands.length < 2)) return null;
  const want = ladderSlots(input.style, cands);
  const steps: StyleStep[] = [];
  for (const c of cands) {
    const live = liveSwap(input.model, input.template.id, c);
    if (want.has(c.slot) && !live) {
      const start = startStep(c.ladderId, input.logs, input.today);
      const to = start ? exerciseById(start.exerciseId) : undefined;
      if (!start || !to) return null;
      const hold = isHold(to.id);
      const ladder = skillLadderById(c.ladderId)!;
      // A hold starts at the lower limit in seconds; repetitions keep the sets of the template.
      const swap: StepSwap = hold ? { from: c.from, to: to.id, sets: ladder.steps[start.step - 1].test.sets, reps: `${SKILL_FLOOR_SECONDS}s` } : { from: c.from, to: to.id };
      steps.push({ slot: c.slot, nowName: c.fromName, nextName: to.name, step: start.step, steps: start.steps, hold, swap });
    } else if (!want.has(c.slot) && live) {
      steps.push({ slot: c.slot, nowName: exerciseById(live.to)?.name ?? live.to, nextName: c.fromName, swap: undefined });
    }
  }
  if (steps.length === 0) return null;
  return { templateId: input.template.id, templateName: input.template.name, style: input.style, steps };
}

const DONE: Record<TrainingStyle, (name: string) => string> = {
  strength: (name) => `${name} is weer kracht met gewicht.`,
  calisthenics: (name) => `${name} is nu calisthenics.`,
  mixed: (name) => `${name} is nu kracht en calisthenics samen.`,
};

export function styleChangeText(c: StyleChange): { lines: string[]; always: string; done: string; undone: string } {
  const lines = c.steps.map((s) => (s.swap ? `${s.nowName} wordt ${s.nextName} (stap ${s.step} van ${s.steps}).` : `${s.nowName} wordt weer ${s.nextName}.`));
  const hold = c.steps.find((s) => s.swap && s.hold);
  if (hold?.swap?.sets) lines.push(`Een houding begint op ${hold.swap.sets} keer ${SKILL_FLOOR_SECONDS} seconden.`);
  return {
    lines,
    always: PROPOSAL_LINE,
    done: `${DONE[c.style](c.templateName)} Je ziet het de volgende keer dat je deze training opent.`,
    undone: `${c.templateName} staat weer zoals het was.`,
  };
}

const sameSwap = (a: StepSwap | undefined, b: StepSwap | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** All slots at once. Null when one of them does not land, and then the caller must store nothing. */
export function withStyleAccepted<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, c: StyleChange): M | null {
  const before = normalizeStepSwaps(model?.stepSwaps) ?? {};
  const next = withStepSwapsSet(model, c.steps.map((s) => ({ templateId: c.templateId, slot: s.slot, swap: s.swap })));
  if (!c.steps.every((s) => sameSwap(stepSwapAt(next, c.templateId, s.slot), s.swap))) return null;
  // No step of another training may drop out.
  for (const [t, slots] of Object.entries(before)) {
    if (t === c.templateId) continue;
    for (const slot of Object.keys(slots)) if (!sameSwap(stepSwapAt(next, t, slot), slots[slot])) return null;
  }
  return next;
}

/** Gives back exactly what stood there before; the rest stays. */
export function withStyleUndone<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, c: StyleChange, before: { stepSwaps?: StepSwaps } | undefined): M {
  return withStepSwapsSet(model, c.steps.map((s) => ({ templateId: c.templateId, slot: s.slot, swap: stepSwapAt(before, c.templateId, s.slot) })));
}

/**
 * Counts trainings with a ladder that can only come from this choice: the step proposal never touches a slot whose
 * template exercise has no ladder. With `templates` a step counts only while it still fits the template.
 */
export function calisthenicsTrainings(model: { program?: StoredStrengthProgram; stepSwaps?: StepSwaps } | undefined, templates?: readonly SessionTemplate[], date?: string): number {
  const all = normalizeStepSwaps(model?.stepSwaps) ?? {};
  const byId = templates ? new Map(templates.map((t) => [t.id, t])) : undefined;
  return Object.entries(all).filter(([templateId, slots]) => {
    const template = byId?.get(templateId);
    if (byId && !template) return false;
    const base = template ? baseSlotsFor(template, model, date ?? '9999-12-31') : undefined;
    return Object.entries(slots).some(([slotId, s]) => {
      if (LADDER_PLACE.has(s.from)) return false;
      if (!base) return true;
      const slot = base.find((b) => b.id === slotId);
      return !!slot && slotExerciseId(slot) === s.from;
    });
  }).length;
}

export interface StyleTraining {
  template: SessionTemplate;
  // Without steps, as the proposal needs them.
  slots: ExercisePrescription[];
  style: TrainingStyle;
  offered: TrainingStyle[];
}

/** Without bodyweight and leg trainings: they have no slot for a ladder or already stand on one. */
export function styleTrainings(templates: readonly SessionTemplate[], model: { program?: StoredStrengthProgram; stepSwaps?: StepSwaps } | undefined, date: string): StyleTraining[] {
  return templates
    .filter(isGymStrengthTemplate)
    .map((template) => {
      const slots = baseSlotsFor(template, model, date);
      return { template, slots, style: trainingStyleOf(slots, model, template.id), offered: stylesOffered(slots) };
    })
    .filter((t) => t.offered.length > 0)
    .sort((a, b) => a.template.name.localeCompare(b.template.name) || a.template.id.localeCompare(b.template.id));
}
