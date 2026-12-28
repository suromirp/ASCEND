// The run in at most three stretches, each with a few plain words. Every word is a fact about pace, heart rate or
// climb, never a cause.

import type { RunDetail, RunKm, RunLap } from '../../../models/runDetail';
import { runDetailText } from '../../../text/runDetail';
import { isNum } from '../../../utils/guards';
import { PACING } from '../runDetailRules';
import { pct, distanceLabel } from './detailText';
import { workLaps } from './runRepeats';
import { pieceBetween, type RunPiece } from './runPieces';
import type { RunKind } from './runKind';

export interface RunStretch extends RunPiece {
  label: string;
  words: string;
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
  return calmer || d >= PACING.halfPct ? text.calmStart : text.atOnce;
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

function byKilometre(rd: RunDetail): RunStretch[] {
  const { kms } = rd;
  if (kms.filter((k) => k.distanceM >= PACING.fullKmM).length < 3) return [];
  const open = Math.max(1, Math.round(kms.length * 0.2));
  const end = endIndex(kms, open);
  const groups = [kms.slice(0, open), kms.slice(open, end), kms.slice(end)];
  const [first, middle, last] = groups.map((g) => of(g, kms));
  const words = [openingWords(first, middle), middleWords(groups[1], middle), endWords(last, middle)];
  return [first, middle, last].map((p, i) => ({ ...p, words: words[i], label: text.kms(groups[i][0].index, groups[i][groups[i].length - 1].index) }));
}

function byTest(rd: RunDetail, best: NonNullable<RunDetail['bestFive']>): RunStretch[] {
  const own = pieceBetween(best.kms, best.startM, best.endM);
  const parts: [string, RunPiece][] = [
    [text.warm, pieceBetween(rd.kms, 0, best.startM)],
    [text.best, { ...own, sec: best.sec, paceSecKm: (best.sec / (best.endM - best.startM)) * 1000 }],
    [text.cool, pieceBetween(rd.kms, best.endM, rd.totalM)],
  ];
  return parts.filter(([, p]) => p.distanceM >= MIN_EDGE_M).map(([words, p]) => ({ ...p, words, label: distanceLabel(p.distanceM) }));
}

function byRepeat(rd: RunDetail, work: RunLap[], hills: boolean): RunStretch[] {
  const start = work[0].startM;
  const end = work[work.length - 1].endM;
  const parts: [string, number, number][] = [
    [text.warm, 0, start],
    [hills ? text.hills(work.length) : text.blocks(work.length), start, end],
    [text.cool, end, rd.totalM],
  ];
  return parts.filter(([, a, b]) => b - a >= MIN_EDGE_M).map(([words, a, b]) => ({ ...pieceBetween(rd.kms, a, b), words, label: distanceLabel(b - a) }));
}

/** Empty when the run is too short to split. */
export function runStretches(rd: RunDetail, kind: RunKind, hills: boolean): RunStretch[] {
  const work = kind === 'blocks' || hills ? workLaps(rd) : [];
  if (work.length >= 2) return byRepeat(rd, work, hills);
  const best = kind === 'test' ? rd.bestFive : undefined;
  if (best && (best.startM >= MIN_EDGE_M || rd.totalM - best.endM >= MIN_EDGE_M)) return byTest(rd, best);
  return byKilometre(rd);
}
