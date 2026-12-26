// The offer of the calm days around a race or trek (calmGoalDays.ts) to a plan from before them. The rows come from the same
// calculation as the planning round, so what you see before you answer is what Akkoord does. Pure.

import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { racePrepText } from '../../text/racePrep';
import { eventDays, isRaceGoal } from '../goals/goalLabels';
import { addDays } from '../../utils/dates';
import { mainGoal } from '../goals/mainGoal';
import { planEndDay } from '../planning/programLayout';
import { previewBetween, withOldLengths, type PreviewMove } from '../planning/proposalPreview';
import { plannedMinutesOf } from '../planning/substitutions';
import { afterGoalWindows } from './afterGoalWindows';
import { calmGoalDaysConsent, calmGoalDaysOn, LONG_CAP_SHORT_RACE, shortRaceDays } from './calmGoalDays';
import { withCalmBefore } from './calmBeforeMain';
import { isMountainGoal } from './ladderRaces';
import { applyRaceBlocks, raceBlocks } from './raceBlock';
import type { RacePlan } from './raceBuildUpOffer';

export const GOAL_DAYS_ID = 'goal-days';

type Plan = Omit<RacePlan, 'sessions'> & { planned: readonly PlannedSession[] };

/** Whether one of these goals is a race or a trek that is new, or that gets another day, kind or label. */
export function goalDayChanges(changed: readonly TrainingGoal[], stored: readonly TrainingGoal[], today: string): boolean {
  const key = (g: TrainingGoal | undefined) => JSON.stringify([g?.targetDate, g?.status, g?.kind, g?.priority, g?.details]);
  return changed.some((g) => g.status === 'active' && !!g.targetDate && g.targetDate >= today && (isRaceGoal(g) || isMountainGoal(g)) && key(g) !== key(stored.find((s) => s.id === g.id)));
}

/** The sentences about the days that change: before a goal, after it, or both. In the first two days after one it is
 * after. A goal that is closed changes no training here, so only the active ones count. */
function dayLines(moves: readonly PreviewMove[], goals: readonly TrainingGoal[]): string[] {
  const days = goals.flatMap((g) => (g.status === 'active' && g.targetDate && (isRaceGoal(g) || isMountainGoal(g)) ? [{ first: g.targetDate, last: addDays(g.targetDate, eventDays(g) - 1) }] : []));
  const isAfter = (day: string) => days.some((g) => day > g.last && day <= addDays(g.last, 2)) || !days.some((g) => day <= g.first && day >= addDays(g.first, -7));
  const after = moves.map((m) => isAfter(m.to ?? m.from ?? ''));
  return [...(after.includes(false) ? [racePrepText.goalDays.before] : []), ...(after.includes(true) ? [racePrepText.goalDays.after] : [])];
}

/** What the consent changes: the trainings around your races and treks, and whether a long run gets shorter. Undefined when nothing does. */
export function goalDaysOffer({ settings, goals, milestones, today, program, templates, planned, logs = [] }: Plan): { moves: PreviewMove[]; lines: string[] } | undefined {
  if (calmGoalDaysOn(settings) || !program) return undefined;
  const mainId = mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
  const anchor = planEndDay([...goals], [...milestones], today, settings.afterMainGoal, settings);
  const done = new Set(logs.map((l) => l.plannedSessionId));
  const open = planned.filter((s) => s.scheduledDate >= today && s.status !== 'skipped' && !done.has(s.id));
  const roundWith = (consent: typeof settings) => {
    let n = 0;
    const { update } = applyRaceBlocks(open, raceBlocks([...goals], mainId, anchor, today, consent), [...templates], () => `offer${++n}`, withCalmBefore(program, goals, mainId, consent, today), [...planned],
      afterGoalWindows([...goals], mainId, anchor, today, consent), today);
    return new Map(update.map((s) => [s.id, s]));
  };
  const [was, now] = [roundWith(settings), roundWith({ ...settings, ...calmGoalDaysConsent })];
  const changed = open.filter((s) => JSON.stringify(now.get(s.id) ?? s) !== JSON.stringify(was.get(s.id) ?? s));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const moves = withOldLengths(previewBetween(changed, changed.map((s) => now.get(s.id) ?? s), [...templates], undefined, [], program).moves, changed, templates, program);
  const limit = shortRaceDays(goals, mainId, today);
  const longer = limit !== undefined && open.some((s) => {
    const t = byId.get(s.templateId);
    return !!t && t.id === 'tpl_long_run' && s.scheduledDate < limit.until && s.scheduledDate > (limit.after ?? '') && s.plannedMinutes === undefined && plannedMinutesOf(s, t, program) > LONG_CAP_SHORT_RACE;
  });
  const lines = [...dayLines(moves, goals), ...(longer ? [racePrepText.goalDays.longest(LONG_CAP_SHORT_RACE)] : [])];
  return lines.length > 0 ? { moves, lines } : undefined;
}
