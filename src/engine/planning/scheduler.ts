import { flatChoice } from '../../data/modalities';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { templateSport } from '../history/sports';
import { isWeekendBlockOn, isWeekendBlockPair, prefersEachOther } from '../week/weekendBlock';
import { detectRecentSpike } from '../forge/program/progressionSpikes';
import { FATIGUE_THRESHOLDS, clampFactor, legFatigueOn, type LegFatigueInputs, type LegFatigueResult } from '../body/legFatigue';
import { patternSlotOf } from './programLayout';
import { hasRole, isTestOrRace } from './templateRoles';
import { resolveTestRest, TEST_REST_ADVICE, type TestRestHours } from '../running/testRest';

// The scheduler is deterministic on purpose: it never guesses and never runs a language model. Components call
// these functions and never repeat the rules.

// Heavy work for the same muscles needs about 48 hours, for the upper body as well as for the legs.
export type HeavyAxis = 'upperBodyLoad' | 'lowerBodyLoad';
export const HEAVY_AXIS_LABEL: Record<HeavyAxis, string> = { upperBodyLoad: 'bovenlichaam', lowerBodyLoad: 'benen' };

export function heavyAxes(template: SessionTemplate): HeavyAxis[] {
  const profile = resolveEffectiveStressProfile(template);
  return (['upperBodyLoad', 'lowerBodyLoad'] as HeavyAxis[]).filter((axis) => profile[axis] === 'heavy');
}

export function sharedHeavyAxes(a: SessionTemplate, b: SessionTemplate): HeavyAxis[] {
  const bAxes = heavyAxes(b);
  return heavyAxes(a).filter((axis) => bAxes.includes(axis));
}

export function isLegHeavyTemplate(template: SessionTemplate): boolean {
  return resolveEffectiveStressProfile(template).lowerBodyLoad === 'heavy';
}

// Hill intervals on Saturday and the long run on Sunday stand together on purpose, to train on tired legs. Both are
// heavy for the legs, so without this exception they would conflict. The exception holds only between the two,
// comes from `pairingOverride` in the template, and is off for pairs with a run when the weekend block is off.
export { isWeekendBlockPair, isWeekendBlockOn, setWeekendBlock, withWeekendBlock } from '../week/weekendBlock';

export function isIntentionalBackToBack(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  if (!prefersEachOther(templateA, templateB)) return false;
  return isWeekendBlockOn() || !isWeekendBlockPair(templateA, templateB);
}

// ASCEND_HEURISTIC(LOAD-AWARE-SPACING): heavy work for the legs needs about 48 to 72 hours and lighter work 24 to
// 48. The gap grows to 2 days only when the log shows an unusually heavy session: RPE 9 or more, or a spike against
// its own baseline. Without a log a session is never assumed to be that heavy. A session no longer than the plan asked
// for is not unusual, also with more kilometres or climb than before: the days around it were agreed with it. A heavier
// pack still is. `sessions` holds the row, to know what was asked.
const AS_PLANNED_RATIO = 1.1;
export function requiredSpacingDays(sessionId: string, recentLogs: SessionLog[], sessions: readonly PlannedSession[], templateMap: Map<string, SessionTemplate>): number {
  const ownLog = recentLogs.find((l) => l.plannedSessionId === sessionId);
  if (!ownLog) return 1;
  if (ownLog.rpe !== undefined && ownLog.rpe >= 9) return 2;
  // `detectRecentSpike` expects the candidate first and filters the 30 days before it by itself, so the order of
  // the rest does not matter.
  const rest = recentLogs.filter((l) => l !== ownLog);
  const spike = detectRecentSpike([ownLog, ...rest]);
  if (!spike.detected) return 1;
  const row = sessions.find((s) => s.id === sessionId);
  const template = row && templateMap.get(row.templateId);
  const asked = row && template && (row.plannedMinutes ?? freshnessContext?.minutesOf(row, template));
  const asPlanned = !!asked && ownLog.durationMinutes <= asked * AS_PLANNED_RATIO && !spike.dimensions.includes('packWeight');
  return asPlanned ? 1 : 2;
}

export function findHeavyConflict(
  sessionId: string,
  template: SessionTemplate,
  date: string,
  sessions: PlannedSession[],
  templateMap: Map<string, SessionTemplate>,
  recentLogs: SessionLog[] = [],
): PlannedSession | undefined {
  return findHeavyConflicts(sessionId, template, date, sessions, templateMap, recentLogs)[0];
}

/**
 * A hard gate for every placement search, not a soft cost: no day inside the recovery window of heavy work for the
 * same muscles.
 */
export function respectsHeavySpacing(
  date: string,
  template: SessionTemplate,
  sessions: PlannedSession[],
  templateMap: Map<string, SessionTemplate>,
  recentLogs: SessionLog[] = [],
  sessionId = '',
): boolean {
  if (findHeavyConflicts(sessionId, template, date, sessions, templateMap, recentLogs).length > 0) return false;
  // A test or race also needs fresh legs after logged sessions, which cannot be moved.
  if (FRESH_LIMIT[template.id] !== undefined && freshnessAt(date, sessions.filter((s) => s.id !== sessionId), templateMap, recentLogs).index > FRESH_LIMIT[template.id]) return false;
  return true;
}

// Before a test or race the leg fatigue index decides and not a fixed number of days: a short, familiar leg day two
// days before is fine, a full one the day before is not. The value is the highest index that is still fresh enough.
const FRESH_LIMIT: Record<string, number> = { tpl_test_run: FATIGUE_THRESHOLDS.test.fresh, tpl_race: FATIGUE_THRESHOLDS.race.doubt };
export const isTestLike = (t: SessionTemplate) => FRESH_LIMIT[t.id] !== undefined;

// What the index needs beyond the sessions, set on every refresh and the same as the leg card uses, so planner,
// card and proposal show one index. Without it, in tests and at the first sync, the full length of the template
// counts.
export interface FreshnessContext {
  today: string;
  bodyKg?: number;
  program?: Program | null;
  minutesOf: (session: PlannedSession, template: SessionTemplate) => number;
  // Read at the moment of counting, because a tap on another way of training does not set the registers again.
  places?: () => LegFatigueInputs['places'];
}
let freshnessContext: FreshnessContext | undefined;
export function setFreshnessContext(ctx: FreshnessContext | undefined): void {
  freshnessContext = ctx;
}

// The planning run counts a hill training as it was planned, also when you chose its flat version, so that choosing a way
// never moves or shortens another training. What the flat version makes unnecessary is left alone (weekRepair.ts).
let waysCount = true;
function withWays<T>(on: boolean, fn: () => T): T {
  const saved = waysCount;
  waysCount = on;
  try {
    return fn();
  } finally {
    waysCount = saved;
  }
}
export const withHillsAsPlanned = <T>(fn: () => T): T => withWays(false, fn);
export const withWaysAsChosen = <T>(fn: () => T): T => withWays(true, fn);
/** The way of training you chose for this one, as stored now. */
export const chosenWayNow = (sessionId: string): string | undefined => freshnessContext?.places?.()?.[sessionId];
/** Whether the run now leaves out a flat version you chose. */
export function hidesFlatWay(sessions: readonly PlannedSession[]): boolean {
  const places = waysCount ? undefined : freshnessContext?.places?.();
  return !!places && sessions.some((s) => !!flatChoice(s.templateId, places[s.id]));
}

/** The leg index on another program than the stored one: a run lays the phases out anew and the lengths follow them. */
export function withFreshnessProgram<T>(program: Program, minutesOf: FreshnessContext['minutesOf'], fn: () => T): T {
  if (!freshnessContext) return fn();
  const saved = freshnessContext;
  freshnessContext = { ...saved, program, minutesOf };
  try {
    return fn();
  } finally {
    freshnessContext = saved;
  }
}

// Your own leg index factor, never below 1, so learning can only make the planner more careful. Set on every
// refresh; a preview passes its own value through `withLegFactor`.
let plannerLegFactor = 1;
export function setLegFactor(factor: number | undefined): void {
  plannerLegFactor = Math.max(1, clampFactor(factor));
}
export function legFactor(): number {
  return plannerLegFactor;
}
export function withLegFactor<T>(factor: number | undefined, fn: () => T): T {
  if (factor === undefined) return fn();
  const saved = plannerLegFactor;
  setLegFactor(factor);
  try {
    return fn();
  } finally {
    plannerLegFactor = saved;
  }
}

/**
 * The index on `date`. Pain and soreness are signals for you and not for placing sessions, so they stay out.
 * Logs up to 52 days back count, because they say whether the legs are used to it. Planned sessions count from today on
 * and up to 52 days before `date`; without a freshness context only those of the last 10 days.
 */
export function freshnessAt(date: string, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, logs: SessionLog[], extra?: { id: string; templateId: string; date: string; plannedMinutes?: number }): LegFatigueResult {
  const ctx = freshnessContext;
  const planned = sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate < date && daysBetween(s.scheduledDate, date) <= (ctx ? 52 : 10) && (!ctx || s.scheduledDate >= ctx.today));
  if (extra) planned.push({ id: extra.id, templateId: extra.templateId, scheduledDate: extra.date, weekStartDate: mondayOfWeek(extra.date), status: 'planned', order: 0, plannedMinutes: extra.plannedMinutes });
  const quietLogs = logs.filter((l) => l.completedDate < date && daysBetween(l.completedDate, date) <= 52).map((l) => ({ ...l, painAreas: undefined, painReports: undefined }));
  return legFatigueOn(date, { logs: quietLogs, plannedSessions: planned, templates: [...templateMap.values()], today: '0000-01-01', bodyKg: ctx?.bodyKg, program: ctx?.program, minutesOf: ctx?.minutesOf, places: waysCount ? ctx?.places?.() : undefined, factor: plannerLegFactor });
}

// Largest first, until what is left is under the limit.
function freshnessBlockers(date: string, limit: number, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, logs: SessionLog[]): PlannedSession[] {
  const result = freshnessAt(date, sessions, templateMap, logs);
  if (result.index <= limit) return [];
  const byPlanned = new Map(sessions.map((s) => [s.id, s]));
  const logToPlanned = new Map(logs.map((l) => [l.id, l.plannedSessionId]));
  const blockers: PlannedSession[] = [];
  let left = result.index;
  for (const c of result.contributions) {
    if (left <= limit) break;
    const session = byPlanned.get(c.id) ?? byPlanned.get(logToPlanned.get(c.id) ?? '');
    // A logged session cannot move any more, so it only counts.
    if (!session || c.logged) continue;
    blockers.push(session);
    left -= c.points;
  }
  return blockers;
}

/**
 * What may not stand on the day of a test or race. Leg strength may, after the test, only with "Zware dingen op één
 * dag".
 */
export function conflictsOnTestDay(other: SessionTemplate): boolean {
  if (other.type === 'recovery') return false;
  if (other.type === 'strength') return isLegHeavyTemplate(other) && !hardSameDay;
  return isHardRun(other) || isLegHeavyTemplate(other) || isTestLike(other);
}

// The rest before a test does not count for a race.
function testPairConflict(test: SessionTemplate, testDate: string, other: SessionTemplate, otherDate: string): boolean {
  // Positive when the other comes after the test.
  const gap = daysBetween(testDate, otherDate);
  if (gap === 0) return conflictsOnTestDay(other);
  if (gap === 1) return other.type !== 'strength' && (isHardRun(other) || isLegHeavyTemplate(other));
  if (gap < 0 && -gap < testRestDays && isTestOnly(test) && isHeavyBeforeTest(other)) return true;
  return false;
}

// In days. A test stands at least 72 hours after the last heavy day for running or the legs, or 48 with the setting
// "Rust voor een test". Set on every refresh.
let testRestDays = TEST_REST_ADVICE / 24;
export function setTestRestHours(hours: TestRestHours | undefined): void {
  testRestDays = resolveTestRest(hours) / 24;
}
export function testRestHours(): TestRestHours {
  return testRestDays === 2 ? 48 : 72;
}
/** For one synchronous call only, so no other reader sees the value. */
export function withTestRestHours<T>(hours: TestRestHours | undefined, fn: () => T): T {
  if (hours === undefined) return fn();
  const saved = testRestDays;
  testRestDays = resolveTestRest(hours) / 24;
  try {
    return fn();
  } finally {
    testRestDays = saved;
  }
}
export function isTestOnly(t: SessionTemplate): boolean {
  return hasRole(t, 'test') && !hasRole(t, 'race');
}
/** What counts as heavy for the rest before a test. A test or race itself does not. */
export function isHeavyBeforeTest(t: SessionTemplate): boolean {
  if (t.type === 'recovery' || isTestOrRace(t)) return false;
  return isLegHeavyTemplate(t) || hasRole(t, 'long');
}
/** True when the heavy day lies at least 1 day and fewer than `testRestDays` days before the test. */
export function tooCloseBeforeTest(heavyDate: string, testDate: string): boolean {
  const gap = daysBetween(heavyDate, testDate);
  return gap >= 1 && gap < testRestDays;
}

// A log of leg strength without a planned training counts as a fixed row on the day it was done. Only close to
// `date`, because otherwise every call walks the whole history. The prefix keeps it from being taken for a planned
// training.
const LOOSE_LOG_PREFIX = 'looselog:';
export const looseLogId = (logId: string): string => `${LOOSE_LOG_PREFIX}${logId}`;
export const isLooseLogSession = (id: string): boolean => id.startsWith(LOOSE_LOG_PREFIX);
export const looseLogIdOf = (id: string): string | undefined => (isLooseLogSession(id) ? id.slice(LOOSE_LOG_PREFIX.length) : undefined);
function looseLegStrengthDays(logs: SessionLog[], templateMap: Map<string, SessionTemplate>, date: string): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (const l of logs) {
    if (l.plannedSessionId || l.type !== 'strength' || Math.abs(daysBetween(l.completedDate, date)) > 4) continue;
    const t = templateMap.get(l.templateId);
    if (!t || t.type !== 'strength' || !isLegHeavyTemplate(t)) continue;
    out.push({ id: `${LOOSE_LOG_PREFIX}${l.id}`, templateId: l.templateId, scheduledDate: l.completedDate, weekStartDate: mondayOfWeek(l.completedDate), status: 'planned', order: 99, lock: { by: 'user', at: l.completedAt } } as PlannedSession);
  }
  return out;
}

/** Every session that clashes and not only the first, because moving one can land it between two others. */
export function findHeavyConflicts(
  sessionId: string,
  template: SessionTemplate,
  date: string,
  sessionsIn: PlannedSession[],
  templateMap: Map<string, SessionTemplate>,
  recentLogs: SessionLog[] = [],
): PlannedSession[] {
  // A loose log is work for the legs too.
  const sessions = [...sessionsIn, ...looseLegStrengthDays(recentLogs, templateMap, date)];
  const pairwise = sessions.filter((s) => {
    if (s.id === sessionId || s.status === 'skipped') return false;
    const other = templateMap.get(s.templateId);
    if (!other) return false;
    if (isTestLike(template)) return testPairConflict(template, date, other, s.scheduledDate);
    if (isTestLike(other)) {
      if (testPairConflict(other, s.scheduledDate, template, date)) return true;
      // Does this session make the day of the test too heavy?
      const before = daysBetween(date, s.scheduledDate);
      if (before < 1 || before > 7) return false;
      const rest = sessions.filter((o) => o.id !== sessionId && o.id !== s.id);
      const without = freshnessAt(s.scheduledDate, rest, templateMap, recentLogs).index;
      const withIt = freshnessAt(s.scheduledDate, rest, templateMap, recentLogs, { id: sessionId || 'candidate', templateId: template.id, date, plannedMinutes: sessions.find((o) => o.id === sessionId)?.plannedMinutes }).index;
      return withIt > FRESH_LIMIT[other.id] && withIt - without >= 0.5;
    }
    const shared = sharedHeavyAxes(template, other);
    if (shared.length === 0) return hardRunAfterLegStrength(template, date, other, s.scheduledDate);
    // The intended pair is only the next day and in its own order, never both on one day or the other way round.
    if (isIntentionalBackToBack(template, other) && isIntendedOrder(template, date, other, s.scheduledDate, templateMap)) return false;
    const gap = Math.abs(daysBetween(s.scheduledDate, date));
    if (!shared.includes('lowerBodyLoad')) return gap <= 1;
    if (gap === 0 && hardSameDayAllowed(template, other)) return false;
    const extra = Math.max(requiredSpacingDays(sessionId, recentLogs, sessions, templateMap), requiredSpacingDays(s.id, recentLogs, sessions, templateMap)) - 1;
    const first = date <= s.scheduledDate ? template : other;
    const second = first === template ? other : template;
    let need = legSpacingDays(first, second);
    // Strength the day after the long run needs an easy day before that run, so there are never three heavy leg
    // days in a row.
    if (need === 0 && legHeavyDayBefore(first === template ? date : s.scheduledDate, sessions, templateMap, [sessionId, s.id])) need = 1;
    // The other side of the same three: this session on day 1, the long run on day 2 and strength on day 3 that
    // stands there only because of the setting. The strength session is then the clash.
    if (s.scheduledDate === addDays(date, 2) && longRunAfter(addDays(date, 1), other, sessions, templateMap, [sessionId, s.id])) return true;
    return gap <= need + extra;
  });
  if (!isTestLike(template)) return pairwise;
  const blockers = freshnessBlockers(date, FRESH_LIMIT[template.id], sessions.filter((s) => s.id !== sessionId), templateMap, recentLogs);
  return [...pairwise, ...blockers.filter((b) => !pairwise.some((p) => p.id === b.id))];
}

/**
 * ASCEND_HEURISTIC(LEG-SPACING-BY-PAIR): the largest gap in days that is still too close: 0 allows the next day, 1
 * asks 48 hours and 2 asks 72.
 * After a hike it is 72 hours, because descending is eccentric and damages the muscles most. Everything else is 48.
 * Only with the setting may strength follow the long run after 24 hours, never the other way round.
 */
export function legSpacingDays(first: SessionTemplate, second: SessionTemplate): number {
  // A sport day carries its own rest: 72 hours is 2 days between, 48 is 1 and 24 is none.
  if (first.legRestHours !== undefined) return Math.max(0, Math.round(first.legRestHours / 24) - 1);
  const isHike = (t: SessionTemplate) => templateSport(t) === 'hiking' && resolveEffectiveStressProfile(t).eccentricLoad !== 'none';
  if (isHike(first) && !isHike(second)) return 2;
  if (longRunThenLegs && isEasyVolume(first) && second.type === 'strength') return 0;
  return 1;
}

function isEasyVolume(t: SessionTemplate): boolean {
  return templateSport(t) === 'running' && resolveEffectiveStressProfile(t).intensity === 'low';
}

/** `exclude` leaves out the pair that is being judged. */
export function legHeavyDayBefore(date: string, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, exclude: string[] = []): boolean {
  const before = addDays(date, -1);
  return sessions.some((o) => {
    if (o.scheduledDate !== before || o.status === 'skipped' || exclude.includes(o.id)) return false;
    const t = templateMap.get(o.templateId);
    return !!t && isLegHeavyTemplate(t);
  });
}

// A session after which `strength` may follow the next day, which only the setting allows.
function longRunAfter(date: string, strength: SessionTemplate, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, exclude: string[]): boolean {
  if (!longRunThenLegs) return false;
  return sessions.some((o) => {
    if (o.scheduledDate !== date || o.status === 'skipped' || exclude.includes(o.id)) return false;
    const t = templateMap.get(o.templateId);
    return !!t && isLegHeavyTemplate(t) && legSpacingDays(t, strength) === 0;
  });
}

// The setting "Beenkracht de dag na de lange duurloop", off by default and set on every refresh.
let longRunThenLegs = false;
export function setLongRunThenLegs(allowed: boolean): void {
  longRunThenLegs = allowed;
}
export function isLongRunThenLegsAllowed(): boolean {
  return longRunThenLegs;
}
/** For one synchronous call only, so no other reader sees the value. */
export function withLongRunThenLegs<T>(allowed: boolean | undefined, fn: () => T): T {
  if (allowed === undefined) return fn();
  const saved = longRunThenLegs;
  longRunThenLegs = allowed;
  try {
    return fn();
  } finally {
    longRunThenLegs = saved;
  }
}

/**
 * ASCEND_HEURISTIC(HARD-RUN-AFTER-LEG-STRENGTH): a hard run is not heavy for the legs, but heavy leg strength hurts
 * it for about 6 to 24 hours. The 48 hours before it, and 72 before a test, are the practice of coaches and were
 * never tested. The hard run first and strength the next day is fine.
 */
export function isHardRun(t: SessionTemplate): boolean {
  if (t.type === 'strength' || templateSport(t) !== 'running') return false;
  // Only what a template says itself: without a profile nothing is assumed.
  const intensity = t.baseStressProfile?.intensity;
  return intensity === 'moderate' || intensity === 'high' || isTestOrRace(t);
}

function isLegStrength(t: SessionTemplate): boolean {
  return t.type === 'strength' && isLegHeavyTemplate(t);
}

function hardRunAfterLegStrength(a: SessionTemplate, aDate: string, b: SessionTemplate, bDate: string): boolean {
  const [strength, strengthDate, run, runDate] = isLegStrength(a) && isHardRun(b) ? [a, aDate, b, bDate] : isLegStrength(b) && isHardRun(a) ? [b, bDate, a, aDate] : [];
  if (!strength || !run || !strengthDate || !runDate) return false;
  const gap = daysBetween(strengthDate, runDate);
  if (gap === 0) return !hardSameDayAllowed(strength, run);
  // The run first is fine.
  if (gap < 0) return false;
  // For a test or race the leg fatigue index decides, in `findHeavyConflicts`.
  if (isTestOrRace(run)) return false;
  return gap <= 1;
}

// The setting "Zware dingen op één dag", at least 6 hours apart, so the days around it stay easy. Off by default
// and set on every refresh.
let hardSameDay = false;
export function setHardSameDayAllowed(allowed: boolean): void {
  hardSameDay = allowed;
}
export function isHardSameDayAllowed(): boolean {
  return hardSameDay;
}
/**
 * For one synchronous call only, so no other reader sees a value you did not accept. Without a value the stored one
 * stays.
 */
export function withHardSameDay<T>(allowed: boolean | undefined, fn: () => T): T {
  if (allowed === undefined) return fn();
  const saved = hardSameDay;
  hardSameDay = allowed;
  try {
    return fn();
  } finally {
    hardSameDay = saved;
  }
}

// Only strength with a run. A hike is a whole day out, so never with that.
function hardSameDayAllowed(a: SessionTemplate, b: SessionTemplate): boolean {
  if (!hardSameDay) return false;
  const run = (t: SessionTemplate) => templateSport(t) === 'running';
  return (a.type === 'strength' && run(b)) || (run(a) && b.type === 'strength');
}

function isIntendedOrder(a: SessionTemplate, aDate: string, b: SessionTemplate, bDate: string, templateMap?: Map<string, SessionTemplate>): boolean {
  // Positive when b comes after a.
  const gap = daysBetween(aDate, bDate);
  if (Math.abs(gap) !== 1) return Math.abs(gap) > 1;
  // A training without a weekday of its own takes the day of the slot it fills. Otherwise either order would count
  // as intended, and a move could swap the two.
  const dayOf = (t: SessionTemplate) => t.defaultDayOfWeek ?? templateMap?.get(patternSlotOf(t.id))?.defaultDayOfWeek;
  const aDay = dayOf(a);
  const bDay = dayOf(b);
  if (aDay === undefined || bDay === undefined || aDay === bDay) return true;
  return gap > 0 ? aDay < bDay : bDay < aDay;
}
