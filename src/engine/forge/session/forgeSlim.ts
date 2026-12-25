// What shortening by fullness (`trimByBudget`) needs: the target per muscle from your goal, and what each muscle
// already got or will get this week. With "Vast" `slimBudgetFor` gives nothing; the target per muscle (`aimTargets`)
// does hold there, because "Week per spier" shows it. Slim only shortens this session within the limit you chose. A
// change across days always goes through a proposal with "Akkoord".

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import { resolveProgramWeek } from '../../../utils/dates';
import type { MuscleGroup } from '../../../models/exercise';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { doneThisWeek, weekSoFarFor } from '../program/budgetShadow';
import { focusBlock } from '../program/focusAdvice';
import { asBlockLayout, type BlockLayout } from '../program/blockLayout';
import { focusDayKinds, focusPlanInput, groupLevelsFor, ownTargets } from '../program/focusPlan';
import { muscleWeekTargets } from '../muscles/muscleWeekTargets';
import { rampOn } from '../program/strengthRamp';
import { legHeavyEnduranceDays } from '../../body/legLoad';
import { BUDGET_ADVICE, type Budget } from '../muscles/muscleBudget';
import type { CapBudget } from './forgeTimeCap';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';

/**
 * Without `whenStuck` the advice `tijd` holds: first the minimum per muscle, and only when the limit cannot be
 * reached otherwise may a main muscle go below it.
 */
export type SlimBudget = CapBudget;

export { slimMaxima, slimTargets } from '../program/aimBudget';

/**
 * The focus of the active strategy on `date`. A focus has no end here: when its block is done it holds until you
 * accept a new one, because Forge never plans by itself.
 */
export function focusOn(model: StrengthSettings | undefined, strategyId: string | undefined, date: string): MuscleGroup[] | undefined {
  if (!strategyId) return undefined;
  const focus = model?.forgePlan?.[strategyId]?.focus;
  if (focusBlock({ focus, date }).state === 'geen') return undefined;
  return focus ? [...focus.muscles] : undefined;
}

/**
 * The rest of the week around this session. With the planning in it, done and planned sets count; without it only
 * what is done.
 */
export interface SlimWeek {
  plannedSessionId?: string;
  planned?: readonly (Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto'>>)[];
  templates?: readonly SessionTemplate[];
  today?: string;
  // The active strength strategy, for its focus.
  strategyId?: string;
  // For a focus with levels.
  block?: BlockShape;
  // For a rest week of the plan that is a light week in Forge too.
  program?: Program | null;
}

/** The number of trainings per week, their minutes, and the phase of your goal. */
export interface BlockShape {
  days: number;
  minutes: number;
  phaseId?: string;
  // Only a known layout; without one the block counts as automatic.
  layout?: BlockLayout;
}
// For a block without a known shape: a guess in the middle of what the wizard offers.
const BLOCK_SHAPE_FALLBACK: BlockShape = { days: 3, minutes: 60 };

/**
 * The minutes per training that the block itself carries. A broken value from a backup is ignored, and then the
 * duration of the trainings holds.
 */
const BLOCK_MINUTES = { min: 20, max: 180 } as const;
export function blockMinutes(strategy: Pick<StrengthProgramStrategy, 'minutesPerSession'> | undefined): number | undefined {
  const m = strategy?.minutesPerSession;
  return typeof m === 'number' && Number.isFinite(m) && m >= BLOCK_MINUTES.min && m <= BLOCK_MINUTES.max ? Math.round(m) : undefined;
}

/** The program and the day, which give the phase of your goal. */
export interface BlockAt {
  program?: Program | null;
  date?: string;
}

type ShapeStrategy = Pick<StrengthProgramStrategy, 'sessionsPerWeek' | 'sessionTemplateIds' | 'minutesPerSession'> & Partial<Pick<StrengthProgramStrategy, 'splitType'>>;

/**
 * The minutes of the block, or the average full duration of its trainings. The phase of `at` matters because
 * `focusPlan` refuses more leg work in some phases.
 */
export function blockShape(strategy: ShapeStrategy | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[], at: BlockAt = {}): BlockShape | undefined {
  if (!strategy || !Number.isFinite(strategy.sessionsPerWeek) || strategy.sessionsPerWeek <= 0) return undefined;
  const days = Math.round(strategy.sessionsPerWeek);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const own = blockMinutes(strategy);
  const minutes = strategy.sessionTemplateIds.slice(0, days).map((id) => byId.get(id)?.durationVariants.full).filter((m): m is number => typeof m === 'number' && m > 0);
  const average = minutes.length > 0 ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : BLOCK_SHAPE_FALLBACK.minutes;
  const phaseId = at.program && at.date ? resolveProgramWeek(at.program, at.date)?.phase.id : undefined;
  const layout = asBlockLayout(strategy.splitType);
  return { days, minutes: own ?? average, ...(phaseId ? { phaseId } : {}), ...(layout ? { layout } : {}) };
}

/**
 * The one entry for Forge, "Vandaag", the explanation and "Week per spier". `at` is required so that nobody forgets
 * the phase.
 */
export function slimStrategy(strategy: (Pick<StrengthProgramStrategy, 'id'> & ShapeStrategy) | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[], at: BlockAt): Pick<SlimWeek, 'strategyId' | 'block' | 'program'> {
  if (!strategy) return {};
  const block = blockShape(strategy, templates, at);
  return { strategyId: strategy.id, ...(block ? { block } : {}), ...(at.program ? { program: at.program } : {}) };
}

// Without the planning the engine does not know what is still to come, so 0.
function weekLegHeavyDays(week: SlimWeek | undefined, date: string, logs: readonly SessionLog[]): number {
  return week?.planned && week.templates && week.today
    ? legHeavyEnduranceDays({ date, today: week.today, planned: week.planned, logs, templates: week.templates })
    : 0;
}

/**
 * The target per muscle for a week: the one source for "Forge slim" and "Week per spier", so that both give the same
 * number. While a new block builds up, the target is at most the build-up of that week.
 */
export function weekAimTargets(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek; oldFocus?: boolean }): Budget {
  const w = args.week;
  const ramp = rampOn({ model: args.model, strategyId: w?.strategyId, logs: args.logs, date: args.date, program: w?.program });
  return aimTargets({
    ...(ramp ? { ramp } : {}),
    model: args.model,
    date: args.date,
    legHeavyDays: weekLegHeavyDays(w, args.date, args.logs),
    ...(w?.strategyId ? { strategyId: w.strategyId } : {}),
    ...(w?.block ? { block: w.block } : {}),
    ...(args.oldFocus === false ? { oldFocus: false } : {}),
  });
}

/**
 * With "Slim" and with "Vast". A block with levels goes through `focusPlan.ts`, with your own targets on top. A block
 * with only the older `focus.muscles` goes the older way, and `oldFocus: false` leaves that focus out.
 */
export function aimTargets(args: { model: StrengthSettings | undefined; date: string; strategyId?: string; block?: BlockShape; legHeavyDays?: number; oldFocus?: boolean; ramp?: { targets: Budget; ratio: Budget } }): Budget {
  const ramp = args.ramp ? { ramp: args.ramp } : {};
  const s = resolveStrengthSettings(args.model);
  const legHeavyDays = args.legHeavyDays ?? 0;
  const focus = args.strategyId ? args.model?.forgePlan?.[args.strategyId]?.focus : undefined;
  const blockLevel = args.strategyId ? args.model?.forgePlan?.[args.strategyId]?.level : undefined;
  if (focus?.levels && args.date >= focus.from) {
    const block = args.block ?? BLOCK_SHAPE_FALLBACK;
    const input = focusPlanInput({
      aim: s.strengthAim,
      days: block.days,
      minutes: block.minutes,
      levels: focus.levels,
      legHeavyDays,
      phaseId: block.phaseId,
      places: s.focusPlaces,
      setsPerSession: s.setsPerSession,
      spareLegs: s.spareLegs,
      fewerPlacesWhenRunning: s.fewerPlacesWhenRunning,
      own: ownTargets(args.model?.budgetChanges, focus.from),
      // Only a block that fixed its level at "Akkoord" reads it.
      groupLevels: blockLevel ? groupLevelsFor(blockLevel) : undefined,
      // Changing the goal in the settings, or an older block, gives a running block no other sets for the chest.
      noChestMore: focus.aim !== 'lopen_bergen',
    });
    // The kinds of days as the planner chooses them, with the heavy leg days counted in.
    const dayKinds = focusDayKinds({ ...input, ...(block.layout ? { layout: block.layout } : {}) });
    return muscleWeekTargets({ aim: s.strengthAim, legHeavyDays, plan: { ...input, dayKinds }, ...ramp }).targets;
  }
  const old = args.oldFocus === false ? undefined : focusOn(args.model, args.strategyId, args.date);
  return muscleWeekTargets({ aim: s.strengthAim, legHeavyDays, ...(old ? { focus: old } : {}), ...ramp }).targets;
}

/** Undefined with "Vast" (the advice), and then nothing changes. */
export function slimBudgetFor(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek }): SlimBudget | undefined {
  const s = resolveStrengthSettings(args.model);
  if (s.forgeMode !== 'slim') return undefined;
  const w = args.week;
  const weekSoFar = w?.planned && w.templates && w.today
    ? weekSoFarFor({ planned: w.planned, templates: w.templates, model: args.model ?? {}, date: args.date, today: w.today, logs: args.logs, plannedSessionId: w.plannedSessionId })
    : doneThisWeek(args.logs, args.date, w?.plannedSessionId);
  const targets = weekAimTargets({ model: args.model, logs: args.logs, date: args.date, ...(w ? { week: w } : {}) });
  return { targets, weekSoFar, whenStuck: s.forgeWhenStuck, order: s.forgeTrimOrder };
}

/** Never more than this many hard sets for one muscle in one training. */
export const SESSION_CAP = BUDGET_ADVICE.sessionCap;
