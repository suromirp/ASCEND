// The longest run of every week up to a race, in the minutes Week shows, for a screen that draws the road to it. The
// rows of the plan reach only a few months; the weeks after them come from the same planning run carried further
// (horizonPlan.ts), so they are what that run will store when nothing else changes. Stores nothing. Pure.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { logDay, plannedByIdOf } from '../history/logDay';
import { loggedMinutes } from '../history/sessionStatus';
import { logSport, templateSport } from '../history/sports';
import { programEndDate } from '../planning/programLayout';
import { plannedMinutesOf, withDurationScope, withFixedMinutesOf, type DurationScope } from '../planning/substitutions';
import { hasRole } from '../planning/templateRoles';

const WALK_JOG: ReadonlySet<string> = new Set(['tpl_walk_jog', 'tpl_walk_jog_long']);

export interface RoadPlan {
  program: Program | null | undefined;
  templates: readonly SessionTemplate[];
  sessions: readonly PlannedSession[];
  /** The duration registers of this plan. Absent: those of now. */
  scope?: DurationScope;
}

export interface RoadWeek {
  monday: string;
  /** Null in a week without a run. */
  minutes: number | null;
  /** The day of that run. */
  date?: string;
  /** Walking and jogging in turn. */
  walkJog?: true;
}

export interface RunRoad {
  raceDate: string;
  /** From this week up to the week before the race, or up to the end of the plan when that comes first. */
  weeks: RoadWeek[];
  /** How many of them are in the plan itself. The rest is an expectation. */
  planned: number;
  /** The plan ends at another goal before the race. */
  stops: boolean;
}

export function longestRuns({ program, templates, sessions, scope }: RoadPlan): Map<string, RoadWeek> {
  const runs = new Map(templates.filter((t) => templateSport(t) === 'running' && !hasRole(t, 'race')).map((t) => [t.id, t]));
  const out = new Map<string, RoadWeek>();
  withDurationScope(scope, () => withFixedMinutesOf([...sessions], () => {
    for (const s of sessions) {
      const template = runs.get(s.templateId);
      if (!template || s.status === 'skipped') continue;
      const monday = mondayOfWeek(s.scheduledDate);
      const minutes = plannedMinutesOf(s, template, program);
      if (minutes > (out.get(monday)?.minutes ?? 0)) out.set(monday, { monday, minutes, date: s.scheduledDate, ...(WALK_JOG.has(template.id) ? { walkJog: true as const } : {}) });
    }
  }));
  return out;
}

/** How a road reads the plan and the log: which training is the longest of a week, and which log counts for it. */
export interface RoadReader<W extends RoadWeek> {
  longest: (plan: RoadPlan) => Map<string, W>;
  /** What a finished training adds to its week. Undefined for a sport that is not on this road. */
  done: (log: SessionLog, templateId: string | undefined) => Omit<W, keyof RoadWeek> & Pick<RoadWeek, 'walkJog'> | undefined;
}

/**
 * The week of today: what you did, and what is still to come. The minutes of a day that is over are worked out from the
 * program, so another goal would give a finished training another length. Only its log says how long it was.
 */
function thisWeek<W extends RoadWeek>(plan: RoadPlan, logs: readonly SessionLog[], today: string, { longest, done }: RoadReader<W>): W | RoadWeek {
  const monday = mondayOfWeek(today);
  const finished = new Set(logs.map((l) => l.plannedSessionId));
  const ahead = longest({ ...plan, sessions: plan.sessions.filter((s) => s.scheduledDate >= today && !finished.has(s.id)) }).get(monday);
  const planned = plannedByIdOf(plan.sessions);
  const templateOf = new Map(plan.sessions.map((s) => [s.id, s.templateId]));
  // A race is no step of the build-up, as on the planned side.
  const races = new Set(plan.templates.filter((t) => hasRole(t, 'race')).map((t) => t.id));
  let most: W | RoadWeek = ahead ?? { monday, minutes: null };
  for (const log of logs) {
    const date = logDay(log, planned);
    const minutes = loggedMinutes(log);
    if (date < monday || date > today || minutes === undefined || minutes <= (most.minutes ?? 0)) continue;
    const template = templateOf.get(log.plannedSessionId ?? '');
    if (template !== undefined && races.has(template)) continue;
    const more = done(log, template);
    if (more) most = { monday, minutes, date, ...more };
  }
  return most;
}

/** The weeks before the week of `day`. `further` is the same plan carried on past its rolling end; without it they stop where the rows stop. */
export function roadTo<W extends RoadWeek>(plan: RoadPlan, day: string, today: string, logs: readonly SessionLog[], reader: RoadReader<W>, further?: RoadPlan): { weeks: (W | RoadWeek)[]; planned: number; stops: boolean } | undefined {
  const lastWeek = mondayOfWeek(day);
  const first = mondayOfWeek(today);
  if (!plan.program || day < today) return undefined;
  const { planEnd } = plan.program;
  const rowsEnd = programEndDate(plan.program);
  const near = reader.longest(plan);
  const far = further && reader.longest(further);
  const weeks: (W | RoadWeek)[] = [];
  let planned = 0;
  for (let monday = first; monday < lastWeek && !(planEnd && monday >= planEnd); monday = addDays(monday, 7)) {
    const stored = monday < rowsEnd;
    const from = stored ? near : far;
    if (!from) break;
    weeks.push(monday === first ? thisWeek(plan, logs, today, reader) : from.get(monday) ?? { monday, minutes: null });
    if (stored) planned += 1;
  }
  // A main goal behind you that is not closed leaves no weeks at all, and that has to be said too.
  const stops = !!planEnd && day > planEnd;
  return stops || weeks.some((w) => w.minutes !== null) ? { weeks, planned, stops } : undefined;
}

/** What a finished run adds: whether it was walking and jogging in turn. */
export const doneRun = (log: SessionLog, templateId: string | undefined): Pick<RoadWeek, 'walkJog'> | undefined =>
  (logSport(log) !== 'running' ? undefined : WALK_JOG.has(templateId ?? '') ? { walkJog: true } : {});

export function runRoad(plan: RoadPlan, raceDate: string, today: string, logs: readonly SessionLog[], further?: RoadPlan): RunRoad | undefined {
  const road = roadTo(plan, raceDate, today, logs, { longest: longestRuns, done: doneRun }, further);
  return road && { raceDate, ...road };
}

/** How far the planning run is carried on, so the last week before the race is there. It lays out twelve weeks past the day it gets. */
export const carriedOnTo = (raceDate: string): string => addDays(mondayOfWeek(raceDate), -70);
