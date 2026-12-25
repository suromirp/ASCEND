// The one place that says what your runs do to your threshold heart rate. A test run, or a race that was provably flat out,
// sets it up or down. Another race, and two hard ordinary runs together, prove only "at least" and so only raise it. Easy
// runs never move it. A lab value and a number you set yourself stay. Always with a chest strap, unless you said you wore
// one or let tests at the wrist count. Pure.

import type { AnchorEntry, AnchorSource } from '../../models/heartAnchor';
import type { StreamSet } from '../../models/activityDetail';
import type { SessionLog } from '../../models/training';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { daysBetween } from '../../utils/dates';
import { isOnDay, madeOn } from '../history/dayCorrection';
import { logSport } from '../history/sports';
import { heartRateProblem } from '../forge/session/inputLimits';
import { idIsTestOrRace } from '../planning/templateRoles';
import { countedTests, testTotals, type TestJudgmentOptions } from '../running/racePrediction';
import { typeAnchor, type AnchorPatch } from './heartAnchors';
import { anchorHoldsUntil, heartIsAuto, lastAnchor } from './heartMode';
import type { HeartRateSettings } from './heartRateZones';
import { labThreshold } from './labTest';
import { raceEfforts, racesRun, type RaceEffort } from './raceEffort';
import { combinedLthr, monthsBefore, strapThroughout, THRESHOLD_RULES, type EffortEstimate, type LthrFactorChoice, type NoStrapChoice } from './thresholdEstimate';
import { RUNS_WINDOW_DAYS, runFloor } from './thresholdMargin';
import { MIN_LTHR_CHANGE, thresholdEstimates } from './zoneUpdate';

export interface ThresholdSettings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  zonesAfterTest?: unknown;
  lthrFactor?: LthrFactorChoice;
  noStrapTest?: NoStrapChoice;
  strapWorn?: string[];
}

export interface ThresholdArgs {
  settings: ThresholdSettings;
  logs: SessionLog[];
  options: TestJudgmentOptions;
  today: string;
  /** The series of `thresholdRunIds`. */
  streams?: ReadonlyMap<string, StreamSet>;
  /** You just chose Automatisch: what you typed or put back before no longer holds. */
  anew?: boolean;
}

export interface ThresholdFinding {
  value: number;
  source: Extract<AnchorSource, 'testloop' | 'wedstrijd' | 'eigen logs'>;
  /** The day of the newest run it rests on. */
  day: string;
  /** Oldest first; absent for hard ordinary runs. */
  used?: EffortEstimate[];
  logId?: string;
}

const inRunsWindow = (l: SessionLog, today: string) => l.completedDate <= today && daysBetween(l.completedDate, today) <= RUNS_WINDOW_DAYS;

/**
 * The runs whose series is needed: the tests and races up to 24 months before the newest one, because that one may not
 * count and the one before it looks back 12 months itself; and the hard ordinary runs, for their proof of a strap.
 */
export function thresholdRunIds(logs: SessionLog[], options: TestJudgmentOptions, today: string): string[] {
  const all = [...countedTests(logs, options).tests, ...racesRun(logs, options).map((r) => r.result)].filter((t) => t.date <= today);
  const newest = all.map((t) => t.date).sort().at(-1);
  const from = newest && monthsBefore(newest, 2 * THRESHOLD_RULES.monthsBack);
  const hard = logs.filter((l) => inRunsWindow(l, today) && runFloor(l) !== undefined).map((l) => l.id);
  return [...new Set([...all.flatMap((t) => (t.logId && from && t.date >= from ? [t.logId] : [])), ...hard])];
}

const byDay = (a: EffortEstimate, b: EffortEstimate) => a.date.localeCompare(b.date) || a.logId.localeCompare(b.logId);

/** What the tests and the proven races say together, as on the day of the newest one, so that nothing shifts by waiting. */
function together(full: EffortEstimate[], races: readonly RaceEffort[]): ThresholdFinding | undefined {
  const newest = full.at(-1);
  const combined = newest && combinedLthr(full, newest.date);
  if (!newest || !combined || !combined.used.includes(newest)) return undefined;
  const race = races.some((r) => r.estimate === newest);
  return { value: combined.lthr, source: race ? 'wedstrijd' : 'testloop', day: newest.date, used: combined.used, logId: newest.logId };
}

/** The lower of the two highest floors of ordinary runs on different days, after `since`. */
function fromOrdinaryRuns({ settings, logs, options, today, streams }: ThresholdArgs, since: string): ThresholdFinding | undefined {
  const templates = [...(options.templates ?? [])];
  const longRaces = new Set(racesRun(logs, options).filter((r) => r.result.minutes * 60 > THRESHOLD_RULES.maxRaceSec).map((r) => r.log.id));
  const perDay = new Map<string, number>();
  for (const l of logs) {
    if (logSport(l) !== 'running' || !inRunsWindow(l, today) || l.completedDate <= since) continue;
    if (idIsTestOrRace(l.templateId, templates) && !longRaces.has(l.id)) continue;
    const floor = testTotals(l).km > 0 ? runFloor(l, settings.lthrFactor) : undefined;
    if (floor !== undefined && strapThroughout(streams?.get(l.id))) perDay.set(l.completedDate, Math.max(floor, perDay.get(l.completedDate) ?? 0));
  }
  const top = [...perDay].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0])).slice(0, 2);
  if (top.length < 2) return undefined;
  return { value: top[1][1], source: 'eigen logs', day: top[0][0] > top[1][0] ? top[0][0] : top[1][0] };
}

/** Every test and race that says something about the threshold, up to today. `full`: the ones that set it, up or down. */
export function thresholdEfforts({ settings, logs, options, today, streams }: ThresholdArgs): { full: EffortEstimate[]; races: RaceEffort[] } {
  const context = { streams, factor: settings.lthrFactor, strapWorn: settings.strapWorn };
  const tests = thresholdEstimates(logs, countedTests(logs, options).tests, { ...context, noStrap: settings.noStrapTest }).filter((e) => e.ok).filter((e) => e.date <= today);
  const races = raceEfforts(logs, options, context).filter((r) => r.estimate.date <= today);
  return { full: [...tests, ...races.filter((r) => r.proven).map((r) => r.estimate)].sort(byDay), races };
}

/**
 * Without its series a test has only the mark on the log for a strap, and a tenth of the run is enough for that mark. Such a
 * test can raise the threshold, but not lower it, unless you said yourself that you wore the strap or let the wrist count.
 */
const strapSure = (settings: ThresholdSettings) => (e: EffortEstimate): boolean =>
  e.window === 'stream' || e.strap !== 'seen' || settings.noStrapTest === 'margin' || !!settings.strapWorn?.includes(e.logId);

/**
 * How far the threshold may go down: never below what the efforts with a sure strap say together, and only when that is
 * news too. An old proven test does not open the way for a new one without proof.
 */
function lowerOnly(both: ThresholdFinding, sure: ThresholdFinding | undefined, now: number): ThresholdFinding | undefined {
  if (!sure || sure.value >= now) return undefined;
  return sure.value > both.value ? sure : both;
}

/** A test points clearly lower, but nothing proves that the strap stayed on: the reason your threshold stays. */
export function unprovenLower(args: ThresholdArgs, logId: string): boolean {
  const now = args.settings.heartRate?.lthr;
  const e = thresholdEfforts(args).full.find((x) => x.logId === logId);
  return now !== undefined && !!e && now - e.lthr >= MIN_LTHR_CHANGE && !strapSure(args.settings)(e);
}

/** What your runs say your threshold should become, whatever you chose. Undefined when they do not ask for another number. */
export function thresholdFinding(args: ThresholdArgs): ThresholdFinding | undefined {
  const { settings, today } = args;
  if (labThreshold(settings)) return undefined;
  const now = settings.heartRate?.lthr;
  const from = monthsBefore(today, THRESHOLD_RULES.monthsBack);
  const { full, races } = thresholdEfforts(args);
  const newest = together(full, races);
  const both = newest && newest.day >= from ? newest : undefined;
  const last = lastAnchor(settings, 'lthr');
  const holds = args.anew ? '' : anchorHoldsUntil(settings, 'lthr');
  // A log whose day you changed keeps the day it was made as well, so that a move is no news.
  const isNews = (f: ThresholdFinding | undefined): f is ThresholdFinding => {
    const log = args.logs.find((l) => l.id === f?.logId);
    if (!f || !log || f.day < from) return false;
    // The same test read again: you said that you wore the strap after all, or chose another factor.
    if (last?.auto && !last.back && !last.holds && last.source !== 'eigen logs' && last.measuredOn && isOnDay(log, last.measuredOn)) return true;
    const made = madeOn(log).date;
    return (made < f.day ? made : f.day) > holds;
  };
  const sure = together(full.filter(strapSure(settings)), races);
  const found = both && now !== undefined && both.value < now ? lowerOnly(both, isNews(sure) ? sure : undefined, now) : both;
  if (found && (now === undefined || Math.abs(found.value - now) >= MIN_LTHR_CHANGE) && isNews(found)) {
    const refused = !args.anew && (settings.zoneAnswers ?? []).some((a) => a.answer === 'declined' && a.logId === found.logId && a.lthrTo === found.value);
    if (!refused) return found;
  }

  // What only proves "at least" must be newer than the last real measurement.
  const since = both && both.day > holds ? both.day : holds;
  const least = races
    .filter((r) => !r.proven && r.estimate.date >= from && (now !== undefined || r.hard) && r.estimate.date > since)
    .map((r): ThresholdFinding => ({ value: r.estimate.lthr, source: 'wedstrijd', day: r.estimate.date, used: [r.estimate], logId: r.estimate.logId }));
  if (now === undefined) return least.at(-1);
  const ordinary = fromOrdinaryRuns(args, since);
  return [...least, ...(ordinary ? [ordinary] : [])].filter((f) => f.value - now >= MIN_LTHR_CHANGE).sort((a, b) => b.value - a.value)[0];
}

/** The change itself. Undefined with "Zelf ingesteld", without news, or when the number does not fit your maximum. */
export function thresholdPatch(args: ThresholdArgs): AnchorPatch | undefined {
  if (!heartIsAuto(args.settings, 'lthr')) return undefined;
  const found = thresholdFinding(args);
  if (!found || heartRateProblem('lthr', found.value, args.settings.heartRate ?? {})) return undefined;
  const patch = typeAnchor(args.settings, 'lthr', found.value, args.today, found.source, found.day);
  if (!patch) return undefined;
  const list = patch.heartRateHistory;
  return { ...patch, heartRateHistory: [...list.slice(0, -1), { ...list[list.length - 1], auto: true }] };
}
