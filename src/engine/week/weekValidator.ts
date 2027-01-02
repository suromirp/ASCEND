// The week check: after every planning run, every week from today to the main goal is held against one list of rules.
// What you placed yourself (level 1) is reported and never changed. The repairs are in weekRepair.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, weekdayOf, weekdayInTextNL } from '../../utils/dates';
import { isSportLogSession, sportDayTemplate, sportLogDays } from '../history/sportDays';
import { conflictsOnTestDay, findHeavyConflicts, freshnessAt, isHardRun, isHeavyBeforeTest, isIntentionalBackToBack, isLegHeavyTemplate, isLooseLogSession, isTestOnly, looseLogId, sharedHeavyAxes, testRestHours, tooCloseBeforeTest } from '../planning/scheduler';
import { patternSlotOf } from '../planning/programLayout';
import { FATIGUE_THRESHOLDS } from '../body/legFatigue';
import { leaveDays, lightDays } from './leave';
import { DAY_CAUSE_TEXT, dayRules, recoveryState } from './dayRules';
import type { AfterGoalWindow } from '../running/afterGoalWindows';
import type { IllnessEpisode } from '../../models/illness';
import { templateSport } from '../history/sports';
import { sportOfLog } from '../history/sportOfLog';
import { hasRole, idHasRole, idIsTestOrRace, isTestOrRace } from '../planning/templateRoles';
import { isMinutesOff } from './timeBudget';
import { ownTurnBeside } from './twiceInWeek';
import { weekText } from '../../text/week';

// Who may touch a session. 0 is history: logged, or its day has passed. 1 is yours: you placed or moved it, or an
// accepted proposal did (a 'moved' session from before locks existed counts too). 2 is an anchor: a test or the race. 3
// is the system's, free to repair.
export type LockLevel = 0 | 1 | 2 | 3;

export function lockLevel(s: PlannedSession, logged: Set<string | undefined>, today: string): LockLevel {
  if (logged.has(s.id) || s.scheduledDate < today) return 0;
  if (s.lock || s.status === 'moved') return 1;
  if (idIsTestOrRace(s.templateId)) return 2;
  return 3;
}

export type CheckRule =
  // Nothing on or after the day of the main goal.
  | 'GOAL-DAY'
  // Nothing on a holiday day, and nothing but the walk on a trek day.
  | 'LEAVE-OFF'
  // The day before and after a trek stays light.
  | 'LEAVE-LIGHT'
  // A gym session that you or a proposal locked on a day without a gym. Reported for Week only.
  | 'NO-GYM'
  // A training you locked on a day you are ill (also a test or race), or a heavy one with a cold or while building back
  // up. Reported for Week only.
  | 'ILL'
  // The rest day stays free.
  | 'REST-DAY'
  // At most one hard run a day.
  | 'TWO-HARD-RUNS'
  // With a hard sport of your own in the week: at most 2 or 3 hard days over all sports.
  | 'HARD-DAYS'
  // On a test or race day nothing else hard. Strength after it only with the setting "Zware dingen op één dag".
  | 'TEST-DAY'
  // The day after a test or race: no hard run, and nothing heavy for the legs but strength.
  | 'AFTER-TEST'
  // The days of recovery after a goal: no hard training and no heavy leg strength.
  | 'AFTER-GOAL'
  // Heavy days for the same muscles far enough apart.
  | 'LEG-SPACING'
  // Fresh legs for a test or race, by the leg index.
  | 'TEST-FRESH'
  // A test at least 72 hours (or 48, by the setting) after the last heavy day for running or legs. Reported for Week
  // only.
  | 'TEST-REST'
  // One full long session a week.
  | 'ONE-LONG'
  // Full long sessions of two weeks at least four days apart. Reported for Week only.
  | 'LONG-APART'
  // The same training twice in a week, because you moved one to it from another week. Reported for Week only.
  | 'TWICE'
  // The same training twice on one day.
  | 'DUPLICATE'
  // More on a day than the time you have for it.
  | 'DAY-FULL'
  // A session belongs to the week of its date.
  | 'WEEK-START';

/** ASCEND_HEURISTIC(LONG-APART): two full long sessions stand at least this many days apart. No study tested the days
 * between two long runs, so this is a choice: a long run keeps the middle of its week free of a second one. */
const LONG_APART_DAYS = 4;

export interface Finding {
  rule: CheckRule;
  date: string;
  sessionIds: string[];
  // The session the rule would move or change, with its level.
  subjectId: string;
  level: LockLevel;
  message: string;
  // Caused by a sport you did that counts: never repaired by itself, only as a proposal with Akkoord, which lets the
  // repair move its subject through `mayMove`.
  fromSport?: true;
  // A sport is in the finding and its repair changes the length or kind of a training. Unless `sportChange` is 'auto',
  // that is only a proposal with Akkoord.
  sport?: { name: string; date: string };
  // HARD-DAYS only: how many hard days the week has, and the limit.
  hardDays?: { count: number; limit: number };
  // ILL only: 'ill' is a fever or stomach flu, 'ill_light' nose or throat and 'ramp' building back up. The last two
  // hold only what is heavy.
  illness?: 'ill' | 'ill_light' | 'ramp';
  // AFTER-GOAL only: the day is one of the rest days after a closing, with only a recovery training or a walk.
  afterRest?: true;
  // TEST-FRESH only: the leg index on the test day and the line it is held to.
  legIndex?: number;
  limit?: number;
  // TEST-REST only: the last heavy day before the test (a planned session or a log) and the hours asked for.
  rest?: { date: string; templateId: string; name: string; hours: number; limitHours: number };
  // LONG-APART only: the days of the two, a done one on the day it was done.
  longs?: { first: string; last: string };
}

export interface CheckInput {
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  // The first day a repair may move something to: tomorrow once the evening has started. Absent: today.
  placeFrom?: string;
  // The weekday of the rest day, 1 (Monday) to 7.
  restDay?: number;
  // The day of the main goal. The plan ends the day before.
  goalDay?: string;
  raceDays?: string[];
  // The recovery after a goal: `days` days after `date` without a hard training and without heavy leg strength. The
  // days come from the kind of the goal and its distance, never from its label. After a closing there is also
  // `restDays`: up to that day only a recovery training or a walk.
  afterGoals?: AfterGoalWindow[];
  program?: Program | null;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  // The weekday of each place in the week as it is now. A session that has to move tries its own place first.
  slotDays?: Map<string, number>;
  // The minutes a session is planned at, as Week shows them.
  minutesOf?: (session: PlannedSession, template: SessionTemplate) => number;
  // Check only up to this day, because a preview needs the weeks near and not the year.
  until?: string;
  // Periods of free days, holidays and treks.
  leave?: LeavePeriod[];
  // Only for ILL, together with `reportYours`. The planning run does not read it.
  illness?: IllnessEpisode[];
  // Rest after a trek: 'soft', the default, accepts the short version of a heavy leg day from 48 hours after it,
  // 'strict' keeps 72.
  trekRest?: 'soft' | 'strict';
  // A training that moves for a holiday or the light days of a trek: 'drop', the default, lets it go rather than put it
  // right before or after its own next time. 'shift' moves it to any day of the week that fits.
  leaveCrowding?: 'drop' | 'shift';
  // Report also what you or an accepted proposal locked. Off by default, so the planning run counts only what it may
  // repair.
  reportYours?: boolean;
  // Sessions with a lock of yours that the repair may change this time. Only for a proposal with Akkoord: the check
  // itself never touches what is yours.
  mayMove?: string[];
  // Changing the length after a sport: absent or 'propose' leaves a repair with a sport in its finding to a proposal
  // with Akkoord, 'auto' makes it.
  sportChange?: 'propose' | 'auto';
  // The rows as stored before this run (`weekRepair.ts#cameByItself`). Absent: everything may be repaired.
  stood?: ReadonlyMap<string, PlannedSession>;
}

/**
 * The days of a week with no training: a recovery walk counts as rest, a skipped session is gone and a logged
 * training counts. One notion for REST-DAY, Week and TEST-RETRY.
 */
export function freeDaysOfWeek(anyDay: string, sessions: PlannedSession[], logs: SessionLog[], templateById: Map<string, SessionTemplate>): string[] {
  const monday = mondayOfWeek(anyDay);
  const trains = (templateId: string) => templateById.get(templateId)?.type !== 'recovery';
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((day) =>
    !sessions.some((o) => o.status !== 'skipped' && o.scheduledDate === day && trains(o.templateId))
    && !logs.some((l) => l.completedDate === day && trains(l.templateId)));
}

const HORIZON_DAYS = 7 * 44;

export function context(input: CheckInput) {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  // The days you did a sport that counts, as fixed rows in the past with their own profile.
  const sportDays = sportLogDays(input.logs, byId, input.today);
  for (const t of sportDays.templates) byId.set(t.id, t);
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const until = [input.goalDay ? addDays(input.goalDay, -1) : addDays(input.today, HORIZON_DAYS), input.until].filter((d): d is string => !!d).sort()[0];
  // What the rules look at: open sessions from today until the goal.
  const open = (s: PlannedSession) => s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= input.today;
  return { byId, logged, until, open, sportDays: sportDays.sessions };
}

// The periods as the rules read them. A walking day of a trek is the trek itself, so the rest day, the time budget, the
// one long session a week and the spacing between its own days do not apply to it, and the check never moves it.
export function leaveContext(input: CheckInput, byId: Map<string, SessionTemplate>) {
  const days = leaveDays(input.leave);
  const light = lightDays(input.leave, days);
  const isWalk = (s: PlannedSession) => {
    const t = byId.get(s.templateId);
    return !!t && t.type === 'hiking' && templateSport(t) === 'hiking';
  };
  const inTrek = (s: PlannedSession) => days.get(s.scheduledDate)?.kind === 'trek' && isWalk(s);
  return { days, light, inTrek };
}

// The goal whose recovery a date falls in, the latest one before it, and which day after it this is. `rest` and `calm`
// are the rest days and the calm part after a closing. With `closing` there is no heavy leg strength in the whole
// recovery, not even in its short version.
interface AfterGoalDay { day: number; date: string; rest: boolean; calm: boolean; closing: boolean; trek: boolean; noun: string }
export function afterGoal(input: CheckInput, date: string): AfterGoalDay | undefined {
  let best: AfterGoalDay | undefined;
  for (const g of input.afterGoals ?? []) {
    const d = daysBetween(g.date, date);
    if (d >= 1 && d <= g.days && (best === undefined || d < best.day)) {
      best = { day: d, date: g.date, rest: g.restDays !== undefined && d <= g.restDays, calm: g.calmDays !== undefined && d <= g.calmDays, closing: g.restDays !== undefined, trek: !!g.blockWaits, noun: g.noun ?? 'wedstrijd' };
    }
  }
  return best;
}

function restRules(input: CheckInput) {
  const ranges = (input.afterGoals ?? []).filter((g) => g.restDays !== undefined).map((g) => ({ from: addDays(g.date, 1), noHardUntil: addDays(g.date, g.restDays!), until: addDays(g.date, g.days) }));
  return ranges.length ? dayRules({ today: input.today, ...recoveryState(ranges) }) : undefined;
}

export const day = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}-${Number(iso.slice(5, 7))}`;

// A fixed appointment is read with the profile of how hard it usually is: a match on Zwaar keeps the legs free for 72
// hours, a training on Pittig for 48.
function withFixedDays(input: CheckInput): CheckInput {
  if (!input.sessions.some((s) => s.fixed)) return input;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const extra = new Map<string, SessionTemplate>();
  const sessions = input.sessions.map((s) => {
    const base = s.fixed ? byId.get(s.templateId) : undefined;
    if (!s.fixed || !base || base.countedSport !== s.fixed.sport) return s;
    const tpl = sportDayTemplate(base, s.fixed.sport, s.fixed.intensity);
    extra.set(tpl.id, tpl);
    return { ...s, templateId: tpl.id };
  });
  return { ...input, sessions, templates: [...input.templates, ...extra.values()] };
}

/**
 * Hard days a week over all sports: 2 with four training days or fewer, 3 with more. Only in a week with a fixed
 * appointment on Zwaar, so a plan without a sport of your own is not touched by this rule.
 */
export function hardDayLimit(trainingDays: number): number {
  return trainingDays <= 4 ? 2 : 3;
}

// Which of the two is the subject when two heavy trainings clash on one day: strength first, then the kind, then the
// id.
function sameDayFirst(a: PlannedSession, b: PlannedSession, byId: Map<string, SessionTemplate>): boolean {
  const rank = (x: PlannedSession) => (byId.get(x.templateId)?.type === 'strength' ? 0 : 1);
  return (rank(a) - rank(b) || a.templateId.localeCompare(b.templateId) || (a.id < b.id ? -1 : 1)) < 0;
}

export function validateWeeks(rawInput: CheckInput, onlyWeeks?: Set<string>): Finding[] {
  const input = withFixedDays(rawInput);
  const { byId, logged, until, open, sportDays } = context(input);
  const level = (s: PlannedSession) => lockLevel(s, logged, input.today);
  const leave = leaveContext(input, byId);
  const findings: Finding[] = [];
  const active = input.sessions.filter(open).filter((s) => !onlyWeeks || onlyWeeks.has(mondayOfWeek(s.scheduledDate)));
  // In Week (`reportYours`) a past training without a log carries no load, because it did not happen. The planning run
  // reads the check without this option.
  const happened = (s: PlannedSession) => !input.reportYours || s.scheduledDate >= input.today || logged.has(s.id);
  const all = [...input.sessions.filter((s) => s.status !== 'skipped' && happened(s)), ...sportDays];
  const recentLogs = input.logs.filter((l) => daysBetween(l.completedDate, input.today) <= 56);
  // By date, so each rule looks at a few days instead of the whole plan.
  const index = (list: PlannedSession[]) => {
    const map = new Map<string, PlannedSession[]>();
    for (const s of list) map.set(s.scheduledDate, [...(map.get(s.scheduledDate) ?? []), s]);
    return map;
  };
  const allByDate = index(all);
  const openByDate = index(input.sessions.filter(open));
  const around = (date: string, days: number) => Array.from({ length: days * 2 + 1 }, (_, i) => allByDate.get(addDays(date, i - days)) ?? []).flat();
  const tpl = (s: PlannedSession) => byId.get(s.templateId);
  // Whether a session stands on the weekday of its own place in the pattern, or of the slot it fills. Unknown counts as
  // its own day.
  const onOwnDay = (x: PlannedSession, xt: SessionTemplate) => {
    const slot = patternSlotOf(x.templateId);
    const own = input.slotDays?.get(x.templateId) ?? input.slotDays?.get(slot) ?? xt.defaultDayOfWeek ?? byId.get(slot)?.defaultDayOfWeek;
    return own === undefined || isoWeekday(x.scheduledDate) === own;
  };
  const minutes = (s: PlannedSession) => { const t = tpl(s); return s.plannedMinutes ?? (t ? input.minutesOf?.(s, t) ?? t.durationVariants.full : 0); };
  const rules = input.reportYours ? dayRules({ today: input.today, leave: input.leave, illness: input.illness }) : undefined;
  const rest = restRules(input);
  const daySays = (s: PlannedSession, t: SessionTemplate) => {
    const v = rules?.may({ date: s.scheduledDate, step: 'place', template: t, session: s });
    return v && !v.ok ? v : undefined;
  };

  for (const s of active) {
    const t = tpl(s);
    if (!t) continue;
    const name = t.name;

    if (s.weekStartDate !== mondayOfWeek(s.scheduledDate)) {
      findings.push({ rule: 'WEEK-START', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} hoort bij een andere week.` });
    }
    if (input.goalDay && s.scheduledDate >= input.goalDay) {
      findings.push({ rule: 'GOAL-DAY', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} op of na de dag van je doel.` });
      continue;
    }
    if (s.scheduledDate > until) continue;

    // Reported on the session that has to go. What you locked yourself stays and is only reported.
    const leaveDay = leave.days.get(s.scheduledDate);
    if (leaveDay && (leaveDay.kind === 'off' || (leaveDay.kind === 'trek' && !leave.inTrek(s)))) {
      const where = leaveDay.kind === 'off' ? 'in je vakantie' : 'op een dag van je tocht';
      findings.push({ rule: 'LEAVE-OFF', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} staat ${where} (${day(s.scheduledDate)}).` });
      // A training you put there yourself stays, so what else holds for it, such as a fever, is said as well.
      if (!(input.reportYours && level(s) === 1)) continue;
    }
    // The planning leaves a training that you or a proposal locked, and Week always reports it. Illness goes first, and
    // then only ILL is reported. A test or race on a day with a fever is reported too, because it only moves with
    // Akkoord.
    const verdict = input.reportYours ? daySays(s, t) : undefined;
    const causes = verdict ? [verdict.cause, ...verdict.more.map((m) => m.cause)].filter((c) => c !== 'off' && c !== 'trek') : [];
    const said = causes.length > 0 ? { cause: causes[0], nogym: causes.includes('nogym') } : undefined;
    if (said && ((level(s) === 1 && (said.cause === 'ill' || said.cause === 'ill_light' || said.cause === 'ramp')) || (level(s) === 2 && said.cause === 'ill'))) {
      findings.push({ rule: 'ILL', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), illness: said.cause, message: `${name} op ${day(s.scheduledDate)} ${DAY_CAUSE_TEXT[said.cause].kept}.` });
    } else if (said && level(s) > 0 && said.nogym) {
      findings.push({ rule: 'NO-GYM', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} heeft de sportschool nodig (${day(s.scheduledDate)}).` });
    }
    // The day before and after a trek: nothing hard, nothing heavy for the legs.
    const lightDay = leave.light.get(s.scheduledDate);
    if (lightDay && !leave.inTrek(s) && t.type !== 'recovery' && (isHardRun(t) || isLegHeavyTemplate(t) || hasRole(t, 'long'))) {
      findings.push({ rule: 'LEAVE-LIGHT', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} ${lightDay.side === 'before' ? (lightDay.distance <= 1 ? 'de dag voor je tocht' : `${lightDay.distance} dagen voor je tocht`) : 'de dag na je tocht'} (${day(s.scheduledDate)}).` });
    }

    // The day the plan leaves empty. What you put there yourself is your choice, and Week speaks only when the week has
    // no empty day at all (weekConcerns.ts).
    if (input.restDay && t.type !== 'recovery' && !leave.inTrek(s) && isoWeekday(s.scheduledDate) === input.restDay && (level(s) >= 2 || (!!input.reportYours && level(s) === 1 && freeDaysOfWeek(s.scheduledDate, input.sessions, input.logs, byId).length === 0))) {
      findings.push({ rule: 'REST-DAY', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} staat op de dag die leeg blijft (${day(s.scheduledDate)}).` });
    }

    const sameDay = (openByDate.get(s.scheduledDate) ?? []).filter((o) => o.id !== s.id);
    // Two hard runs on one day: reported once, on the one that is easiest to move.
    if (isHardRun(t)) {
      for (const o of sameDay) {
        const ot = tpl(o);
        if (!ot || !isHardRun(ot) || o.id < s.id) continue;
        const subject = level(o) > level(s) ? o : s;
        findings.push({ rule: 'TWO-HARD-RUNS', date: s.scheduledDate, sessionIds: [s.id, o.id], subjectId: subject.id, level: level(subject), message: `Twee harde lopen op ${day(s.scheduledDate)}: ${name} en ${ot.name}.` });
      }
    }
    // More than your time for the day: reported once a day, on the session that is easiest to move. That is one of the
    // system's, and of those the one that is not on its own place in the week.
    const budget = input.dailyTimeBudget?.[weekdayOf(s.scheduledDate)];
    const counted = (o: PlannedSession) => tpl(o)?.type !== 'recovery';
    // On a free day or a trek day the time is yours, so the day has no budget.
    const timeIsFree = leaveDay?.kind === 'free' || leaveDay?.kind === 'trek';
    if (budget && !timeIsFree && counted(s) && sameDay.filter(counted).length > 0 && sameDay.filter(counted).every((o) => o.id > s.id)) {
      const dayList = [s, ...sameDay.filter(counted)];
      const total = dayList.reduce((n, o) => n + minutes(o), 0);
      const ceiling = budget.hardMaximumMinutes ?? budget.preferredMinutes + budget.softFlexMinutes;
      if (total > ceiling || input.sameDayPairingPreference === 'never' || (isMinutesOff(budget) && dayList.length > 2)) {
        const offSlot = (o: PlannedSession) => Number(input.slotDays?.get(patternSlotOf(o.templateId)) !== isoWeekday(o.scheduledDate));
        const subject = [...dayList].sort((a, b) => level(b) - level(a) || offSlot(b) - offSlot(a) || b.id.localeCompare(a.id))[0];
        findings.push({ rule: 'DAY-FULL', date: s.scheduledDate, sessionIds: dayList.map((o) => o.id), subjectId: subject.id, level: level(subject), message: isMinutesOff(budget) ? `${day(s.scheduledDate)} heeft ${dayList.length === 2 ? 'twee' : dayList.length} trainingen, ${input.sameDayPairingPreference === 'never' ? 'en dat wil je niet' : 'meer dan twee op een dag'}.` : `${day(s.scheduledDate)} is te vol: ${total} minuten, je hebt er ${ceiling}.` });
      }
    }
    if (sameDay.some((o) => o.templateId === s.templateId && o.id < s.id)) {
      findings.push({ rule: 'DUPLICATE', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} staat twee keer op ${day(s.scheduledDate)}.` });
    }

    const beside = input.reportYours ? ownTurnBeside(s, { sessions: input.sessions, logs: input.logs, templateById: byId, today: input.today, leave: input.leave, illness: input.illness }) : undefined;
    if (beside) findings.push({ rule: 'TWICE', date: s.scheduledDate, sessionIds: [s.id, beside.own.session.id], subjectId: s.id, level: level(s), message: weekText.twice.headline(name) });

    const testBefore = (allByDate.get(addDays(s.scheduledDate, -1)) ?? []).find((o) => idIsTestOrRace(o.templateId, byId));
    // The long training the day after in its short version is how the race block plans it: easy legs and not a second
    // effort.
    const shortLong = hasRole(t, 'long') && !!s.plannedMinutes && !!t.durationVariants.short && s.plannedMinutes <= t.durationVariants.short;
    // A trek is what you chose, so the day after a test the walk stays.
    if (testBefore && !shortLong && !leave.inTrek(s) && t.type !== 'strength' && t.type !== 'recovery' && (isHardRun(t) || isLegHeavyTemplate(t))) {
      findings.push({ rule: 'AFTER-TEST', date: s.scheduledDate, sessionIds: [s.id, testBefore.id], subjectId: s.id, level: level(s), message: `${name} de dag na de ${idHasRole(testBefore.templateId, 'race', byId) ? 'wedstrijd' : 'testloop'}.` });
    }

    // The recovery after a goal. Not the first day after a test or race, which AFTER-TEST has. The long training in its
    // short version is easy legs, and from the third day a short leg day can be too.
    const recovery = afterGoal(input, s.scheduledDate);
    // The rest days after a closing: only a recovery training or a walk.
    const restSays = recovery?.rest && !leave.inTrek(s) ? rest?.may({ date: s.scheduledDate, step: 'place', template: t }) : undefined;
    if (recovery && restSays && !restSays.ok && restSays.cause === 'recovery' && restSays.outcome === 'drop') {
      findings.push({ rule: 'AFTER-GOAL', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), afterRest: true, message: `${name} ${recovery.day} ${recovery.day === 1 ? 'dag' : 'dagen'} na je ${recovery.noun}, dan rust je (${day(s.scheduledDate)}).` });
    } else if (recovery && !leave.inTrek(s) && t.type !== 'recovery' && !(recovery.day === 1 && testBefore) && (isHardRun(t) || isLegHeavyTemplate(t))) {
      const lighter = !!s.plannedMinutes && !!t.durationVariants.short && s.plannedMinutes <= t.durationVariants.short;
      const easyLegs = lighter && (hasRole(t, 'long') || (t.type === 'strength' && recovery.day >= 3 && !recovery.calm && !recovery.closing));
      if (!easyLegs) {
        findings.push({ rule: 'AFTER-GOAL', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} ${recovery.day} ${recovery.day === 1 ? 'dag' : 'dagen'} na je ${recovery.noun}, je herstelt nog (${day(s.scheduledDate)}).` });
      }
    }

    // On the test or race day itself: reported on the other session.
    if (isTestOrRace(t)) {
      for (const o of sameDay) {
        const ot = tpl(o);
        if (!ot || !conflictsOnTestDay(ot)) continue;
        findings.push({ rule: 'TEST-DAY', date: s.scheduledDate, sessionIds: [o.id, s.id], subjectId: o.id, level: level(o), message: `${ot.name} op dezelfde dag als de ${hasRole(t, 'race') ? 'wedstrijd' : 'testloop'} (${day(s.scheduledDate)}).` });
      }
    }

    if (isTestOrRace(t)) {
      const limit = hasRole(t, 'race') ? FATIGUE_THRESHOLDS.race.doubt : FATIGUE_THRESHOLDS.test.fresh;
      const legIndex = freshnessAt(s.scheduledDate, around(s.scheduledDate, 52).filter((o) => o.id !== s.id), byId, recentLogs).index;
      if (legIndex > limit) {
        findings.push({ rule: 'TEST-FRESH', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), legIndex, limit, message: `${name} op ${day(s.scheduledDate)}: beenindex ${legIndex.toFixed(1).replace('.', ',')}, grens ${limit}.` });
      }
      // Rest before a test, only for Week (`reportYours`), so the planning run moves nothing for it. The heavy day is
      // the subject when it may still change, otherwise the test.
      if (input.reportYours && isTestOnly(t)) {
        const rest = lastHeavyBefore(s, around(s.scheduledDate, 3), input, byId, logged);
        // Only what the planning cannot put right itself: a heavy day that is yours, a proposal's or already done, or a
        // test that was locked in place. The race block keeps the system's own apart.
        const heavyLevel = rest?.session ? level(rest.session) : 0;
        if (rest && (heavyLevel <= 1 || level(s) === 1)) {
          const limitHours = testRestHours();
          const hours = daysBetween(rest.date, s.scheduledDate) * 24;
          const heavy = rest.session;
          const subject = heavy && level(heavy) !== 0 ? heavy : s;
          const heavyName = byId.get(rest.templateId)?.name ?? 'Training';
          findings.push({
            rule: 'TEST-REST', date: s.scheduledDate, sessionIds: heavy ? [heavy.id, s.id] : [s.id], subjectId: subject.id, level: level(subject),
            rest: { date: rest.date, templateId: rest.templateId, name: heavyName, hours, limitHours },
            message: `${heavyName} (${day(rest.date)}) ${hours} uur voor ${name} (${day(s.scheduledDate)}), liefst ${limitHours}.`,
          });
        }
      }
      continue;
    }

    // Heavy days for the same muscles: each pair once, with the later session as the subject unless only the earlier
    // one may be moved.
    for (const c of findHeavyConflicts(s.id, t, s.scheduledDate, around(s.scheduledDate, 4), byId, recentLogs)) {
      // TEST-FRESH and AFTER-TEST cover the test.
      if (idIsTestOrRace(c.templateId, byId)) continue;
      // Skip a pair only when the other side reports it, which needs that side to be open. Otherwise a logged leg day
      // on the day of a long run would stay unseen. The pseudo row of a loose log is in no list, so it is never
      // reported from the other side. On one day the order must not depend on a random id, or an accepted proposal
      // could be out of date.
      if (!isLooseLogSession(c.id) && open(c) && (c.scheduledDate > s.scheduledDate || (c.scheduledDate === s.scheduledDate && sameDayFirst(c, s, byId)))) continue;
      // The days of one trek follow each other on purpose.
      if (leave.inTrek(s) && leave.inTrek(c)) continue;
      // Soft rest after a trek: the short version of a heavy leg day may stand 48 hours after a walking day.
      if (input.trekRest !== 'strict' && leave.inTrek(c) && c.scheduledDate < s.scheduledDate && daysBetween(c.scheduledDate, s.scheduledDate) >= 2 && t.type === 'strength' && isLegHeavyTemplate(t) && !!t.durationVariants.short && s.plannedMinutes === t.durationVariants.short) continue;
      const subject = level(s) === 3 || level(c) !== 3 ? s : c;
      findings.push({ rule: 'LEG-SPACING', date: s.scheduledDate, sessionIds: [c.id, s.id], subjectId: subject.id, level: level(subject), message: `${tpl(c)?.name ?? 'Training'} (${day(c.scheduledDate)}) en ${name} (${day(s.scheduledDate)}) te dicht op elkaar.`, ...(isSportLogSession(c.id) ? { fromSport: true as const } : {}) });
    }
    // A pair that the program puts back to back on purpose, the hills and then the long run, is that only on its own
    // days of the week. Put elsewhere by you, it is two heavy leg days in a row: reported for Week and never repaired
    // by the planning run.
    if (input.reportYours) {
      for (const c of allByDate.get(addDays(s.scheduledDate, -1)) ?? []) {
        const ct = tpl(c);
        if (!ct || idIsTestOrRace(c.templateId, byId) || !isIntentionalBackToBack(ct, t) || !sharedHeavyAxes(ct, t).includes('lowerBodyLoad')) continue;
        if (leave.inTrek(s) || leave.inTrek(c) || (level(s) !== 1 && level(c) !== 1)) continue;
        if (onOwnDay(c, ct) && onOwnDay(s, t)) continue;
        if (findings.some((f) => f.rule === 'LEG-SPACING' && f.sessionIds.includes(c.id) && f.sessionIds.includes(s.id))) continue;
        const subject = level(s) === 3 || level(c) !== 3 ? s : c;
        findings.push({ rule: 'LEG-SPACING', date: s.scheduledDate, sessionIds: [c.id, s.id], subjectId: subject.id, level: level(subject), message: `${ct.name} (${day(c.scheduledDate)}) en ${name} (${day(s.scheduledDate)}) achter elkaar, buiten hun eigen dagen.` });
      }
    }
  }

  const hardWeeks = new Set(active.filter((s) => s.fixed?.intensity === 'high').map((s) => s.weekStartDate));
  for (const monday of hardWeeks) {
    const week = all.filter((s) => mondayOfWeek(s.scheduledDate) === monday);
    const isOutsideHard = (s: PlannedSession) => (s.fixed?.intensity === 'high') || (isSportLogSession(s.id) && !!tpl(s)?.countedSport && tpl(s)?.baseStressProfile?.intensity === 'high');
    const isOwnHard = (s: PlannedSession) => { const t = tpl(s); return !!t && !s.fixed && !isSportLogSession(s.id) && t.type !== 'recovery' && (isHardRun(t) || hasRole(t, 'hard_effort')); };
    const loggedDays = input.logs.filter((l) => mondayOfWeek(l.completedDate) === monday && byId.get(l.templateId)?.type !== 'recovery').map((l) => l.completedDate);
    const trainingDays = new Set([...week.filter((s) => tpl(s)?.type !== 'recovery').map((s) => s.scheduledDate), ...loggedDays]).size;
    const hardDays = new Set(week.filter((s) => isOutsideHard(s) || isOwnHard(s)).map((s) => s.scheduledDate));
    const limit = hardDayLimit(trainingDays);
    if (hardDays.size <= limit) continue;
    // The last hard training of ASCEND that may change, and never a test or race.
    const subject = week.filter((s) => isOwnHard(s) && open(s) && !isTestOrRace(tpl(s)!)).sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
    if (!subject) continue;
    // The earliest sport of the week names it, so the text is the same every time.
    const outside = week.filter(isOutsideHard).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id))[0];
    findings.push({ rule: 'HARD-DAYS', date: subject.scheduledDate, sessionIds: [outside.id, subject.id], subjectId: subject.id, level: level(subject), message: `${hardDays.size} harde dagen in de week van ${day(monday)}, grens ${limit}.`, sport: { name: tpl(outside)?.name ?? 'je sport', date: outside.scheduledDate }, hardDays: { count: hardDays.size, limit } });
  }

  const weeks = new Map<string, PlannedSession[]>();
  for (const s of active) if (idHasRole(s.templateId, 'long', byId) && !s.plannedMinutes && !leave.inTrek(s)) weeks.set(s.weekStartDate, [...(weeks.get(s.weekStartDate) ?? []), s]);
  for (const list of weeks.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const subject = sorted.find((s) => level(s) === 3 && s !== sorted[sorted.length - 1]) ?? sorted[0];
    // A sport template never has the role long, so this finding carries no `sport`.
    findings.push({ rule: 'ONE-LONG', date: subject.scheduledDate, sessionIds: list.map((s) => s.id), subjectId: subject.id, level: level(subject), message: `Twee volle lange trainingen in de week van ${day(mondayOfWeek(subject.scheduledDate))}.` });
  }

  // The same across the border of the week, where ONE-LONG does not look. Only for Week, so the planning run moves
  // nothing for it. A done one counts on the day it was done and only when it was a full one, also without a planned row.
  if (input.reportYours) {
    const logOf = new Map(input.logs.flatMap((l) => (l.plannedSessionId ? [[l.plannedSessionId, l] as const] : [])));
    const rowIds = new Set(input.sessions.map((s) => s.id));
    const isLong = (s: PlannedSession) => idHasRole(s.templateId, 'long', byId) && !s.plannedMinutes && !leave.inTrek(s);
    const wasFull = (l: SessionLog) => l.variant !== 'short' && l.variant !== 'minimum' && l.durationMinutes > (byId.get(l.templateId)?.durationVariants.short ?? 0);
    const longs = [
      ...all.filter(isLong).flatMap((s) => { const l = logOf.get(s.id); return !l ? [{ id: s.id, date: s.scheduledDate, done: false }] : wasFull(l) ? [{ id: s.id, date: l.completedDate, done: true }] : []; }),
      ...input.logs.filter((l) => (!l.plannedSessionId || !rowIds.has(l.plannedSessionId)) && idHasRole(l.templateId, 'long', byId) && wasFull(l) && leave.days.get(l.completedDate)?.kind !== 'trek').map((l) => ({ id: looseLogId(l.id), date: l.completedDate, done: true })),
    ];
    // The same run twice in the log, linked and as a loose import, is one long run.
    const doneDays = new Set<string>();
    const once = longs.filter((l) => !l.done || (!doneDays.has(l.date) && !!doneDays.add(l.date)));
    const seen = new Set<string>();
    for (const s of active) {
      if (!isLong(s) || s.scheduledDate > until) continue;
      const own = { id: s.id, date: s.scheduledDate, done: false };
      for (const o of once) {
        // Two in one week that both still come are ONE-LONG.
        if (o.id === s.id || Math.abs(daysBetween(o.date, own.date)) >= LONG_APART_DAYS || (!o.done && mondayOfWeek(o.date) === mondayOfWeek(own.date))) continue;
        const [first, last] = o.date < own.date ? [o, own] : [own, o];
        const pair = `${first.id},${last.id}`;
        if (seen.has(pair)) continue;
        seen.add(pair);
        const later = active.find((x) => x.id === last.id);
        const subject = later && level(later) !== 0 ? later : s;
        findings.push({ rule: 'LONG-APART', date: subject.scheduledDate, sessionIds: [first.id, last.id], subjectId: subject.id, level: level(subject), longs: { first: first.date, last: last.date }, message: weekText.longApart.headline });
      }
    }
  }
  return findings;
}

// The last heavy day for running or legs too close before a test: a planned session that still comes or is done, a
// sport you did that counts, or a log without a planned session. A past planned session without a log did not happen.
function lastHeavyBefore(test: PlannedSession, near: PlannedSession[], input: CheckInput, byId: Map<string, SessionTemplate>, logged: Set<string | undefined>): { date: string; templateId: string; session?: PlannedSession } | undefined {
  const heavy = (templateId: string) => { const t = byId.get(templateId); return !!t && isHeavyBeforeTest(t); };
  const sessionIds = new Set(input.sessions.map((o) => o.id));
  const fromPlan = near
    .filter((o) => o.id !== test.id && o.status !== 'skipped' && tooCloseBeforeTest(o.scheduledDate, test.scheduledDate) && heavy(o.templateId))
    .filter((o) => o.scheduledDate >= input.today || logged.has(o.id) || isSportLogSession(o.id))
    .map((o) => ({ date: o.scheduledDate, templateId: o.templateId, session: o }));
  const fromLogs = input.logs
    .filter((l) => (!l.plannedSessionId || !sessionIds.has(l.plannedSessionId)) && !sportOfLog(l).countedSport && tooCloseBeforeTest(l.completedDate, test.scheduledDate) && heavy(l.templateId))
    .map((l) => ({ date: l.completedDate, templateId: l.templateId, session: undefined }));
  return [...fromPlan, ...fromLogs].sort((a, b) => b.date.localeCompare(a.date) || Number(!a.session) - Number(!b.session))[0];
}
