// Readiness for a race with a goal time, which is mostly about speed. The main meter is the gap between your expected
// time and the goal time, in weeks of work at average growth (goalGap.ts). The expected time comes from the counting
// test (countedTests, racePaces), the same source as TARGET-TIME. The meter and the outlook read the same weeks. The
// goal stays the goal: the app says whether it is realistic (raceForecast.ts) and never asks to change it here.

import type { RoleCarrier } from '../planning/templateRoles';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import type { TestJudgment } from '../../models/testJudgment';
import { formatShortDateNL, localDateOf } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { computeGoalReadiness, readinessInputOf, type GoalReadiness, type MissingMeter, type ReadinessOptions } from './goalReadiness';
import { goalDetailsOf } from './goalLabels';
import { GOAL_GROWTH, growthPer, type GrowthChoice } from '../../data/goalGrowth';
import { fillFromWeeks, weeksOfWork } from './goalGap';
import { OLD_TEST_WEEKS, raceForecast, testAgeWeeks, type RunHabit } from '../running/raceForecast';
import { racePaces, type RacePaces } from '../running/racePaces';
import { raceForecastText } from '../../text/raceForecast';
import { countedTests, formatRaceTime, type TestJudgmentOptions, type TestResult } from '../running/racePrediction';
import { inDutch } from '../../text/language';
import { startText } from '../../text/start';
import { testsOrSaid } from '../running/saidRaceTime';
import { awaitsEffort } from '../running/testJudgment';

/**
 * The weight of each meter with a goal time and a test. "Gelijk" in the settings gives them the same weight.
 * Volhouden has weight 0, because the Ascend tab never fills it; so speed is always 60% of what counts.
 */
export const RACE_SPEED_WEIGHTS: Record<string, number> = { verwachteTijd: 0.6, langsteLoop: 0.2, weekvolume: 0.2, volhouden: 0 };

/** Built from the same constant, so that the card and the sheet never name other numbers. */
export function raceWeightSentence(): string {
  const speed = RACE_SPEED_WEIGHTS.verwachteTijd;
  const other = RACE_SPEED_WEIGHTS.langsteLoop;
  const same = RACE_SPEED_WEIGHTS.weekvolume === other;
  return `Snelheid telt voor ${Math.round(speed * 100)}% mee, ${same ? `je langste loop en je weekvolume voor ${Math.round(other * 100)}% elk` : `je langste loop voor ${Math.round(other * 100)}% en je weekvolume voor ${Math.round(RACE_SPEED_WEIGHTS.weekvolume * 100)}%`}. Elke meter stopt bij 100%.`;
}

export type ReadinessWeighting = 'speed' | 'equal';
/** Absent or unknown means speed. */
export const resolveReadinessWeighting = (v: unknown): ReadinessWeighting => (v === 'equal' ? 'equal' : 'speed');

type SpeedStatus = 'counted' | 'waiting' | 'none' | 'no-target';

export interface RaceFacts {
  status: SpeedStatus;
  /** Speed weighs most in the number. False with "Gelijk" or without a time. */
  weighted?: boolean;
  targetMinutes?: number;
  expectedMinutes?: number;
  /** "Verwacht nu 57:20, doel 47:00. Nog 10:20, ongeveer 1:02 per km." */
  nowLine?: string;
  /** What the app expects on race day and whether the goal time fits: "Op 6 maart: ongeveer 51 tot 55 minuten. ..." */
  bandLine?: string;
  /** The same, shorter, for the card on Ascend. */
  cardLine?: string;
  /** What the range rests on, and what helps most. Only in the sheet. */
  restsOnLine?: string;
  helpLine?: string;
  /** Weeks of work at average growth from the expected time to the goal time, or 0 when you are under it already. */
  weeksOfWork?: number;
  /** "Uit je snelste 5 km van 12 okt (27:30)." or "Uit je hele loop van 5 km op 12 okt (27:30)." */
  basisLine?: string;
  /** One line when there is no time to give: the test waits for your Akkoord, or there is none. */
  statusLine?: string;
}

export type RaceReadiness = GoalReadiness & { race?: RaceFacts };

export interface RaceReadinessOptions {
  naming: { the: string; your: string };
  judgments?: TestJudgment[];
  ask?: boolean;
  templates?: Iterable<RoleCarrier>;
  said?: TestJudgmentOptions['said'];
  weighting?: ReadinessWeighting;
  /** "Groei bij het rekenen": average (the advice) or careful. */
  growth?: GrowthChoice;
  /** How often you run beside what the plan asks (raceForecast.ts#runHabit). */
  habit?: RunHabit;
}

export const WAITING_LINE = 'Je testloop wacht nog op je Akkoord.';
export const NO_TEST_LINE = 'Nog geen testloop: loop er een om je tijd te kennen.';

const SPEED_KEY = 'verwachteTijd';

// Whole seconds, also above an hour.
const clock = (minutes: number) => formatRaceTime(Math.max(0, minutes));

interface Speed {
  facts: RaceFacts;
  share?: number;
  text?: string;
  test?: TestResult;
}

/**
 * The expected time over `km` from the tests that count, as on `date`; also without a goal time, for Racedag. A
 * fastest 5 km that waits for your Akkoord can still change the number, so then there is no time.
 */
export type ExpectedRaceTime = { status: 'none' | 'waiting' } | { status: 'ok'; paces: RacePaces; minutes: number };

export function expectedRaceTime(logs: SessionLog[], date: string, km: number, options: TestJudgmentOptions = {}): ExpectedRaceTime {
  const seen = logs.filter((l) => l.completedDate <= date);
  const counted = countedTests(seen, { judgments: options.judgments, ask: options.ask, templates: options.templates });
  // A test that waits for you is newer than the time you gave.
  const tests = counted.waiting.length > 0 ? counted.tests : testsOrSaid(counted.tests, options.said, date);
  const latest = tests.at(-1);
  if (!latest || awaitsEffort(seen, latest.logId)) {
    const waiting = !!latest || counted.pending !== undefined || counted.waiting.length > 0;
    return { status: waiting ? 'waiting' : 'none' };
  }
  const paces = racePaces(tests, km);
  const minutes = paces?.race?.minutes;
  if (!paces || minutes === undefined) return { status: 'none' };
  return { status: 'ok', paces, minutes };
}

function speedAt(goal: TrainingGoal, logs: SessionLog[], date: string, options: RaceReadinessOptions): Speed {
  const d = goalDetailsOf(goal);
  const target = d.targetMinutes;
  const km = d.distanceKm;
  if (!target || !km || !(d.variant === '5k' || d.variant === '10k' || d.variant === 'half')) return { facts: { status: 'no-target' } };
  const time = expectedRaceTime(logs, date, km, options);
  if (time.status !== 'ok') return { facts: { status: time.status, targetMinutes: target, statusLine: time.status === 'waiting' ? WAITING_LINE : NO_TEST_LINE } };
  const { paces, minutes: expected } = time;

  const work = weeksOfWork({ now: expected, need: target, lowerIsBetter: true, weeklyGain: growthPer(GOAL_GROWTH.run, options.growth) });
  const share = fillFromWeeks(work);
  const gap = expected - target;
  // Round to whole seconds before splitting, so that it never says "0:60".
  const perKmSeconds = Math.round((Math.abs(gap) * 60) / km);
  const perKmText = `${Math.floor(perKmSeconds / 60)}:${String(perKmSeconds % 60).padStart(2, '0')}`;
  const nowBase = `Verwacht nu ${clock(expected)}, doel ${clock(target)}.`;
  const nowLine = gap > 0.05
    ? `${nowBase} Nog ${clock(gap)}, ongeveer ${perKmText} per km.`
    : `${nowBase} Je zit er al onder.`;

  // The fast end is the growth of the meter, counted from today, so the two never contradict.
  const forecast = goal.status === 'active' && !paces.doubtful
    ? raceForecast({ expectedMinutes: expected, targetMinutes: target, km, raceDate: goal.targetDate, today: date, testDate: paces.test.date, said: paces.test.basis === 'said', growth: options.growth, habit: options.habit })
    : undefined;

  const kmText = formatNumberNL(paces.test.km, Number.isInteger(paces.test.km) ? 0 : 1);
  const age = testAgeWeeks(paces.test.date, date);
  const basis = paces.test.basis === 'effort'
    ? `Uit je snelste ${kmText} km van ${formatShortDateNL(paces.test.date)} (${clock(paces.test.minutes)}).`
    : paces.test.basis === 'said'
    ? inDutch(() => startText.time.source.line(kmText, clock(paces.test.minutes)))
    : `Uit je hele loop van ${kmText} km op ${formatShortDateNL(paces.test.date)} (${clock(paces.test.minutes)}).`;
  const basisLine = age >= OLD_TEST_WEEKS ? `${basis} ${paces.test.basis === 'said' ? inDutch(() => startText.time.age(age)) : raceForecastText.testAge(age)}` : basis;

  return {
    facts: { status: 'counted', targetMinutes: target, expectedMinutes: expected, nowLine, basisLine, weeksOfWork: work,
      ...(forecast ? { bandLine: `${forecast.range} ${forecast.goal}`, cardLine: forecast.short, restsOnLine: forecast.restsOn, helpLine: forecast.help } : {}),
    },
    share,
    text: `${clock(expected)}, doel ${clock(target)}`,
    test: paces.test,
  };
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** For a running race. Without a goal time this is computeGoalReadiness, without `race`. */
export function computeRaceReadiness(goal: TrainingGoal, logs: SessionLog[], today: string, options: RaceReadinessOptions): RaceReadiness | undefined {
  const input = readinessInputOf(goal);
  if (!input) return undefined;
  const weighting = options.weighting ?? 'speed';
  const base: ReadinessOptions = { naming: options.naming, since: localDateOf(goal.createdAt) };
  const now = speedAt(goal, logs, today, options);
  if (now.facts.status === 'no-target') return computeGoalReadiness(input, logs, today, base);

  const external = (id: string, date: string) => {
    if (id !== SPEED_KEY) return undefined;
    const at = date === today ? now : speedAt(goal, logs, date, options);
    return at.share === undefined || at.text === undefined ? undefined : { share: at.share, text: at.text };
  };
  const speedOn = weighting === 'speed' && now.share !== undefined;
  const r = computeGoalReadiness(input, logs, today, { ...base, external, weights: speedOn ? RACE_SPEED_WEIGHTS : undefined });

  // Missing speed has a line of its own. Volhouden is never filled on the Ascend tab, so it is not named.
  const missing: MissingMeter[] = r.missing.filter((m) => m.key !== SPEED_KEY && m.key !== 'volhouden');
  const missingSentence = missing.length > 0
    ? `Hier is nog niets van gemeten: ${missing.map((m) => `je ${m.label.toLowerCase()}`).join(', ').replace(/, ([^,]*)$/, ' en $1')}.`
    : undefined;
  let sentence = r.sentence;
  if (speedOn) {
    const rest = r.meters.filter((m) => m.key !== SPEED_KEY);
    const items = rest.map((m) => `je ${m.label.toLowerCase()} ${m.text}`);
    const list = items.length > 1 ? `${items.slice(0, -1).join(', ')} en ${items.at(-1)}` : items[0];
    sentence = `Zo sta je ervoor. Snelheid telt voor ${pct(RACE_SPEED_WEIGHTS[SPEED_KEY])} mee${list ? `, daarnaast ${list}` : ''}.`;
  }
  // Without the number, because the meters already show it.
  const weakestSentence = r.weakest ? `Hier is nog het meeste te winnen: ${r.weakest.label.toLowerCase()}.` : undefined;
  return { ...r, missing, missingSentence, sentence, weakestSentence, race: { ...now.facts, weighted: speedOn } };
}
