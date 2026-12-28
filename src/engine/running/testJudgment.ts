// Your own verdict on a test run and what it does to your paces (2026-10-27-reading-the-test-run.md). A test
// clearly slower than the one before asks first, and any test can be left out afterwards. The log stays; the
// verdict is a list next to the logs (AppSettings.testJudgments). Pure.

import type { SessionLog } from '../../models/training';
import type { BestEffort } from '../../models/sessionMeasures';
import type { TestJudgment, TestVerdict } from '../../models/testJudgment';
import { formatPaceRange, racePaces, type RacePaces } from './racePaces';
import { MANY_STOPS_SENTENCE, EFFORT_VERSION, manyStops, stopsSentence, effortTried, isStaleEffort, isUsableBestEffort } from './bestEffort';
import { countedTests, formatRaceTime, TEST_DISTANCE_KM, testTotals, type CountedTests, type TestJudgmentOptions, type TestResult } from './racePrediction';
import { TEST_TEMPLATE_ID } from './raceBlock';
import { readSaidRaceTime, testsOrSaid } from './saidRaceTime';
import { daysBetween } from '../../utils/dates';
import { idHasRole, type RoleCarrier } from '../planning/templateRoles';

export const MAX_TEST_JUDGMENTS = 60;

export interface TestJudgmentSettings {
  testJudgments?: TestJudgment[];
  askDoubtTest?: boolean;
  saidRaceTime?: unknown;
}

/** The options the paces, the prediction and the watch read. */
export function judgmentOptions(settings: TestJudgmentSettings | undefined, templates?: Iterable<RoleCarrier>): TestJudgmentOptions {
  const said = readSaidRaceTime(settings?.saidRaceTime);
  return { judgments: settings?.testJudgments, ask: settings?.askDoubtTest !== false, ...(templates ? { templates } : {}), ...(said ? { said } : {}) };
}

/** Oldest first; a "Telt niet mee" falls off last, since it is your choice. */
export function capTestJudgments(list: TestJudgment[]): TestJudgment[] {
  const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
  let over = sorted.length - MAX_TEST_JUDGMENTS;
  if (over <= 0) return sorted;
  const drop = new Set<TestJudgment>();
  for (const j of sorted) {
    if (over > 0 && j.verdict === 'counts') {
      drop.add(j);
      over--;
    }
  }
  for (const j of sorted) {
    if (over > 0 && !drop.has(j)) {
      drop.add(j);
      over--;
    }
  }
  return sorted.filter((j) => !drop.has(j));
}

export function upsertTestJudgment(list: TestJudgment[] | undefined, judgment: TestJudgment): TestJudgment[] {
  return capTestJudgments([...(list ?? []).filter((j) => j.logId !== judgment.logId), judgment]);
}

export function removeTestJudgment(list: TestJudgment[] | undefined, logId: string): TestJudgment[] {
  return (list ?? []).filter((j) => j.logId !== logId);
}

/** A restore: union per log, the device's own verdict wins. */
export function mergeTestJudgments(incoming: TestJudgment[] | undefined, current: TestJudgment[] | undefined): TestJudgment[] {
  const byLog = new Map((incoming ?? []).map((j) => [j.logId, j]));
  for (const j of current ?? []) byLog.set(j.logId, j);
  return capTestJudgments([...byLog.values()]);
}

// What a test is, for the person looking at it.

/** "Beste 5 km uit je run: 27:15" or "Hele run: 6,1 km in 36:00". */
export function testBasisLine(t: TestResult): string {
  if (t.basis === 'effort') {
    const stops = stopsSentence(t);
    return `Beste ${String(TEST_DISTANCE_KM).replace('.', ',')} km uit je run: ${formatRaceTime(t.minutes)}${stops ? `. ${stops}` : ''}`;
  }
  return `Hele run: ${String(Math.round(t.km * 100) / 100).replace('.', ',')} km in ${formatRaceTime(t.minutes)}`;
}

/** One dry sentence when a test had much standing still. */
export function testStopsRemark(t: Pick<TestResult, 'basis' | 'stops' | 'stoppedSec'>): string | undefined {
  return t.basis === 'effort' && manyStops(t) ? MANY_STOPS_SENTENCE : undefined;
}

/** A test rated 7 or lower was probably not full effort, so its paces are careful. One quiet sentence; the
 * test still counts. Not for an RPE ASCEND assumed. */
export const NOT_MAXIMAL_RPE = 7;
export function testEffortRemark(log: Pick<SessionLog, 'templateId' | 'rpe' | 'rpeAssumed'> | undefined): string | undefined {
  if (!log || !idHasRole(log.templateId, 'test') || log.rpeAssumed === true) return undefined;
  const rpe = log.rpe;
  if (typeof rpe !== 'number' || !Number.isFinite(rpe) || rpe <= 0 || rpe > NOT_MAXIMAL_RPE) return undefined;
  return `Zwaarte ${Math.round(rpe)} van 10: waarschijnlijk geen volle poging. Je tempo's vallen dan wat voorzichtig uit.`;
}

// 'held': a slower test that a newer one has passed, so nothing waits on it.
type TestStanding = 'counts' | 'pending' | 'held' | 'ignored';

export interface TestState {
  result: TestResult;
  standing: TestStanding;
  // A newer test also waits, so this one is not the last word on your paces.
  newerWaits?: boolean;
}

/** Counts, waits, passed or left out. Undefined for a log that is no usable test. */
export function testState(logs: SessionLog[], options: TestJudgmentOptions, logId: string): TestState | undefined {
  const counted = countedTests(logs, options);
  const inList = counted.tests.find((t) => t.logId === logId);
  if (inList) return { result: inList, standing: 'counts' };
  const held = counted.waiting.find((t) => t.logId === logId);
  if (held) {
    const newestCounted = counted.tests.at(-1);
    if (newestCounted && newestCounted.date > held.date) return { result: held, standing: 'held' };
    return { result: held, standing: 'pending', newerWaits: counted.waiting.indexOf(held) < counted.waiting.length - 1 };
  }
  const out = counted.ignored.find((t) => t.logId === logId);
  return out ? { result: out, standing: 'ignored' } : undefined;
}

// The best stretch of a test: when it may count.

// A best effort on the log that does not count yet, read for the totals now: a new reading of one that
// counts (the old keeps counting until Akkoord), or one that waits. Undefined when stale or cut.
export interface EffortOffer {
  km: number;
  minutes: number;
  stops?: number;
  stoppedSec?: number;
  // A new reading next to one that counts; `prevMinutes` is the earlier time.
  reread?: boolean;
  prevMinutes?: number;
}

export function effortOffer(log: SessionLog): EffortOffer | undefined {
  if (log.templateId !== TEST_TEMPLATE_ID || log.trim) return undefined;
  const { km, minutes } = testTotals(log);
  const r = log.bestEffortReread;
  if (isUsableBestEffort(r) && r.accepted !== true && !(r.km > km + 0.05) && !isStaleEffort(r, km, minutes)) {
    return { km: r.km, minutes: r.minutes, stops: r.stops, stoppedSec: r.stoppedSec, reread: true, prevMinutes: r.prevMinutes ?? log.bestEffort?.minutes };
  }
  const b = log.bestEffort;
  if (!isUsableBestEffort(b) || b.accepted === true) return undefined;
  if (b.km > km + 0.05 || isStaleEffort(b, km, minutes)) return undefined;
  return { km: b.km, minutes: b.minutes, stops: b.stops, stoppedSec: b.stoppedSec, prevMinutes: b.prevMinutes };
}

/** Does a waiting offer differ in time from the earlier reading ("Opnieuw gelezen zonder stilstaan.")? */
export function offerReread(o: Pick<EffortOffer, 'minutes' | 'prevMinutes'>): boolean {
  return o.prevMinutes !== undefined && Math.abs(o.prevMinutes - o.minutes) >= 0.01;
}

export const REREAD_SENTENCE = 'Opnieuw gelezen zonder stilstaan.';

// How many days back an accepted best effort of an older reading is read once more.
const REREAD_DAYS = 60;

/** Not with a usable one for these totals, a series already tried (and this version) that gave none, or a cut
 * log. An accepted one of an older reading is read once more, only for tests of the last 60 days
 * (2026-10-27-standing-still-in-test-run-addition.md). */
export function wantsBestEffort(log: SessionLog, today?: string): boolean {
  if (log.templateId !== TEST_TEMPLATE_ID || log.trim) return false;
  const { km, minutes } = testTotals(log);
  if (!(km >= 3 && minutes > 0)) return false;
  const b = log.bestEffort;
  if (isUsableBestEffort(b) && !isStaleEffort(b, km, minutes)) {
    if ((b.v ?? 1) >= EFFORT_VERSION) return false;
    if (b.accepted === true) {
      // Counts: it stays; a candidate is read next to it, once.
      if (!today) return false;
      const age = daysBetween(log.completedDate, today);
      if (age < 0 || age > REREAD_DAYS) return false;
      const r = log.bestEffortReread;
      if (isUsableBestEffort(r) && !isStaleEffort(r, km, minutes)) return false;
    }
  }
  return log.bestEffortTried !== effortTried(km, minutes);
}

/** May a stretch count at once for a test that just came in? Not when it has stops and is faster than the
 * whole run would give: then Akkoord in the log sheet. */
export function effortFreshAllowed(effort: Pick<BestEffort, 'km' | 'minutes' | 'stops'>, fresh: boolean, wholeKm: number, wholeMinutes: number): boolean {
  if (!fresh) return false;
  if ((effort.stops ?? 0) > 0 && wholeKm > 0 && effort.minutes / effort.km < wholeMinutes / wholeKm) return false;
  return true;
}

/** The logs as they would be once this best effort counts. */
export function withEffortAccepted(logs: SessionLog[], logId: string): SessionLog[] {
  return logs.map((l) => {
    if (l.id !== logId) return l;
    const { km, minutes } = testTotals(l);
    if (isUsableBestEffort(l.bestEffortReread) && !isStaleEffort(l.bestEffortReread, km, minutes)) {
      const { bestEffortReread, ...rest } = l;
      return { ...rest, bestEffort: { ...bestEffortReread, accepted: true } };
    }
    return l.bestEffort ? { ...l, bestEffort: { ...l.bestEffort, accepted: true } } : l;
  });
}

/** Which paces change when this stretch starts to count. */
export function previewEffort(logs: SessionLog[], settings: TestJudgmentSettings | undefined, logId: string, templates?: Iterable<RoleCarrier>): PaceChangeRow[] {
  const options = judgmentOptions(settings, templates);
  return paceChangeRows(pacesFromLogs(logs, options).paces, pacesFromLogs(withEffortAccepted(logs, logId), options).paces);
}

/** Yes for a test that just came in, or when counting changes no pace; else Akkoord. `logs` holds the new
 * effort, not yet accepted. */
export function mayAcceptAtOnce(logs: SessionLog[], settings: TestJudgmentSettings | undefined, logId: string, fresh: boolean, templates?: Iterable<RoleCarrier>): boolean {
  return fresh || previewEffort(logs, settings, logId, templates).length === 0;
}

// The paces, with the verdicts applied.

export function pacesFromLogs(logs: SessionLog[], options: TestJudgmentOptions, raceKm = 10): { paces: RacePaces | undefined; counted: CountedTests } {
  const counted = countedTests(logs, options);
  return { paces: racePaces(testsOrSaid(counted.tests, options.said), raceKm), counted };
}

export interface PaceChangeRow {
  label: string;
  from: string;
  to: string;
}

/** Empty when nothing the training or the watch reads would change. */
export function paceChangeRows(before: RacePaces | undefined, after: RacePaces | undefined): PaceChangeRow[] {
  if (!after && !before) return [];
  const rows: [string, (p: RacePaces) => string][] = [
    ['Rustige loop', (p) => formatPaceRange(p.easy)],
    ['Tempoloop', (p) => formatPaceRange(p.threshold)],
    ['Intervallen', (p) => formatPaceRange(p.interval)],
  ];
  const out: PaceChangeRow[] = [];
  for (const [label, text] of rows) {
    const to = after ? text(after) : 'geen test meer';
    const from = before ? text(before) : 'nog geen';
    if (from !== to) out.push({ label, from, to });
  }
  return out;
}

/** What a verdict would do to today's paces, without giving it. */
export function previewVerdict(logs: SessionLog[], settings: TestJudgmentSettings | undefined, logId: string, verdict: TestVerdict, today: string, templates?: Iterable<RoleCarrier>): PaceChangeRow[] {
  const options = judgmentOptions(settings, templates);
  const before = pacesFromLogs(logs, options).paces;
  const after = pacesFromLogs(logs, { ...options, judgments: upsertTestJudgment(options.judgments, { logId, verdict, date: today }) }).paces;
  return paceChangeRows(before, after);
}

// The quiet line on Vandaag.

export const PENDING_TEST_LINE = "Je laatste test wacht op je antwoord: telt hij mee voor je tempo's?";

/** Nothing when no test waits, also when "Twijfeltest eerst vragen" is off. */
export function pendingTestLine(logs: SessionLog[], settings: TestJudgmentSettings | undefined, templates?: Iterable<RoleCarrier>): { logId: string; text: string } | undefined {
  const pending = countedTests(logs, judgmentOptions(settings, templates)).pending;
  return pending?.logId ? { logId: pending.logId, text: PENDING_TEST_LINE } : undefined;
}

// A best 5 km that waits for Akkoord.

export const EFFORT_OFFER_LINE = 'Je testloop heeft een snelste 5 km. Kijk of die mag tellen.';

/** The log has a best 5 km that does not count yet, so the paces rest on the whole run. */
export function awaitsEffort(logs: SessionLog[], logId: string | undefined): boolean {
  const log = logId ? logs.find((l) => l.id === logId) : undefined;
  return !!log && effortOffer(log) !== undefined;
}

/** The newest test with a waiting best 5 km that would change a pace, never one you left out and never next to
 * the doubt line. */
export function effortOfferLine(logs: SessionLog[], settings: TestJudgmentSettings | undefined, templates?: Iterable<RoleCarrier>): { logId: string; text: string } | undefined {
  if (pendingTestLine(logs, settings, templates)) return undefined;
  const options = judgmentOptions(settings, templates);
  const ignored = new Set(countedTests(logs, options).ignored.map((t) => t.logId));
  const offered = logs
    .filter((l) => !ignored.has(l.id) && effortOffer(l) !== undefined)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate));
  for (const log of offered) {
    if (previewEffort(logs, settings, log.id, templates).length > 0) return { logId: log.id, text: EFFORT_OFFER_LINE };
  }
  return undefined;
}
