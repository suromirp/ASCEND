// The short test (2026-11-18-short-test.md): once a week in the first easy run, 10 min warm-up, 4 min at a
// fixed test pace, 1 min standing still. ASCEND reads heart rate at the end, pace and drop from the series,
// and gives a word after four valid tests. Text only: never changes zones, threshold or planning, starts only
// after "Akkoord", stores nothing on the log. Limits in shortTestRules.ts. Pure.

import type { PlannedSession, SessionLog } from '../../models/training';
import type { ShortTestSeries } from '../../models/shortTest';
import type { RacePaces } from './racePaces';
import { SHORT_TEST_RULES as R } from './shortTestRules';
import { mondayOfWeek } from '../../utils/dates';
import { modalitySport } from '../../data/modalities';
import { isNum } from '../../utils/guards';

/** The easy run the short test hangs on. */
export const SHORT_TEST_RUN_ID = 'tpl_easy_run';

/** Setting "Korte test" (AppSettings.shortTest): on by default. */
export const shortTestOn = (v: unknown): boolean => v !== false;

// The proposal and the day.

/** The test pace of a new series: the middle of your threshold pace from the test run, to 5 seconds. */
export function seriesPaceOf(paces: RacePaces | undefined): number | undefined {
  if (!paces) return undefined;
  const mid = (paces.threshold.fast + paces.threshold.slow) / 2;
  if (!Number.isFinite(mid) || mid <= 0) return undefined;
  return Math.round(mid / 5) * 5;
}

/** Only after "Akkoord". */
export function seriesPace(series: ShortTestSeries | undefined): number | undefined {
  return series?.answer === 'accepted' && isNum(series.paceSecKm) && series.paceSecKm > 0 ? series.paceSecKm : undefined;
}

/** "5:20" to the second (formatPace rounds to 5 seconds). */
export function clockPace(secKm: number): string {
  const total = Math.round(secKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

interface ShortTestOffer {
  paceSecKm: number;
  title: string;
  lines: string[];
}

/** Only when the setting is on, there is no answer yet and a test run gives a pace. */
export function shortTestOffer(input: { on: boolean; series: ShortTestSeries | undefined; paces: RacePaces | undefined }): ShortTestOffer | undefined {
  if (!input.on || input.series) return undefined;
  const pace = seriesPaceOf(input.paces);
  if (pace === undefined) return undefined;
  return {
    paceSecKm: pace,
    title: 'Elke week een korte test',
    lines: [
      'Aan het begin van je eerste rustige loop van de week: 4 minuten op je drempeltempo en 1 minuut stilstaan.',
      `Je testtempo wordt ${clockPace(pace)} per km en blijft gelijk, zodat je tests te vergelijken zijn.`,
      'Na vier tests zegt ASCEND of je hartslag normaal is. Je zones veranderen er nooit door.',
    ],
  };
}

/** Whether an easy run of this length has room for the short test. */
export function shortTestFits(minutes: number | undefined): boolean {
  return isNum(minutes) && minutes >= R.minRunMinutes;
}

/** The minutes for the Briefing and the watch: the shortest of the planned minutes and the workout timeline
 * (2026-11-20-short-test-remainder.md). The test must fit both. */
export function shortTestRunMinutes(session: Pick<PlannedSession, 'plannedMinutes'> | undefined, plan: { timeline: readonly { seconds: number }[] } | undefined): number | undefined {
  const planned = isNum(session?.plannedMinutes) ? session!.plannedMinutes : undefined;
  const built = plan ? plan.timeline.reduce((sum, step) => sum + step.seconds, 0) / 60 : undefined;
  if (planned === undefined) return built;
  return built === undefined ? planned : Math.min(planned, built);
}

const startsBefore = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.id.localeCompare(b.id);

// What already happened: today and the planned trainings with a log. An easy run before today without a log
// is missed and not the first of its week; the next one gets the test.
interface ShortTestDone {
  today: string;
  logged: ReadonlySet<string>;
  // The real day of a run per planned training, only for a log linked afterwards (linkedLater): it counts on
  // that day and week.
  ranOn?: ReadonlyMap<string, string>;
}

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Read from the logs, for Briefing, watch and log sheet. A loose log does not count until linked
 * (missedTraining.ts#linkLog). Reads only. */
export function shortTestDone(today: string, logs: readonly Pick<SessionLog, 'plannedSessionId' | 'completedDate' | 'linkedLater'>[]): ShortTestDone {
  const logged = new Set<string>();
  const ranOn = new Map<string, string>();
  for (const log of logs) {
    const id = log.plannedSessionId;
    if (!id) continue;
    logged.add(id);
    if (!log.linkedLater || !isDay(log.completedDate)) continue;
    // Two logs on one training: the earliest day counts, whatever the order of arrival.
    const had = ranOn.get(id);
    if (!had || log.completedDate < had) ranOn.set(id, log.completedDate);
  }
  return { today, logged, ranOn };
}

/** The planned easy runs with the short test: per week (Monday to Sunday) the first that is not skipped or
 * missed, from the day of "Akkoord". Deterministic. */
export function shortTestSessionIds(sessions: readonly PlannedSession[], series: ShortTestSeries | undefined, on: boolean, done?: ShortTestDone): Set<string> {
  const out = new Set<string>();
  if (!on || seriesPace(series) === undefined) return out;
  const first = new Map<string, { s: PlannedSession; day: string }>();
  for (const s of sessions) {
    // Skipped does not count unless a log hangs on it: the log wins (as deriveSessionStatus).
    if (s.templateId !== SHORT_TEST_RUN_ID || (s.status === 'skipped' && !done?.logged.has(s.id))) continue;
    // The planned day, or for a run linked later the day it was run.
    const day = (done?.logged.has(s.id) ? done.ranOn?.get(s.id) : undefined) ?? s.scheduledDate;
    if (day < series!.date) continue;
    // Missed: the planned day has passed (today does not count as passed) and there is no log.
    if (done && s.scheduledDate < done.today && !done.logged.has(s.id)) continue;
    const week = mondayOfWeek(day);
    const had = first.get(week);
    if (!had || day < had.day || (day === had.day && startsBefore(s, had.s) < 0)) first.set(week, { s, day });
  }
  for (const f of first.values()) out.add(f.s.id);
  return out;
}

/** The easy run that gets the test first after an Akkoord today. Undefined without one. */
export function nextShortTestRun(sessions: readonly PlannedSession[], paceSecKm: number, done: ShortTestDone): PlannedSession | undefined {
  const ids = shortTestSessionIds(sessions, { answer: 'accepted', date: done.today, paceSecKm }, true, done);
  let next: PlannedSession | undefined;
  for (const s of sessions) if (ids.has(s.id) && (!next || startsBefore(s, next) < 0)) next = s;
  return next;
}

/** What goes to the watch, the same for sending (watchWorkouts.ts) and for the status (useWatchStatus.ts),
 * else a sent run stays "Wijziging nog niet verstuurd". */
export function watchShortTest(
  settings: { shortTest?: boolean; shortTestWatch?: boolean; shortTestSeries?: ShortTestSeries },
  sessions: readonly PlannedSession[],
  done: ShortTestDone,
): { ids: ReadonlySet<string>; paceSecKm: number } | undefined {
  const pace = seriesPace(settings.shortTestSeries);
  if (pace === undefined || settings.shortTestWatch === false) return undefined;
  return { ids: shortTestSessionIds(sessions, settings.shortTestSeries, shortTestOn(settings.shortTest), done), paceSecKm: pace };
}

/** Running outside or on the treadmill. StairMaster or bike: no test, the watch skips it too. */
export function shortTestWay(place: string | undefined): boolean {
  return (modalitySport(place) ?? 'running') === 'running';
}

/** The four steps of the run with the test, for the watch and for a screen that shows them. */
export function shortTestSteps(totalSec: number): { part: 'warmup' | 'test' | 'stand' | 'rest'; seconds: number }[] {
  return [
    { part: 'warmup', seconds: R.warmupSec },
    { part: 'test', seconds: R.testSec },
    { part: 'stand', seconds: R.standSec },
    { part: 'rest', seconds: totalSec - R.warmupSec - R.testSec - R.standSec },
  ];
}

interface ShortTestBrief {
  title: string;
  steps: string[];
  note: string;
}

/** The block in the Briefing of the easy run with the test. */
export function shortTestBrief(paceSecKm: number): ShortTestBrief {
  return {
    title: 'Korte test aan het begin',
    steps: [
      '10 minuten rustig inlopen.',
      `4 minuten op ${clockPace(paceSecKm)} per km, zo gelijk mogelijk.`,
      '1 minuut rechtop stilstaan.',
      'Daarna je gewone rustige loop.',
    ],
    note: 'Met je borstband om, en op een vlak stuk. Zonder band zie je alleen de feiten.',
  };
}

type ShortTestBriefing = { kind: 'brief'; brief: ShortTestBrief } | { kind: 'offer'; offer: ShortTestOffer };

/** The block on the day of the test, the proposal on an easy run today or later while unanswered, else nothing. */
export function shortTestBriefing(input: {
  session: PlannedSession | undefined;
  // The minutes of shortTestRunMinutes, the same the watch checks.
  minutes: number | undefined;
  sessions: readonly PlannedSession[];
  on: boolean;
  series: ShortTestSeries | undefined;
  paces: RacePaces | undefined;
  today: string;
  logged: ReadonlySet<string>;
  // The real day of a run linked later.
  ranOn?: ReadonlyMap<string, string>;
  // The chosen way; undefined is the default, running.
  place?: string;
}): ShortTestBriefing | undefined {
  const { session } = input;
  if (!input.on || !session || session.templateId !== SHORT_TEST_RUN_ID || !shortTestFits(input.minutes) || !shortTestWay(input.place)) return undefined;
  const pace = seriesPace(input.series);
  const done: ShortTestDone = { today: input.today, logged: input.logged, ...(input.ranOn ? { ranOn: input.ranOn } : {}) };
  if (pace !== undefined) {
    return shortTestSessionIds(input.sessions, input.series, input.on, done).has(session.id) ? { kind: 'brief', brief: shortTestBrief(pace) } : undefined;
  }
  if (session.scheduledDate < input.today || session.status === 'skipped' || input.logged.has(session.id)) return undefined;
  const offer = shortTestOffer({ on: input.on, series: input.series, paces: input.paces });
  if (!offer) return undefined;
  // Only on the run that gets the test after an Akkoord today, else Akkoord on a later run gives it to an
  // earlier one.
  return nextShortTestRun(input.sessions, offer.paceSecKm, done)?.id === session.id ? { kind: 'offer', offer } : undefined;
}
