// A trek that is not the main goal, such as one added beside a race. The phases count back from it, so that the weeks
// before it get lighter, and on its days nothing stands in the plan. A plan that existed before this keeps its phases
// until your "Akkoord" (AppSettings.trekPhases): on a goal proposal, or on the offer of planUpdateOffer.ts.
// Decision: ascend-admin/docs/decisions/2026-12-22-a-trek-beside-a-race-counts.md. Pure.

import type { GoalMilestone, GoalPriority, TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { eventDays } from '../goals/goalClosingState';
import { effectivePriority, goalKindOf, goalRecoveryDays, isPlanned } from '../goals/goalLabels';
import { packWeightOf } from '../goals/gr5Profile';
import { mainGoal, planPassed } from '../goals/mainGoal';
import { planLayoutDay, programAnchorDate } from './programLayout';

export type DatedGoal = TrainingGoal & { targetDate: string };

export const trekPhasesConsent = { trekPhases: 'agreed' as const };
export const trekPhasesOn = (settings: { trekPhases?: unknown } | undefined): boolean => settings?.trekPhases === 'agreed';

/** Your Akkoord on the next trek: one that ended before this day no longer counts. */
export function parseTrekPhasesFrom(raw: unknown): string | undefined {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : undefined;
}
export interface PhaseSettings { trekPhases?: unknown; trekPhasesFrom?: unknown }
/** The consent as a proposal of today carries it. Given earlier it stays as it is; new, a trek that is over no longer counts. */
export const trekPhasesAgreed = (settings: PhaseSettings | undefined, today: string): { trekPhases: 'agreed'; trekPhasesFrom?: string } =>
  (trekPhasesOn(settings) ? { ...trekPhasesConsent, trekPhasesFrom: parseTrekPhasesFrom(settings?.trekPhasesFrom) } : { ...trekPhasesConsent, trekPhasesFrom: today });

export const isTrek = (g: TrainingGoal): boolean => {
  const kind = goalKindOf(g);
  return kind === undefined || MOUNTAIN_KINDS.has(kind);
};

/** The active treks with a date that belong to the plan, besides the main goal. */
export function plannedTreks(goals: readonly TrainingGoal[], mainGoalId: string | undefined): DatedGoal[] {
  return goals.filter((g): g is DatedGoal => g.status === 'active' && !!g.targetDate && !planPassed(g) && g.id !== mainGoalId && isTrek(g) && isPlanned(g, mainGoalId));
}

/** The last day of a trek. */
export const trekEnd = (g: DatedGoal): string => addDays(g.targetDate, eventDays(g) - 1);

/** Days after a trek without hard training. */
export const trekRecoveryDays = goalRecoveryDays;

const RANK: Record<GoalPriority, number> = { top: 0, voortop: 1, verkenning: 2 };

/**
 * The trek the phases count back from. The label decides, and with the same label the last one: the phases then stay
 * where they are when an earlier trek is over. It keeps counting until you close it, or until your Akkoord on the next
 * trek (`trekPhasesFrom`), so nothing moves on its own day. A main goal goes first, and a Verkenning asks for no build-up.
 */
export function phaseTrek(goals: readonly TrainingGoal[], milestones: readonly Pick<GoalMilestone, 'goalId'>[], settings: PhaseSettings | undefined): DatedGoal | undefined {
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)));
  if (!trekPhasesOn(settings) || main?.status === 'active') return undefined;
  const label = (g: TrainingGoal) => effectivePriority(g, main?.id);
  const treks = plannedTreks(goals, main?.id).filter((g) => label(g) !== 'verkenning');
  const from = parseTrekPhasesFrom(settings?.trekPhasesFrom);
  const left = from ? treks.filter((g) => trekEnd(g) >= from) : treks;
  return (left.length > 0 ? left : treks)
    .sort((a, b) => RANK[label(a)] - RANK[label(b)] || b.targetDate.localeCompare(a.targetDate))[0];
}

/** The day the phases are counted back from, with whether the plan runs on after it. */
export function phaseDay(goals: TrainingGoal[], milestones: GoalMilestone[], today: string, settings: PhaseSettings & { afterMainGoal?: 'stop' | 'maintain' }): { day: string; runsOn: boolean } | undefined {
  const main = planLayoutDay(goals, milestones, today, settings.afterMainGoal);
  if (main) return { day: main, runsOn: false };
  const trek = phaseTrek(goals, milestones, settings);
  return trek && { day: trek.targetDate, runsOn: true };
}

/** The goal ahead that the phases count back from, for the screens that name it. */
export function phaseGoalAhead(goals: TrainingGoal[], milestones: GoalMilestone[], today: string, settings: PhaseSettings): { name: string; date: string } | undefined {
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)));
  const date = programAnchorDate(goals, milestones, today);
  if (main && date) return { name: main.name, date };
  const trek = phaseTrek(goals, milestones, settings);
  return trek && trek.targetDate > today ? { name: trek.name, date: trek.targetDate } : undefined;
}

/** The weight of the pack of that trek, in kg. */
export function phaseTrekPack(trek: TrainingGoal | undefined): number | undefined {
  const kg = trek && packWeightOf(trek.requirements);
  return kg !== undefined && Number.isFinite(kg) && kg > 0 ? kg : undefined;
}
