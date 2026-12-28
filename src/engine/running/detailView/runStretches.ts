// The run in at most three stretches, each with a few plain words. Every word is a fact about pace, heart rate or
// climb, never a cause.

import type { RunDetail, RunKm } from '../../../models/runDetail';
import { runDetailText } from '../../../text/runDetail';
import { isNum } from '../../../utils/guards';
import { PACING } from '../runDetailRules';
import { clock, pct, distanceLabel } from './detailText';
import { runRepeats } from './runRepeats';
import { pieceAlong, pieceBetween, pieceOfLaps, type RunPiece } from './runPieces';
import type { RunKind } from './runKind';

export interface RunStretch extends RunPiece {
  label: string;
  words: string;
  /** The best 5 km of a test: its time is the point, so the top shows it. */
  timed?: boolean;
}

const text = runDetailText.stretch;

// Beats that make one stretch higher than another; under it a heart rate just wanders.
const HEART_STEP = 5;
// A stretch this much faster at the end counts (percent).
const FASTER_PCT = 3;
// A shorter warm-up or cool-down is not worth a stretch (metres).
const MIN_EDGE_M = 100;

const climbs = (p: RunPiece) => p.distanceM > 0 && ((p.gainM ?? 0) / p.distanceM) * 1000 >= PACING.climbM;
const of = (kms: RunKm[], all: RunKm[]) => pieceBetween(all, kms[0].startM, kms[kms.length - 1].endM);

function openingWords(first: RunPiece, middle: RunPiece): string {
  const d = pct(first.paceSecKm as number, middle.paceSecKm as number);
  if (d <= -PACING.fastStartPct) return text.fastStart;
  const calmer = isNum(first.hr) && isNum(middle.hr) && first.hr <= middle.hr - HEART_STEP;
  // The heart rate lags behind: a first kilometre that was faster was not calm.
  return (calmer && d > -FASTER_PCT) || d >= PACING.halfPct ? text.calmStart : text.atOnce;
}

function middleWords(kms: RunKm[], middle: RunPiece): string {
  const odd = kms.filter((k) => k.distanceM >= PACING.fullKmM && Math.abs(pct(k.paceSecKm, middle.paceSecKm as number)) > PACING.evenKmPct);
  if (odd.length === 0) return text.rhythm;
  return odd.every((k) => (k.gainM ?? 0) >= PACING.climbM || (k.lossM ?? 0) >= PACING.climbM) ? text.hilly : text.varied;
}

function endWords(last: RunPiece, middle: RunPiece): string {
  const d = pct(last.paceSecKm as number, middle.paceSecKm as number);
  if (d >= PACING.fastStartPct) return climbs(last) ? text.slowerUp : text.slower;
  if (d <= -FASTER_PCT) return text.faster;
  return isNum(last.hr) && isNum(middle.hr) && last.hr >= middle.hr + HEART_STEP ? text.heartWorks : text.held;
}

// Where the end begins: the kilometre from which the heart rate stays above the middle, else the last quarter.
function endIndex(kms: RunKm[], open: number): number {
  const n = kms.length;
  const spare = n >= 6 ? 2 : 1;
  for (let i = Math.max(open + 1, Math.ceil(n / 2)); i <= n - spare; i++) {
    const middle = pieceBetween(kms, kms[open].startM, kms[i].startM).hr;
    if (isNum(middle) && kms.slice(i).every((k) => isNum(k.hrAvg) && k.hrAvg >= middle + HEART_STEP)) return i;
  }
  return Math.max(open + 1, n - Math.max(1, Math.round(n / 4)));
}

// The words come from `rules`, where the climb per kilometre is as it was counted; the numbers from `shown`.
function byKilometre(shown: RunDetail, rules: RunDetail): RunStretch[] {
  const last = rules.kms.findLastIndex((k) => k.distanceM >= PACING.fullKmM);
  // A short piece at the end belongs to the last stretch and never makes one.
  const whole = rules.kms.slice(0, last + 1);
  if (whole.filter((k) => k.distanceM >= PACING.fullKmM).length < 3) return [];
  const open = Math.max(1, Math.round(whole.length * 0.2));
  const end = endIndex(whole, open);
  const cuts: [number, number][] = [[0, open], [open, end], [end, rules.kms.length]];
  const [first, middle, tail] = cuts.map(([a, b]) => of(rules.kms.slice(a, b), rules.kms));
  const words = [openingWords(first, middle), middleWords(whole.slice(open, end), middle), endWords(tail, middle)];
  return cuts.map(([a, b], i) => {
    const kms = shown.kms.slice(a, b);
    return { ...of(kms, shown.kms), words: words[i], label: text.kms(kms[0].index, kms[kms.length - 1].index) };
  });
}

const edge = (rd: RunDetail, words: string, a: number, b: number): RunStretch[] =>
  b - a >= MIN_EDGE_M ? [{ ...pieceAlong(rd, a, b), words, label: distanceLabel(b - a) }] : [];

function byTest(rd: RunDetail, best: NonNullable<RunDetail['bestFive']>): RunStretch[] {
  const own = pieceBetween(best.kms, best.startM, best.endM);
  return [
    ...edge(rd, text.warm, 0, best.startM),
    { ...own, sec: best.sec, paceSecKm: (best.sec / (best.endM - best.startM)) * 1000, words: text.best, label: text.bestIn(clock(best.sec)), timed: true },
    ...edge(rd, text.cool, best.endM, rd.totalM),
  ];
}

// The middle one is about the repeats themselves, without the recovery between.
function byRepeat(rd: RunDetail, r: NonNullable<ReturnType<typeof runRepeats>>, hills: boolean): RunStretch[] {
  const n = r.work.length;
  const all = pieceOfLaps(r.work);
  return [
    ...edge(rd, text.warm, 0, all.startM),
    { ...all, paceSecKm: r.spread ? all.paceSecKm : undefined, words: hills ? text.hills(n) : text.blocks(n), label: distanceLabel(all.distanceM) },
    ...edge(rd, text.cool, all.endM, rd.totalM),
  ];
}

/** Empty when the run is too short to split. */
export function runStretches(shown: RunDetail, rules: RunDetail, kind: RunKind, hills: boolean): RunStretch[] {
  const repeats = kind === 'blocks' || hills ? runRepeats(shown) : undefined;
  if (repeats) return byRepeat(shown, repeats, hills);
  const best = kind === 'test' ? shown.bestFive : undefined;
  if (best && (best.startM >= MIN_EDGE_M || shown.totalM - best.endM >= MIN_EDGE_M)) return byTest(shown, best);
  return byKilometre(shown, rules);
}
