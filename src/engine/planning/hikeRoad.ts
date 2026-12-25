// The longest training of every week up to a trek, in the minutes Week shows, for a screen that draws the road to it: the
// hike, or the longest run in a week without one. The weeks after the rows of the plan are carried on as in runRoad.ts.
// Stores nothing. Pure.

import type { SessionLog } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { logSport } from '../history/sports';
import { doneRun, longestRuns, roadTo, type RoadPlan, type RoadWeek } from '../running/runRoad';
import type { LengthRow } from './changeCounts';
import { hikePeak, hikesAhead, type PlannedHike } from './trekRoute';

export interface HikeWeek extends RoadWeek {
  /** The hikes of that week. Absent when the longest training is a run. */
  hike?: { minutes: number; metres: number; kg: number; twoDays: boolean };
  /** The longest training was a hike you did already, which is not one of the plan. */
  walked?: true;
}

export interface HikeRoad {
  departure: string;
  /** From this week up to the week before you leave, or up to the end of the plan when that comes first. */
  weeks: HikeWeek[];
  /** How many of them are in the plan itself. The rest is an expectation. */
  planned: number;
  /** The plan ends at another goal before you leave. */
  stops: boolean;
}

function longestPerWeek(plan: RoadPlan, today: string): Map<string, HikeWeek> {
  const out: Map<string, HikeWeek> = longestRuns(plan);
  const hikes = new Map<string, PlannedHike[]>();
  for (const h of hikesAhead(plan, today)) {
    const monday = mondayOfWeek(h.date);
    hikes.set(monday, [...(hikes.get(monday) ?? []), h]);
  }
  for (const [monday, week] of hikes) {
    const longest = week.reduce((a, b) => (b.minutes > a.minutes ? b : a));
    const most = (of: 'metres' | 'kg') => Math.max(...week.map((h) => h[of]));
    out.set(monday, { monday, minutes: longest.minutes, date: longest.date, hike: { minutes: longest.minutes, metres: most('metres'), kg: most('kg'), twoDays: week.some((h) => h.first) } });
  }
  return out;
}

const done = (log: SessionLog, templateId: string | undefined) => (logSport(log) === 'hiking' ? { walked: true as const } : doneRun(log, templateId));

/** The plan without what you did already. */
function stillToDo(plan: RoadPlan, logs: readonly SessionLog[]): RoadPlan {
  const did = new Set(logs.map((l) => l.plannedSessionId));
  return { ...plan, sessions: plan.sessions.filter((s) => !did.has(s.id)) };
}

/** `further` is the same plan carried on past its rolling end; without it the road stops where the rows stop. */
export function hikeRoad(plan: RoadPlan, departure: string, today: string, logs: readonly SessionLog[], further?: RoadPlan): HikeRoad | undefined {
  const road = roadTo<HikeWeek>(plan, departure, today, logs, { longest: (p) => longestPerWeek(p, today), done }, further);
  if (!road) return undefined;
  // What you did this week never hides a hike that is still to come in it.
  const [first, ...rest] = road.weeks;
  const ahead = first && longestPerWeek(stillToDo(plan, logs), today).get(first.monday)?.hike;
  return { departure, ...road, weeks: ahead ? [{ ...first, hike: ahead }, ...rest] : road.weeks };
}

/** The hikes of a proposal that stay on their day and ask something else than now: longer, higher or another pack. */
export interface OtherHikes {
  rows: LengthRow[];
  /** The heaviest pack before and after, when it differs. */
  pack?: { was: number; now: number };
}

export function otherHikes(before: RoadPlan, after: RoadPlan, today: string, logs: readonly SessionLog[]): OtherHikes | undefined {
  const [was, now] = [hikesAhead(stillToDo(before, logs), today), hikesAhead(stillToDo(after, logs), today)];
  const old = new Map(was.map((h) => [h.id, h]));
  const rows = now.filter((h) => {
    const o = old.get(h.id);
    return o && o.date === h.date && (o.minutes !== h.minutes || o.metres !== h.metres || o.kg !== h.kg);
  }).map(({ id, date }) => ({ id, date }));
  if (rows.length === 0) return undefined;
  const [a, b] = [hikePeak(was)?.kg ?? 0, hikePeak(now)?.kg ?? 0];
  return { rows, ...(a === b ? {} : { pack: { was: a, now: b } }) };
}
