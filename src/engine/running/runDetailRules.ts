// What the kilometres of a run say: the spread of the pace, advice, what played a part, blocks and form.
// A km swings about 3% on GPS alone, so a difference counts from 4 to 5%. Thresholds marked as own
// assumption are to be tuned. Never a promise, time or diagnosis. Pure.

import type { DetailConditions } from '../../models/activityDetail';
import type { RunDetail, RunKm, RunLap } from '../../models/runDetail';
import { formatPace } from './aerobicTrend';
import { climbLimitFor } from '../route/elevation';
import { LONG_RUN_SEC, NOISE, VERDICT_MAX_CLIMB_PER_KM, type NotAvailable } from './runMetrics';
import { isNum } from '../../utils/guards';

// Thresholds.

export const PACING = {
  // First km this much faster than the mean: a fast start (percent).
  fastStartPct: 4,
  // Second half this much slower or faster than the first (percent).
  halfPct: 2,
  // No km further than this from the mean for "gelijkmatig" (percent).
  evenKmPct: 4,
  // A test with halves closer than this and no sagging km is "vrij gelijkmatig"
  // (2026-11-03-test-run-in-detail.md).
  nearEvenPct: 3.5,
  // From the third km, this much slower than the mean is sagging (percent).
  sagPct: 5,
  // Last km this much faster than the mean: something left (percent).
  strongFinishPct: 4,
  // Headwind at chest height that can explain a slow km (km/h).
  windKmh: 15,
  // Climb in a km that can explain a slow one (metres).
  climbM: 10,
  // A shorter piece is no kilometre for the spread (metres).
  fullKmM: 900,
} as const;

/** Advice only with at least this difference from the first km (seconds). */
export const ADVICE_MIN_SEC = 10;
const ADVICE_STEP_SEC = 5;
// A block this much slower than the first is a fact (percent).
export const BLOCK_FADE_PCT = 4;
/** A shorter repeat has no pace (GPS too coarse). */
export const MIN_REPEAT_M = 400;
/** Warm-up seen in the series (minutes of running before the test stretch). */
export const WARMUP_MIN = 8;
// Felt temperature from which warmth is a fact (degrees).
const WARM_FEELS_C = 20;
/** Climb per km that makes a route hilly, per counter mark (route/elevation.ts#climbLimitFor). Both 10; a
 * different limit for the current counter needs a replay with real runs first. */
export const HILLY_M_PER_KM = { old: 10, counted: 10 } as const;
// Wind that can colour a whole test, from runComparison.ts (km/h).
const WIND_MEAN_KMH = 25;
const WIND_GUST_KMH = 40;

const pct = (a: number, b: number) => ((a - b) / b) * 100;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const secs = (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'seconde' : 'seconden'}`;

// The spread of the pace.

type PacingWord = 'gelijkmatig' | 'te snel begonnen' | 'ingezakt' | 'sterker geëindigd';

export interface Pacing {
  /** Absent when the run fits none of the four. */
  word?: PacingWord;
  /** Number of kilometres read. */
  n: number;
  /** First km against the mean, percent faster (positive). */
  firstFastPct: number;
  /** Second half against the first, percent slower (positive). */
  halfSlowPct: number;
  // Last km against the mean, percent faster.
  lastFastPct: number;
  /** First sagging km (from the third), percent slower. */
  sag?: { km: number; pct: number };
  /** Slow km that wind or slope explains, not called sagging. */
  explained?: { kms: number[]; by: 'wind' | 'helling' };
  /** Seconds per km: mean, first km, last. */
  meanPace: number;
  firstPace: number;
  lastPace: number;
}

const fullKms = (kms: RunKm[]) => kms.filter((k) => k.distanceM >= PACING.fullKmM);

/** The word for the spread (for a test the five km of its best stretch). Undefined under three full km. */
export function pacingOf(kmsIn: RunKm[]): Pacing | undefined {
  const kms = fullKms(kmsIn);
  if (kms.length < 3) return undefined;
  const meanPace = kms.reduce((n, k) => n + k.sec, 0) / kms.reduce((n, k) => n + k.distanceM / 1000, 0);
  const half = Math.floor(kms.length / 2);
  const firstHalf = mean(kms.slice(0, half).map((k) => k.paceSecKm));
  const secondHalf = mean(kms.slice(kms.length - half).map((k) => k.paceSecKm));
  const firstPace = kms[0].paceSecKm;
  const lastPace = kms[kms.length - 1].paceSecKm;
  const firstFastPct = pct(meanPace, firstPace);
  const halfSlowPct = pct(secondHalf, firstHalf);
  const lastFastPct = pct(meanPace, lastPace);

  // Slow km from the third, and whether wind or slope accounts for them.
  const slow = kms.map((k, i) => ({ k, i, pct: pct(k.paceSecKm, meanPace) })).filter((x) => x.i >= 2 && x.pct >= PACING.sagPct);
  const windy = (k: RunKm) => (k.headwindKmh ?? 0) >= PACING.windKmh;
  const steep = (k: RunKm) => (k.gainM ?? 0) >= PACING.climbM;
  const unexplained = slow.filter((x) => !windy(x.k) && !steep(x.k));
  const explainedList = slow.filter((x) => windy(x.k) || steep(x.k));

  const out: Pacing = { n: kms.length, firstFastPct, halfSlowPct, lastFastPct, meanPace, firstPace, lastPace };
  if (unexplained.length > 0) out.sag = { km: unexplained[0].k.index, pct: unexplained[0].pct };
  if (explainedList.length > 0 && unexplained.length === 0) {
    out.explained = { kms: explainedList.map((x) => x.k.index), by: explainedList.every((x) => windy(x.k)) ? 'wind' : 'helling' };
  }

  const worstKm = Math.max(...kms.map((k) => Math.abs(pct(k.paceSecKm, meanPace))));
  if (firstFastPct >= PACING.fastStartPct && halfSlowPct >= PACING.halfPct) out.word = 'te snel begonnen';
  else if (out.sag) out.word = 'ingezakt';
  else if (halfSlowPct <= -PACING.halfPct) out.word = 'sterker geëindigd';
  else if (Math.abs(halfSlowPct) < PACING.halfPct && worstKm <= PACING.evenKmPct && !out.explained) out.word = 'gelijkmatig';
  return out;
}

// The advice for the next time.

export interface Advice {
  kind: 'fast-start' | 'sagged' | 'had-more' | 'even';
  text: string;
}

const roundUpTo = (n: number, step: number) => Math.ceil(n / step - 1e-9) * step;
const SLOGAN = 'Gelijkmatig lopen is meestal het snelst.';

/** Never a time or promise. "Gelijkmatig gelopen." when there is nothing to say. */
export function nextTimeAdvice(p: Pacing | undefined): Advice | undefined {
  if (!p || !p.word) return undefined;
  if (p.word === 'gelijkmatig') return { kind: 'even', text: 'Gelijkmatig gelopen.' };
  if (p.word === 'te snel begonnen') {
    const target = roundUpTo(p.meanPace, ADVICE_STEP_SEC);
    const diff = target - p.firstPace;
    // Under the noise of the GPS this stays quiet.
    if (diff < ADVICE_MIN_SEC) return undefined;
    return {
      kind: 'fast-start',
      text: `Begin de volgende test op ${formatPace(target)} per km, dat is ${secs(diff)} per km rustiger dan je eerste kilometer vandaag. ${SLOGAN}`,
    };
  }
  if (p.word === 'ingezakt' && p.sag) {
    return { kind: 'sagged', text: `Je zakte vanaf km ${p.sag.km} in. Begin de volgende keer ${secs(ADVICE_STEP_SEC)} per km rustiger.` };
  }
  if (p.word === 'sterker geëindigd' && p.lastFastPct >= PACING.strongFinishPct) {
    return { kind: 'had-more', text: `Je had nog over. Je mag de volgende keer ${secs(ADVICE_STEP_SEC)} per km sneller beginnen.` };
  }
  return undefined;
}

/** Undefined when wind and slope explain nothing. */
export function explainedSentence(p: Pacing | undefined): string | undefined {
  if (!p?.explained) return undefined;
  const list = p.explained.kms;
  const where = list.length === 1 ? `km ${list[0]}` : `km ${list.slice(0, -1).join(', ')} en ${list[list.length - 1]}`;
  return p.explained.by === 'wind' ? `De tegenwind op ${where} kan het tragere tempo daar verklaren.` : `De klim op ${where} kan het tragere tempo daar verklaren.`;
}

// Blocks and repeats.

export interface BlockFade {
  // How much slower the last block was than the first.
  slowerSec: number;
  slowerPct: number;
  blocks: number;
}

/** A block under MIN_REPEAT_M has no pace worth comparing. */
export function blockFade(laps: RunLap[] | undefined): BlockFade | undefined {
  const work = (laps ?? []).filter((l) => l.kind === 'work' && isNum(l.paceSecKm));
  if (work.length < 2 || work.some((l) => l.distanceM < MIN_REPEAT_M)) return undefined;
  const first = work[0].paceSecKm as number;
  const last = work[work.length - 1].paceSecKm as number;
  const slowerPct = pct(last, first);
  if (slowerPct < BLOCK_FADE_PCT) return undefined;
  return { slowerSec: last - first, slowerPct, blocks: work.length };
}

export function blockFadeSentence(f: BlockFade | undefined): string | undefined {
  return f ? `Het laatste blok was ${secs(f.slowerSec)} per km trager dan het eerste.` : undefined;
}

// The one line after a hard training.

export type PacingLineKind = 'test' | 'blocks';

/** Advice for a test, fade of the last block for blocks. Undefined under the noise. */
export function pacingLine(rd: RunDetail | undefined, kind: PacingLineKind): string | undefined {
  if (!rd) return undefined;
  if (kind === 'blocks') return blockFadeSentence(blockFade(rd.laps));
  const kms = rd.bestFive?.kms ?? rd.kms;
  const p = pacingOf(kms);
  return nextTimeAdvice(p)?.text ?? explainedSentence(p);
}

// What played a part.

type FactKind = 'wind' | 'legs' | 'soreness' | 'illness' | 'warmth' | 'warmup' | 'route' | 'pause';

export interface PlayedFact {
  kind: FactKind;
  text: string;
}

/** What ASCEND knows from elsewhere (influence.ts, body/legFatigue.ts); the caller reads it. */
export interface PlayedContext {
  conditions?: DetailConditions;
  legs?: 'fris' | 'normaal' | 'zwaar';
  soreness?: boolean;
  ill?: boolean;
}

/** Only what ASCEND knows, never a cause for the whole result. */
export function testConditions(rd: RunDetail | undefined, ctx: PlayedContext = {}): PlayedFact[] {
  const out: PlayedFact[] = [];
  if (!rd) return out;
  const kms = rd.bestFive?.kms ?? rd.kms;
  const windy = kms.filter((k) => (k.headwindKmh ?? 0) >= PACING.windKmh).map((k) => k.index);
  if (windy.length > 0) {
    out.push({ kind: 'wind', text: `Tegenwind op ${windy.length === 1 ? `km ${windy[0]}` : `km ${windy.slice(0, -1).join(', ')} en ${windy[windy.length - 1]}`}.` });
  } else if ((ctx.conditions?.windKmh ?? 0) >= WIND_MEAN_KMH || (ctx.conditions?.gustKmh ?? 0) >= WIND_GUST_KMH) {
    out.push({ kind: 'wind', text: `Het waaide hard: ${Math.round(ctx.conditions?.windKmh ?? 0)} km/u gemiddeld.` });
  }
  if (ctx.legs === 'zwaar') out.push({ kind: 'legs', text: 'Je benen waren die ochtend niet fris.' });
  if (ctx.soreness) out.push({ kind: 'soreness', text: 'Je meldde spierpijn.' });
  if (ctx.ill) out.push({ kind: 'illness', text: 'Je was ziek of net hersteld.' });
  if ((ctx.conditions?.feelsC ?? -99) >= WARM_FEELS_C) out.push({ kind: 'warmth', text: `Het voelde als ${Math.round(ctx.conditions?.feelsC ?? 0)} graden.` });
  if (rd.bestFive) {
    const warm = rd.bestFive.startSec / 60;
    if (warm < WARMUP_MIN) out.push({ kind: 'warmup', text: 'In de reeks zie je minder dan 8 minuten inlopen voor het teststuk.' });
    if (rd.bestFive.kms.some((k) => (k.pauseSec ?? 0) > 0)) out.push({ kind: 'pause', text: 'Er zat een pauze in het teststuk.' });
  }
  const climb = kms.reduce((n, k) => n + (k.gainM ?? 0), 0);
  const km = kms.reduce((n, k) => n + k.distanceM / 1000, 0);
  if (km > 0 && climb / km > climbLimitFor(rd.counter, HILLY_M_PER_KM)) out.push({ kind: 'route', text: `De route was heuvelachtig: ${Math.round(climb / km)} meter stijging per km.` });
  return out;
}

// Heart rate: drift and decoupling.

export interface KmDrift {
  // Percent the speed per heartbeat fell from first to second half (Pa:HR).
  percent: number;
  firstHeartRate: number;
  secondHeartRate: number;
  blockMinutes: number;
  // Past the noise of the measure (NOISE.driftPoints).
  beyondNoise: boolean;
}

/** Only for a long or easy run (in tests and repeats the heart rate trails). From the km after the first ten
 * moving minutes; hilly runs and under 80% heart rate stay out, as runMetrics.ts#driftOf. */
export function driftFromKms(rd: RunDetail | undefined, opts: { easyOrLong: boolean }): KmDrift | NotAvailable {
  if (!rd) return { unavailable: 'noDetail' };
  if (!opts.easyOrLong) return { unavailable: 'noSteadyBlock' };
  if (rd.movingSec < LONG_RUN_SEC) return { unavailable: 'tooShort' };
  const full = rd.kms.filter((k) => k.distanceM >= PACING.fullKmM);
  const withHr = full.filter((k) => isNum(k.hrAvg));
  if (full.length === 0 || withHr.length / full.length < 0.8) return { unavailable: 'noHeartRate' };
  // Leave the first ten minutes out.
  let t = 0;
  const part = withHr.filter((k) => {
    const start = t;
    t += k.sec;
    return start >= 10 * 60;
  });
  if (part.length < 4) return { unavailable: 'noSteadyBlock' };
  const climbPerKm = part.reduce((n, k) => n + (k.gainM ?? 0), 0) / part.length;
  // The km come from `runDetail`, so its mark picks the limit.
  if (climbPerKm > climbLimitFor(rd.counter, VERDICT_MAX_CLIMB_PER_KM)) return { unavailable: 'hilly' };
  const half = Math.floor(part.length / 2);
  const ef = (xs: RunKm[]) => {
    const speed = xs.reduce((n, k) => n + k.distanceM, 0) / xs.reduce((n, k) => n + k.sec, 0);
    const hr = xs.reduce((n, k) => n + (k.hrAvg as number) * k.sec, 0) / xs.reduce((n, k) => n + k.sec, 0);
    return { ef: speed / hr, hr };
  };
  const a = ef(part.slice(0, half));
  const b = ef(part.slice(part.length - half));
  const percent = ((a.ef - b.ef) / a.ef) * 100;
  return {
    percent,
    firstHeartRate: a.hr,
    secondHeartRate: b.hr,
    blockMinutes: Math.round(part.reduce((n, k) => n + k.sec, 0) / 60),
    beyondNoise: Math.abs(percent) >= NOISE.driftPoints,
  };
}

// Form: facts, never a verdict.

type FormMetric = 'cadence' | 'stepLengthM' | 'stanceTimeMs' | 'oscillationMm' | 'verticalRatioPct' | 'stanceBalanceLeftPct' | 'powerW';

export interface FormFact {
  metric: FormMetric;
  // First and last third of the kilometres.
  first: number;
  last: number;
  change: number;
}

const FORM_METRICS: FormMetric[] = ['cadence', 'stepLengthM', 'stanceTimeMs', 'oscillationMm', 'verticalRatioPct', 'stanceBalanceLeftPct', 'powerW'];

/** Only when the pace of both thirds is within 6% (form depends on pace) and with at least six km. */
export function formFacts(rd: RunDetail | undefined): FormFact[] {
  if (!rd) return [];
  const kms = rd.kms.filter((k) => k.distanceM >= PACING.fullKmM);
  if (kms.length < 6) return [];
  const third = Math.floor(kms.length / 3);
  const a = kms.slice(0, third);
  const b = kms.slice(kms.length - third);
  const paceA = mean(a.map((k) => k.paceSecKm));
  const paceB = mean(b.map((k) => k.paceSecKm));
  if (Math.abs(pct(paceB, paceA)) > 6) return [];
  const out: FormFact[] = [];
  for (const metric of FORM_METRICS) {
    const va = a.map((k) => k[metric]).filter(isNum);
    const vb = b.map((k) => k[metric]).filter(isNum);
    if (va.length < third || vb.length < third) continue;
    out.push({ metric, first: mean(va), last: mean(vb), change: mean(vb) - mean(va) });
  }
  return out;
}

/** Range of the cadence over the km, steps per minute. */
export function cadenceRange(rd: RunDetail | undefined): number | undefined {
  const v = (rd?.kms ?? []).filter((k) => k.distanceM >= PACING.fullKmM).map((k) => k.cadence).filter(isNum);
  return v.length >= 3 ? Math.max(...v) - Math.min(...v) : undefined;
}
