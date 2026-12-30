// WEEK-CHECK: a proposal for a concern in the week. The week check may only repair what the system planned. When
// something is wrong with a training that you or an accepted proposal locked, the same repair (`repairWeeks` with
// `mayMove`) is offered as a proposal with Akkoord. It only comes when the week gets provably better: fewer findings
// and no new ones. Letting a training go is a last choice, and never a long run, a hard run, a test, a race or a hike
// unless the week keeps another one with the same task.

import { heavyBeforeFixedRace } from '../running/fixedRaceRows';
import { restoreLegSwaps } from '../running/legSwaps';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionTemplate, TemplateRole } from '../../models/training';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, weekdayLongNL, weekdayOf } from '../../utils/dates';
import { makeId } from '../../utils/id';
import type { Advice, AdviceOption } from '../today/adviceEngine';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole, idHasRole, idIsTestOrRace, isTestOrRace, templateRoles } from '../planning/templateRoles';
import { templateSport } from '../history/sports';
import { dayName, weekConcerns, type CheckConcern, type WeekConcern } from './weekConcerns';
import { lockLevel, validateWeeks, type CheckInput, type Finding } from './weekValidator';
import { BEFORE_TEST_DAYS, findingKey, repairWeeks } from './weekRepair';
import { capitalize } from '../../utils/capitalize';
import { planNoGymFix } from '../forge/exercises/noGymGuard';
import { plannedMinutesOf, withFixedMinutesOf } from '../planning/substitutions';
import { countedBudget, tooLongFor } from './timeBudget';
import { ownLength } from './madeShort';
import { dayTakes } from './openDays';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';

const SOURCE = ['engine/weekFixProposal.ts'];
const MAX_OPTIONS = 3;
// The roles that say what a session is for. The others are traits, such as an easy pace or asking for the legs.
const TASK_ROLES: readonly TemplateRole[] = ['long', 'key', 'hard_run', 'hard_load'];

// One change to one training: another day, shorter, or let go. `keeps` is the session with the same role that stays in
// the week when this one goes. `templateId` is the training it becomes, for HARD-DAYS the easy run.
interface Change { id: string; from: string; to?: string; removed?: boolean; minutes?: number; keeps?: string; templateId?: string }

const gapOf = (longs: { first: string; last: string }) => daysBetween(longs.first, longs.last);

// A name like "GR5 duurloop" keeps its capitals, and only an ordinary first word goes lower case.
const lower = (s: string) => (s.charAt(1) && s.charAt(1) !== s.charAt(1).toLowerCase() ? s : `${s.charAt(0).toLowerCase()}${s.slice(1)}`);

/**
 * The id of the proposal for a concern, known without working the proposal out. Week can tell from it whether you
 * already said Liever niet. A concern without a proposal in Week only gets its key.
 */
export function weekFixId(concern: WeekConcern, sessions: PlannedSession[]): string {
  if (concern.plain) return `weekfix:${concern.key}`;
  const ids = [...concern.finding.sessionIds].sort();
  const dates = ids.map((id) => sessions.find((s) => s.id === id)?.scheduledDate ?? '').join(',');
  return `weekfix:${concern.rule}:${ids.join(',')}:${dates}`;
}

/**
 * The proposal for one concern. `avoid` holds the sessions that an open proposal on Vandaag already changes, so two
 * proposals never pull the same training two ways.
 */
export function planWeekFix(input: CheckInput, concern: CheckConcern, weekStart: string, avoid: ReadonlySet<string> = new Set()): Advice | null {
  // Dutch, whatever the language of the app: the proposal is stored, and so are the words of the concern in it.
  return inDutch(() => {
    const dutch = concern.rule === 'TWICE' || concern.rule === 'LONG-APART' ? weekConcerns(input, weekStart).find((c) => c.key === concern.key) : undefined;
    return planInDutch(input, dutch ?? concern, weekStart, avoid);
  });
}

function planInDutch(input: CheckInput, concern: CheckConcern, weekStart: string, avoid: ReadonlySet<string>): Advice | null {
  // Week also shows legs that are not fresh for a test of next week (`weekConcerns.ts`); the test moves in its own week.
  const monday = mondayOfWeek(concern.rule === 'TEST-FRESH' ? concern.finding.date : weekStart);
  const byTemplate = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const level = (s: PlannedSession) => lockLevel(s, logged, input.today);
  const sessionById = (id: string) => input.sessions.find((s) => s.id === id);
  const templateOf = (s: PlannedSession): SessionTemplate | undefined => byTemplate.get(s.templateId);
  const base: CheckInput = { ...input, reportYours: true };
  const weeks = new Set([-7, 0, 7].map((o) => addDays(monday, o)));
  const before = validateWeeks(base, weeks);
  const beforeKeys = new Set(before.map(findingKey));
  const isRecovery = (s: PlannedSession) => templateOf(s)?.type === 'recovery';

  // A test that moves gives a leg day that made room for it its own day and length back on the next planning run
  // (`legSwaps.ts`, `madeShort.ts`). A proposal is judged with that, or Week asks for the same training again a day later.
  const withLegsBack = (rows: PlannedSession[], changed: ReadonlySet<string>): PlannedSession[] => {
    if (!rows.some((s) => changed.has(s.id) && isTestOrRace(byTemplate.get(s.templateId) ?? ({} as SessionTemplate)))) return rows;
    const agreed = rows.map((s): PlannedSession => (changed.has(s.id) ? { ...s, lock: { by: 'proposal', at: input.today } } : s));
    const open = agreed.filter((s) => level(s) !== 0 && s.status !== 'skipped');
    const ids = new Set(open.map((s) => s.id));
    const update = new Map<string, PlannedSession>();
    restoreLegSwaps(open, update, byTemplate, new Set(), new Set(open.map((s) => s.weekStartDate)), agreed.filter((s) => !ids.has(s.id)), input.today);
    const stands = (date: string) => date === input.goalDay || !!input.raceDays?.includes(date) || rows.some((s) => s.scheduledDate === date && s.status !== 'skipped' && idIsTestOrRace(s.templateId, byTemplate));
    return rows.map((s) => (changed.has(s.id) ? s : ids.has(s.id) ? ownLength(update.get(s.id) ?? s, input.today, stands) : s));
  };
  const apply = (changes: Change[]): PlannedSession[] => {
    const by = new Map(changes.map((c) => [c.id, c]));
    return withLegsBack(input.sessions
      .filter((s) => !by.get(s.id)?.removed)
      .map((s) => {
        const c = by.get(s.id);
        if (!c) return s;
        const date = c.to ?? s.scheduledDate;
        // With the lock Akkoord gives it, because the rest before a test and between leg days read that lock.
        return { ...s, lock: { by: 'proposal' as const, at: input.today }, scheduledDate: date, weekStartDate: mondayOfWeek(date), ...(c.minutes ? { plannedMinutes: c.minutes } : {}), ...(c.templateId ? { templateId: c.templateId } : {}) };
      }), new Set(by.keys()));
  };
  // A day with no time budget takes a moved session only when it is empty, as in the week check.
  const roomOk = (changes: Change[]) => {
    const after = apply(changes);
    return changes.every((c) => {
      if (!c.to || c.to === c.from) return true;
      if (countedBudget(input.dailyTimeBudget, weekdayOf(c.to))) return true;
      return !after.some((o) => o.id !== c.id && o.scheduledDate === c.to && o.status !== 'skipped' && !isRecovery(o));
    });
  };
  const improves = (changes: Change[]) => {
    if (changes.length === 0 || !roomOk(changes)) return false;
    const rows = apply(changes);
    // A length that goes may not count any more.
    const after = withFixedMinutesOf(rows, () => validateWeeks({ ...base, sessions: rows }, weeks));
    // Two long trainings that were close already may not come closer.
    const closer = (f: Finding) => !!f.longs && before.some((b) => b.longs && findingKey(b) === findingKey(f) && gapOf(f.longs!) < gapOf(b.longs));
    return !after.some((f) => findingKey(f) === concern.key) && after.length < before.length && after.every((f) => beforeKeys.has(findingKey(f)) && !closer(f));
  };

  // What the week check would do for these sessions of yours, if it were allowed.
  const viaCheck = (ids: string[]): Change[] => {
    const result = repairWeeks({ ...base, mayMove: ids });
    const merged = new Map<string, Change>();
    for (const r of result.repairs) {
      if (!ids.includes(r.sessionId) || r.rule === 'WEEK-START') continue;
      const prev = merged.get(r.sessionId);
      const templateId = r.templateId ?? prev?.templateId;
      merged.set(r.sessionId, { id: r.sessionId, from: prev?.from ?? r.from, to: r.removed ? undefined : r.to, removed: r.removed, minutes: r.plannedMinutes ?? prev?.minutes, ...(templateId ? { templateId } : {}) });
    }
    return [...merged.values()].filter((c) => c.removed || c.to !== c.from || c.minutes || c.templateId);
  };

  // Another day of the same week for one session, the nearest that is better. With `far` the farthest, for a test while
  // you are ill.
  const viaScan = (id: string, far = false): Change[] => {
    const s = sessionById(id);
    if (!s) return [];
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
      .filter((d) => d !== s.scheduledDate && d >= (input.placeFrom ?? input.today) && (!input.goalDay || d < input.goalDay) && !(input.raceDays ?? []).includes(d) && isoWeekday(d) !== input.restDay && dayTakes(d, templateOf(s)) && !heavyBeforeFixedRace(templateOf(s), d, input.sessions))
      .sort((a, b) => Math.abs(Date.parse(a) - Date.parse(s.scheduledDate)) - Math.abs(Date.parse(b) - Date.parse(s.scheduledDate)) || a.localeCompare(b));
    if (far) days.reverse();
    // As in the week check: a long run or hike to a day with the time for it first.
    const t = templateOf(s);
    if (t && (hasRole(t, 'long') || t.type === 'hiking')) days.sort((a, b) => Number(tooLongFor(input.dailyTimeBudget, weekdayOf(a), minutesOf(s))) - Number(tooLongFor(input.dailyTimeBudget, weekdayOf(b), minutesOf(s))));
    for (const d of days) {
      const change: Change = { id, from: s.scheduledDate, to: d };
      if (improves([change])) return [change];
    }
    return [];
  };

  // Another day for one session when that day only fits once a training of the system's own makes room on it. Two
  // changes, so only tried when one change does not do it.
  const viaRoom = (id: string, keepLong = false): Change[] => {
    const s = sessionById(id);
    if (!s) return [];
    const open = (d: string) => d >= (input.placeFrom ?? input.today) && (!input.goalDay || d < input.goalDay) && !(input.raceDays ?? []).includes(d) && isoWeekday(d) !== input.restDay;
    const near = (from: string) => (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(from)) - Math.abs(Date.parse(b) - Date.parse(from)) || a.localeCompare(b);
    const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter(open);
    for (const d of week.filter((x) => x !== s.scheduledDate && dayTakes(x, templateOf(s)) && !heavyBeforeFixedRace(templateOf(s), x, input.sessions)).sort(near(s.scheduledDate))) {
      const there = input.sessions.filter((o) => o.id !== id && !avoid.has(o.id) && o.scheduledDate === d && o.status !== 'skipped' && !isRecovery(o) && level(o) === 3 && !o.raceBlock && !o.leave && !isTestOrRace(templateOf(o) ?? ({} as SessionTemplate)) && !(keepLong && idHasRole(o.templateId, 'long', byTemplate)));
      for (const o of there) {
        for (const e of week.filter((x) => x !== d && x !== o.scheduledDate && dayTakes(x, templateOf(o)) && !heavyBeforeFixedRace(templateOf(o), x, input.sessions)).sort(near(d))) {
          const change: Change[] = [{ id, from: s.scheduledDate, to: d }, { id: o.id, from: o.scheduledDate, to: e }];
          if (improves(change)) return change;
        }
      }
    }
    return [];
  };

  // Three trainings trade days: the test takes the day of one of the system's own, that one takes the day of a second,
  // and the second takes the old day of the test. The set of training days stays the same and the long run stays out.
  const viaCycle = (id: string): Change[] => {
    const s = sessionById(id);
    if (!s) return [];
    const may = (o: PlannedSession, d: string) => d >= (input.placeFrom ?? input.today) && (!input.goalDay || d < input.goalDay) && !(input.raceDays ?? []).includes(d) && isoWeekday(d) !== input.restDay && dayTakes(d, templateOf(o)) && !heavyBeforeFixedRace(templateOf(o), d, input.sessions);
    const from = (o: PlannedSession) => Math.abs(daysBetween(s.scheduledDate, o.scheduledDate));
    const others = input.sessions
      .filter((o) => o.id !== id && !avoid.has(o.id) && mondayOfWeek(o.scheduledDate) === monday && o.scheduledDate !== s.scheduledDate && o.status !== 'skipped' && !isRecovery(o) && level(o) === 3 && !o.raceBlock && !o.leave && !isTestOrRace(templateOf(o) ?? ({} as SessionTemplate)) && !idHasRole(o.templateId, 'long', byTemplate))
      .sort((a, b) => from(a) - from(b) || a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
    for (const o of others) {
      for (const p of others) {
        if (p.scheduledDate === o.scheduledDate || !may(s, o.scheduledDate) || !may(o, p.scheduledDate) || !may(p, s.scheduledDate)) continue;
        const change: Change[] = [{ id, from: s.scheduledDate, to: o.scheduledDate }, { id: o.id, from: o.scheduledDate, to: p.scheduledDate }, { id: p.id, from: p.scheduledDate, to: s.scheduledDate }];
        if (improves(change)) return change;
      }
    }
    return [];
  };

  // A full week makes room for a test with strength and short runs first. The long run trades its day only when nothing
  // else does it.
  const roomForTest = (ids: string[], testId: string) => {
    for (const x of ids) push(viaRoom(x, true));
    if (candidates.length === 0) push(viaCycle(testId));
    if (candidates.length === 0) for (const x of ids) push(viaRoom(x));
  };

  // May this one go without hurting the plan? Never a long run, hard run, test, race or hike.
  const droppable = (s: PlannedSession) => {
    const t = templateOf(s);
    if (!t || s.status === 'skipped' || s.raceBlock || s.leave) return false;
    const l = level(s);
    if (l === 0 || l === 2) return false;
    return t.type !== 'recovery' && t.type !== 'hiking' && t.type !== 'adventure' && !hasRole(t, 'long') && !isTestOrRace(t) && !isHardRun(t) && !isLegHeavyTemplate(t);
  };
  const minutesOf = (s: PlannedSession) => s.plannedMinutes ?? (templateOf(s) ? input.minutesOf?.(s, templateOf(s)!) ?? templateOf(s)!.durationVariants.full : 0);

  const sessions = concern.finding.sessionIds.map(sessionById).filter((s): s is PlannedSession => !!s);
  const yours = sessions.filter((s) => level(s) === 1);
  const candidates: Change[][] = [];
  const push = (c: Change[]) => { if (c.length > 0 && improves(c)) candidates.push(c); };
  let lastResort: Change[] | null = null;
  // Another session of the same week, not skipped, with the same task: the same template, or a role that says what the
  // session is for. A shared trait such as an easy pace is not enough. `also` is an extra condition on the one that
  // stays.
  const sameRoleElsewhere = (s: PlannedSession, also: (o: PlannedSession, ot: SessionTemplate) => boolean = () => true): PlannedSession | undefined => {
    const t = templateOf(s);
    if (!t || isTestOrRace(t)) return undefined;
    const roles = templateRoles(t).filter((r) => TASK_ROLES.includes(r));
    return input.sessions
      // The one that stays must still come, or be done. A missed one in the past is not kept.
      .filter((o) => o.id !== s.id && o.status !== 'skipped' && mondayOfWeek(o.scheduledDate) === monday && (o.scheduledDate >= input.today || input.logs.some((l) => l.plannedSessionId === o.id)))
      .filter((o) => {
        const ot = templateOf(o);
        return !!ot && !isTestOrRace(ot) && (ot.id === t.id || roles.some((r) => hasRole(ot, r))) && also(o, ot);
      })
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
  };

  switch (concern.rule) {
    case 'REST-DAY': {
      const subject = sessionById(concern.finding.subjectId);
      if (!subject) return null;
      push(viaCheck([subject.id]));
      if (droppable(subject)) push([{ id: subject.id, from: subject.scheduledDate, removed: true }]);
      else {
        // The lightest other training of the week goes and the one on your rest day takes its day.
        const others = input.sessions
          .filter((s) => s.id !== subject.id && mondayOfWeek(s.scheduledDate) === monday && s.scheduledDate >= input.today && droppable(s))
          .sort((a, b) => minutesOf(a) - minutesOf(b) || a.scheduledDate.localeCompare(b.scheduledDate));
        for (const x of others) {
          const swap: Change[] = [{ id: x.id, from: x.scheduledDate, removed: true }, { id: subject.id, from: subject.scheduledDate, to: x.scheduledDate }];
          if (improves(swap)) { candidates.push(swap); break; }
        }
      }
      break;
    }
    case 'LEAVE-OFF': {
      // Only what is yours or a proposal's (level 1). A test or race stays and is only reported.
      const subject = sessionById(concern.finding.subjectId);
      if (subject && level(subject) === 1 && !isTestOrRace(templateOf(subject) ?? ({} as SessionTemplate))) push(viaCheck([subject.id]));
      break;
    }
    case 'LEG-SPACING': {
      // The later one first, as the check would, then the earlier one.
      const ordered = [...sessions].sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
      const mine = ordered.filter((s) => level(s) === 1 || level(s) === 3);
      if (mine[0] && mine[0].id === concern.finding.subjectId) push(viaCheck([mine[0].id]));
      for (const s of mine) push(viaScan(s.id));
      // A full week: one of the two moves to a day where a training of the system's own makes room.
      if (candidates.length === 0) for (const s of mine) push(viaRoom(s.id));
      // The last choice, only when moving gives nothing: one of yours goes when the week keeps another session with the
      // same task and sport that is at least as long. Never a hike, a session of a holiday or the race block.
      if (candidates.length === 0) for (const s of ordered.filter((x) => level(x) === 1)) {
        const t = templateOf(s);
        // By sport and not by type: the long run is stored with type hiking and sport running.
        const sport = t && templateSport(t);
        if (!t || !sport || s.leave || s.raceBlock || sport === 'hiking' || t.type === 'adventure') continue;
        const twin = sameRoleElsewhere(s, (o, ot) => templateSport(ot) === sport && minutesOf(o) >= minutesOf(s));
        if (!twin) continue;
        const removal: Change[] = [{ id: s.id, from: s.scheduledDate, removed: true, keeps: twin.id }];
        if (improves(removal)) { lastResort = removal; break; }
      }
      break;
    }
    case 'HARD-DAYS': {
      // A sport in the week: what the week check would do, the hard training of ASCEND as an easy run, only with your
      // Akkoord. Also when you placed that hard training yourself.
      const subject = sessionById(concern.finding.subjectId);
      if (subject && (level(subject) === 1 || level(subject) === 3)) push(viaCheck([subject.id]));
      break;
    }
    case 'TWICE': {
      const [subject, twin] = concern.finding.sessionIds.map(sessionById);
      // A turn that is done is not kept but past, so the sentence leaves it out.
      const ahead = twin && !input.logs.some((l) => l.plannedSessionId === twin.id);
      if (subject && twin && level(subject) === 1) push([{ id: subject.id, from: subject.scheduledDate, removed: true, ...(ahead ? { keeps: twin.id } : {}) }]);
      break;
    }
    case 'ONE-LONG': {
      const later = [...sessions].sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate)).find((s) => level(s) === 1 || level(s) === 3);
      const short = later && templateOf(later)?.durationVariants.short;
      if (later && short) push([{ id: later.id, from: later.scheduledDate, minutes: short }]);
      break;
    }
    case 'LONG-APART': {
      // Another day in this week for the one that still comes, and as the last option that one shorter.
      const mine = [...sessions].reverse().filter((s) => (level(s) === 1 || level(s) === 3) && !s.leave && !s.raceBlock && mondayOfWeek(s.scheduledDate) === monday);
      for (const s of mine) push(viaScan(s.id));
      const short = mine[0] && templateOf(mine[0])?.durationVariants.short;
      if (short) push([{ id: mine[0].id, from: mine[0].scheduledDate, minutes: short }]);
      break;
    }
    case 'TEST-FRESH': {
      const test = sessionById(concern.finding.subjectId);
      const near = input.sessions.filter((s) => (level(s) === 1 || level(s) === 3) && test && s.scheduledDate < test.scheduledDate && s.scheduledDate >= addDays(test.scheduledDate, -BEFORE_TEST_DAYS)).map((s) => s.id);
      push(viaCheck(near));
      // When nothing before the test can change, the test itself goes to a day of the same week with fresh legs, as for
      // TEST-REST. Only a test, never a race.
      const testTemplate = test && templateOf(test);
      const testMay = !!test && !!testTemplate && level(test) !== 0 && hasRole(testTemplate, 'test') && !hasRole(testTemplate, 'race');
      if (candidates.length === 0 && testMay) push(viaScan(test.id));
      // A full week: the test goes to a day where a training of the system's own makes room.
      if (candidates.length === 0 && testMay) roomForTest([test.id], test.id);
      break;
    }
    case 'TEST-REST': {
      // Rest before a test: first the heavy day to another day of the week, then the test itself. What is done or past
      // stays, and nothing is ever let go. A full week may let one training of the system's own make room.
      const order = [...sessions].sort((a, b) => Number(idIsTestOrRace(a.templateId, byTemplate)) - Number(idIsTestOrRace(b.templateId, byTemplate)));
      const may = order.filter((s) => level(s) !== 0 && !s.raceBlock && !s.leave && mondayOfWeek(s.scheduledDate) === monday);
      for (const s of may) push(viaScan(s.id));
      const test = may.find((s) => idIsTestOrRace(s.templateId, byTemplate));
      if (candidates.length === 0 && test) roomForTest(may.map((s) => s.id), test.id);
      else if (candidates.length === 0) for (const s of may) push(viaRoom(s.id));
      break;
    }
    case 'ILL': {
      // Ill: what reporting an illness does, only for this row of yours. Let it go, or move it to a day of the week
      // where the rule says nothing. With a cold or while building back up, moving comes first. With a fever or stomach
      // flu, letting go comes first. This looks at the role and not at the level, because a test or race with a lock is
      // level 1. A race never gets a proposal, and a test only moves, when you are ill to the farthest day that fits.
      const subject = sessionById(concern.finding.subjectId);
      const t = subject && templateOf(subject);
      if (!subject || !t || level(subject) === 0 || hasRole(t, 'race')) break;
      const sick = concern.finding.illness === 'ill';
      if (hasRole(t, 'test')) { push(viaScan(subject.id, sick)); break; }
      if (level(subject) !== 1) break;
      const drop: Change[] = [{ id: subject.id, from: subject.scheduledDate, removed: true }];
      if (sick) { push(drop); push(viaScan(subject.id)); } else { push(viaScan(subject.id)); push(drop); }
      break;
    }
    case 'NO-GYM': {
      // Without a gym: first what the period itself does, then another day of the week outside the period when that day
      // is clean.
      const subject = sessionById(concern.finding.subjectId);
      if (subject && level(subject) !== 0) push(viaScan(subject.id));
      break;
    }
    default: {
      // TWO-HARD-RUNS, TEST-DAY and AFTER-TEST: the one the rule would change, then the other of yours.
      const subject = sessionById(concern.finding.subjectId);
      if (subject && level(subject) === 1) push(viaCheck([subject.id]));
      for (const s of yours) if (s.id !== subject?.id) push(viaScan(s.id));
      // TEST-DAY in a full week: as the last choice the other session goes, only when it is yours and the week keeps
      // another session with the same role. Never the test or race itself.
      if (concern.rule === 'TEST-DAY' && subject && level(subject) === 1) {
        const twin = sameRoleElsewhere(subject);
        if (twin) {
          const removal: Change[] = [{ id: subject.id, from: subject.scheduledDate, removed: true, keeps: twin.id }];
          if (improves(removal)) lastResort = removal;
        }
      }
    }
  }
  // Without a gym, what the period itself does comes first (`planNoGymFix`).
  const noGym = concern.rule === 'NO-GYM' ? planNoGymFix(input, concern.finding.subjectId) : undefined;
  if (candidates.length === 0 && !lastResort && !noGym) return null;

  // The same change twice is one option.
  const seen = new Set<string>();
  const unique = candidates.filter((c) => {
    const sig = c.map((x) => `${x.id}>${x.removed ? 'weg' : x.to ?? x.from}/${x.minutes ?? ''}`).sort().join('|');
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  }).slice(0, lastResort ? MAX_OPTIONS - 1 : MAX_OPTIONS);
  if (lastResort) unique.push(lastResort);

  const nameOf = (id: string) => templateOf(sessionById(id)!)?.name ?? 'Training';
  // With a sport in the finding, the text gives the minutes before and after as Week shows them, and one number when
  // they are the same.
  const withSport = !!concern.finding.sport;
  const minutesBefore = (c: Change) => { const s = sessionById(c.id); const t = s && templateOf(s); return s && t ? plannedMinutesOf(s, t, input.program) : undefined; };
  const minutesAfter = (c: Change) => {
    const s = sessionById(c.id);
    const t = s && byTemplate.get(c.templateId ?? s.templateId);
    return s && t ? plannedMinutesOf({ scheduledDate: c.to ?? s.scheduledDate, plannedMinutes: c.minutes ?? s.plannedMinutes }, t, input.program) : undefined;
  };
  const sportMinutes = (c: Change) => {
    const [was, now] = [minutesBefore(c), minutesAfter(c)];
    if (now === undefined) return '';
    return was === undefined || was === now ? `${now} minuten` : `${now} minuten in plaats van ${was}`;
  };
  const sentence = (changes: Change[]) => {
    const after = apply(changes);
    if (concern.rule === 'TWICE') {
      const [extra, own] = concern.finding.sessionIds.map(sessionById);
      const kept = changes[0].keeps ? own : undefined;
      if (extra) return weekText.twice.effect(nameOf(extra.id), dayName(extra.scheduledDate), kept && dayName(kept.scheduledDate));
    }
    const freeNow = (date: string) => !after.some((o) => o.scheduledDate === date && o.status !== 'skipped' && !isRecovery(o));
    const parts: string[] = [];
    for (const c of changes) {
      const free = freeNow(c.from) ? ` ${capitalize(weekdayLongNL(c.from))} is dan vrij.` : '';
      const kept = c.keeps ? sessionById(c.keeps) : undefined;
      const keep = kept ? ` Je houdt de ${lower(nameOf(kept.id))} op ${dayName(kept.scheduledDate)}.` : '';
      if (withSport && !c.removed && c.templateId) parts.push(`${nameOf(c.id)} op ${dayName(c.from)} wordt een ${lower(byTemplate.get(c.templateId)?.name ?? 'rustige loop')} van ${sportMinutes(c)}.`);
      else if (withSport && !c.removed && c.minutes && (!c.to || c.to === c.from)) parts.push(`${nameOf(c.id)} op ${dayName(c.from)} wordt de korte versie, ${sportMinutes(c)}.`);
      else if (c.removed) parts.push(`Laat de ${lower(nameOf(c.id))} op ${dayName(c.from)} gaan.${freeNow(c.from) ? ` Dan heb je ${weekdayLongNL(c.from)} vrij.` : ''}${keep}`);
      else if (c.to && c.to !== c.from) parts.push(`${nameOf(c.id)} gaat van ${dayName(c.from)} naar ${dayName(c.to)}.${free}`);
      else parts.push(`${nameOf(c.id)} op ${dayName(c.from)} wordt de korte versie, ${c.minutes} minuten.`);
    }
    return parts.join(' ');
  };
  const labelOf = (changes: Change[]) => {
    const lead = changes.find((c) => c.removed) ?? changes[0];
    if (lead.removed && lead.keeps) return `${nameOf(lead.id)} op ${dayName(lead.from)} weghalen`;
    if (lead.templateId && !lead.removed) return `${nameOf(lead.id)} rustiger`;
    return lead.removed ? `${nameOf(lead.id)} laten vervallen` : lead.to && lead.to !== lead.from ? `${nameOf(lead.id)} verplaatsen` : `${nameOf(lead.id)} korter`;
  };
  const sportMinutesItem = (c: Change): { fromMinutes?: number; toMinutes?: number } => {
    const [was, now] = [minutesBefore(c), minutesAfter(c)];
    return { ...(was !== undefined ? { fromMinutes: was } : {}), ...(now !== undefined ? { toMinutes: now } : {}) };
  };
  const items = (changes: Change[]): PlanChangeItem[] => changes.map((c) => ({
    plannedSessionId: c.id,
    action: c.removed ? 'remove' : 'move',
    fromDate: c.from,
    toDate: c.removed ? undefined : c.to ?? c.from,
    ...(c.minutes ? { plannedMinutes: c.minutes } : {}),
    ...(c.templateId && !c.removed ? { templateId: c.templateId } : {}),
    // The minutes before and after, for the record of repairs.
    ...(withSport && !c.removed ? sportMinutesItem(c) : {}),
    reason: concern.headline,
    generatedBy: SOURCE,
  }));
  const proposalOf = (changes: Change[]): PlanChangeProposal => ({
    id: makeId('planchange'),
    trigger: 'plan_check',
    issue: concern.title,
    changes: items(changes),
    alternatives: [],
    consequences: sentence(changes),
    explanation: concern.why,
    createdAt: new Date().toISOString(),
  });
  const options: AdviceOption[] = unique.map((c) => ({ label: labelOf(c), effect: sentence(c), proposal: proposalOf(c) }));
  if (noGym) {
    const name = nameOf(concern.finding.subjectId);
    options.unshift({
      label: noGym.bodyweight ? `${name} wordt eigen gewicht` : `${name} laten vervallen`,
      effect: noGym.effect,
      proposal: { id: makeId('planchange'), trigger: 'plan_check', issue: concern.title, changes: noGym.items, alternatives: [], consequences: noGym.effect, explanation: concern.why, createdAt: new Date().toISOString() },
    });
    options.splice(MAX_OPTIONS);
  }

  return {
    id: weekFixId(concern, input.sessions),
    trigger: 'plan_update',
    ruleId: 'WEEK-CHECK',
    title: concern.title,
    effect: options[0].effect,
    why: concern.why,
    ...(concern.rule === 'TEST-REST' ? { rule: 'testRest' as const } : {}),
    priority: 40,
    proposal: options[0].proposal,
    ...(options.length > 1 ? { options } : {}),
  };
}

/**
 * What Week shows: the concerns of the shown week and the proposal for each, when there is one. With the setting
 * for proposals off, the concerns and row texts stay and no proposal comes.
 */
export interface WeekNotice {
  concerns: WeekConcern[];
  fixes: Record<string, Advice>;
  // Concerns that already have a proposal on Vandaag, so there is no second one here.
  covered: string[];
}

/**
 * The sessions that an open proposal on Vandaag is about: every change and option, and the test that TEST-MAKE-ROOM
 * plans around, whose advice id is `testroom:<session>`.
 */
export function adviceSessionIds(advice: Advice[]): Set<string> {
  const ids = new Set<string>();
  // Also an advice that waits for another one, because it is still there and only not shown as a card.
  for (const a of advice.flatMap((x) => [x, ...(x.waiting ?? [])])) {
    if (a.id.startsWith('testroom:')) ids.add(a.id.slice('testroom:'.length));
    for (const p of [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]) {
      for (const c of p?.changes ?? []) if (c.plannedSessionId) ids.add(c.plannedSessionId);
    }
  }
  return ids;
}

// Two turns of one training can be too close together as well. Week then has one point: taking the extra one out solves
// both. Only here, because the preview of a drag reads `weekConcerns` too and must name the short rest by itself.
function withOneTwice(concerns: CheckConcern[], sessions: readonly PlannedSession[]): CheckConcern[] {
  const sameDay = (c: CheckConcern) => new Set(sessions.filter((s) => c.finding.sessionIds.includes(s.id)).map((s) => s.scheduledDate)).size === 1;
  const isPair = (twice: CheckConcern, c: CheckConcern) => c.rule === 'LEG-SPACING' && c.finding.sessionIds.every((id) => twice.finding.sessionIds.includes(id));
  const twice = concerns.filter((c) => c.rule === 'TWICE');
  return concerns.filter((c) => !twice.some((t) => isPair(t, c)))
    .map((c) => (c.rule === 'TWICE' && concerns.some((o) => isPair(c, o)) && !sameDay(c) ? { ...c, fact: `${c.fact} ${weekText.twice.close}` } : c));
}

// Legs for a test of next week stand in this week only when a training of this week can make them fresher and Vandaag has
// no proposal for it. Moving the test itself can wait for its own week: the legs are often fresh by then.
function shownConcerns(input: CheckInput, weekStart: string, taken: ReadonlySet<string>): CheckConcern[] {
  const next = addDays(mondayOfWeek(weekStart), 7);
  const helpsNow = (c: CheckConcern) => {
    const changes = planWeekFix(input, c, weekStart)?.proposal?.changes ?? [];
    return changes.length > 0 && changes.every((x) => !!x.fromDate && x.fromDate < next && !taken.has(x.plannedSessionId ?? ''));
  };
  return withOneTwice(weekConcerns(input, weekStart), input.sessions).filter((c) => c.finding.date < next || c.rule !== 'TEST-FRESH' || helpsNow(c));
}

/**
 * The cheap half of `weekNotice`: the concerns with what a proposal on Vandaag already covers, and no proposals.
 * Week draws this at once, and the proposals follow when you ask for them.
 */
export function weekNoticeConcerns(input: CheckInput, weekStart: string, taken: Set<string> = new Set()): WeekNotice {
  const concerns = shownConcerns(input, weekStart, taken);
  const covered = concerns.filter((c) => [...c.finding.sessionIds, c.finding.subjectId].some((id) => taken.has(id))).map((c) => c.key);
  return { concerns, fixes: {}, covered };
}

export const TAKEN_LINE = 'Hier staat al een voorstel voor op Vandaag.';

// A concern is covered (TAKEN_LINE) only when a proposal on Vandaag touches a training of that concern. When the fix of
// Week touches another training that Vandaag already has a proposal for, those options go, and there may be no proposal
// left. Then Week does not claim that Vandaag has one. This way the cheap half and the full one agree on what is
// covered.
function clearOf(fix: Advice | null, touches: (ids: Iterable<string>) => boolean): Advice | null {
  if (!fix) return null;
  if (!fix.options) return touches(adviceSessionIds([fix])) ? null : fix;
  const all = fix.options;
  const clear = all.filter((o) => !touches(adviceSessionIds([{ ...fix, proposal: o.proposal, options: undefined }])));
  if (clear.length === all.length) return fix;
  if (clear.length === 0) return null;
  const { options: _o, ...rest } = fix;
  void _o;
  return { ...rest, effect: clear[0].effect, proposal: clear[0].proposal, ...(clear.length > 1 ? { options: clear } : {}) };
}

export function weekNotice(input: CheckInput, weekStart: string, proposals: boolean, taken: Set<string> = new Set()): WeekNotice {
  const concerns = shownConcerns(input, weekStart, taken);
  const fixes: Record<string, Advice> = {};
  const covered: string[] = [];
  const touches = (ids: Iterable<string>) => [...ids].some((id) => taken.has(id));
  for (const c of concerns) {
    if (touches([...c.finding.sessionIds, c.finding.subjectId])) { covered.push(c.key); continue; }
    if (!proposals) continue;
    const fix = clearOf(planWeekFix(input, c, weekStart, taken), touches);
    if (fix) fixes[c.key] = fix;
  }
  return { concerns, fixes, covered };
}
