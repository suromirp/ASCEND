// The Akkoord on hikes that follow the route of your trek, when it rides along with a proposal about that trek
// (goalConsent.ts), and what the proposal says about it. A trek that is new, or whose route, pack, day or status
// changes brings it: a name, a label or another order does not. After "Liever niet" only another route asks again.

import type { TrainingGoal, GoalMilestone } from '../../models/goals';
import { bringsRoute, routeTrek, trekRouteConsent, trekRouteLines, trekRouteOn, type RoutePlan } from '../../engine/planning/trekRoute';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { MetaRepo, type AppSettings } from '../core/database';

interface RouteInput {
  aboutGoal: boolean;
  /** The settings with everything the proposal brings, and those of now. */
  settings: Partial<AppSettings>;
  stored: Partial<AppSettings>;
  goals: TrainingGoal[];
  milestones: GoalMilestone[];
  changed: TrainingGoal[];
  storedGoals: TrainingGoal[];
  today: string;
}

export type RouteLines = (was: RoutePlan, now: RoutePlan) => string[];

export async function routeConsentFor({ aboutGoal, settings, stored, goals, milestones, changed, storedGoals, today }: RouteInput): Promise<{ settings: Partial<AppSettings>; lines: RouteLines }> {
  const trek = routeTrek(goals, milestones, settings);
  // Already agreed, and no route decides the hikes any more: they still change, so the proposal still says so.
  if (!trek) return { settings: {}, lines: trekRouteOn(settings) ? (was, now) => (was.program?.trekDay ? trekRouteLines(was, now, undefined, today) : []) : () => [] };
  const answers = await MetaRepo.get<Record<string, { response?: string }>>('adviceResponses');
  const adds = aboutGoal && !trekRouteOn(stored) && bringsRoute(trek, goals, { changed, stored: storedGoals, declined: (id) => answers?.[id]?.response === 'declined' });
  const on = adds || trekRouteOn(settings);
  return { settings: adds ? trekRouteConsent : {}, lines: on ? (was, now) => trekRouteLines(was, now, trek, today) : () => [] };
}

/** The heading of a proposal in which no training moves and no length changes, only what a hike asks. */
export const sameDaysHikes = (): string => inDutch(() => goalsText.trek.route.sameDays);
