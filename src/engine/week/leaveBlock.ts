// What the planning puts on a period without a gym, a trek or free days. Taking trainings out of a holiday is the job
// of the week check. A second run finds the walks there and changes nothing. What is logged, past or locked by you
// never moves here.

import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { isBuildUpWeek } from './weekLoadChange';
import { leaveDays } from './leave';
import { lockLevel, validateWeeks, type CheckInput } from './weekValidator';
import { findingKey, type Repair } from './weekRepair';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { templateSport } from '../history/sports';
import { restWeekState } from './restWeek';
import { PHASE_BASE, PHASE_TAPER } from '../planning/programLayout';
import { hasRole, idHasRole, idIsTestOrRace } from '../planning/templateRoles';
import { applyNoGymDays } from '../forge/exercises/noGym';

const TREK_TEMPLATE_ID = 'tpl_mountain_hike';
const FREE_DAY_WALK_TEMPLATE_ID = 'tpl_ruck_walk';

export interface LeaveStepInput {
  // The input of the week check, without the sessions.
  check: Omit<CheckInput, 'sessions'>;
  newId: () => string;
  // Without hiking, a free day gets no extra walk.
  hikingEnabled?: boolean;
  // A knee or leg complaint of Matig or worse: no hill sprints in a period without a gym.
  legComplaint?: boolean;
}

export interface LeaveStepResult {
  sessions: PlannedSession[];
  repairs: Repair[];
}

const isHikingTemplate = (t: SessionTemplate | undefined): t is SessionTemplate => !!t && t.type === 'hiking' && templateSport(t) === 'hiking';

export function applyLeaveBlocks(all: PlannedSession[], input: LeaveStepInput): LeaveStepResult {
  const periods: LeavePeriod[] = input.check.leave ?? [];
  if (periods.length === 0) return { sessions: all, repairs: [] };
  const { today, goalDay, restDay, templates, logs, program } = input.check;
  const raceDays = new Set(input.check.raceDays ?? []);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const days = leaveDays(periods);
  // Without a gym goes first, because what it lets go is no longer in the way of a walk. The base phase, the taper,
  // a rest week and a beginner's build-up get gentle hills.
  const gentleWeek = (week: string) => {
    if (!program) return false;
    const position = resolveProgramWeek(program, week);
    if (!position) return false;
    if (position.phase.id === PHASE_BASE || position.phase.id === PHASE_TAPER || isBuildUpWeek(position, week)) return true;
    const rest = restWeekState(program, week, [], today);
    return rest.isRestWeek && !rest.skipped;
  };
  const noGym = applyNoGymDays({ sessions: all, days, today, placeFrom: input.check.placeFrom, goalDay, templates, logged, newId: input.newId, gentleWeek, legComplaint: input.legComplaint, restDay });
  let sessions = noGym.sessions;
  const repairs: Repair[] = [...noGym.repairs];

  const from = input.check.placeFrom ?? today;
  const usable = (date: string) => date >= from && (!goalDay || date < goalDay) && !raceDays.has(date);
  const open = (s: PlannedSession) => s.status !== 'skipped';
  const on = (date: string) => sessions.filter((s) => s.scheduledDate === date);
  const blocked = (date: string) => on(date).some((s) => idIsTestOrRace(s.templateId, byId) || logged.has(s.id));
  const isWalk = (s: PlannedSession) => isHikingTemplate(byId.get(s.templateId));
  const sorted = [...days.entries()].sort(([a], [b]) => a.localeCompare(b));

  // Every day of a trek gets a walk, unless that day already has one or you skipped or moved the walk of this trek.
  const mountainTemplate = byId.has(TREK_TEMPLATE_ID) ? TREK_TEMPLATE_ID : templates.find((t) => isHikingTemplate(t))?.id;
  // The terrain picks the kind of walk. Flat ground is an easy backpack walk with little descent; hills, mountains and
  // snow are the mountain hike, so its rest for the legs before and after counts. The backpack weight of a trek is only
  // information here, because sessions have no weight of their own.
  const trekTemplateFor = (period: LeavePeriod) =>
    period.trek?.terrain === 'flat_trail' && byId.has(FREE_DAY_WALK_TEMPLATE_ID) && isHikingTemplate(byId.get(FREE_DAY_WALK_TEMPLATE_ID)) ? FREE_DAY_WALK_TEMPLATE_ID : mountainTemplate;
  for (const [date, day] of sorted) {
    const trekTemplate = trekTemplateFor(day.period);
    if (day.kind !== 'trek' || !trekTemplate || !usable(date) || blocked(date)) continue;
    const served = sessions.some((s) =>
      (s.leave?.periodId === day.period.id && s.leave.role === 'placed' && (s.leave.from ?? s.scheduledDate) === date) ||
      (s.scheduledDate === date && open(s) && isWalk(s)));
    if (served) continue;
    const added: PlannedSession = {
      id: input.newId(), templateId: trekTemplate, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0,
      leave: { periodId: day.period.id, role: 'placed', from: date },
    };
    sessions = [...sessions, added];
    repairs.push({ sessionId: added.id, rule: 'LEAVE-PLACE', from: date, to: date, added: true });
  }

  // Free days get something once per week and period, only in a build week, and never on the rest day.
  const buildWeek = (week: string) => {
    if (!program) return true;
    const position = resolveProgramWeek(program, week);
    if (!position || position.phase.id === PHASE_TAPER) return false;
    const rest = restWeekState(program, week, [], today);
    return !rest.isRestWeek || rest.skipped;
  };
  // A placement stays only when the weeks around it get no new finding from the week check.
  const acceptable = (week: string, trial: PlannedSession[]) => {
    const weeks = new Set([-7, 0, 7].map((o) => addDays(week, o)));
    const before = validateWeeks({ ...input.check, sessions }, weeks);
    const known = new Set(before.map(findingKey));
    const after = validateWeeks({ ...input.check, sessions: trial }, weeks);
    return after.length <= before.length && after.every((f) => known.has(findingKey(f)));
  };
  // The easy walk takes no place next to a key day: a long training or a hike the day before or after, hard running or
  // heavy legs that day, or a test or race within two days.
  const keyDayNear = (date: string) =>
    [-2, -1, 0, 1, 2].some((o) => on(addDays(date, o)).some((s) => open(s) && idIsTestOrRace(s.templateId, byId))) ||
    [-1, 0, 1].some((o) => on(addDays(date, o)).some((s) => {
      const t = byId.get(s.templateId);
      return open(s) && !!t && (hasRole(t, 'long') || isWalk(s) || isHardRun(t) || (o === 0 && isLegHeavyTemplate(t)));
    }));

  const done = new Set<string>();
  for (const [date, day] of sorted) {
    if (day.kind !== 'free') continue;
    const week = mondayOfWeek(date);
    const slot = `${day.period.id}|${week}`;
    if (done.has(slot) || !usable(date) || isoWeekday(date) === restDay || blocked(date)) continue;
    const weekSessions = sessions.filter((s) => mondayOfWeek(s.scheduledDate) === week && open(s));
    const longOnFree = weekSessions.some((s) => idHasRole(s.templateId, 'long', byId) && !s.plannedMinutes && days.get(s.scheduledDate)?.kind === 'free');
    // This period already did something in this week, also when you moved or skipped it since.
    const placedHere = sessions.some((s) => s.leave?.periodId === day.period.id && (mondayOfWeek(s.scheduledDate) === week || (!!s.leave.from && mondayOfWeek(s.leave.from) === week)));
    if (longOnFree || placedHere || !buildWeek(week)) { done.add(slot); continue; }

    // First choice: the long training of the week moves here when it shares its own day with another training.
    const tight = weekSessions
      .filter((s) => idHasRole(s.templateId, 'long', byId) && !s.plannedMinutes && !s.raceBlock && lockLevel(s, logged, today) === 3 && s.scheduledDate !== date)
      .filter((s) => weekSessions.some((o) => o.id !== s.id && o.scheduledDate === s.scheduledDate && byId.get(o.templateId)?.type !== 'recovery'))
      .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
    if (tight) {
      const trial = sessions.map((s) => (s.id === tight.id ? { ...s, scheduledDate: date, weekStartDate: week, leave: { periodId: day.period.id, role: 'moved' as const, from: tight.scheduledDate } } : s));
      if (acceptable(week, trial)) {
        sessions = trial;
        repairs.push({ sessionId: tight.id, rule: 'LEAVE-PLACE', from: tight.scheduledDate, to: date });
        done.add(slot);
        continue;
      }
    }

    // Second choice: an easy backpack walk, when nothing heavy sits next to it.
    if (input.hikingEnabled === false || !byId.has(FREE_DAY_WALK_TEMPLATE_ID) || keyDayNear(date)) continue;
    const others = on(date).filter((s) => open(s) && byId.get(s.templateId)?.type !== 'strength' && byId.get(s.templateId)?.type !== 'recovery');
    if (others.length > 0) continue;
    const added: PlannedSession = {
      id: input.newId(), templateId: FREE_DAY_WALK_TEMPLATE_ID, scheduledDate: date, weekStartDate: week, status: 'planned', order: 0,
      leave: { periodId: day.period.id, role: 'placed', from: date },
    };
    if (acceptable(week, [...sessions, added])) {
      sessions = [...sessions, added];
      repairs.push({ sessionId: added.id, rule: 'LEAVE-PLACE', from: date, to: date, added: true });
      done.add(slot);
    }
  }
  return { sessions, repairs };
}
