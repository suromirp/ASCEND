// How many strength trainings a week really has room for. The planner answers it, on a copy of the plan: the page may
// offer only what Akkoord then plans. It reads only, and plans nothing.

import type { TrainingAvailability, TrainingStrategyProfile, Weekday } from '../../../../models/goalEngineConfig';
import type { LeavePeriod } from '../../../../models/leave';
import type { Program } from '../../../../models/program';
import type { StrengthProgramStrategy } from '../../../../models/strengthProgram';
import type { PlannedSession, SessionTemplate } from '../../../../models/training';
import type { GoalOverview } from '../../../goals/goalOverview';
import { draftPreview, draftStrategy, draftTemplates, type DraftContext, type StrengthBlockDraft } from '../strengthBlockDraft';
import { placedPerWeek } from '../strengthBlockChange';
import { gymOffOn, noStrengthDayLeft } from '../../../week/strengthFreeWeek';
import { newBlockStart } from '../strengthProgram';
import { computeStrengthPlacementPlan, weeksToLookAt } from '../strengthScheduling';
import { strengthBlockText } from '../../../../text/strengthBlock';
import type { WeekBarDay } from './weekBars';
import { WEEKDAY_KEYS } from './wizardContext';
import { settleLevels } from './wizardFocus';
import { settleLayout } from './wizardTrainings';
import { layoutsFor } from '../weekFromRules';
import type { WizardConcept } from './wizardConcept';

/** Whether the planner has room for the number of trainings of this draft. */
export type HasRoom = (draft: StrengthBlockDraft) => boolean;

export interface RoomInput {
  ctx: DraftContext;
  current: StrengthProgramStrategy | undefined;
  /** The draft becomes a new block, so the block of now does not go on. */
  asNew: boolean;
  templates: readonly SessionTemplate[];
  planned: readonly PlannedSession[];
  availability: TrainingAvailability;
  today: string;
  goalOverviews: readonly GoalOverview[];
  program?: Program | null | undefined;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  leave?: readonly LeavePeriod[] | undefined;
}

const TRIAL_ID = 'room';
// Every answer runs the planner, and the page asks a few times per tap.
const MOST_WEEKS = 6;

/**
 * A number fits when at least half of the weeks hold all its trainings. The weeks that hold fewer get their own line on
 * the page (`blockEffect`). Without a plan ahead there is nothing in the way.
 */
function blockHasRoom(draft: StrengthBlockDraft, input: RoomInput): boolean {
  const { ctx, current, asNew, today } = input;
  const keep = draft.layout === 'keep';
  const week = draftPreview(draft, ctx).week;
  const made = keep ? [] : draftTemplates({ draft, week, blockId: TRIAL_ID, existingIds: [] });
  const templateIds = keep ? current?.sessionTemplateIds ?? [] : made.map((t) => t.id);
  const planned = [...input.planned];
  const strategy = draftStrategy({
    draft, current, over: asNew, templateIds, today, id: TRIAL_ID, now: today, weekdays: week.days.map((d) => d.weekday), start: newBlockStart({ templateIds, planned, today }),
  });
  // A week away from the gym says nothing about the days of the others.
  const open = planned.filter((s) => !noStrengthDayLeft(input.leave, s.weekStartDate, today, gymOffOn));
  const lookAt = weeksToLookAt(open, today, strategy.plannedEndDate, MOST_WEEKS);
  const plan = computeStrengthPlacementPlan(strategy, planned, [...input.templates, ...made], input.availability, today, [...input.goalOverviews], input.program, input.sameDayPairingPreference, input.leave, lookAt);
  const pickedIds = strategy.sessionTemplateIds.slice(0, strategy.sessionsPerWeek);
  const weeks = [...placedPerWeek({ changes: plan.changes, sessions: open.filter((s) => lookAt.includes(s.weekStartDate)), pickedIds, asOf: today, end: strategy.plannedEndDate }).values()];
  return weeks.filter((n) => n >= pickedIds.length).length * 2 >= weeks.length;
}

/**
 * Whether the plan holds the block of now in at least half of the weeks until `end`, also on a day you chose for it
 * yourself. It says nothing about other trainings, so it only counts for the block unchanged. Without `end` the weeks
 * after the block count too. Weeks away from the gym do not count.
 */
export function planHoldsBlock(current: StrengthProgramStrategy, planned: readonly PlannedSession[], today: string, leave: readonly LeavePeriod[] | undefined, end?: string): boolean {
  const pickedIds = current.sessionTemplateIds.slice(0, Math.round(current.sessionsPerWeek));
  const weeks = [...placedPerWeek({ changes: [], sessions: planned.filter((s) => !noStrengthDayLeft(leave, s.weekStartDate, today, gymOffOn)), pickedIds, asOf: today, end }).values()];
  return pickedIds.length > 0 && weeks.filter((n) => n >= pickedIds.length).length * 2 >= weeks.length;
}

export interface RoomLine { line: string; toTime: boolean }

/**
 * Why one training more does not fit, read from the week on the page: a training day without a training is too close to
 * a hard one, else every day has one. `fits`: whether this number itself has its days. `toTime`: more time on a day helps.
 */
export function roomLine(args: { days: number; fits: boolean; week: readonly WeekBarDay[]; allowedDays: readonly Weekday[] }): RoomLine {
  const { room } = strengthBlockText;
  const { days } = args;
  if (!args.fits) return { line: days > 1 ? room.own(days) : room.none, toTime: true };
  const free = args.week.some((d) => d.parts.length === 0 && args.allowedDays.includes(WEEKDAY_KEYS[d.weekday]));
  return free ? { line: room.close(days), toTime: false } : { line: room.full(days), toTime: true };
}

/**
 * `blockHasRoom` with a memory: every answer is a run of the planner, and most taps change only what is in a training.
 * The planner sees its length, how hard it is and its weekday.
 */
export function roomWithMemory(input: RoomInput): HasRoom {
  const known = new Map<string, boolean>();
  return (draft) => {
    const { week } = draftPreview(draft, input.ctx);
    const made = draft.layout === 'keep' ? [] : draftTemplates({ draft, week, blockId: TRIAL_ID, existingIds: [] });
    const key = JSON.stringify([draft.days, draft.weeks, week.days.map((d) => d.weekday), made.map((t) => [t.durationVariants, t.baseStressProfile])]);
    const answer = known.get(key) ?? blockHasRoom(draft, input);
    known.set(key, answer);
    return answer;
  };
}

/** The draft with another number of trainings; a layout or a level that does not fit it makes way with its line, as with a tap. */
function withDays(draft: StrengthBlockDraft, days: number, ctx: DraftContext): { draft: StrengthBlockDraft; notes: string[] } {
  const next = { ...draft, days };
  const layout = settleLayout(next, layoutsFor(days));
  const settled = { ...next, layout: layout.layout };
  const levels = settleLevels(settled, ctx);
  return { draft: { ...settled, levels: levels.levels }, notes: [...(layout.note ? [layout.note] : []), ...levels.notes] };
}

/**
 * Lowers the number of trainings to what fits, and never below one. Not with your own trainings: other ones would take
 * their place.
 */
export function fittedConcept(concept: WizardConcept, hasRoom: HasRoom, ctx: DraftContext): WizardConcept {
  if (concept.draft.layout === 'keep') return concept;
  let fitted = { draft: concept.draft, notes: [] as string[] };
  while (fitted.draft.days > 1 && !hasRoom(fitted.draft)) fitted = withDays(concept.draft, fitted.draft.days - 1, ctx);
  return fitted.draft === concept.draft ? concept : { ...concept, draft: fitted.draft, notes: [...new Set([...concept.notes, ...fitted.notes])] };
}

/** Whether one training more still fits. */
export const roomForMore = (draft: StrengthBlockDraft, hasRoom: HasRoom, ctx: DraftContext): boolean => hasRoom(withDays(draft, draft.days + 1, ctx).draft);
