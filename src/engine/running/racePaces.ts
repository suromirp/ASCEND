// What a 5 km test says: a VDOT (Daniels and Gilbert), training paces, the predicted race as a range
// (racePrediction.ts) and the band a goal time can move into. A test on a bad day gives slow paces, so
// everything is a range and a clearly slower test is flagged: the paces are a starting point, not a verdict.
// Pure.

import { testSource } from './saidRaceTime';
import { daysBetween } from '../../utils/dates';
import { MANY_STOPS_SENTENCE, manyStops, stopsSentence } from './bestEffort';
import { formatRaceTime, isSlowerTest, predictionRange, PREDICTION_SPREAD, riegel, RIEGEL_MAX_KM, type TestResult } from './racePrediction';
import { GOAL_GROWTH, growthPer, type GrowthChoice } from '../../data/goalGrowth';
import { weeksOfWork } from '../goals/goalGap';

// VDOT (Daniels and Gilbert, 1979).

function oxygenCost(v: number): number {
  return -4.6 + 0.182258 * v + 0.000104 * v * v;
}

// The share of your maximum a runner can hold for t minutes.
function sustainableShare(minutes: number): number {
  return 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes) + 0.2989558 * Math.exp(-0.1932605 * minutes);
}

// Speed (metres per minute) for this oxygen cost: inverse of oxygenCost.
function speedAtCost(cost: number): number {
  const a = 0.000104;
  const b = 0.182258;
  return (-b + Math.sqrt(b * b + 4 * a * (4.6 + cost))) / (2 * a);
}

export function vdotOf(km: number, minutes: number): number {
  return oxygenCost((km * 1000) / minutes) / sustainableShare(minutes);
}

// Seconds per km at a share of the oxygen use VDOT stands for.
function paceAtShare(vdot: number, share: number): number {
  return 60000 / speedAtCost(vdot * share);
}

/** Minutes a runner with this VDOT needs for a distance, by bisection. */
export function minutesAtVdot(vdot: number, km: number): number {
  let lo = 3;
  let hi = 600;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotOf(km, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// Training paces.

export interface PaceRange {
  fast: number;
  slow: number;
}

// Daniels' easy runs sit at 59 to 74 percent. The fast end stays at 70: an easy run that creeps up is the
// usual mistake.
const EASY_SHARE: [number, number] = [0.59, 0.7];
// Threshold: about the pace you could hold for an hour.
const THRESHOLD_SHARE: [number, number] = [0.84, 0.88];
// Interval blocks of 3 to 5 minutes at about 5 km pace; 2 percent either way for the lagging heart rate.
const INTERVAL_SPREAD = 0.02;
// From 10:00 per km a run without a test reads as a walk (activityFit.ts, WALK_PACE_SEC_KM), so an easy run is never
// slower than this, a choice without a source; the fast end stays under it, so the band on the watch never
// shrinks to one pace. When tempo or interval paces come near, the slow end stays a minute behind the
// slowest of them, so the easy run remains the slowest pace; then it passes 10:00, and walkPaceFrom moves along.
const EASY_SLOWEST_SEC_KM = 595;
const EASY_CAP_WIDTH_SEC = 30;

export interface RacePaces {
  test: TestResult;
  vdot: number; // One decimal.
  easy: PaceRange;
  threshold: PaceRange;
  interval: PaceRange;
  /** The race distance from the test, as a range. Undefined past RIEGEL_MAX_KM. */
  race?: { km: number; minutes: number; low: number; high: number };
  /** Clearly slower than the test before: a bad day is more likely than lost fitness. */
  doubtful: boolean;
}

export function racePaces(tests: TestResult[], raceKm = 10): RacePaces | undefined {
  const latest = tests.at(-1);
  if (!latest || latest.km <= 0 || latest.minutes <= 0) return undefined;
  const prev = tests.at(-2);
  const vdot = vdotOf(latest.km, latest.minutes);
  const fiveK = (minutesAtVdot(vdot, 5) * 60) / 5;
  const [easyFast, easySlow] = [paceAtShare(vdot, EASY_SHARE[1]), paceAtShare(vdot, EASY_SHARE[0])];
  const [thrFast, thrSlow] = [paceAtShare(vdot, THRESHOLD_SHARE[1]), paceAtShare(vdot, THRESHOLD_SHARE[0])];
  const minutes = raceKm <= RIEGEL_MAX_KM ? riegel(latest.minutes, latest.km, raceKm) : undefined;
  const easyCap = Math.max(EASY_SLOWEST_SEC_KM, Math.max(thrSlow, fiveK * (1 + INTERVAL_SPREAD)) + 2 * EASY_CAP_WIDTH_SEC);
  return {
    test: latest,
    vdot: Math.round(vdot * 10) / 10,
    easy: { fast: Math.min(easyFast, easyCap - EASY_CAP_WIDTH_SEC), slow: Math.min(easySlow, easyCap) },
    threshold: { fast: thrFast, slow: thrSlow },
    interval: { fast: fiveK * (1 - INTERVAL_SPREAD), slow: fiveK * (1 + INTERVAL_SPREAD) },
    race: minutes === undefined ? undefined : { km: raceKm, minutes, low: predictionRange(minutes)[0], high: predictionRange(minutes)[1] },
    // On the same basis as the doubt question (comparablePaces): a best 5 km never counts against a whole run.
    doubtful: isSlowerTest(latest, prev),
  };
}

// Which pace belongs to which training, with plain words.
export interface TrainingPace {
  label: string;
  range: PaceRange;
}

export function paceForTemplate(templateId: string, paces: RacePaces): TrainingPace | undefined {
  switch (templateId) {
    case 'tpl_tempo_run':
    case 'tpl_hills_descent':
      return { label: 'Drempeltempo', range: paces.threshold };
    case 'tpl_intervals':
      return { label: '5 km-tempo', range: paces.interval };
    default:
      return undefined;
  }
}

/** To the nearest 5 seconds; nothing finer. */
export function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm / 5) * 5;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatPaceRange(range: PaceRange): string {
  return `${formatPace(range.fast)} tot ${formatPace(range.slow)} per km`;
}

/** One sentence for the guide of a training; without a test a short line that the test fills it in.
 * Nothing for a training without its own pace. */
export function paceLine(templateId: string, paces: RacePaces | undefined): string | undefined {
  if (!['tpl_tempo_run', 'tpl_hills_descent', 'tpl_intervals'].includes(templateId)) return undefined;
  if (!paces) return 'Je tempo komt hier te staan zodra je een testloop hebt gedaan.';
  const pace = paceForTemplate(templateId, paces);
  return pace ? `Je tempo: ${formatPaceRange(pace.range)}, uit ${testSource(paces.test, 'test')}.` : undefined;
}

// What the test means, right after it.

export interface TestMeaning {
  headline: string;
  /** The gap to your goal time (gapMoments.ts): one sentence, only when the test really says something new. */
  gap?: string;
  rows: { label: string; value: string; hint: string }[];
  note: string;
}

/** The result, the predicted race and the three paces, each with one sentence. */
export function testMeaning(paces: RacePaces): TestMeaning {
  const { test, race } = paces;
  const km = String(test.km).replace('.', ',');
  const from = test.basis === 'effort' && test.wholeKm ? ` (uit een run van ${String(Math.round(test.wholeKm * 100) / 100).replace('.', ',')} km)` : '';
  const stops = test.basis === 'effort' ? stopsSentence(test) : undefined;
  const stopsText = stops ? ` ${stops}${manyStops(test) ? ` ${MANY_STOPS_SENTENCE}` : ''}` : '';
  const prediction = race ? ` Dat past bij een ${race.km} km in ongeveer ${Math.round(race.minutes)} minuten, ergens tussen ${Math.round(race.low)} en ${Math.round(race.high)} minuten.` : '';
  const headline = test.basis === 'effort'
    ? `Je snelste ${km} km duurde ${formatRaceTime(test.minutes)}${from}.${stopsText}${prediction}`
    : race
    ? `Je liep ${km} km in ${formatRaceTime(test.minutes)}. Dat past bij een ${race.km} km in ongeveer ${Math.round(race.minutes)} minuten, ergens tussen ${Math.round(race.low)} en ${Math.round(race.high)} minuten.`
    : `Je liep ${km} km in ${formatRaceTime(test.minutes)}.`;
  const rows = [
    { label: 'Rustige loop', value: formatPaceRange(paces.easy), hint: 'Zo rustig dat je gewoon kunt praten.' },
    { label: 'Tempoloop', value: formatPaceRange(paces.threshold), hint: 'Comfortabel zwaar: korte zinnen lukken nog.' },
    { label: 'Intervallen', value: formatPaceRange(paces.interval), hint: 'Hard, ongeveer je 5 km-tempo: alleen losse woorden.' },
  ];
  const note = paces.doubtful
    ? 'Deze test viel een stuk langzamer uit dan je vorige. Dat kan een slechte dag zijn: warm, moe of wind. Doe hem over een paar weken nog eens voordat je op deze tempo\'s vertrouwt.'
    : `Deze tempo's volgen uit je test (de rekenmethode heet VDOT en geeft je een score van ${String(paces.vdot).replace('.', ',')}). Een test is een momentopname: warm weer, wind of een vermoeide dag maakt hem trager.`;
  return { headline, rows, note };
}

// Race day, from one calculation.

/** Card, sheet and proposal use the same average growth per week as the speed meter (data/goalGrowth.ts,
 * goals/goalGap.ts) from today, so they never contradict (2026-10-28-goal-readiness-logic.md). */
export interface RaceOutlook {
  /** Predicted time on race day at average growth, in minutes. */
  atRaceDay: number;
  /** Weeks of work from the predicted time to the goal time. */
  work: number;
  /** Weeks from today to race day. */
  weeksLeft: number;
  /** The goal asks no more than the weeks there are. */
  fits: boolean;
  /** Past means: the goal fits the weeks or lies within PREDICTION_SPREAD of the time on race day, so the card
   * never contradicts an Akkoord. checkTargetTime uses the same line. */
  holds: boolean;
  /** The smallest whole minute that fits: the card's "ongeveer" and the proposal. */
  wholeMinutes: number;
}

export function raceOutlook(predictedMinutes: number, targetMinutes: number, weeksLeft: number, growth: GrowthChoice = 'average'): RaceOutlook {
  const left = Math.max(0, weeksLeft);
  const g = growthPer(GOAL_GROWTH.run, growth);
  const fitsAt = (m: number) => weeksOfWork({ now: predictedMinutes, need: m, lowerIsBetter: true, weeklyGain: g }) <= left;
  const work = weeksOfWork({ now: predictedMinutes, need: targetMinutes, lowerIsBetter: true, weeklyGain: g });
  const atRaceDay = predictedMinutes * Math.pow(1 - g, left);
  // Not Math.round: a rounded-down minute does not fit, and the proposal must fit after "Akkoord".
  let whole = Math.max(1, Math.ceil(atRaceDay) - 1);
  while (!fitsAt(whole)) whole += 1;
  const fits = work <= left;
  return { atRaceDay, work, weeksLeft: left, fits, holds: fits || targetMinutes >= atRaceDay * (1 - PREDICTION_SPREAD), wholeMinutes: whole };
}

/** "ongeveer 50 minuten": the same number the proposal sets. */
export const outlookMinutes = (o: RaceOutlook): number => o.wholeMinutes;

// Up to 10 km the time is a clock (20:05), since "about 21 minutes" is too coarse for 5 km.
const CLOCK_UP_TO_KM = 10;
export function outlookSaid(o: RaceOutlook, km: number): string {
  return km <= CLOCK_UP_TO_KM ? `ongeveer ${formatRaceTime(o.atRaceDay)}` : `ongeveer ${o.wholeMinutes} minuten`;
}

/** Never "about 21 weeks; there are 21" when it just does not fit. Rounded up like goalRoute.ts#weeksUntil, so one sheet
 * never says 13 and 12 weeks. */
export function outlookWeeksSaid(o: RaceOutlook): { need: number; left: number } {
  const left = Math.ceil(o.weeksLeft);
  return { need: o.fits ? Math.round(o.work) : Math.max(Math.round(o.work), left + 1), left };
}

export interface TargetTimeCheck {
  verdict: 'ambitious' | 'easy';
  outlook: RaceOutlook;
  predictedMinutes: number;
  // The smallest whole minute that fits the weeks there are.
  suggested: number;
}

/** Undefined when the goal time is within the spread, or the test cannot say (past Riegel, doubtful, no
 * weeks left). Ambitious only when the goal asks more weeks than there are, so the card has said the same. */
export function checkTargetTime(paces: RacePaces, targetMinutes: number, raceDate: string, asOf?: string, growth: GrowthChoice = 'average'): TargetTimeCheck | undefined {
  if (!paces.race || paces.doubtful) return undefined;
  const weeks = daysBetween(asOf ?? paces.test.date, raceDate) / 7;
  if (weeks <= 0) return undefined;
  const outlook = raceOutlook(paces.race.minutes, targetMinutes, weeks, growth);
  const base = { outlook, predictedMinutes: paces.race.minutes, suggested: outlookMinutes(outlook) };
  if (!outlook.holds) return { verdict: 'ambitious', ...base };
  if (targetMinutes > paces.race.minutes * (1 + PREDICTION_SPREAD)) return { verdict: 'easy', ...base };
  return undefined;
}
