// Repairs what the week check finds: only what the system planned (level 3), and only when the week is provably better
// after it: fewer findings and no new ones. A test or race (level 2) is never moved here, because where it goes is a
// trade-off for a proposal. For a fresh test only strength before it may change.

import { weekText } from '../../text/week';
import { hardRunApart } from '../running/hardRunApart';
import { isHike } from '../running/ladderHikes';
import { makeShort } from './madeShort';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, weekdayOf } from '../../utils/dates';
import { freshnessAt, hidesFlatWay, isHardRun, isLegHeavyTemplate, isWeekendBlockOn, isWeekendBlockPair, withWaysAsChosen } from '../planning/scheduler';
import { patternSlotOf } from '../planning/programLayout';
import { heavyBeforeFixedRace } from '../running/fixedRaceRows';
import { crowdsOwnNext } from './leaveSpacing';
import { dayTakes } from './openDays';
import { templateSport } from '../history/sports';
import { hasRole } from '../planning/templateRoles';
import { countedBudget, tooLongFor } from './timeBudget';
import { lockLevel, freeDaysOfWeek, context, leaveContext, afterGoal, day, validateWeeks } from './weekValidator';
import type { CheckRule, Finding, CheckInput } from './weekValidator';

const EASY_ID = 'tpl_easy_run';
// Shorter than this does not fill a day (own estimate).
const REAL_TRAINING_MIN = 20;

// A repair is made for a rule of the check, or by the leave step that puts a walk on a trek day or a free day.
type RepairRule = CheckRule | 'LEAVE-PLACE' | 'LEAVE-AROUND' | 'FIXED-SPORT' | 'KIND-AMOUNT';

export interface Repair {
  sessionId: string;
  rule: RepairRule;
  from: string;
  to: string;
  plannedMinutes?: number;
  removed?: boolean;
  // A session that the planning added.
  added?: boolean;
  // The training it became when the kind changed, for HARD-DAYS the easy run.
  templateId?: string;
  // A reason of its own in plain words, when the general one of the rule is too vague.
  reason?: string;
}

const SOFT_REST_REASON = 'Iets eerder dan gewenst na je tocht, daarom de korte versie.';

// Why a leg day next to a trek is let go: concrete, so it is clear that it is no mistake.
function legAndTrekReason(afterTrek: boolean): string {
  return afterTrek
    ? 'Te dicht na je tocht: na een bergtocht zit er 72 uur tot de volgende beendag, en deze week is er geen dag voor.'
    : 'Te dicht voor je tocht: tussen een beendag en je tocht zit 48 uur, en deze week is er geen dag voor.';
}

export interface RepairResult {
  // The whole list after the repair.
  sessions: PlannedSession[];
  repairs: Repair[];
  // What is left, by the way of training you chose: to tell, and to keep back an offer that makes it worse.
  remaining: Finding[];
  // The same without what only your choice makes heavier. Whatever moves a training on a finding reads this one, so
  // that choosing flat never does.
  toDecide: Finding[];
}

const MAX_ROUNDS = 60;
// A holiday or a trek can ask for a repair per session, so those get rounds of their own.
const ROUNDS_PER_LEAVE_FINDING = 2;
// The order repairs are tried in: first what the rest is judged on.
const RULE_ORDER: CheckRule[] = ['WEEK-START', 'DUPLICATE', 'TWICE', 'GOAL-DAY', 'LEAVE-OFF', 'LEAVE-LIGHT', 'ILL', 'NO-GYM', 'REST-DAY', 'TEST-DAY', 'DAY-FULL', 'AFTER-TEST', 'AFTER-GOAL', 'TWO-HARD-RUNS', 'HARD-DAYS', 'TEST-FRESH', 'TEST-REST', 'LEG-SPACING', 'ONE-LONG', 'LONG-APART'];
const key = (f: Finding) => `${f.rule}:${[...f.sessionIds].sort().join(',')}`;
/** Two findings with the same key are the same finding. */
export const findingKey = key;

/** What is left in these weeks. It is told by the version you chose, which can also weigh more: trainings on the flat do
 * not get the legs used to descending, so a real hill training after them counts heavier. What is fine with the flat
 * version needs no repair. */
export function findingsLeft(input: CheckInput): Pick<RepairResult, 'remaining' | 'toDecide'> {
  const all = validateWeeks(input);
  if (!hidesFlatWay(input.sessions)) return { remaining: all, toDecide: all };
  const chosen = withWaysAsChosen(() => validateWeeks(input));
  const keys = new Set(chosen.map(key));
  return { remaining: chosen, toDecide: all.filter((f) => keys.has(key(f))) };
}

// The two rules that read what you logged.
const READS_LOGS: readonly CheckRule[] = ['LEG-SPACING', 'TEST-FRESH'];
// The days before a test whose trainings still weigh on its leg index.
export const BEFORE_TEST_DAYS = 14;
const sameRow = (a: PlannedSession, b: PlannedSession) => a.scheduledDate === b.scheduledDate && a.templateId === b.templateId && a.plannedMinutes === b.plannedMinutes && a.status === b.status;
/** Whether every training of a finding still stands as it was stored, so that this run did not cause the finding. */
function stoodSo(f: Finding, sessions: readonly PlannedSession[], stood: ReadonlyMap<string, PlannedSession> | undefined): boolean {
  if (!stood || !READS_LOGS.includes(f.rule)) return false;
  const before = (s: PlannedSession) => f.rule === 'TEST-FRESH' && s.scheduledDate <= f.date && s.scheduledDate >= addDays(f.date, -BEFORE_TEST_DAYS);
  const now = sessions.filter((s) => f.sessionIds.includes(s.id) || before(s));
  const known = new Set(now.map((s) => s.id));
  return now.every((s) => { const was = stood.get(s.id); return !!was && sameRow(was, s); }) && ![...stood.values()].some((s) => before(s) && !known.has(s.id));
}

/** Whether a finding came by itself on a plan you agreed to: every training of it stands as stored. Tired legs before a
 * test grow with the days, so there that is enough. Two leg days too close count only when that is because of what you
 * did: with each log counted as it was planned, the finding is gone. Week asks what to do about it. */
function cameByItself(f: Finding, input: CheckInput): boolean {
  if (!stoodSo(f, input.sessions, input.stood)) return false;
  if (f.rule === 'TEST-FRESH') return true;
  const rows = new Map(input.sessions.map((s) => [s.id, s]));
  const templates = new Map(input.templates.map((t) => [t.id, t]));
  const logs = input.logs.flatMap((l) => {
    const row = rows.get(l.plannedSessionId ?? '');
    const template = row && templates.get(row.templateId);
    if (!row || !template) return [];
    const minutes = row.plannedMinutes ?? input.minutesOf?.(row, template) ?? l.durationMinutes;
    return [{ ...l, rpe: undefined, cardioData: undefined, outdoorData: undefined, workout: undefined, durationMinutes: minutes }];
  });
  return !validateWeeks({ ...input, logs }, new Set([mondayOfWeek(f.date)])).some((o) => key(o) === key(f));
}

export function repairWeeks(input: CheckInput): RepairResult {
  const { byId, logged, until } = context(input);
  const level = (s: PlannedSession) => lockLevel(s, logged, input.today);
  // AFTER-GOAL without a reason of its own takes the noun of that goal after a closing.
  const withNoun = (list: Repair[]): Repair[] => list.map((r) => {
    if (r.rule !== 'AFTER-GOAL' || r.reason) return r;
    const noun = afterGoal(input, r.from)?.noun;
    return noun && noun !== 'wedstrijd' ? { ...r, reason: REPAIR_REASON['AFTER-GOAL'].replace('je wedstrijd', `je ${noun}`) } : r;
  });
  // What the check may change: the system's own sessions, except a leg day that the race block swapped for a test or
  // tempo run (`raceBlock`). Moving that one here would make the two steps undo each other on every run.
  const leave = leaveContext(input, byId);
  // With a holiday or a trek in the plan, nothing is stacked on a day that has no time budget: a session that has to
  // move takes an empty day.
  const leaveActive = (input.leave?.length ?? 0) > 0;
  const yours = new Set(input.mayMove ?? []);
  const movable = (s: PlannedSession) => (level(s) === 3 || (level(s) === 1 && yours.has(s.id))) && !s.raceBlock && !leave.inTrek(s);
  let sessions = input.sessions;
  const repairs: Repair[] = [];
  const tried = new Set<string>();
  // While true, the rest after a trek counts the strict 72 hours: the first try before the soft one.
  let strictRest = false;

  // A change is only kept when the weeks around it are better: fewer findings, and none that was not there before. The
  // weeks as they are now are judged once, and every candidate against them.
  const judge = (dates: string[]) => {
    const weeks = new Set(dates.flatMap((d) => [-7, 0, 7].map((o) => mondayOfWeek(addDays(d, o)))));
    const before = validateWeeks({ ...input, ...(strictRest ? { trekRest: 'strict' as const } : {}), sessions }, weeks);
    const beforeKeys = new Set(before.map(key));
    // The same pair of heavy leg days can be reported before and after and still be worse, one day closer. A finding
    // that stays is no worse only when the days between did not shrink.
    const gapOf = (list: PlannedSession[], f: Finding) => {
      const days = f.sessionIds.map((id) => list.find((o) => o.id === id)?.scheduledDate).filter((d): d is string => !!d);
      return days.length === 2 ? Math.abs(daysBetween(days[0], days[1])) : Infinity;
    };
    const gapBefore = new Map(before.filter((f) => f.rule === 'LEG-SPACING').map((f) => [key(f), gapOf(sessions, f)]));
    // With a flat version you chose, the change may also bring no finding that the chosen version did not have, or a test
    // you accepted on fresh legs loses them through the repair of another rule.
    const keysAsChosen = (list: PlannedSession[]) => withWaysAsChosen(() => validateWeeks({ ...input, sessions: list }, weeks)).map(key);
    const chosenBefore = hidesFlatWay(sessions) ? new Set(keysAsChosen(sessions)) : undefined;
    return (changed: PlannedSession[]) => {
      const after = validateWeeks({ ...input, ...(strictRest ? { trekRest: 'strict' as const } : {}), sessions: changed }, weeks);
      return after.length < before.length && after.every((f) => beforeKeys.has(key(f)) && (f.rule !== 'LEG-SPACING' || gapOf(changed, f) >= (gapBefore.get(key(f)) ?? 0)))
        && (!chosenBefore || keysAsChosen(changed).every((k) => chosenBefore.has(k)));
    };
  };

  // A holiday day or a trek day takes nothing else. A free day neither: only the leave step puts a walk there, as a
  // proposal.
  const isBlockedDay = (d: string) => {
    const kind = leave.days.get(d)?.kind;
    return kind === 'off' || kind === 'trek' || kind === 'free';
  };

  // Another day in the same week: the nearest one that is better, and never the rest day, a race day, the past or the
  // goal. Without a time budget for that weekday only an empty day takes it, as in `dayHasRoomFor`.
  const hasRoom = (d: string, subject: PlannedSession) =>
    !!countedBudget(input.dailyTimeBudget, weekdayOf(d)) ||
    !sessions.some((o) => o.id !== subject.id && o.scheduledDate === d && o.status !== 'skipped' && byId.get(o.templateId)?.type !== 'recovery');
  // By the day you did it, not the day it was planned.
  const trainedOn = (d: string) =>
    input.logs.some((l) => l.completedDate === d && l.durationMinutes >= REAL_TRAINING_MIN && byId.get(l.templateId)?.type !== 'recovery');
  const strengthOn = (d: string, exceptId: string) =>
    input.logs.some((l) => l.completedDate === d && byId.get(l.templateId)?.type === 'strength') ||
    sessions.some((o) => o.id !== exceptId && o.scheduledDate === d && o.status !== 'skipped' && byId.get(o.templateId)?.type === 'strength');
  const crossesGoal = (t: SessionTemplate, from: string, to: string) => t.type !== 'recovery' && (input.afterGoals ?? []).some(({ date, noun }) => noun !== 'doel' && ((from > date && to < date) || (from < date && to > date)));
  const relocate = (subject: PlannedSession, rule: CheckRule, alsoCheck: string[] = [], plannedMinutes?: number): boolean => {
    const t = byId.get(subject.templateId);
    if (!t) return false;
    const monday = mondayOfWeek(subject.scheduledDate);
    const candidates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
      .filter((d) => d !== subject.scheduledDate && d >= (input.placeFrom ?? input.today) && d <= until && (!input.goalDay || d < input.goalDay) && !(input.raceDays ?? []).includes(d) && isoWeekday(d) !== input.restDay && dayTakes(d, t) && !isBlockedDay(d) && (!leaveActive || hasRoom(d, subject)))
      .sort((a, b) => Math.abs(daysBetween(subject.scheduledDate, a)) - Math.abs(daysBetween(subject.scheduledDate, b)) || a.localeCompare(b))
      .filter((d) => !heavyBeforeFixedRace(t, d, sessions))
      // Moving for a holiday or a trek: not right before or after its own next time, because then it goes.
      .filter((d) => !((rule === 'LEAVE-OFF' || rule === 'LEAVE-LIGHT') && input.leaveCrowding !== 'shift' && crowdsOwnNext(subject, d, sessions, byId)))
      // Never to a rest day after a closing, where it would be let go.
      .filter((d) => t.type === 'recovery' || !(input.afterGoals ?? []).some((g) => g.restDays !== undefined && daysBetween(g.date, d) >= 1 && daysBetween(g.date, d) <= g.restDays))
      // Never heavy leg strength to the two days after a race or a trek. The check itself leaves the first of them to the
      // rule after a test, and that one knows only runs and hikes.
      .filter((d) => !(t.type === 'strength' && isLegHeavyTemplate(t)) || !(input.afterGoals ?? []).some((g) => daysBetween(g.date, d) >= 1 && daysBetween(g.date, d) <= 2))
      // Nothing at all across the day of a race or trek: a training of the days
      // after it does not make the days before it heavier, and the other way round.
      .filter((d) => !crossesGoal(t, subject.scheduledDate, d))
      // A holiday never brings a hard run beside another one.
      .filter((d) => rule !== 'LEAVE-OFF' && rule !== 'LEAVE-LIGHT' || hardRunApart(d, subject, t, { plannedSessions: sessions, logs: input.logs, asOf: input.today }, byId))
      // Nor a long training closer to the race or trek it still recovers from.
      .filter((d) => !(hasRole(t, 'long') || isHike(t.id)) || d > subject.scheduledDate || !(input.afterGoals ?? []).some((g) => daysBetween(g.date, d) >= 1 && daysBetween(g.date, d) <= g.days))
      // Never a heavy or long training to a day on which you already trained, because what is done counts. An easy run
      // may stand there.
      .filter((d) => !(isLegHeavyTemplate(t) || isHardRun(t) || hasRole(t, 'long')) || !trainedOn(d))
      // Strength without heavy legs never joins other strength on one day. A leg day may, short and on purpose, to keep
      // its 48 hours.
      .filter((d) => t.type !== 'strength' || isLegHeavyTemplate(t) || !strengthOn(d, subject.id));
    // Its own place in the week first. A test goes where the easy run is.
    const slotDay = input.slotDays?.get(patternSlotOf(subject.templateId));
    if (slotDay) candidates.sort((a, b) => Number(isoWeekday(b) === slotDay) - Number(isoWeekday(a) === slotDay));
    // A long run or hike goes to a day with the time for it first; a day that is too short only when no other day helps.
    // A day without a set time has room only when it is empty, as in `dayHasTime`.
    if (hasRole(t, 'long') || isHike(t.id)) {
      const long = plannedMinutes ?? subject.plannedMinutes ?? input.minutesOf?.(subject, t) ?? t.durationVariants.full;
      const short = (d: string) => Number(tooLongFor(input.dailyTimeBudget, weekdayOf(d), long) || !hasRoom(d, subject));
      candidates.sort((a, b) => short(a) - short(b));
    }
    // Short for the test or race of `alsoCheck`, so it gets its own length back when that goes.
    const shorter = (s: PlannedSession) => (!plannedMinutes ? s : rule === 'TEST-FRESH' && alsoCheck[0] ? makeShort(s, plannedMinutes, alsoCheck[0], true) : { ...s, plannedMinutes });
    const better = judge([subject.scheduledDate, ...alsoCheck]);
    // Never the last free day of the week: when something of yours is on your rest day, that day is the rest the week
    // still has. Not in a week with a holiday, free days or a trek, where those days are the rest.
    const leaveWeek = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).some((d) => leave.days.has(d) || leave.light.has(d));
    const hadFree = !leaveWeek && freeDaysOfWeek(monday, sessions, input.logs, byId).length > 0;
    for (const d of candidates) {
      const moved = sessions.map((s) => (s.id === subject.id ? shorter({ ...s, scheduledDate: d, weekStartDate: monday }) : s));
      if (hadFree && t.type !== 'recovery' && freeDaysOfWeek(monday, moved, input.logs, byId).length === 0) continue;
      if (!better(moved)) continue;
      sessions = moved;
      repairs.push({ sessionId: subject.id, rule, from: subject.scheduledDate, to: d, ...(plannedMinutes ? { plannedMinutes } : {}) });
      return true;
    }
    return false;
  };

  // A hard training that the recovery made easy comes back when that recovery is no longer there, because the goal
  // moved, went, or the days passed. Only while it is still the system's own and still the easy run, otherwise only the
  // mark goes. History keeps its mark and is left exactly as it is.
  for (const marked of sessions.filter((s) => s.afterGoal && level(s) !== 0)) {
    const mark = marked.afterGoal!;
    const { afterGoal: _drop, ...plain } = marked;
    void _drop;
    const stillEasy = movable(marked) && marked.templateId === EASY_ID && marked.status === 'planned';
    if (!stillEasy || !byId.has(mark.templateId)) {
      sessions = sessions.map((s) => (s.id === marked.id ? plain : s));
      continue;
    }
    if (afterGoal(input, marked.scheduledDate)) continue;
    sessions = sessions.map((s) => (s.id === marked.id ? { ...plain, templateId: mark.templateId } : s));
    repairs.push({ sessionId: marked.id, rule: 'AFTER-GOAL', from: marked.scheduledDate, to: marked.scheduledDate, reason: 'je wedstrijd is verschoven of weg, daarom weer de harde training van eerst' });
  }

  const leaveFindings = !input.leave?.length ? 0 : validateWeeks(input).filter((f) => f.rule === 'LEAVE-OFF' || f.rule === 'LEAVE-LIGHT').length;
  const maxRounds = MAX_ROUNDS + leaveFindings * ROUNDS_PER_LEAVE_FINDING;
  for (let round = 0; round < maxRounds; round++) {
    const left = findingsLeft({ ...input, sessions });
    const findings = left.toDecide;
    const byIdNow = new Map(sessions.map((s) => [s.id, s]));
    // The system's own sessions, and a test or race made fresh by changing the system's strength before it, also a test
    // you placed yourself.
    const next = findings
      // What a sport you did causes is only changed through a proposal with Akkoord.
      .filter((f) => !f.fromSport || yours.has(f.subjectId))
      // A length or kind that changes because of a sport: through that proposal, unless the setting is 'auto'.
      .filter((f) => !f.sport || input.sportChange === 'auto' || yours.has(f.subjectId))
      // What came by itself on a plan you agreed to is asked in Week.
      .filter((f) => !cameByItself(f, { ...input, sessions }))
      // Without a gym, the step for that period converts the training and never the week check.
      .filter((f) => f.rule !== 'NO-GYM' && f.rule !== 'ILL')
      .filter((f) => (((f.level === 3 || (f.level === 1 && yours.has(f.subjectId))) && movable(byIdNow.get(f.subjectId)!)) || ((f.level === 1 || f.level === 2) && f.rule === 'TEST-FRESH' && !findings.some((o) => o !== f && o.subjectId === f.subjectId))) && !tried.has(key(f)))
      .sort((a, b) => RULE_ORDER.indexOf(a.rule) - RULE_ORDER.indexOf(b.rule) || a.date.localeCompare(b.date))[0];
    if (!next) return { sessions, repairs: withNoun(repairs), ...left };
    tried.add(key(next));
    const subject = sessions.find((s) => s.id === next.subjectId)!;
    const t = byId.get(subject.templateId);
    if (!t) continue;

    if (next.rule === 'WEEK-START') {
      sessions = sessions.map((s) => (s.id === subject.id ? { ...s, weekStartDate: mondayOfWeek(s.scheduledDate) } : s));
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate });
      continue;
    }
    // One hard day too many next to a fixed appointment on Zwaar: the hard run of ASCEND becomes an easy run.
    if (next.rule === 'HARD-DAYS') {
      if (t.type === 'strength' || templateSport(t) !== 'running' || !byId.has(EASY_ID)) continue;
      sessions = sessions.map((s) => (s.id === subject.id ? { ...s, templateId: EASY_ID } : s));
      const outside = byId.get(sessions.find((s) => s.id === next.sessionIds[0])?.templateId ?? '')?.name ?? 'je vaste afspraak';
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, templateId: EASY_ID, reason: `met ${outside.toLowerCase()} deze week past er een harde training minder, daarom een rustige loop` });
      continue;
    }
    if (next.rule === 'ONE-LONG') {
      const short = t.durationVariants.short;
      if (!short) continue;
      const others = sessions.filter((s) => s.id !== subject.id && next.sessionIds.includes(s.id)).map((s) => s.scheduledDate).sort();
      sessions = sessions.map((s) => (s.id === subject.id ? makeShort(s, short, others.at(-1) ?? s.scheduledDate) : s));
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, plannedMinutes: short });
      continue;
    }
    if (next.rule === 'LEAVE-OFF' || next.rule === 'LEAVE-LIGHT') {
      // To another day of that week where it fits, otherwise it is let go. A recovery day is not moved.
      if (t.type !== 'recovery' && relocate(subject, next.rule)) continue;
      sessions = sessions.filter((s) => s.id !== subject.id);
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true });
      continue;
    }
    if (next.rule === 'DUPLICATE' || next.rule === 'GOAL-DAY') {
      sessions = sessions.filter((s) => s.id !== subject.id);
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true });
      continue;
    }
    if (next.rule === 'AFTER-GOAL' && next.afterRest) {
      // A rest day after a closing: to another day of that week outside the rest, otherwise it goes. Strength goes at
      // once, because after a move it could end up on a day that already has strength.
      if (t.type !== 'strength' && relocate(subject, next.rule)) continue;
      sessions = sessions.filter((s) => s.id !== subject.id);
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: `je rust na je ${afterGoal(input, subject.scheduledDate)?.noun ?? 'doel'}` });
      continue;
    }
    if (next.rule === 'AFTER-GOAL') {
      // Heavy leg strength in the recovery after a closing is too heavy even when short, so it goes. The Akkoord on the
      // closing covers this.
      const window = afterGoal(input, subject.scheduledDate);
      const recovering = `je herstelt nog van je ${window?.noun}`;
      if (window?.closing && t.type === 'strength' && isLegHeavyTemplate(t)) {
        sessions = sessions.filter((s) => s.id !== subject.id);
        repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: recovering });
        continue;
      }
      // Another day of that week outside the recovery, otherwise lighter: the short version of a long training or a leg
      // day, or a hard run as an easy one. Never let go: what cannot be made light stays reported.
      if (relocate(subject, next.rule)) continue;
      // A build-up that is still below the short version stays below it.
      const short = t.durationVariants.short && Math.min(t.durationVariants.short, subject.plannedMinutes ?? input.minutesOf?.(subject, t) ?? Infinity);
      const canShort = !!short && subject.plannedMinutes !== short && (hasRole(t, 'long') || (t.type === 'strength' && isLegHeavyTemplate(t)));
      if (canShort) {
        const lighter = sessions.map((x) => (x.id === subject.id ? makeShort(x, short, window?.date ?? x.scheduledDate) : x));
        if (judge([subject.scheduledDate])(lighter)) {
          sessions = lighter;
          repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, plannedMinutes: short });
          continue;
        }
        if (relocate(subject, next.rule, [], short)) continue;
      }
      // Right after a trek the legs are not ready for it at all, and a week with the trek in it has no other day.
      if (window?.trek && t.type === 'strength' && isLegHeavyTemplate(t)) {
        sessions = sessions.filter((s) => s.id !== subject.id);
        repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: recovering });
        continue;
      }
      if (isHardRun(t) && t.id !== EASY_ID && byId.has(EASY_ID)) {
        // Marked, so the hard training comes back when the goal moves or goes.
        const mark = { templateId: subject.templateId, date: afterGoal(input, subject.scheduledDate)?.date ?? '' };
        const easy = sessions.map((x) => (x.id === subject.id ? { ...x, templateId: EASY_ID, ...(mark.date ? { afterGoal: mark } : {}) } : x));
        if (judge([subject.scheduledDate])(easy)) {
          sessions = easy;
          repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, reason: `je herstelt nog van je ${afterGoal(input, subject.scheduledDate)?.noun ?? 'wedstrijd'}, daarom een rustige loop in plaats van een harde training` });
        }
      }
      continue;
    }
    if (next.rule === 'TEST-FRESH') {
      // What weighs most before the test, of the system's sessions. A leg day goes short first, as the race block does
      // in a test week, and only then anything moves to another day.
      const recentLogs = input.logs.filter((l) => daysBetween(l.completedDate, input.today) <= 56);
      const result = freshnessAt(subject.scheduledDate, sessions.filter((o) => o.id !== subject.id && o.status !== 'skipped'), byId, recentLogs);
      for (const c of result.contributions) {
        const s = sessions.find((x) => x.id === c.id);
        const ct = s && byId.get(s.templateId);
        if (!s || !ct || c.logged || !movable(s) || ct.type !== 'strength') continue;
        const short = ct.durationVariants.short;
        if (isLegHeavyTemplate(ct) && short && s.plannedMinutes !== short) {
          // Marked, so it gets its own length back when the race or test goes.
          const shortened = sessions.map((x) => (x.id === s.id ? makeShort(x, short, subject.scheduledDate, true) : x));
          if (judge([s.scheduledDate, subject.scheduledDate])(shortened)) {
            sessions = shortened;
            repairs.push({ sessionId: s.id, rule: 'TEST-FRESH', from: s.scheduledDate, to: s.scheduledDate, plannedMinutes: short });
            break;
          }
        }
        if (relocate(s, 'TEST-FRESH', [subject.scheduledDate])) break;
        // Both: the short version on another day.
        if (isLegHeavyTemplate(ct) && short && s.plannedMinutes !== short && relocate(s, 'TEST-FRESH', [subject.scheduledDate], short)) break;
      }
      continue;
    }
    // With the weekend block off, the hills and the long run get 48 hours. The long run keeps its day: the hills look
    // for another one, and when that fails the finding stays for Week.
    if (next.rule === 'LEG-SPACING' && !isWeekendBlockOn() && hasRole(t, 'long')) {
      const partner = next.sessionIds.map((id) => sessions.find((o) => o.id === id)).find((o) => !!o && o.id !== subject.id);
      const pt = partner && byId.get(partner.templateId);
      if (partner && pt && isWeekendBlockPair(t, pt)) {
        if (movable(partner)) relocate(partner, next.rule);
        continue;
      }
    }
    if (relocate(subject, next.rule)) continue;
    // The days of a trek stay. A leg day of the system next to one first looks for a day 72 hours away, full and then
    // short. Then, unless the setting is strict, for the short version from 48 hours after the trek. Only when none of
    // that fits it is let go.
    const trekPartner = next.rule === 'LEG-SPACING' ? next.sessionIds.map((id) => sessions.find((o) => o.id === id)).find((o) => !!o && o.id !== subject.id && leave.inTrek(o)) : undefined;
    if (trekPartner) {
      const short = t.durationVariants.short;
      const canShort = t.type === 'strength' && isLegHeavyTemplate(t) && !!short && subject.plannedMinutes !== short;
      strictRest = true;
      const strictShort = canShort && relocate(subject, next.rule, [], short);
      strictRest = false;
      // A leg day that the trek shortened carries its mark, so removing the trek can put it back and the cleanup of leg
      // swaps leaves it alone.
      const periodId = leave.days.get(trekPartner.scheduledDate)?.period.id;
      const mark = (from: string) => {
        if (periodId) sessions = sessions.map((x) => (x.id === subject.id && !x.leave ? { ...x, leave: { periodId, role: 'moved' as const, from, shortened: true } } : x));
      };
      if (strictShort) { mark(subject.scheduledDate); continue; }
      if (canShort && input.trekRest !== 'strict') {
        const inPlace = sessions.map((x) => (x.id === subject.id ? { ...x, plannedMinutes: short } : x));
        if (judge([subject.scheduledDate])(inPlace)) {
          sessions = inPlace;
          mark(subject.scheduledDate);
          repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, plannedMinutes: short, reason: SOFT_REST_REASON });
          continue;
        }
        if (relocate(subject, next.rule, [], short)) {
          repairs[repairs.length - 1].reason = SOFT_REST_REASON;
          mark(subject.scheduledDate);
          continue;
        }
      }
      sessions = sessions.filter((s) => s.id !== subject.id);
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: legAndTrekReason(subject.scheduledDate > trekPartner.scheduledDate) });
    }
  }
  return { sessions, repairs: withNoun(repairs), ...findingsLeft({ ...input, sessions }) };
}

export const REPAIR_REASON: Record<RepairRule, string> = {
  'GOAL-DAY': 'niets op of na de dag van je doel',
  'LEAVE-OFF': 'je bent vrij of op tocht',
  'LEAVE-LIGHT': 'de dagen voor en na je tocht blijven licht',
  'NO-GYM': 'je zit zonder sportschool',
  'ILL': 'je bent ziek of bouwt op',
  'LEAVE-PLACE': 'past bij je vrije periode',
  'LEAVE-AROUND': 'het best rond je vakantie',
  'FIXED-SPORT': 'je vaste afspraak',
  'KIND-AMOUNT': 'hoeveel per soort',
  'REST-DAY': 'je rustdag blijft vrij',
  'TWO-HARD-RUNS': 'niet twee harde lopen op één dag',
  'HARD-DAYS': 'niet te veel harde dagen in een week',
  'TEST-DAY': 'niets zwaars op de dag van een test of wedstrijd',
  'AFTER-TEST': 'de dag na een test of wedstrijd niets zwaars',
  'AFTER-GOAL': 'je herstelt nog van je wedstrijd: niets hards en geen zware beenkracht',
  'LEG-SPACING': 'genoeg ruimte tussen dagen voor dezelfde spieren',
  'TEST-FRESH': 'frisse benen voor de test',
  'TEST-REST': 'genoeg rust voor de test',
  'ONE-LONG': 'één volle lange training per week',
  get 'LONG-APART'() { return weekText.longApart.reason; },
  'DUPLICATE': 'stond dubbel',
  'TWICE': 'stond die week al',
  'DAY-FULL': 'past in je tijd voor die dag',
  'WEEK-START': 'hoort bij de week van zijn datum',
};

export function describeRepair(r: Repair, name: string): string {
  const moved = r.from !== r.to ? `${day(r.from)} naar ${day(r.to)}` : '';
  const shorter = r.plannedMinutes ? `korter, ${r.plannedMinutes} minuten` : '';
  const what = r.added ? `erbij op ${day(r.to)}` : r.removed ? 'eruit' : [moved, shorter].filter(Boolean).join(', ') || 'aangepast';
  return `${name}: ${what} (${r.reason ?? REPAIR_REASON[r.rule]})`;
}

/** Only what you would notice: a moved, shortened or removed session. */
export const visibleRepair = (r: Repair) => r.rule !== 'WEEK-START';
