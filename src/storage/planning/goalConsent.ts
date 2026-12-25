// The approvals a proposal carries besides the change itself, and what they change (horizonPlan.ts).

import { goalsAsStored } from '../../engine/goals/goalsAfter';
import { trekPhaseLines } from '../../engine/planning/planUpdateOffer';
import { trekPhasesAgreed, trekPhasesOn } from '../../engine/planning/trekPhases';
import { trekRouteOn } from '../../engine/planning/trekRoute';
import { bringsWalkBefore, mainTrekAhead, walkBeforeLines, walkBeforeMainConsent, walkBeforeMainOn } from '../../engine/planning/walkBeforeMain';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { calmGoalDaysConsent } from '../../engine/running/calmGoalDays';
import { goalDayChanges } from '../../engine/running/calmGoalDaysOffer';
import { raceBuildUpConsent, raceBuildUpOn } from '../../engine/running/raceBuildUp';
import { raceBuildUpLines, raceChanges, type RacePlan } from '../../engine/running/raceBuildUpOffer';
import { inDutch } from '../../text/language';
import { GoalMilestonesRepo, MetaRepo, SessionLogsRepo, SettingsRepo, TrainingGoalsRepo, type AppSettings } from '../core/database';
import type { HorizonChangeInput } from './horizonPlan';
import { routeConsentFor, type RouteLines } from './routeConsent';

// A proposal about a goal also carries the approval for the phases that count back from a trek, and says what that
// changes: when it is new, or when another trek counts from now on. The build-up around races goes the same way, but only
// when a running race is new or changes, or you agree to it, and so do the hikes that follow the route of a trek.
export async function goalConsentFor(input: HorizonChangeInput, today: string): Promise<{ settings: Partial<AppSettings>; trekLines: string[]; raceLines: (...plans: Pick<RacePlan, 'program' | 'templates' | 'sessions' | 'scope'>[]) => string[]; routeLines: RouteLines; walkLines: (was: readonly PlannedSession[], now: readonly PlannedSession[], templates: readonly SessionTemplate[]) => string[] }> {
  const aboutGoal = !!input.firstPlan || input.trigger === 'goal_created' || input.trigger === 'goal_changed';
  const settings = await SettingsRepo.get();
  // A trek that is closed, archived or paused, or that you leave behind for the next one, no longer asks anything of the hikes.
  const hikesFollow = trekRouteOn(input.settings) || ((!!input.goals || !!input.settings?.trekPhasesFrom) && trekRouteOn(settings));
  if (!aboutGoal && !raceBuildUpOn(input.settings) && !hikesFollow) return { settings: {}, trekLines: [], raceLines: () => [], routeLines: () => [], walkLines: () => [] };
  const [stored, storedMilestones, logs] = await Promise.all([TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SessionLogsRepo.getAll()]);
  const goals = goalsAsStored(stored, input.goals);
  const milestones = [...storedMilestones, ...(input.firstPlan?.milestones ?? [])];
  const now = !aboutGoal ? [] : trekPhaseLines({ settings, goals, milestones, today });
  const was = trekPhasesOn(settings) ? trekPhaseLines({ settings, goals: stored, milestones: storedMilestones, today }) : [];
  const merged = { ...settings, ...input.settings, ...raceBuildUpConsent };
  const races = aboutGoal ? raceChanges(input.goals ?? [], stored, today) : raceBuildUpOn(input.settings);
  // The calm days around a race or a trek too, also when that goal gets another day.
  const calms = aboutGoal && goalDayChanges(input.goals ?? [], stored, today);
  const treks = now.length > 0 ? trekPhasesAgreed(settings, today) : {};
  const route = await routeConsentFor({ aboutGoal, settings: { ...settings, ...input.settings, ...treks }, stored: settings, goals, milestones, changed: input.goals ?? [], storedGoals: stored, today });
  // The walk on the day before the main trek goes the same way: with a trek that is new, becomes the main goal or moves.
  const ahead = mainTrekAhead(goals, milestones, today);
  const answers = await MetaRepo.get<Record<string, { response?: string }>>('adviceResponses');
  const walks = aboutGoal && !walkBeforeMainOn(settings) && bringsWalkBefore(ahead, input.firstPlan ? undefined : mainTrekAhead(stored, storedMilestones, today), (id) => answers?.[id]?.response === 'declined');
  return {
    settings: { ...treks, ...route.settings, ...(walks ? walkBeforeMainConsent : {}), ...(races ? raceBuildUpConsent : {}), ...(races || calms ? calmGoalDaysConsent : {}) },
    trekLines: now.filter((line) => !was.includes(line)),
    routeLines: route.lines,
    // Also with an Akkoord from before: a trek that moves, or another trek that counts, can make the walk of a training.
    walkLines: (was, now, templates) => (walks || walkBeforeMainOn(settings) ? walkBeforeLines(ahead, was, now, templates) : []),
    // A first plan has no older one to compare with.
    raceLines: (then, next) => (!races || input.firstPlan ? [] : inDutch(() => raceBuildUpLines(
      { settings, goals: stored, milestones: storedMilestones, today, logs, ...then }, { settings: merged, goals, milestones, today, logs, ...next },
    ))),
  };
}
