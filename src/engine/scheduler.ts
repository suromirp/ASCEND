import type { PlannedSession, SessionTemplate, SessionLog } from '../models/training';
import type { Program } from '../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../models/goalEngineConfig';
import { addDays, daysBetween, mondayOfWeek, todayISO, weekDates, weekdayOf } from '../utils/dates';
import { resolveEffectiveStressProfile } from './stressProfile';
import { templateSport } from './sports';
import { isWeekendBlockOn, isWeekendBlockPair, prefersEachOther } from './weekendBlock';
import { detectRecentSpike } from './progressionSpikes';
import { resolveEffectiveFullDuration } from './substitutions';
import { searchWeeklyPlacement, type PlacementRequest, type WeekPlacementCandidate } from './candidatePlacement';
import { FATIGUE_THRESHOLDS, clampFactor, legFatigueOn, type LegFatigueResult } from './legFatigue';
import { patternSlotOf } from './programLayout';
import { hasCountedBudget, isMinutesOff } from './timeBudget';
import { hasRole, isTestOrRace } from './templateRoles';
import { resolveTestRest, TEST_REST_ADVICE, type TestRestHours } from './testRest';

// ASCEND's scheduling engine is deterministic on purpose (spec §16, §29):
// it never guesses and it never runs an LLM in the loop. A future AI layer
// may translate free-text ("I only have 30 minutes Wednesday") into
// constraints, but every constraint still flows through the plain functions
// below. UI components call these functions and render their output — they
// never re-implement the rules themselves.
//
// V1 enforces one rule concretely: two "leg-heavy" sessions should not land
// within 48 hours of each other. Sports-science review (Fase 2, September
// 2026) refined this in two ways:
// 1. Leg-heaviness is now read through resolveEffectiveStressProfile()
//    (engine/stressProfile.ts) — the same source strengthScheduling.ts
//    already used — instead of a separately-maintained hardcoded template-id
//    set that had quietly drifted out of sync (tpl_hill_intervals and
//    tpl_long_run are both lowerBodyLoad:'heavy' in data/defaultProgram.ts,
//    but were never in the old set).
// 2. The 1-calendar-day minimum stays the conservative default, but widens
//    to 2 days when either session's own logged data shows it was unusually
//    heavy (a single-session spike per engine/progressionSpikes.ts, or a
//    logged RPE >= 9) — a normal/moderate leg day still only needs the
//    original 1-day gap.
//
// Other rules from the brief (avoid stacking too many high-load days,
// preserve optional sessions last, etc.) are documented here as the natural
// next additions but are not yet enforced — see README "Roadmap".

// The muscles a session loads heavily. Heavy work for the same muscles
// needs ~48 hours before the next heavy session for those muscles — the
// rule ASCEND always applied to leg days, and since production feedback
// (Bovenlichaam A and Bovenlichaam B on consecutive days) also to the upper body.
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

// data/defaultProgram.ts deliberately schedules Saturday's hill intervals
// and Sunday's long run back-to-back with no 48h gap between them ("Bewust
// een aaneengesloten, zwaar weekend... omdat dat 'op vermoeide benen'
// trainen hier het punt is, niet een fout") — both templates are
// lowerBodyLoad:'heavy', so without this explicit exception the unified
// leg-heavy check above would now flag that intentional pairing as a
// conflict. Only exempts these two FROM EACH OTHER — either one still
// conflicts normally with any other leg-heavy session (e.g. tpl_lower_a).
//
// Time-budget scheduling redesign (Fase 2): the hardcoded
// INTENTIONAL_BACK_TO_BACK_TEMPLATE_IDS set this used to be is now data —
// SessionTemplate.pairingOverride (models/training.ts) — instead of code,
// so a future intentional exception never again needs a scheduler.ts edit.
// Checked on either side (an override is only ever asserted from one
// template about a specific other one, never assumed symmetric).
// With the setting Weekendblok off (I-375, engine/weekendBlock.ts) the pairs with a run in them lose the exception.
export { isWeekendBlockPair, isWeekendBlockOn, setWeekendBlock, withWeekendBlock } from './weekendBlock';

export function isIntentionalBackToBack(templateA: SessionTemplate, templateB: SessionTemplate): boolean {
  if (!prefersEachOther(templateA, templateB)) return false;
  return isWeekendBlockOn() || !isWeekendBlockPair(templateA, templateB);
}

// ASCEND_HEURISTIC(LOAD-AWARE-SPACING): the reviewed evidence supports
// ~48-72h for heavy/damaging lower-body work but only ~24-48h for a
// light/moderate, well-tolerated one — a single flat number can't represent
// both. This widens the minimum gap to 2 calendar days only when a
// session's own log shows it was unusually heavy (a logged RPE >= 9, or it
// was itself a single-session spike per engine/progressionSpikes.ts against
// its own prior baseline); otherwise the original 1-day minimum applies. A
// session with no log yet (nothing has happened there) always uses the
// conservative 1-day default — never assumed heavy in advance.
export function requiredSpacingDays(sessionId: string, recentLogs: SessionLog[]): number {
  const ownLog = recentLogs.find((l) => l.plannedSessionId === sessionId);
  if (!ownLog) return 1;
  if (ownLog.rpe !== undefined && ownLog.rpe >= 9) return 2;
  // Candidate-first, matching detectRecentSpike's own contract; it filters
  // the rest to the 30 days strictly before the candidate itself, so exact
  // ordering of the remainder doesn't matter here.
  const rest = recentLogs.filter((l) => l !== ownLog);
  return detectRecentSpike([ownLog, ...rest]).detected ? 2 : 1;
}

// The other session that would be heavy for the SAME muscles too close to
// `date`: legs with the spike-aware spacing above, upper body with the
// plain 48-hour rule. Shared by proposeMove and every other place that
// moves a session to a day of its own choosing.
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

// Hard gate for every placement search: a date is only valid for a
// template when nothing heavy for the same muscles sits within its
// recovery window (CLAUDE.md's 48-hour rule, no longer just a soft cost).
export function respectsHeavySpacing(
  date: string,
  template: SessionTemplate,
  sessions: PlannedSession[],
  templateMap: Map<string, SessionTemplate>,
  recentLogs: SessionLog[] = [],
  sessionId = '',
): boolean {
  if (findHeavyConflicts(sessionId, template, date, sessions, templateMap, recentLogs).length > 0) return false;
  // A test or race also needs fresh legs from what can't be moved (logged sessions).
  if (FRESH_LIMIT[template.id] !== undefined && freshnessAt(date, sessions.filter((s) => s.id !== sessionId), templateMap, recentLogs).index > FRESH_LIMIT[template.id]) return false;
  return true;
}

// --- a test or race: fresh legs by the leg fatigue index ----------------------
// (engine/legFatigue.ts; docs/onderzoek/Spierbelasting en beenvermoeidheid.md).
// Before the test the index decides, not a fixed number of days: a short,
// familiar Lower A two days before is fine, a full one the day before is not,
// and a first hike after a break counts longer. The day after a test stays
// easy (expert rule), and on the test day itself only strength after the test,
// with the setting "Zware dingen op één dag".
const FRESH_LIMIT: Record<string, number> = { tpl_test_run: FATIGUE_THRESHOLDS.test.fresh, tpl_race: FATIGUE_THRESHOLDS.race.doubt };
const isTestLike = (t: SessionTemplate) => FRESH_LIMIT[t.id] !== undefined;

// What the index needs beyond the sessions, the same as the Benen card uses
// (components/LegFatigueCard.tsx#useLegFatigueInputs): today, your weight
// and the length each session is actually planned at. Set on every refresh;
// without it (tests, the first sync at start) the template's full length.
// docs/onderzoek/Planning op een lijn.md, conflict 5: one index for planner,
// card and proposal sheet.
export interface FreshnessContext {
  today: string;
  bodyKg?: number;
  program?: Program | null;
  minutesOf: (session: PlannedSession, template: SessionTemplate) => number;
}
let freshnessContext: FreshnessContext | undefined;
export function setFreshnessContext(ctx: FreshnessContext | undefined): void {
  freshnessContext = ctx;
}

// Je eigen beenindex (engine/legIndexLearning.ts): de factor waarmee de planner rekent, altijd
// legIndexSafeFactor, dus nooit onder 1. Gezet bij elke refresh; een voorbeeld in een voorstel geeft zijn eigen
// waarde mee (withLegFactor), zoals de andere registers. Zonder (tests, de eerste sync) 1: het model.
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

// The index on `date` from these planned sessions and the logs. Pain and
// soreness are signals for you, not for placing sessions: left out here.
// Planned sessions of the 6 weeks before count, as on the card: they say
// whether your legs are used to it (only the last 10 days add points).
export function freshnessAt(date: string, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, logs: SessionLog[], extra?: { id: string; templateId: string; date: string; plannedMinutes?: number }): LegFatigueResult {
  const ctx = freshnessContext;
  const planned = sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate < date && daysBetween(s.scheduledDate, date) <= (ctx ? 52 : 10) && (!ctx || s.scheduledDate >= ctx.today));
  if (extra) planned.push({ id: extra.id, templateId: extra.templateId, scheduledDate: extra.date, weekStartDate: mondayOfWeek(extra.date), status: 'planned', order: 0, plannedMinutes: extra.plannedMinutes });
  const quietLogs = logs.filter((l) => l.completedDate < date && daysBetween(l.completedDate, date) <= 52).map((l) => ({ ...l, painAreas: undefined, painReports: undefined }));
  return legFatigueOn(date, { logs: quietLogs, plannedSessions: planned, templates: [...templateMap.values()], today: '0000-01-01', bodyKg: ctx?.bodyKg, program: ctx?.program, minutesOf: ctx?.minutesOf, factor: plannerLegFactor });
}

// The planned sessions that make a test day too heavy, largest first, until
// what is left is under the limit.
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
    // A logged session can't be moved any more: it only counts.
    if (!session || c.logged) continue;
    blockers.push(session);
    left -= c.points;
  }
  return blockers;
}

// On a test or race day itself: what else may be there (strength after the
// test only with "Zware dingen op één dag"). Shared with the week check.
export function conflictsOnTestDay(other: SessionTemplate): boolean {
  if (other.type === 'recovery') return false;
  if (other.type === 'strength') return isLegHeavyTemplate(other) && !hardSameDay;
  return isHardRun(other) || isLegHeavyTemplate(other) || isTestLike(other);
}

// Pairwise rules that stay around a test: the same day, the day after, and the rest before a test (not a race):
// at least 72 hours (or 48 with the setting) after the last heavy day for running or legs.
function testPairConflict(test: SessionTemplate, testDate: string, other: SessionTemplate, otherDate: string): boolean {
  const gap = daysBetween(testDate, otherDate); // > 0: the other comes after the test
  if (gap === 0) return conflictsOnTestDay(other);
  if (gap === 1) return other.type !== 'strength' && (isHardRun(other) || isLegHeavyTemplate(other));
  if (gap < 0 && -gap < testRestDays && isTestOnly(test) && isHeavyBeforeTest(other)) return true;
  return false;
}

// --- rest before a test (docs/beslissingen/2026-11-02-rust-voor-een-test.md) ---------
// A test (role test, not a race) stands at least 72 hours after the last heavy day for running or the legs: a
// heavy leg day, the long run, hills or intervals that count as heavy for the legs, a hike. Read through the
// roles and the stress profile, never through template ids. Setting "Rust voor een test": 72 hours (the
// advice) or 48. Set from the settings on every refresh, like "Zware dingen op één dag".
let testRestDays = TEST_REST_ADVICE / 24;
export function setTestRestHours(hours: TestRestHours | undefined): void {
  testRestDays = resolveTestRest(hours) / 24;
}
export function testRestHours(): TestRestHours {
  return testRestDays === 2 ? 48 : 72;
}
// The value for one synchronous call only (a test or a preview), put back at once.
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
// A heavy day for running or the legs, as the rest before a test counts it. A test or race itself is not.
export function isHeavyBeforeTest(t: SessionTemplate): boolean {
  if (t.type === 'recovery' || isTestOrRace(t)) return false;
  return isLegHeavyTemplate(t) || hasRole(t, 'long');
}
// Too close before a test: the other day lies 1 to (rest days - 1) days before it.
export function tooCloseBeforeTest(heavyDate: string, testDate: string): boolean {
  const gap = daysBetween(heavyDate, testDate);
  return gap >= 1 && gap < testRestDays;
}

// Een log van beenkracht zonder geplande training (bijvoorbeeld van MacroFactor): voor de afstand tussen zware
// beendagen telt hij als een vaste rij op de dag van doen, die nooit verschuift. Alleen vlak om `date`, anders
// kost het elke aanroep een heel logboek. Id met voorvoegsel, zodat niemand hem voor een geplande training aanziet.
const LOOSE_LOG_PREFIX = 'looselog:';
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

// Every session that would clash, not just the first: moving one session
// can land it between two others (production feedback: a cascade fixed one
// clash and reported "opgelost" while a second one stayed).
export function findHeavyConflicts(
  sessionId: string,
  template: SessionTemplate,
  date: string,
  sessionsIn: PlannedSession[],
  templateMap: Map<string, SessionTemplate>,
  recentLogs: SessionLog[] = [],
): PlannedSession[] {
  // Een losse beenkrachtlog (zonder geplande training) is ook gedaan werk voor de benen (I-361).
  const sessions = [...sessionsIn, ...looseLegStrengthDays(recentLogs, templateMap, date)];
  const pairwise = sessions.filter((s) => {
    if (s.id === sessionId || s.status === 'skipped') return false;
    const other = templateMap.get(s.templateId);
    if (!other) return false;
    if (isTestLike(template)) return testPairConflict(template, date, other, s.scheduledDate);
    if (isTestLike(other)) {
      if (testPairConflict(other, s.scheduledDate, template, date)) return true;
      // Before the test: does this session make the test day too heavy?
      const before = daysBetween(date, s.scheduledDate);
      if (before < 1 || before > 7) return false;
      const rest = sessions.filter((o) => o.id !== sessionId && o.id !== s.id);
      const without = freshnessAt(s.scheduledDate, rest, templateMap, recentLogs).index;
      const withIt = freshnessAt(s.scheduledDate, rest, templateMap, recentLogs, { id: sessionId || 'candidate', templateId: template.id, date, plannedMinutes: sessions.find((o) => o.id === sessionId)?.plannedMinutes }).index;
      return withIt > FRESH_LIMIT[other.id] && withIt - without >= 0.5;
    }
    const shared = sharedHeavyAxes(template, other);
    if (shared.length === 0) return hardRunAfterLegStrength(template, date, other, s.scheduledDate);
    // The intended back-to-back (hill intervals Saturday, long run Sunday)
    // is exactly that: the next day, in that order. Never both on the
    // same day, and never the other way round (production feedback: a
    // suggestion put hill intervals on the long run's own Sunday).
    if (isIntentionalBackToBack(template, other) && isIntendedOrder(template, date, other, s.scheduledDate, templateMap)) return false;
    const gap = Math.abs(daysBetween(s.scheduledDate, date));
    if (!shared.includes('lowerBodyLoad')) return gap <= 1;
    if (gap === 0 && hardSameDayAllowed(template, other)) return false;
    const extra = Math.max(requiredSpacingDays(sessionId, recentLogs), requiredSpacingDays(s.id, recentLogs)) - 1;
    const first = date <= s.scheduledDate ? template : other;
    const second = first === template ? other : template;
    let need = legSpacingDays(first, second);
    // Leg strength the day after the long run (the setting) only when the day before the long run is not
    // already heavy for the legs: never three heavy leg days in a row.
    if (need === 0 && legHeavyDayBefore(first === template ? date : s.scheduledDate, sessions, templateMap, [sessionId, s.id])) need = 1;
    // The other side of the same three in a row: this session heavy for the legs on D, the long run on D+1 and
    // strength on D+2 that only stands there because of the setting. Then the strength session is the clash.
    if (s.scheduledDate === addDays(date, 2) && longRunAfter(addDays(date, 1), other, sessions, templateMap, [sessionId, s.id])) return true;
    return gap <= need + extra;
  });
  if (!isTestLike(template)) return pairwise;
  const blockers = freshnessBlockers(date, FRESH_LIMIT[template.id], sessions.filter((s) => s.id !== sessionId), templateMap, recentLogs);
  return [...pairwise, ...blockers.filter((b) => !pairwise.some((p) => p.id === b.id))];
}

// ASCEND_HEURISTIC(LEG-SPACING-BY-PAIR): the days that must lie between two
// heavy leg sessions depend on what kind of load they are, not one flat
// 48 hours (production feedback, October 2026; the long run since
// docs/beslissingen/2026-11-02-48-uur-lange-duurloop.md):
// - after a hike with a lot of descending (mountain hike, hike day one):
//   72 hours before the next heavy leg session. Descending is the most
//   muscle-damaging load there is (eccentric work).
// - the easy long run and leg strength: 48 hours in either order, the long
//   run counts as heavy for the legs. Only with the setting "Beenkracht de
//   dag na de lange duurloop" may strength follow the long run after 24
//   hours, never the other way round (findHeavyConflicts adds: not when the
//   day before the long run is heavy for the legs too).
// - everything else (leg strength and hill intervals, two strength days):
//   48 hours, as before.
// Returned as the largest gap in days that still counts as too close:
// 0 = the next day is fine, 1 = one day between (48h), 2 = two (72h).
export function legSpacingDays(first: SessionTemplate, second: SessionTemplate): number {
  // A sport day that counts (engine/sportDays.ts) carries its own rest: 72 hours is 2 days between, 48 one, 24 none.
  if (first.legRestHours !== undefined) return Math.max(0, Math.round(first.legRestHours / 24) - 1);
  const isHike = (t: SessionTemplate) => templateSport(t) === 'hiking' && resolveEffectiveStressProfile(t).eccentricLoad !== 'none';
  if (isHike(first) && !isHike(second)) return 2;
  if (longRunThenLegs && isEasyVolume(first) && second.type === 'strength') return 0;
  return 1;
}

// Long and easy running: mostly volume (the long run in the default program).
function isEasyVolume(t: SessionTemplate): boolean {
  return templateSport(t) === 'running' && resolveEffectiveStressProfile(t).intensity === 'low';
}

// A session heavy for the legs on the day before `date`, leaving out `exclude` (the pair itself).
export function legHeavyDayBefore(date: string, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, exclude: string[] = []): boolean {
  const before = addDays(date, -1);
  return sessions.some((o) => {
    if (o.scheduledDate !== before || o.status === 'skipped' || exclude.includes(o.id)) return false;
    const t = templateMap.get(o.templateId);
    return !!t && isLegHeavyTemplate(t);
  });
}

// On `date` a session after which `strength` may follow the next day (legSpacingDays 0, so only with the setting).
function longRunAfter(date: string, strength: SessionTemplate, sessions: PlannedSession[], templateMap: Map<string, SessionTemplate>, exclude: string[]): boolean {
  if (!longRunThenLegs) return false;
  return sessions.some((o) => {
    if (o.scheduledDate !== date || o.status === 'skipped' || exclude.includes(o.id)) return false;
    const t = templateMap.get(o.templateId);
    return !!t && isLegHeavyTemplate(t) && legSpacingDays(t, strength) === 0;
  });
}

// Setting (Planning → Geavanceerd → Beenkracht de dag na de lange duurloop): off by default.
// Set from the settings on every refresh, like "Zware dingen op één dag" below.
let longRunThenLegs = false;
export function setLongRunThenLegs(allowed: boolean): void {
  longRunThenLegs = allowed;
}
export function isLongRunThenLegsAllowed(): boolean {
  return longRunThenLegs;
}
// The value for one synchronous call only (the preview of a proposal), put back at once.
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

// ASCEND_HEURISTIC(HARD-RUN-AFTER-LEG-STRENGTH): a hard run (tempo,
// fartlek, intervals, a test or a race) does not count as heavy for the
// legs, but it is the session heavy leg strength hurts most: strength
// lowers running performance for about 6 to 24 hours, and coaches keep 48
// hours between heavy legs and a key run, 72 before a test or race
// (docs/onderzoek/Trainingsvormen en varianten.md; expert opinion, the 48
// hours itself was never tested). The other way round (hard run first,
// strength the next day) is fine. Same day only with the setting "Zware
// dingen op één dag".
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
  if (gap < 0) return false; // the run first: fine
  if (isTestOrRace(run)) return false; // the leg fatigue index decides (findHeavyConflicts)
  return gap <= 1;
}

// Setting (Training → Zware dingen op één dag): leg strength and a hard
// run on the same day, at least 6 hours apart, so the days around stay
// easy. Off by default. Set from the settings on every refresh, like the
// registries in engine/substitutions.ts.
let hardSameDay = false;
export function setHardSameDayAllowed(allowed: boolean): void {
  hardSameDay = allowed;
}
export function isHardSameDayAllowed(): boolean {
  return hardSameDay;
}
// The value for one synchronous call only (the preview of a proposal), put back at once, so no
// other reader ever sees a value you did not accept. Nothing given: the stored value stays.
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

// Only strength with a run, never two strength sessions or two runs, and
// never a hike (that's a whole day out).
function hardSameDayAllowed(a: SessionTemplate, b: SessionTemplate): boolean {
  if (!hardSameDay) return false;
  const run = (t: SessionTemplate) => templateSport(t) === 'running';
  return (a.type === 'strength' && run(b)) || (run(a) && b.type === 'strength');
}

function isIntendedOrder(a: SessionTemplate, aDate: string, b: SessionTemplate, bDate: string, templateMap?: Map<string, SessionTemplate>): boolean {
  const gap = daysBetween(aDate, bDate); // > 0: b comes after a
  if (Math.abs(gap) !== 1) return Math.abs(gap) > 1;
  // A training without a weekday of its own (Heuvelsprints en afdalen, a mountain
  // hike) takes the day of the slot it fills: the hill slot on Saturday, the
  // long slot on Sunday. Without that, either order counted as intended and a
  // move could swap the two into the wrong order, still 24 hours apart
  // (Doorloop, punt 12).
  const dayOf = (t: SessionTemplate) => t.defaultDayOfWeek ?? templateMap?.get(patternSlotOf(t.id))?.defaultDayOfWeek;
  const aDay = dayOf(a);
  const bDay = dayOf(b);
  if (aDay === undefined || bDay === undefined || aDay === bDay) return true;
  return gap > 0 ? aDay < bDay : bDay < aDay;
}

export interface ScheduleChange {
  sessionId: string;
  templateId: string;
  templateName: string;
  fromDate: string;
  toDate: string;
  // A skipped training back on the plan ("Toch doen"). Without it a change
  // with toDate === fromDate means a skip.
  restore?: boolean;
}

export interface ScheduleProposal {
  changes: ScheduleChange[];
  reason: string;
  resolved: boolean;
  // Groep C, Fase 8 — overlevende, niet-gekozen complete weekkandidaten uit
  // searchWeeklyPlacement's cascade-aanroep, direct herbruikbaar door
  // engine/proposalEngine.ts#wrapAsPlanChangeProposal via
  // candidatePlacement.ts#weekCandidatesToAlternatives. Leeg wanneer er geen
  // cascade nodig was (geen conflict) of geen alternatieven overleefden.
  alternatives?: WeekPlacementCandidate[];
  // De botsing in één korte zin, voor een blad dat ook een eigen reden van de dag noemt (engine/weekDrag.ts#decideMove).
  short?: string;
  // A question instead of Akkoord: the dialog shows `reason` and these two buttons (engine/weekDrag.ts#decideMove).
  confirm?: { yes: string; no: string };
  // Two trainings of one week that trade days (engine/weekSwap.ts): always exactly two changes, written
  // together or not at all (AppDataContext#applyProposal, storage/weekSwap.ts).
  swap?: true;
}

function templateName(templates: Map<string, SessionTemplate>, id: string): string {
  return templates.get(id)?.name ?? id;
}

// ASCEND_HEURISTIC(TIME-BUDGET-SCHEDULING): time-budget scheduling redesign
// (production feedback: "1 trainingsdag = 1 training" was too rigid for
// anyone combining strength + running + hiking). Replaces the boolean
// "is this date already occupied" gate with a richer question: does this
// date have enough remaining time budget for one more session. Two
// independent, never-merged concerns feed the final answer — the caller's
// `sameDayPairingPreference` (a pure user preference, checked first,
// short-circuits everything else) and the day's own `DailyTimeBudget` (an
// objective practical constraint) — this function never reasons about
// recovery/training load at all; that stays engine/scheduler.ts's own
// separate leg-heavy check (requiredSpacingDays above, and Groep C's soft
// candidatePlacement.ts scoring),
// queried independently by the same callers.
//
// No budget configured for this weekday (the honest default until a
// Settings UI exists to set one, or for any day the user never filled in)
// never fabricates a ceiling — falls back to the original "only when
// genuinely empty" behavior, deferring entirely to the leg-heavy/
// interference checks for safety instead of a guessed time constraint.
export function dayHasRoomFor(
  date: string,
  candidateTemplate: SessionTemplate,
  weekSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  program: Program | null | undefined,
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined,
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'] = 'automatic',
  // Alleen bij Uit: een vrije dag voor vandaag telt niet meer als uitweg (engine/timeBudget.ts).
  asOf?: string,
): boolean {
  const existing = weekSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate === date);

  if (sameDayPairingPreference === 'never') {
    return existing.length === 0;
  }

  const budget = dailyTimeBudget?.[weekdayOf(date)];
  if (!budget) {
    return existing.length === 0;
  }

  // Trainingstijd per dag staat uit (I-442): de minuten tellen niet. Een lege dag mag altijd, een tweede training
  // alleen als de week geen andere vrije trainingsdag meer heeft, nooit een derde. De rest (zware dingen, loop
  // eerst, beenregel) toetsen de aanroepers zelf, zoals bij elk budget.
  if (isMinutesOff(budget)) {
    if (existing.length === 0) return true;
    if (existing.length >= 2) return false;
    return !weekDates(mondayOfWeek(date)).some((d) =>
      d !== date
      && (asOf === undefined || d >= asOf)
      && dailyTimeBudget?.[weekdayOf(d)] !== undefined
      && !weekSessions.some((s) => s.status !== 'skipped' && s.scheduledDate === d),
    );
  }

  const existingMinutes = existing.reduce((sum, s) => {
    const template = templateById.get(s.templateId);
    return template ? sum + resolveEffectiveFullDuration(template, date, program) : sum;
  }, 0);
  const candidateMinutes = resolveEffectiveFullDuration(candidateTemplate, date, program);
  const totalMinutes = existingMinutes + candidateMinutes;

  if (budget.hardMaximumMinutes !== undefined && totalMinutes > budget.hardMaximumMinutes) {
    return false;
  }

  // 'only_if_useful': pairing is allowed, but only within the plain
  // preferred budget (no soft-flex overshoot) — a stricter margin than
  // 'automatic'/'always', since this mode means "only pair when there's
  // truly no better option", not "pair whenever it roughly fits".
  const ceiling = sameDayPairingPreference === 'only_if_useful' && existing.length > 0
    ? budget.preferredMinutes
    : budget.preferredMinutes + budget.softFlexMinutes;
  return totalMinutes <= ceiling;
}

// Proposes moving one session to a new date, cascading a single conflicting
// leg-heavy session out of the way within the same week if needed. Returns a
// proposal for the UI to confirm — nothing is mutated here.
//
// Time-budget scheduling redesign (Fase 3): the cascade search's free-day
// gate is dayHasRoomFor (budget-aware) rather than the plain isSlotFree —
// the trailing three params are optional and default to the exact old
// "only when genuinely empty" behavior (dayHasRoomFor's own fallback when no
// budget is configured), so every existing caller that doesn't pass them is
// unaffected.
export function proposeMove(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  sessionId: string,
  targetDate: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  // Days before this date are history: the cascade never moves a session
  // onto one, and never moves a session that already lies there or is
  // already logged (production feedback: Bovenlichaam B jumped to yesterday).
  asOf: string = todayISO(),
): ScheduleProposal {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const session = weekSessions.find((s) => s.id === sessionId);
  if (!session) return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };

  const changes: ScheduleChange[] = [
    {
      sessionId: session.id,
      templateId: session.templateId,
      templateName: templateName(templateMap, session.templateId),
      fromDate: session.scheduledDate,
      toDate: targetDate,
    },
  ];

  // Simulate the week after this move.
  const simulated = weekSessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: targetDate } : s));

  const movedTemplate = templateMap.get(session.templateId);
  if (!movedTemplate) return { changes, reason: 'Geen conflicten gevonden.', resolved: true };
  // Every clash around the new day, not only the first: the session can
  // land between two others (production feedback: one clash fixed, the
  // second left in place while the dialog said "opgelost").
  const conflicts = findHeavyConflicts(sessionId, movedTemplate, targetDate, simulated, templateMap, recentLogs);
  if (conflicts.length === 0) {
    return { changes, reason: 'Geen conflicten gevonden.', resolved: true };
  }

  const musclesWith = (other: PlannedSession) => {
    const t = templateMap.get(other.templateId);
    return t ? sharedHeavyAxes(movedTemplate, t).map((axis) => HEAVY_AXIS_LABEL[axis]).join(' en ') : '';
  };

  const history = conflicts.find((c) => c.scheduledDate < asOf || isLooseLogSession(c.id) || recentLogs.some((l) => l.plannedSessionId === c.id));
  if (history) {
    // "Al geweest" alleen als de dag voorbij is; een training van vandaag of later die al gelogd is, heb je gedaan
    // (Lookout, 16 november: de Lange duurloop van zondag moest nog komen).
    const past = history.scheduledDate < asOf;
    const name = templateName(templateMap, history.templateId);
    return {
      changes,
      reason: `Let op: dit valt dicht op ${name}, ook zwaar voor ${musclesWith(history)}. ${past ? 'Die is al geweest' : 'Die heb je al gedaan'}, dus die blijft staan. Liefst ongeveer 48 uur ertussen.`,
      short: `Dicht op ${name}, liefst 48 uur ertussen.`,
      resolved: false,
    };
  }

  // Groep C, Fase 7: searchWeeklyPlacement scores every candidate day for
  // each clashing session and picks the best, instead of first-fit. The
  // 48-hour rule is a hard filter on those days, checked against the week
  // as it will look: the moved session, and every session already shifted.
  const monday = mondayOfWeek(targetDate);
  let working = simulated;
  let compromisedNote: string | undefined;
  let alternatives: WeekPlacementCandidate[] | undefined;
  for (const conflicting of conflicts) {
    const conflictingTemplate = templateMap.get(conflicting.templateId);
    if (!conflictingTemplate) return { changes, reason: unresolvedReason(conflicting), resolved: false };
    const fixed = working.filter((s) => s.id !== conflicting.id);
    const hardValidDatesProvider = (template: SessionTemplate, tentativePlacements: { sessionOrDraft: string; date: string }[]) => {
      const tentativeAsSessions: PlannedSession[] = tentativePlacements.map((p, i) => ({
        id: p.sessionOrDraft,
        templateId: template.id,
        scheduledDate: p.date,
        weekStartDate: monday,
        status: 'planned' as const,
        order: 1000 + i,
      }));
      const context = [...fixed, ...tentativeAsSessions];
      return weekDates(monday).filter(
        (d) =>
          d !== conflicting.scheduledDate &&
          d >= asOf &&
          dayHasRoomFor(d, template, context, templateMap, program, dailyTimeBudget, sameDayPairingPreference, asOf) &&
          respectsHeavySpacing(d, template, context, templateMap, recentLogs, conflicting.id),
      );
    };
    const toPlace: PlacementRequest[] = [{ template: conflictingTemplate, source: 'cascade', sessionId: conflicting.id }];
    const result = searchWeeklyPlacement(toPlace, fixed, hardValidDatesProvider, templateMap, recentLogs, new Map());
    const newSpot = result.status === 'clean' || result.status === 'compromised' ? result.bestFound.placements[0]?.date : undefined;
    if (!newSpot) return { changes, reason: unresolvedReason(conflicting), resolved: false };
    if (result.status === 'compromised') compromisedNote ??= result.compromisedReason;
    if (result.status === 'clean' || result.status === 'compromised') alternatives ??= result.alternatives;
    changes.push({
      sessionId: conflicting.id,
      templateId: conflicting.templateId,
      templateName: templateName(templateMap, conflicting.templateId),
      fromDate: conflicting.scheduledDate,
      toDate: newSpot,
    });
    working = working.map((s) => (s.id === conflicting.id ? { ...s, scheduledDate: newSpot } : s));
  }

  const names = conflicts.map((c) => templateName(templateMap, c.templateId)).join(' en ');
  const reason = compromisedNote
    ? `Let op: ${compromisedNote} ${names} ${conflicts.length === 1 ? 'schuift' : 'schuiven'} op naar de minst slechte optie.`
    : `Zware training voor ${musclesWith(conflicts[0])} hoort ongeveer 48 uur uit elkaar te liggen: ${names} ${conflicts.length === 1 ? 'schuift' : 'schuiven'} op.`;
  return { changes, reason, resolved: true, alternatives };

  function unresolvedReason(conflicting: PlannedSession): string {
    const keys = Object.keys(dailyTimeBudget ?? {});
    const advice = keys.length === 0
      ? 'Zonder ingestelde trainingstijd staat er hoogstens één training per dag; stel bij Instellingen, Planning, Trainingstijd per dag in hoeveel tijd je hebt, dan mogen er twee op een dag.'
      : !hasCountedBudget(dailyTimeBudget)
        ? 'Trainingstijd per dag staat uit: een tweede training op een dag mag alleen als er geen andere vrije dag in de week is. Verplaats hem zelf of zet de trainingstijd weer aan.'
        : 'Geef een dag meer tijd bij Instellingen, Planning, Trainingstijd per dag, of verplaats hem zelf.';
    return `Let op: ${templateName(templateMap, conflicting.templateId)} valt nu binnen de hersteltijd van een andere zware sessie voor ${musclesWith(conflicting)} (ongeveer 48 uur). Deze week is er geen dag met genoeg trainingstijd over om hem heen te schuiven. ${advice}`;
  }
}

// "Toch doen": a skipped training back on its own day. When it fits the rules
// there, that is all; when it clashes with a heavy session, the same cascade
// as a move proposes where the other one goes, and you see it first. A day
// that is already past cannot come back (Doorloop, punt 4).
export function proposeBackOnPlan(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  sessionId: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  asOf: string = todayISO(),
): ScheduleProposal {
  const session = weekSessions.find((s) => s.id === sessionId);
  if (!session || session.status !== 'skipped') return { changes: [], reason: 'Sessie niet gevonden.', resolved: false };
  if (session.scheduledDate < asOf) return { changes: [], reason: 'Die dag is al voorbij. Kies een dag die nog komt.', resolved: false };
  const back = weekSessions.map((s) => (s.id === sessionId ? { ...s, status: 'planned' as const } : s));
  const move = proposeMove(back, templates, sessionId, session.scheduledDate, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, asOf);
  const [first, ...rest] = move.changes;
  if (!first) return move;
  const name = first.templateName;
  return {
    ...move,
    changes: [{ ...first, restore: true }, ...rest],
    reason: rest.length === 0 && move.resolved ? `${name} staat weer op de planning.` : move.reason,
  };
}

export function skipSession(session: PlannedSession): PlannedSession {
  return { ...session, status: 'skipped' };
}

// Phase 5 ("skipSession folded into the same pattern" — Technical
// Architecture v0.3.1 REVISED): skipSession() itself stays the underlying
// mutator, unchanged; this is the missing ScheduleProposal-producing
// sibling proposeMove() already has, so a skip goes through the same
// confirm-before-applying UI instead of mutating instantly and silently.
// A same-date change (toDate === fromDate) is how a skip is represented —
// engine/proposalEngine.ts and AppDataContext#applyProposal both already
// read that shape to mean "skip", matching proposeNoTimeToday's fallback.
export function proposeSkip(session: PlannedSession, templates: SessionTemplate[]): ScheduleProposal {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  return {
    changes: [{
      sessionId: session.id,
      templateId: session.templateId,
      templateName: templateName(templateMap, session.templateId),
      fromDate: session.scheduledDate,
      toDate: session.scheduledDate,
    }],
    reason: 'Sessie wordt overgeslagen.',
    resolved: true,
  };
}

// "Geen tijd vandaag" — try to move every one of today's sessions to the
// next free day this week; falls back to skip if the week is full.
//
// Time-budget scheduling redesign (Fase 3): same dayHasRoomFor rewiring and
// backward-compatible optional trailing params as proposeMove above.
//
// I-147: een latere dag moet open zijn. Eerst de eerste dag met ruimte die open is (`isOpen`, de dagen die je hebt
// ingesteld) en zonder test of wedstrijd ernaast volgens de afstandsregels hierboven (findHeavyConflicts); een dag naast
// een test kiest hij ook niet als terugval (I-164). Een voorstel dat iets op een dichte dag zet of een rij raakt die blijft
// (`stays`), telt niet; dan de volgende dag. Lukt niets, dan de bestaande uitkomst: overslaan, zichtbaar als voorstel of
// melding. Een rij die blijft krijgt geen voorstel. `window: 'week'` probeert na de latere dagen ook de eerdere van de
// week (vanaf `asOf`), voor een week die nog moet komen.
export interface NoTimeOptions {
  isOpen?: (date: string) => boolean;
  stays?: (session: PlannedSession) => boolean;
  window?: 'later' | 'week';
  asOf?: string;
}

export function proposeNoTimeToday(
  weekSessions: PlannedSession[],
  templates: SessionTemplate[],
  todayDate: string,
  recentLogs: SessionLog[] = [],
  program?: Program | null,
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>,
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'],
  options: NoTimeOptions = {},
): ScheduleProposal[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const isOpen = options.isOpen ?? (() => true);
  const stays = options.stays ?? (() => false);
  const stayingIds = new Set(weekSessions.filter(stays).map((s) => s.id));
  const todaysSessions = weekSessions.filter((s) => s.scheduledDate === todayDate && s.status !== 'skipped' && !stayingIds.has(s.id));
  const proposals: ScheduleProposal[] = [];
  let working = weekSessions;
  const monday = mondayOfWeek(todayDate);
  const later = weekDates(monday).filter((d) => d > todayDate);
  const earlier = options.window === 'week' ? weekDates(monday).filter((d) => d < todayDate && d >= (options.asOf ?? todayDate)).reverse() : [];
  // asOf = tomorrow: no time today means nothing may be cascaded ONTO today either. Met eerdere dagen van een week die
  // nog komt: vanaf asOf, en de toets hieronder houdt alles van de dichte dag af.
  const cascadeFrom = earlier.length > 0 ? (options.asOf ?? addDays(todayDate, 1)) : addDays(todayDate, 1);

  for (const session of todaysSessions) {
    const candidateTemplate = templateById.get(session.templateId);
    const hasRoom = (d: string) => !candidateTemplate || dayHasRoomFor(d, candidateTemplate, working, templateById, program, dailyTimeBudget, sameDayPairingPreference, todayDate);
    const nearTest = (d: string) => {
      if (!candidateTemplate) return false;
      const moved = working.map((s) => (s.id === session.id ? { ...s, scheduledDate: d } : s));
      return findHeavyConflicts(session.id, candidateTemplate, d, moved, templateById, recentLogs).some((c) => {
        const t = templateById.get(c.templateId);
        return !!t && isTestLike(t);
      });
    };
    const tryDay = (d: string): ScheduleProposal | undefined => {
      const proposal = proposeMove(working, templates, session.id, d, recentLogs, program, dailyTimeBudget, sameDayPairingPreference, cascadeFrom);
      const fits = proposal.changes.every((c) => c.toDate !== todayDate && isOpen(c.toDate) && (c.sessionId === session.id || !stayingIds.has(c.sessionId)));
      return fits ? proposal : undefined;
    };
    // Geen terugval naar een dag naast een test (I-164): een dichte dag haalt tryDay toch al af, dus de oude terugval
    // koos alleen nog een dag die de afstandsregels rond een test afwijzen.
    const candidates = [...later, ...earlier].filter((d) => hasRoom(d) && isOpen(d) && !nearTest(d));
    let chosen: ScheduleProposal | undefined;
    for (const d of candidates) {
      chosen = tryDay(d);
      if (chosen) break;
    }
    if (chosen) {
      const changes = chosen.changes;
      proposals.push(chosen);
      working = working.map((s) => {
        const change = changes.find((c) => c.sessionId === s.id);
        return change ? { ...s, scheduledDate: change.toDate } : s;
      });
    } else {
      proposals.push({
        changes: [{ sessionId: session.id, templateId: session.templateId, templateName: templateName(templateById, session.templateId), fromDate: todayDate, toDate: todayDate }],
        reason: 'Geen vrije dag meer deze week, sessie wordt overgeslagen.',
        resolved: false,
      });
    }
  }
  return proposals;
}
