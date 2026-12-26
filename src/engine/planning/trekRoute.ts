// Your Akkoord on hikes that follow the route of your trek (AppSettings.trekRoute), and what that changes in a plan: for
// a proposal about the trek, and for the offer on Vandaag to a plan from before it. The lines are measured on the
// trainings of both plans, never on a prediction. Without the Akkoord a plan keeps its written hikes.
// Decision: ascend-admin/docs/decisions/2026-12-23-your-route-decides-the-hikes.md. Pure.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program, TrekDay } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { formatHoursMinutesNL } from '../../utils/dates';
import { kgLabel } from '../../utils/kg';
import { formatNumberNL } from '../../utils/number';
import { mainGoal } from '../goals/mainGoal';
import { effectivePriority, goalDetailsOf, goalKindOf } from '../goals/goalLabels';
import { packWeightOf, TENT_PACK_KG } from '../goals/gr5Profile';
import { dayPackKg, trekDemandOf, type TrekDemand } from '../goals/trekDay';
import { askedClimb } from '../running/ladderHikes';
import { progressionTarget } from './programProgression';
import { plannedMinutesOf, withDurationScope, type DurationScope } from './substitutions';
import { parseTrekPhasesFrom, phaseTrek, plannedTreks, trekEnd, type PhaseSettings } from './trekPhases';

export const trekRouteConsent = { trekRoute: 'agreed' as const };
export const trekRouteOn = (settings: { trekRoute?: unknown } | undefined): boolean => settings?.trekRoute === 'agreed';

/** The offer on Vandaag, once per trek. */
export const routeOfferId = (goalId: string): string => `trek-route:${goalId}`;

const HIKE = 'tpl_mountain_hike';
const DAY_ONE = 'tpl_hike_day_one';

const positiveKg = (kg: number | undefined) => (kg !== undefined && kg > 0 ? kg : undefined);

type Milestones = readonly Pick<GoalMilestone, 'goalId'>[];

export interface RouteTrek {
  /** The trek that asks the longest hike, and what a day of it is. */
  goal: TrainingGoal;
  demand: TrekDemand;
  /** What the hikes grow to: the most of every trek that counts. */
  hike: TrekDay;
  packKg?: number;
  /** Every trek that counts. */
  ids: string[];
}

/**
 * The trek the phases count back from, and each trek before it that asks for a build-up: the hikes before the first one
 * must still fit the first one. A later trek asks nothing yet. An earlier one counts until you close it, until
 * your Akkoord on the next trek (`trekPhasesFrom`), or until your Akkoord on going on past it (`passedDate`), so nothing
 * moves on its own day. Undefined while the route of one of
 * them is not filled in: the written plan then stays.
 */
export function routeTrek(goals: readonly TrainingGoal[], milestones: Milestones, settings: PhaseSettings | undefined): RouteTrek | undefined {
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)));
  const last = main && trekDemandOf(main) ? main : phaseTrek(goals, milestones, settings);
  if (!last) return undefined;
  const until = last.targetDate;
  const from = parseTrekPhasesFrom(settings?.trekPhasesFrom);
  const earlier = until ? plannedTreks(goals, main?.id).filter((g) => g.id !== last.id && !(from && trekEnd(g) < from) && g.targetDate <= until && effectivePriority(g, main?.id) !== 'verkenning') : [];
  const treks = [last, ...earlier].flatMap((goal) => { const demand = trekDemandOf(goal); return demand ? [{ goal, demand }] : []; });
  if (treks.length <= earlier.length) return undefined;
  const lead = [...treks].sort((a, b) => b.demand.hike.minutes - a.demand.hike.minutes || (b.demand.hike.metres ?? 0) - (a.demand.hike.metres ?? 0))[0];
  const most = (of: (d: TrekDay) => number | undefined) => Math.max(...treks.map((t) => of(t.demand.hike) ?? 0));
  // A climb you did not fill in is not zero.
  const metres = treks.some((t) => t.demand.hike.metres === undefined) ? 0 : most((h) => h.metres);
  const packs = treks.map(({ goal }) => positiveKg(packWeightOf(goal.requirements)) ?? dayPackKg(goal));
  // Beside another trek an empty pack counts as the tent pack the plan already takes for it.
  const packKg = treks.length === 1 ? packs[0] : Math.max(...packs.map((kg) => kg ?? TENT_PACK_KG));
  return { ...lead, hike: { minutes: most((h) => h.minutes), days: most((h) => h.days), ...(metres > 0 ? { metres } : {}) }, ...(packKg === undefined ? {} : { packKg }), ids: treks.map((t) => t.goal.id) };
}

/** What the planning run copies to the program. Empty without your Akkoord. */
export function routeOfPlan(goals: readonly TrainingGoal[], milestones: Milestones, settings: (PhaseSettings & { trekRoute?: unknown }) | undefined): { trekDay?: TrekDay; packKg?: number } {
  const trek = trekRouteOn(settings) ? routeTrek(goals, milestones, settings) : undefined;
  if (!trek) return {};
  return { trekDay: trek.hike, ...(trek.packKg === undefined ? {} : { packKg: trek.packKg }) };
}

/** Whether a mountain goal is new, or changes in what its route asks. `whole`: another pack, shelter, day or status counts too. */
function routeChanges(changed: readonly TrainingGoal[], stored: readonly TrainingGoal[], whole: boolean): boolean {
  const key = (g: TrainingGoal | undefined) => JSON.stringify([g && trekDemandOf(g), ...(whole && g ? [goalKindOf(g), packWeightOf(g.requirements), goalDetailsOf(g).packKg, g.targetDate, g.status] : [])]);
  return changed.some((g) => trekDemandOf(g) && key(g) !== key(stored.find((s) => s.id === g.id)));
}

/** What a proposal about a goal is asked with: the goals it brings, those of now, and which offers got "Liever niet". */
export interface RouteAsk {
  changed: readonly TrainingGoal[];
  stored: readonly TrainingGoal[];
  declined: (offerId: string) => boolean;
}

/** Whether a proposal about a goal brings your Akkoord on the route: only with a trek that is new or changes. After "Liever niet" only another route of a trek that counts asks again. */
export function bringsRoute(trek: RouteTrek | undefined, goals: readonly TrainingGoal[], { changed, stored, declined }: RouteAsk): boolean {
  if (!trek) return false;
  const no = goals.some((g) => declined(routeOfferId(g.id)));
  return routeChanges(no ? changed.filter((g) => trek.ids.includes(g.id)) : changed, stored, !no);
}

/** The rows without the first day of a hiking weekend, which a trek of one day does not have. */
export const withoutFirstDays = (sessions: readonly PlannedSession[]): PlannedSession[] => sessions.filter((s) => s.templateId !== DAY_ONE);

/** One side of a comparison: the plan as it stands, or as it becomes. */
export interface RoutePlan {
  program: Program | null | undefined;
  templates: readonly SessionTemplate[];
  sessions: readonly PlannedSession[];
  /** The duration registers of this side. Absent: those of now. */
  scope?: DurationScope;
}

export interface PlannedHike {
  id: string;
  date: string;
  /** The first day of a weekend of two. */
  first: boolean;
  minutes: number;
  metres: number;
  kg: number;
}

/** The hikes ahead, in the numbers Week shows. */
export function hikesAhead({ program, templates, sessions, scope }: RoutePlan, today: string): PlannedHike[] {
  const byId = new Map(templates.filter((t) => t.id === HIKE || t.id === DAY_ONE).map((t) => [t.id, t]));
  return withDurationScope(scope, () => sessions.flatMap((s) => {
    const t = byId.get(s.templateId);
    if (!t || s.status !== 'planned' || s.scheduledDate < today) return [];
    const step = progressionTarget(t, program, s.scheduledDate)?.step;
    const minutes = plannedMinutesOf(s, t, program);
    return [{
      id: s.id, date: s.scheduledDate, first: t.id === DAY_ONE, minutes,
      metres: askedClimb(t.id, step?.elevationGainM ?? t.outdoorTarget?.targetElevationM, minutes) ?? 0, kg: step?.backpackKg ?? t.outdoorTarget?.backpackWeightKg ?? 0,
    }];
  })).sort((a, b) => a.date.localeCompare(b.date));
}

export interface HikePeak { minutes: number; metres: number; kg: number }

/** The most of the hikes of one plan: the longest, the highest and the heaviest pack, each on a day of its own. */
export function hikePeak(hikes: readonly PlannedHike[]): HikePeak | undefined {
  if (hikes.length === 0) return undefined;
  const most = (of: keyof HikePeak) => Math.max(...hikes.map((h) => h[of]));
  return { minutes: most('minutes'), metres: most('metres'), kg: most('kg') };
}

/** Whether the hikes of a plan end longer or higher than those of another. */
export function growsFurther(than: readonly PlannedHike[] = [], hikes: readonly PlannedHike[] = []): boolean {
  const [was, now] = [hikePeak(than), hikePeak(hikes)];
  return !!now && (now.minutes > (was?.minutes ?? 0) || now.metres > (was?.metres ?? 0));
}

/** What the new plan does to the hikes ahead. Empty when they stay as they are. Without `trek` no route decides them any more. */
export function trekRouteLines(was: RoutePlan, now: RoutePlan, trek: RouteTrek | undefined, today: string): string[] {
  const [before, after] = [hikesAhead(was, today), hikesAhead(now, today)];
  const [old, next] = [hikePeak(before), hikePeak(after)];
  if (!next) return [];
  const rows = new Map(before.map((h) => [`${h.id} ${h.date} ${h.first}`, h]));
  const pairs = after.flatMap((h) => { const o = rows.get(`${h.id} ${h.date} ${h.first}`); return o ? [{ o, h }] : []; });
  const metres = pairs.filter(({ o, h }) => o.metres !== h.metres).length;
  const kg = pairs.filter(({ o, h }) => o.kg !== h.kg).length;
  const same = !!old && old.minutes === next.minutes && old.metres === next.metres && old.kg === next.kg;
  if (same && metres === 0 && kg === 0 && pairs.every(({ o, h }) => o.minutes === h.minutes)) return [];
  return inDutch(() => {
    const text = goalsText.trek.route;
    const height = (m: number) => `${formatNumberNL(m, 0)} m`;
    const measures = (p: HikePeak) => text.measures(formatHoursMinutesNL(p.minutes), height(p.metres), kgLabel(p.kg));
    const peak = text.peak(measures(next));
    const now = old && !same ? [text.now(measures(old))] : [];
    const counts = [...(metres > 0 ? [text.metres(metres)] : []), ...(kg > 0 ? [text.pack(kg)] : [])];
    if (!trek) return [peak, ...now, ...counts];
    const { dayMinutes, dayUp, dayDown, days } = trek.demand;
    // A flat day has no climb to name.
    const [up, down] = dayUp || dayDown ? [height(dayUp), height(dayDown)] : ['', ''];
    return [
      text.day(trek.goal.name, formatHoursMinutesNL(dayMinutes), up, down, days === 1),
      next.minutes < dayMinutes || next.metres < Math.max(dayUp, dayDown) ? `${peak} ${text.part}` : peak,
      ...now,
      ...(trek.packKg !== undefined && next.kg > trek.packKg ? [text.over(kgLabel(next.kg - trek.packKg), kgLabel(trek.packKg))] : []),
      ...(trek.hike.days === 1 && before.some((h) => h.first) && !after.some((h) => h.first) ? [text.oneDay] : []),
      ...counts,
    ];
  });
}
