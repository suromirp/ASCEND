// ASCEND — de weekcontrole. After every planning run, every week from today
// to the main goal is checked against one fixed list of rules
// (docs/onderzoek/Planning op een lijn.md, "De weekcontrole: de regels").
// The check itself only ever repairs what the system planned (level 3), and
// only when the week is demonstrably better after it: fewer findings and no
// new ones. A test or race (level 2) is never moved here: where it goes is a
// trade-off, so that is a proposal with options (rule TEST-MAKE-ROOM). For a
// fresh test the check may only shorten or move strength before it, never
// the long run, the hills or a hike. What you placed yourself (level 1) is
// your choice: reported, never changed.
//
// Pure: no React, no IndexedDB.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { LeavePeriod } from '../models/leave';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, weekdayOf, weekdayShortNL } from '../utils/dates';
import { isSportLogSession, sportDayTemplate, sportLogDays } from './sportDays';
import { conflictsOnTestDay, findHeavyConflicts, freshnessAt, isHardRun, isHeavyBeforeTest, isIntentionalBackToBack, isLegHeavyTemplate, isLooseLogSession, isTestOnly, isWeekendBlockOn, isWeekendBlockPair, sharedHeavyAxes, testRestHours, tooCloseBeforeTest } from './scheduler';
import { patternSlotOf } from './programLayout';
import { FATIGUE_THRESHOLDS } from './legFatigue';
import { leaveDays, lightDays } from './leave';
import { DAY_CAUSE_TEXT, dayRules, recoveryState } from './dayRules';
import type { AfterGoalWindow } from './raceBlock';
import type { IllnessEpisode } from '../models/illness';
import { crowdsOwnNext } from './leaveSpacing';
import { templateSport } from './sports';
import { sportOfLog } from './sportOfLog';
import { hasRole, idHasRole, idIsTestOrRace, isTestOrRace } from './templateRoles';
import { countedBudget, isMinutesOff } from './timeBudget';

// --- who may touch a session ------------------------------------------------------
// 0 history: logged, or its day has passed. 1 yours: you placed or moved it,
// or an accepted proposal did (a 'moved' session from before locks existed
// counts as yours too: when in doubt, leave it). 2 an anchor: a test or the
// race. 3 the system's: free to repair.
export type LockLevel = 0 | 1 | 2 | 3;

export function lockLevel(s: PlannedSession, logged: Set<string | undefined>, today: string): LockLevel {
  if (logged.has(s.id) || s.scheduledDate < today) return 0;
  if (s.lock || s.status === 'moved') return 1;
  if (idIsTestOrRace(s.templateId)) return 2;
  return 3;
}

// --- the rules --------------------------------------------------------------------
export type CheckRule =
  | 'GOAL-DAY' // nothing on or after the main goal's day
  | 'LEAVE-OFF' // nothing on a holiday day, nothing but the walk on a trek day (engine/leave.ts)
  | 'LEAVE-LIGHT' // the day before and after a trek stays light
  | 'NO-GYM' // a gym session you (or a proposal) fixed on a day without a gym; reported for Week only (engine/noGymGuard.ts)
  | 'ILL' // a training you fixed on a day you are ill (also a test or race), or a heavy one with a cold or while building back; reported for Week only (engine/dayRules.ts)
  | 'REST-DAY' // the rest day stays free
  | 'TWO-HARD-RUNS' // at most one hard run a day
  | 'HARD-DAYS' // with a hard sport of your own in the week: at most 2 or 3 hard days over all sports
  | 'TEST-DAY' // on a test or race day: nothing else hard, strength after it only with "Zware dingen op één dag"
  | 'AFTER-TEST' // the day after a test or race: no hard run, nothing heavy for the legs but strength
  | 'AFTER-GOAL' // the days of recovery after a goal (recoveryDaysFor of its kind): no hard training, no heavy leg strength
  | 'LEG-SPACING' // heavy days for the same muscles far enough apart
  | 'TEST-FRESH' // fresh legs for a test or race, by the leg index
  | 'TEST-REST' // a test at least 72 hours (or 48, the setting) after the last heavy day for running or legs; reported for Week only
  | 'ONE-LONG' // one full long session a week
  | 'DUPLICATE' // the same training twice on one day
  | 'DAY-FULL' // more on a day than the time you have for it
  | 'WEEK-START'; // a session belongs to the week of its date

export interface Finding {
  rule: CheckRule;
  date: string;
  sessionIds: string[];
  // The session the rule would move or change, with its level.
  subjectId: string;
  level: LockLevel;
  message: string;
  // Caused by a sport you did that counts (engine/sportDays.ts): never repaired by itself, only as a
  // proposal with Akkoord (weekFixProposal.ts), which lets the repair move its subject via `mayMove`.
  fromSport?: true;
  // A sport is in the finding (a fixed appointment or a logged sport day) and its repair changes the duration or the
  // kind of a training (HARD-DAYS): with Duur aanpassen na een sport on Eerst een voorstel (`sportChange`,
  // the advice) only as a proposal with Akkoord in Week, never by itself (docs/visie/Ontwerp Losse sport.md, Ontwerp 9).
  sport?: { name: string; date: string };
  // HARD-DAYS only: how many hard days the week has and the limit (hardDayLimit).
  hardDays?: { count: number; limit: number };
  // ILL only: which part of the illness holds the day (engine/dayRules.ts): ill (koorts, buikgriep), ill_light
  // (neus of keel, alleen zwaar) or ramp (opbouw na ziekte, alleen zwaar).
  illness?: 'ill' | 'ill_light' | 'ramp';
  // AFTER-GOAL only: the day is one of the rest days after a closing (only a recovery training or a walk).
  afterRest?: true;
  // TEST-FRESH only: the leg index on the test day and the line it is held to.
  legIndex?: number;
  limit?: number;
  // TEST-REST only: the last heavy day before the test (a planned session or a log) and the hours asked for.
  rest?: { date: string; templateId: string; name: string; hours: number; limitHours: number };
}

export interface CheckInput {
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  restDay?: number; // weekday 1 to 7 of the rest day
  goalDay?: string; // the main goal's day: the plan ends the day before
  raceDays?: string[];
  // The recovery after a goal that is in the plan (a race): `days` days after `date` without a hard
  // training and without heavy leg strength. The days come from the kind of the goal and its
  // distance, never from its label (data/goalKinds.ts#recoveryDaysFor).
  // After a closing (Doel afsluiten) also `restDays`: day 1 to that day only a recovery training or a walk
  // (engine/dayRules.ts, cause recovery), and the noun of the goal for the message (engine/raceBlock.ts#AfterGoalWindow).
  afterGoals?: AfterGoalWindow[];
  program?: Program | null;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  // The weekday of each place in the week as it is now (database.ts
  // #patternDays): a session that has to move tries its own place first.
  slotDays?: Map<string, number>;
  // The minutes a session is planned at (as Week shows them).
  minutesOf?: (session: PlannedSession, template: SessionTemplate) => number;
  // Check only up to this day (a preview needs the weeks near, not the year).
  until?: string;
  // Periods of free days, holidays and treks (models/leave.ts).
  leave?: LeavePeriod[];
  // Ziekmeldingen (settings.illnessEpisodes): alleen voor Let op (regel ILL, met `reportYours`); de ronde leest ze niet.
  illness?: IllnessEpisode[];
  // Rest after a tocht (Instellingen): 'soft' (default) accepts the short
  // version of a heavy leg day from 48 hours after a tocht, 'strict' keeps 72.
  trekRest?: 'soft' | 'strict';
  // A training that moves for a holiday or the light days of a tocht (LEAVE-OFF, LEAVE-LIGHT):
  // 'drop' (default, absent) lets it go rather than put it right before or after its own next
  // time (engine/leaveSpacing.ts); 'shift' moves it to any day of the week that fits, as before.
  leaveCrowding?: 'drop' | 'shift';
  // Report also a training on the rest day that you (or an accepted proposal) fixed in place, level 1.
  // Off by default: the planning run counts the same findings as before (engine/weekConcerns.ts sets it).
  reportYours?: boolean;
  // Ids of sessions with a lock of yours (level 1) that the repair may move or change this time. Only for
  // a proposal with Akkoord (engine/weekFixProposal.ts): the check itself never touches what is yours.
  mayMove?: string[];
  // Duur aanpassen na een sport (AppSettings.sportDurationChange): absent or 'propose' (the advice) leaves a repair with a
  // sport in its finding that changes duration or kind (Finding.sport) to a proposal with Akkoord; 'auto' makes it, said
  // in Planning bijgewerkt and kept in the record of the week check (storage/databaseHorizon.ts).
  sportChange?: 'propose' | 'auto';
}

// The days of a week with no training: a recovery walk counts as rest, a skipped session is gone and a
// logged training counts. One notion for the REST-DAY rule, Week and TEST-RETRY.
export function freeDaysOfWeek(anyDay: string, sessions: PlannedSession[], logs: SessionLog[], templateById: Map<string, SessionTemplate>): string[] {
  const monday = mondayOfWeek(anyDay);
  const trains = (templateId: string) => templateById.get(templateId)?.type !== 'recovery';
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((day) =>
    !sessions.some((o) => o.status !== 'skipped' && o.scheduledDate === day && trains(o.templateId))
    && !logs.some((l) => l.completedDate === day && trains(l.templateId)));
}

const HORIZON_DAYS = 7 * 44;
const EASY_ID = 'tpl_easy_run';

function context(input: CheckInput) {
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

// The leave periods as the rules read them. A walking day of a trek is a
// hiking session on a day of a trek: that is the trek itself, so the rest day,
// the time budget, the one-long-a-week rule and the spacing between its own
// days do not apply to it, and the check never moves it.
function leaveContext(input: CheckInput, byId: Map<string, SessionTemplate>) {
  const days = leaveDays(input.leave);
  const light = lightDays(input.leave, days);
  const isWalk = (s: PlannedSession) => {
    const t = byId.get(s.templateId);
    return !!t && t.type === 'hiking' && templateSport(t) === 'hiking';
  };
  const inTrek = (s: PlannedSession) => days.get(s.scheduledDate)?.kind === 'trek' && isWalk(s);
  return { days, light, inTrek };
}

// The goal whose recovery a date falls in (the latest one before it), and which day after it this is.
// `rest` and `calm`: the rest days and the calm part after a closing (Doel afsluiten 4.4). `closing`: the window comes
// from a closing; then no heavy leg strength in the whole recovery, also not in its short version (I-308).
type AfterGoalDay = { day: number; date: string; rest: boolean; calm: boolean; closing: boolean; noun: string };
function afterGoal(input: CheckInput, date: string): AfterGoalDay | undefined {
  let best: AfterGoalDay | undefined;
  for (const g of input.afterGoals ?? []) {
    const d = daysBetween(g.date, date);
    if (d >= 1 && d <= g.days && (best === undefined || d < best.day)) {
      best = { day: d, date: g.date, rest: g.restDays !== undefined && d <= g.restDays, calm: g.calmDays !== undefined && d <= g.calmDays, closing: g.restDays !== undefined, noun: g.noun ?? 'wedstrijd' };
    }
  }
  return best;
}

// The rest days after a closing, read through the one rule (engine/dayRules.ts, cause recovery, step place).
function restRules(input: CheckInput) {
  const ranges = (input.afterGoals ?? []).filter((g) => g.restDays !== undefined).map((g) => ({ from: addDays(g.date, 1), noHardUntil: addDays(g.date, g.restDays!), until: addDays(g.date, g.days) }));
  return ranges.length ? dayRules({ today: input.today, ...recoveryState(ranges) }) : undefined;
}

const day = (iso: string) => `${weekdayShortNL(iso).toLowerCase()} ${Number(iso.slice(8, 10))}-${Number(iso.slice(5, 7))}`;

// A fixed appointment (engine/fixedSports.ts) is read with the profile of how hard it usually is: a match
// on Zwaar keeps the legs free for 72 hours, a training on Pittig for 48.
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

// Hard days a week over all sports (docs/visie/Sporten die meetellen.md, 3.4): 2 with four training days or
// fewer, 3 with more. Only in a week with a fixed appointment on Zwaar: without one this rule does nothing,
// so a plan without a sport of your own gets exactly the check it had.
export function hardDayLimit(trainingDays: number): number {
  return trainingDays <= 4 ? 2 : 3;
}

// Of `a` voor `b` het onderwerp is als twee zware trainingen op dezelfde dag botsen: kracht eerst, dan de soort, dan het id.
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
  // In Week (`reportYours`) draagt een voorbije training zonder log geen belasting: hij is niet gebeurd, dus geen "1 dag
  // na Lange duurloop" naast een lange loop die niet gedaan is (eigenaar, 15 november; dezelfde opvatting als
  // lastHeavyBefore en het inhalen). De planningsronde zelf leest de controle zonder die optie en blijft zoals hij was.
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
  // The weekday a session has in the week pattern (its own place, or the place of the slot it fills).
  // Unknown: counted as its own day.
  const onOwnDay = (x: PlannedSession, xt: SessionTemplate) => {
    const slot = patternSlotOf(x.templateId);
    const own = input.slotDays?.get(x.templateId) ?? input.slotDays?.get(slot) ?? xt.defaultDayOfWeek ?? byId.get(slot)?.defaultDayOfWeek;
    return own === undefined || isoWeekday(x.scheduledDate) === own;
  };
  const minutes = (s: PlannedSession) => { const t = tpl(s); return s.plannedMinutes ?? (t ? input.minutesOf?.(s, t) ?? t.durationVariants.full : 0); };
  // Alleen voor Week (`reportYours`): de ene regel, één keer gemaakt.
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

    // A holiday day has no training, a trek day only its walk. Reported on
    // the session that has to go; what you locked yourself stays and is
    // reported only.
    const leaveDay = leave.days.get(s.scheduledDate);
    if (leaveDay && (leaveDay.kind === 'off' || (leaveDay.kind === 'trek' && !leave.inTrek(s)))) {
      const where = leaveDay.kind === 'off' ? 'in je vakantie' : 'op een dag van je tocht';
      findings.push({ rule: 'LEAVE-OFF', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} staat ${where} (${day(s.scheduledDate)}).` });
      continue;
    }
    // Ziek en zonder sportschool via de ene regel (engine/dayRules.ts, stap plaatsen). Een training die jij of een
    // voorstel vastzette laat de planning staan; Week zegt het altijd in Let op (eigenaar, 16 november, I-67). Ziek gaat
    // voor: dan alleen ILL. De planning zelf leest deze twee regels niet (docs/beslissingen/2026-11-15-zonder-sportschool-verplaatst.md).
    // Een test of wedstrijd (niveau 2) op een koortsdag staat er ook (I-74): ziek melden laat hem staan, want hij schuift
    // alleen met jouw Akkoord.
    const said = input.reportYours ? daySays(s, t) : undefined;
    if (said && ((level(s) === 1 && (said.cause === 'ill' || said.cause === 'ill_light' || said.cause === 'ramp')) || (level(s) === 2 && said.cause === 'ill'))) {
      findings.push({ rule: 'ILL', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), illness: said.cause, message: `${name} op ${day(s.scheduledDate)} ${DAY_CAUSE_TEXT[said.cause].kept}.` });
    } else if (said && level(s) > 0 && (said.cause === 'nogym' || said.more.some((m) => m.cause === 'nogym'))) {
      findings.push({ rule: 'NO-GYM', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} heeft de sportschool nodig (${day(s.scheduledDate)}).` });
    }
    // The day before and after a trek: nothing hard, nothing heavy for the legs.
    const lightDay = leave.light.get(s.scheduledDate);
    if (lightDay && !leave.inTrek(s) && t.type !== 'recovery' && (isHardRun(t) || isLegHeavyTemplate(t) || hasRole(t, 'long'))) {
      findings.push({ rule: 'LEAVE-LIGHT', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} ${lightDay.side === 'before' ? (lightDay.distance <= 1 ? 'de dag voor je tocht' : `${lightDay.distance} dagen voor je tocht`) : 'de dag na je tocht'} (${day(s.scheduledDate)}).` });
    }

    // The rest day stays free; what you put there yourself is your choice.
    if (input.restDay && t.type !== 'recovery' && !leave.inTrek(s) && isoWeekday(s.scheduledDate) === input.restDay && (level(s) >= 2 || (!!input.reportYours && level(s) === 1 && freeDaysOfWeek(s.scheduledDate, input.sessions, input.logs, byId).length === 0))) {
      findings.push({ rule: 'REST-DAY', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), message: `${name} staat op je rustdag (${day(s.scheduledDate)}).` });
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
    // The day over your time for it: reported once a day, on the session
    // that is easiest to move: the system's, and of those the one that is not
    // on its own place in the week.
    const budget = input.dailyTimeBudget?.[weekdayOf(s.scheduledDate)];
    const counted = (o: PlannedSession) => tpl(o)?.type !== 'recovery';
    // On a free day or a trek day the time is yours: no budget for the day.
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

    // The day after a test or race.
    const testBefore = (allByDate.get(addDays(s.scheduledDate, -1)) ?? []).find((o) => idIsTestOrRace(o.templateId, byId));
    // The long training the day after, in its short version, is how the race
    // block plans it: easy legs, not a second effort.
    const shortLong = hasRole(t, 'long') && !!s.plannedMinutes && !!t.durationVariants.short && s.plannedMinutes <= t.durationVariants.short;
    // A trek is what you chose: the day after a test the walk stays (the proposal says so).
    if (testBefore && !shortLong && !leave.inTrek(s) && t.type !== 'strength' && t.type !== 'recovery' && (isHardRun(t) || isLegHeavyTemplate(t))) {
      findings.push({ rule: 'AFTER-TEST', date: s.scheduledDate, sessionIds: [s.id, testBefore.id], subjectId: s.id, level: level(s), message: `${name} de dag na de ${idHasRole(testBefore.templateId, 'race', byId) ? 'wedstrijd' : 'testloop'}.` });
    }

    // The recovery after a goal: not the first day after a test or race (AFTER-TEST has that),
    // and not what the goal's own taper made short: the long training in its short version is
    // easy legs, and from the third day a short leg day is too.
    const recovery = afterGoal(input, s.scheduledDate);
    // The rest days after a closing: only a recovery training or a walk (dayRules says drop for anything else).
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

    // Fresh legs for a test or race.
    if (isTestOrRace(t)) {
      const limit = hasRole(t, 'race') ? FATIGUE_THRESHOLDS.race.doubt : FATIGUE_THRESHOLDS.test.fresh;
      const legIndex = freshnessAt(s.scheduledDate, around(s.scheduledDate, 52).filter((o) => o.id !== s.id), byId, recentLogs).index;
      if (legIndex > limit) {
        findings.push({ rule: 'TEST-FRESH', date: s.scheduledDate, sessionIds: [s.id], subjectId: s.id, level: level(s), legIndex, limit, message: `${name} op ${day(s.scheduledDate)}: beenindex ${legIndex.toFixed(1).replace('.', ',')}, grens ${limit}.` });
      }
      // Rest before a test: the last heavy day for running or legs too close before it. Only for Week (`reportYours`):
      // the planning itself reads the check without it, so it moves nothing by itself and planGolden.test.ts stays
      // (docs/beslissingen/2026-11-02-rust-voor-een-test.md). The heavy day is the subject when it may still change,
      // otherwise the test.
      if (input.reportYours && isTestOnly(t)) {
        const rest = lastHeavyBefore(s, around(s.scheduledDate, 3), input, byId, logged);
        // Only what the planning cannot put right itself: a heavy day that is yours, a proposal's or already done, or a
        // test you or a proposal fixed in place. The system's own the race block keeps apart (engine/raceBlock.ts).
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

    // Heavy days for the same muscles: each pair once, the later session as
    // the subject unless only the earlier one may be moved.
    for (const c of findHeavyConflicts(s.id, t, s.scheduledDate, around(s.scheduledDate, 4), byId, recentLogs)) {
      if (idIsTestOrRace(c.templateId, byId)) continue; // TEST-FRESH and AFTER-TEST cover the test
      // Twee op dezelfde dag: de kracht verschuift voor de loop, daarna op soort en pas dan op id, zodat het onderwerp
      // niet van een willekeurig id afhangt (anders was Akkoord op een afsluiting soms stale).
      // Alleen overslaan als het paar vanaf de andere kant gemeld wordt: dat kan alleen als die nog open is. Een gelogde
      // Benen A op dezelfde dag als een lange duurloop bleef anders onzichtbaar (I-353).
      // De pseudo-rij van een losse log staat in geen lijst en wordt dus nooit van de andere kant gemeld (I-400).
      if (!isLooseLogSession(c.id) && open(c) && (c.scheduledDate > s.scheduledDate || (c.scheduledDate === s.scheduledDate && sameDayFirst(c, s, byId)))) continue;
      if (leave.inTrek(s) && leave.inTrek(c)) continue; // the days of one trek follow each other on purpose
      // Soft rest after a tocht: the short version of a heavy leg day may stand 48 hours after a walking day of the tocht.
      if (input.trekRest !== 'strict' && leave.inTrek(c) && c.scheduledDate < s.scheduledDate && daysBetween(c.scheduledDate, s.scheduledDate) >= 2 && t.type === 'strength' && isLegHeavyTemplate(t) && !!t.durationVariants.short && s.plannedMinutes === t.durationVariants.short) continue;
      const subject = level(s) === 3 || level(c) !== 3 ? s : c;
      findings.push({ rule: 'LEG-SPACING', date: s.scheduledDate, sessionIds: [c.id, s.id], subjectId: subject.id, level: level(subject), message: `${tpl(c)?.name ?? 'Training'} (${day(c.scheduledDate)}) en ${name} (${day(s.scheduledDate)}) te dicht op elkaar.`, ...(isSportLogSession(c.id) ? { fromSport: true as const } : {}) });
    }
    // A pair the program puts back to back on purpose (pairingOverride: the hills, then the long run the next
    // day) is that only on its own days of the week. Put somewhere else by you, it is two heavy leg days in a
    // row: reported for Week (`reportYours`) so you see it, never repaired by the planning itself, which
    // reads the check without that option (docs/beslissingen/2026-11-02-testloop-en-zware-benen.md).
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

  // Hard days over all sports, only in a week with a fixed appointment on Zwaar.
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
    // The last hard training of ASCEND that may change; a test or race never.
    const subject = week.filter((s) => isOwnHard(s) && open(s) && !isTestOrRace(tpl(s)!)).sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
    if (!subject) continue;
    // The earliest sport of the week names it, the same one every time.
    const outside = week.filter(isOutsideHard).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id))[0];
    findings.push({ rule: 'HARD-DAYS', date: subject.scheduledDate, sessionIds: [outside.id, subject.id], subjectId: subject.id, level: level(subject), message: `${hardDays.size} harde dagen in de week van ${day(monday)}, grens ${limit}.`, sport: { name: tpl(outside)?.name ?? 'je sport', date: outside.scheduledDate }, hardDays: { count: hardDays.size, limit } });
  }

  // One full long session a week.
  const weeks = new Map<string, PlannedSession[]>();
  for (const s of active) if (idHasRole(s.templateId, 'long', byId) && !s.plannedMinutes && !leave.inTrek(s)) weeks.set(s.weekStartDate, [...(weeks.get(s.weekStartDate) ?? []), s]);
  for (const list of weeks.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const subject = sorted.find((s) => level(s) === 3 && s !== sorted[sorted.length - 1]) ?? sorted[0];
    // No sport here: a sport template never has the role long (engine/sportTemplate.ts), so ONE-LONG carries no `sport`.
    findings.push({ rule: 'ONE-LONG', date: subject.scheduledDate, sessionIds: list.map((s) => s.id), subjectId: subject.id, level: level(subject), message: `Twee volle lange trainingen in de week van ${day(mondayOfWeek(subject.scheduledDate))}.` });
  }
  return findings;
}

// The last heavy day for running or legs too close before a test (scheduler.ts#tooCloseBeforeTest): a planned
// session that is still to come or done, a sport you did that counts, or a log without a planned session of its
// own. A planned session in the past without a log did not happen and does not count.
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

// --- repairing what the system planned ----------------------------------------------
// A repair is made for a rule of the check, or by the leave step that puts a
// walk on a trek day or a free day (engine/leaveBlock.ts).
type RepairRule = CheckRule | 'LEAVE-PLACE' | 'LEAVE-AROUND' | 'FIXED-SPORT' | 'KIND-AMOUNT';

export interface Repair {
  sessionId: string;
  rule: RepairRule;
  from: string;
  to: string;
  plannedMinutes?: number;
  removed?: boolean;
  // A session the planning put on the plan (it was not there before).
  added?: boolean;
  // The training it became (HARD-DAYS: the easy run), when the kind changed.
  templateId?: string;
  // A reason of its own in plain words, when the rule's general one is too vague.
  reason?: string;
}

const SOFT_REST_REASON = 'Iets eerder dan gewenst na je tocht, daarom de korte versie.';

// Why a leg day next to a tocht is let go: concrete, so it is clear it is not a mistake.
function legAndTrekReason(afterTrek: boolean): string {
  return afterTrek
    ? 'Te dicht na je tocht: na een bergtocht zit er 72 uur tot de volgende zware beendag, en deze week is er geen dag voor.'
    : 'Te dicht voor je tocht: tussen een zware beendag en je tocht zit 48 uur, en deze week is er geen dag voor.';
}

export interface RepairResult {
  sessions: PlannedSession[]; // the whole list after repair
  repairs: Repair[];
  remaining: Finding[];
}

const MAX_ROUNDS = 60;
// A holiday or a trek can ask for a repair per session; those get their own rounds.
const ROUNDS_PER_LEAVE_FINDING = 2;
// The order repairs are tried in: what the rest are judged on first.
const RULE_ORDER: CheckRule[] = ['WEEK-START', 'DUPLICATE', 'GOAL-DAY', 'LEAVE-OFF', 'LEAVE-LIGHT', 'ILL', 'NO-GYM', 'REST-DAY', 'TEST-DAY', 'DAY-FULL', 'AFTER-TEST', 'AFTER-GOAL', 'TWO-HARD-RUNS', 'HARD-DAYS', 'TEST-FRESH', 'TEST-REST', 'LEG-SPACING', 'ONE-LONG'];
const key = (f: Finding) => `${f.rule}:${[...f.sessionIds].sort().join(',')}`;
// Two findings are the same finding when this is the same.
export const findingKey = key;

export function repairWeeks(input: CheckInput): RepairResult {
  const { byId, logged, until } = context(input);
  const level = (s: PlannedSession) => lockLevel(s, logged, input.today);
  // AFTER-GOAL zonder eigen reden: na een afsluiting het woord van dat doel (tocht, doel), anders blijft het wedstrijd.
  const withNoun = (list: Repair[]): Repair[] => list.map((r) => {
    if (r.rule !== 'AFTER-GOAL' || r.reason) return r;
    const noun = afterGoal(input, r.from)?.noun;
    return noun && noun !== 'wedstrijd' ? { ...r, reason: REPAIR_REASON['AFTER-GOAL'].replace('je wedstrijd', `je ${noun}`) } : r;
  });
  // What the check may change: the system's own sessions, except a leg day
  // the race block swapped for a test or tempo run (raceBlock marker). That
  // swap is the race block's to keep or undo; moving it here would make the
  // two steps undo each other on every run.
  const leave = leaveContext(input, byId);
  // With a holiday or a trek in the plan nothing is stacked on a day that
  // has no time budget: a session that has to move takes an empty day.
  const leaveActive = (input.leave?.length ?? 0) > 0;
  const yours = new Set(input.mayMove ?? []);
  const movable = (s: PlannedSession) => (level(s) === 3 || (level(s) === 1 && yours.has(s.id))) && !s.raceBlock && !leave.inTrek(s);
  let sessions = input.sessions;
  const repairs: Repair[] = [];
  const tried = new Set<string>();
  // While true the rest after a tocht counts the strict 72 hours (the first try before the soft one).
  let strictRest = false;

  // A change is only kept when the weeks around it are better: fewer
  // findings, and none that wasn't there before. The weeks as they are now
  // are judged once, every candidate against them.
  const judge = (dates: string[]) => {
    const weeks = new Set(dates.flatMap((d) => [-7, 0, 7].map((o) => mondayOfWeek(addDays(d, o)))));
    const before = validateWeeks({ ...input, ...(strictRest ? { trekRest: 'strict' as const } : {}), sessions }, weeks);
    const beforeKeys = new Set(before.map(key));
    // The same pair of heavy leg days can be reported before and after, and still be worse: one day
    // closer, or on one day. A finding that stays counts only when the days between did not shrink.
    const gapOf = (list: PlannedSession[], f: Finding) => {
      const days = f.sessionIds.map((id) => list.find((o) => o.id === id)?.scheduledDate).filter((d): d is string => !!d);
      return days.length === 2 ? Math.abs(daysBetween(days[0], days[1])) : Infinity;
    };
    const gapBefore = new Map(before.filter((f) => f.rule === 'LEG-SPACING').map((f) => [key(f), gapOf(sessions, f)]));
    return (changed: PlannedSession[]) => {
      const after = validateWeeks({ ...input, ...(strictRest ? { trekRest: 'strict' as const } : {}), sessions: changed }, weeks);
      return after.length < before.length && after.every((f) => beforeKeys.has(key(f)) && (f.rule !== 'LEG-SPACING' || gapOf(changed, f) >= (gapBefore.get(key(f)) ?? 0)));
    };
  };

  // A holiday day or a trek day takes nothing else. A free day you set yourself neither: the repair never moves
  // a session onto it (I-463); the leave step puts a walk there, as a proposal.
  const isBlockedDay = (d: string) => {
    const kind = leave.days.get(d)?.kind;
    return kind === 'off' || kind === 'trek' || kind === 'free';
  };

  // Another day in the same week for a session of the system: the nearest
  // one that is better. Never the rest day, a race day, the past or the goal.
  // Without a time budget for that weekday only an empty day takes a session
  // that had to leave its own day (the same as engine/scheduler.ts#dayHasRoomFor).
  const hasRoom = (d: string, subject: PlannedSession) =>
    !!countedBudget(input.dailyTimeBudget, weekdayOf(d)) ||
    !sessions.some((o) => o.id !== subject.id && o.scheduledDate === d && o.status !== 'skipped' && byId.get(o.templateId)?.type !== 'recovery');
  const isLegStrength = (templateId: string) => { const x = byId.get(templateId); return !!x && x.type === 'strength' && isLegHeavyTemplate(x); };
  const loggedLegStrengthOn = (d: string) =>
    input.logs.some((l) => l.completedDate === d && isLegStrength(l.templateId)) ||
    sessions.some((o) => o.scheduledDate === d && logged.has(o.id) && isLegStrength(o.templateId));
  const strengthOn = (d: string, exceptId: string) =>
    input.logs.some((l) => l.completedDate === d && byId.get(l.templateId)?.type === 'strength') ||
    sessions.some((o) => o.id !== exceptId && o.scheduledDate === d && o.status !== 'skipped' && byId.get(o.templateId)?.type === 'strength');
  const relocate = (subject: PlannedSession, rule: CheckRule, alsoCheck: string[] = [], plannedMinutes?: number): boolean => {
    const t = byId.get(subject.templateId);
    if (!t) return false;
    const monday = mondayOfWeek(subject.scheduledDate);
    const candidates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
      .filter((d) => d !== subject.scheduledDate && d >= input.today && d <= until && (!input.goalDay || d < input.goalDay) && !(input.raceDays ?? []).includes(d) && isoWeekday(d) !== input.restDay && !isBlockedDay(d) && (!leaveActive || hasRoom(d, subject)))
      .sort((a, b) => Math.abs(daysBetween(subject.scheduledDate, a)) - Math.abs(daysBetween(subject.scheduledDate, b)) || a.localeCompare(b))
      // Moving for a holiday or a tocht: not right before or after its own next time; then it goes.
      .filter((d) => !((rule === 'LEAVE-OFF' || rule === 'LEAVE-LIGHT') && input.leaveCrowding !== 'shift' && crowdsOwnNext(subject, d, sessions, byId)))
      // Nooit naar een rustdag na een afsluiting (alleen een hersteltraining of wandelen; daar valt het anders weg).
      .filter((d) => t.type === 'recovery' || !(input.afterGoals ?? []).some((g) => g.restDays !== undefined && daysBetween(g.date, d) >= 1 && daysBetween(g.date, d) <= g.restDays))
      // Nooit een zware training naar een dag waarop al zware beenkracht gelogd is (I-353): wat gedaan is telt mee. Een
      // rustige loop mag er wel staan, net als naast een geplande beendag (I-361).
      .filter((d) => !(isLegHeavyTemplate(t) || isHardRun(t) || hasRole(t, 'long')) || !loggedLegStrengthOn(d))
      // Kracht zonder zware benen schuift nooit bij andere kracht op één dag (I-353, Bovenlichaam B naast Benen B). Een
      // beendag mag dat wel, kort en met opzet (raceweek, vaste sport): zo houdt hij zijn 48 uur.
      .filter((d) => t.type !== 'strength' || isLegHeavyTemplate(t) || !strengthOn(d, subject.id));
    // Its own place in the week first (a test goes where the easy run is).
    const slotDay = input.slotDays?.get(patternSlotOf(subject.templateId));
    if (slotDay) candidates.sort((a, b) => Number(isoWeekday(b) === slotDay) - Number(isoWeekday(a) === slotDay));
    const better = judge([subject.scheduledDate, ...alsoCheck]);
    // Never the last free day of the week: with your rest day taken by something of yours, that day is the rest
    // the week still has (the same notion as REST-DAY and TEST-RETRY, docs/beslissingen/2026-11-02-tweede-lange-duurloop.md).
    // Not in a week with a holiday, free days or a tocht (LEAVE-OFF, LEAVE-LIGHT, a leg day next to a tocht): those
    // days are the rest of that week and keep their own rules, as before.
    const leaveWeek = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).some((d) => leave.days.has(d) || leave.light.has(d));
    const hadFree = !leaveWeek && freeDaysOfWeek(monday, sessions, input.logs, byId).length > 0;
    for (const d of candidates) {
      const moved = sessions.map((s) => (s.id === subject.id ? { ...s, scheduledDate: d, weekStartDate: monday, ...(plannedMinutes ? { plannedMinutes } : {}) } : s));
      if (hadFree && t.type !== 'recovery' && freeDaysOfWeek(monday, moved, input.logs, byId).length === 0) continue;
      if (!better(moved)) continue;
      sessions = moved;
      repairs.push({ sessionId: subject.id, rule, from: subject.scheduledDate, to: d, ...(plannedMinutes ? { plannedMinutes } : {}) });
      return true;
    }
    return false;
  };

  // A hard training the recovery made easy comes back as it was when that recovery is no longer
  // there (the goal moved, went, or the days passed): the way a moved leave session goes back.
  // Only while it is still the system's own and still the easy run; otherwise the mark just goes.
  // History (logged or past) is left exactly as it is, the mark included. Only a session of the
  // system itself (lock level 3, not in a trek, not of the race block) is put back; of anything
  // else the mark just goes.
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
    const findings = validateWeeks({ ...input, sessions });
    const byIdNow = new Map(sessions.map((s) => [s.id, s]));
    // The system's own sessions, and a test or race made fresh by changing
    // the system's strength before it (also a test you placed yourself).
    const next = findings
      // A test that is on the wrong day itself waits for its proposal first.
      // A sport you did only via a proposal with Akkoord, never by itself.
      .filter((f) => !f.fromSport || yours.has(f.subjectId))
      // A duration or kind that changes because of a sport: on Eerst een voorstel (the advice) only via that proposal.
      .filter((f) => !f.sport || input.sportChange === 'auto' || yours.has(f.subjectId))
      // Zonder sportschool zet de stap zonder sportschool om (engine/noGym.ts), nooit de weekcontrole.
      .filter((f) => f.rule !== 'NO-GYM' && f.rule !== 'ILL')
      .filter((f) => (((f.level === 3 || (f.level === 1 && yours.has(f.subjectId))) && movable(byIdNow.get(f.subjectId)!)) || ((f.level === 1 || f.level === 2) && f.rule === 'TEST-FRESH' && !findings.some((o) => o !== f && o.subjectId === f.subjectId))) && !tried.has(key(f)))
      .sort((a, b) => RULE_ORDER.indexOf(a.rule) - RULE_ORDER.indexOf(b.rule) || a.date.localeCompare(b.date))[0];
    if (!next) return { sessions, repairs: withNoun(repairs), remaining: findings };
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
      sessions = sessions.map((s) => (s.id === subject.id ? { ...s, plannedMinutes: short } : s));
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, plannedMinutes: short });
      continue;
    }
    if (next.rule === 'LEAVE-OFF' || next.rule === 'LEAVE-LIGHT') {
      // To another day of that week where it fits; otherwise it is let go.
      // A rest day (Herstel) is not moved: there is nothing to move.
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
      // A rest day after a closing: to another day of that week outside the rest; else it goes. Strength goes at once:
      // the recovery week keeps its other strength, and moved it can end up on a day that already has strength
      // (Warden, fase 2: liever eruit).
      if (t.type !== 'strength' && relocate(subject, next.rule)) continue;
      sessions = sessions.filter((s) => s.id !== subject.id);
      repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: `je rust na je ${afterGoal(input, subject.scheduledDate)?.noun ?? 'doel'}` });
      continue;
    }
    if (next.rule === 'AFTER-GOAL') {
      // Heavy leg strength in the recovery after a closing: also short it is too heavy, so it goes, as on the rest days
      // (I-308, Lookout ronde 9). The Akkoord on the closing is the Akkoord on this.
      const window = afterGoal(input, subject.scheduledDate);
      if (window?.closing && t.type === 'strength' && isLegHeavyTemplate(t)) {
        sessions = sessions.filter((s) => s.id !== subject.id);
        repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, removed: true, reason: `je herstelt nog van je ${window.noun}` });
        continue;
      }
      // Another day of that week outside the recovery; else lighter: the short version of a long
      // training or a leg day (on another day when it must), or a hard run as an easy one.
      // Never let go: what cannot be made light stays reported.
      if (relocate(subject, next.rule)) continue;
      const short = t.durationVariants.short;
      const canShort = !!short && subject.plannedMinutes !== short && (hasRole(t, 'long') || (t.type === 'strength' && isLegHeavyTemplate(t)));
      if (canShort) {
        const lighter = sessions.map((x) => (x.id === subject.id ? { ...x, plannedMinutes: short } : x));
        if (judge([subject.scheduledDate])(lighter)) {
          sessions = lighter;
          repairs.push({ sessionId: subject.id, rule: next.rule, from: subject.scheduledDate, to: subject.scheduledDate, plannedMinutes: short });
          continue;
        }
        if (relocate(subject, next.rule, [], short)) continue;
      }
      if (isHardRun(t) && t.id !== EASY_ID && byId.has(EASY_ID)) {
        // Marked, so the hard training comes back when the goal moves or goes (restoreAfterGoal below).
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
      // What weighs most before the test, of the system's sessions: a leg
      // day goes short first (as the race block does in a test week); only
      // then anything moves to another day.
      const recentLogs = input.logs.filter((l) => daysBetween(l.completedDate, input.today) <= 56);
      const result = freshnessAt(subject.scheduledDate, sessions.filter((o) => o.id !== subject.id && o.status !== 'skipped'), byId, recentLogs);
      for (const c of result.contributions) {
        const s = sessions.find((x) => x.id === c.id);
        const ct = s && byId.get(s.templateId);
        if (!s || !ct || c.logged || !movable(s) || ct.type !== 'strength') continue;
        const short = ct.durationVariants.short;
        if (isLegHeavyTemplate(ct) && short && s.plannedMinutes !== short) {
          const shortened = sessions.map((x) => (x.id === s.id ? { ...x, plannedMinutes: short } : x));
          if (judge([s.scheduledDate, subject.scheduledDate])(shortened)) {
            sessions = shortened;
            repairs.push({ sessionId: s.id, rule: 'TEST-FRESH', from: s.scheduledDate, to: s.scheduledDate, plannedMinutes: short });
            break;
          }
        }
        if (relocate(s, 'TEST-FRESH', [subject.scheduledDate])) break;
        // Both: the short version on another day (after the test, say).
        if (isLegHeavyTemplate(ct) && short && s.plannedMinutes !== short && relocate(s, 'TEST-FRESH', [subject.scheduledDate], short)) break;
      }
      continue;
    }
    // Weekendblok uit (I-375): heuvels en de lange duurloop krijgen 48 uur. De lange duurloop houdt zijn dag
    // (besluit 2026-11-02, punt 2): de heuvels zoeken een andere dag, en lukt dat niet (vastgezet, gelogd, geen
    // plek) dan blijft de bevinding voor Week staan en verschuift de lange duurloop niet stil.
    // Alleen met de instelling uit, dus de standaard (en golden A en C) blijft gelijk.
    if (next.rule === 'LEG-SPACING' && !isWeekendBlockOn() && hasRole(t, 'long')) {
      const partner = next.sessionIds.map((id) => sessions.find((o) => o.id === id)).find((o) => !!o && o.id !== subject.id);
      const pt = partner && byId.get(partner.templateId);
      if (partner && pt && isWeekendBlockPair(t, pt)) {
        if (movable(partner)) relocate(partner, next.rule);
        continue;
      }
    }
    if (relocate(subject, next.rule)) continue;
    // The days of a trek stay. A leg day of the system next to one first looks
    // for a day 72 hours away, full and then short (as for TEST-FRESH). Then,
    // unless the setting says strict, the short version from 48 hours after the
    // tocht, on its own day or another. Only when none of that fits it is let go.
    const trekPartner = next.rule === 'LEG-SPACING' ? next.sessionIds.map((id) => sessions.find((o) => o.id === id)).find((o) => !!o && o.id !== subject.id && leave.inTrek(o)) : undefined;
    if (trekPartner) {
      const short = t.durationVariants.short;
      const canShort = t.type === 'strength' && isLegHeavyTemplate(t) && !!short && subject.plannedMinutes !== short;
      strictRest = true;
      const strictShort = canShort && relocate(subject, next.rule, [], short);
      strictRest = false;
      // A leg day the tocht shortened carries the tocht's mark, so removing the
      // tocht can put it back and the old leg-swap cleanup leaves it alone.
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
  return { sessions, repairs: withNoun(repairs), remaining: validateWeeks({ ...input, sessions }) };
}

// --- what changed, in words ----------------------------------------------------------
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
  'LEG-SPACING': 'genoeg ruimte tussen zware dagen voor dezelfde spieren',
  'TEST-FRESH': 'frisse benen voor de test',
  'TEST-REST': 'genoeg rust voor de test',
  'ONE-LONG': 'één volle lange training per week',
  'DUPLICATE': 'stond dubbel',
  'DAY-FULL': 'past in je tijd voor die dag',
  'WEEK-START': 'hoort bij de week van zijn datum',
};

export function describeRepair(r: Repair, name: string): string {
  const moved = r.from !== r.to ? `${day(r.from)} naar ${day(r.to)}` : '';
  const shorter = r.plannedMinutes ? `korter, ${r.plannedMinutes} minuten` : '';
  const what = r.added ? `erbij op ${day(r.to)}` : r.removed ? 'eruit' : [moved, shorter].filter(Boolean).join(', ') || 'aangepast';
  return `${name}: ${what} (${r.reason ?? REPAIR_REASON[r.rule]})`;
}

// Only what you'd notice: a moved, shortened or removed session.
export const visibleRepair = (r: Repair) => r.rule !== 'WEEK-START';
