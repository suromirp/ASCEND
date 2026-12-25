import type { RunDetail, RunKm } from '../../../models/runDetail';
import { formatPace } from '../aerobicTrend';
import { PACING } from '../runDetailRules';
import { type Halves, movingSecBetween, halvesOf, medianOf, heartOf, type HeartHalves } from './halves';
import { pct } from './detailText';

// The test as a special case.

interface TestPiece {
  m: number;
  sec: number;
}

interface TestLayout {
  warm: TestPiece;
  best: TestPiece;
  cool: TestPiece;
  // 0 to 1 of the distance, for the bar of three parts.
  warmFrac: number;
  bestFrac: number;
  coolFrac: number;
  // Spread inside the best 5 km.
  halves?: Halves;
}

/** Undefined without a best 5 km, or when that is the whole run. */
export function testLayout(rd: RunDetail): TestLayout | undefined {
  const b = rd.bestFive;
  if (!b) return undefined;
  const warmM = b.startM;
  const coolM = Math.max(0, rd.totalM - b.endM);
  if (warmM < 100 && coolM < 100) return undefined;
  const total = rd.totalM;
  return {
    warm: { m: warmM, sec: movingSecBetween(rd.kms, 0, b.startM) },
    best: { m: b.endM - b.startM, sec: b.sec },
    cool: { m: coolM, sec: movingSecBetween(rd.kms, b.endM, total) },
    warmFrac: warmM / total,
    bestFrac: (b.endM - b.startM) / total,
    coolFrac: coolM / total,
    halves: halvesOf(b.kms),
  };
}

/** "Eerste 2,5 km: 5:28, tweede helft: 5:36, verschil +8 s". */
export function testHalvesLine(h: Halves | undefined): string | undefined {
  if (!h) return undefined;
  const d = Math.round(h.diffSec);
  return `Eerste 2,5 km in ${formatPace(h.firstPace)} per km, tweede helft in ${formatPace(h.secondPace)}, verschil ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} s.`;
}

// Against similar runs.

type CompareWord = 'Beter' | 'Normaal' | 'Slechter';

interface CompareRow {
  label: string;
  value: string;
  word: CompareWord;
  note: string;
}

export interface SimilarComparison {
  n: number;
  rows: CompareRow[];
  /** Median pace per km index of the earlier runs (null where too few). */
  medianPerKm: (number | null)[];
}

// From this many percent a difference gets a word (the spread of a 5 km time trial is 3.4%).
const COMPARE_PACE_PCT = 3.5;
const COMPARE_SPLIT_SEC = 5;

/** Against the median of the runs the gate chose (similarRuns). Undefined under three. */
export function compareWithSimilar(rd: RunDetail, others: RunDetail[]): SimilarComparison | undefined {
  if (others.length < 3) return undefined;
  const paceOf = (r: RunDetail) => (r.totalM > 0 ? (r.movingSec / r.totalM) * 1000 : NaN);
  const rows: CompareRow[] = [];
  const own = paceOf(rd);
  const theirs = medianOf(others.map(paceOf).filter(Number.isFinite));
  const dp = pct(own, theirs);
  rows.push({
    label: 'Tempo',
    value: `${formatPace(own)} tegen ${formatPace(theirs)}`,
    word: dp <= -COMPARE_PACE_PCT ? 'Beter' : dp >= COMPARE_PACE_PCT ? 'Slechter' : 'Normaal',
    note: 'je gemiddelde tempo tegen het midden van de eerdere lopen',
  });
  const ownHeart = heartOf(rd.kms);
  const theirHearts = others.map((o) => ({ h: heartOf(o.kms), p: paceOf(o) })).filter((x) => x.h && Number.isFinite(x.p));
  if (ownHeart && theirHearts.length >= 3) {
    // Metres per heartbeat: higher is more pace for the same heart.
    const eff = (pace: number, hr: number) => 1000 / pace / hr;
    const ownEff = eff(own, ownHeart.mean);
    const theirEff = medianOf(theirHearts.map((x) => eff(x.p, (x.h as HeartHalves).mean)));
    const de = pct(ownEff, theirEff);
    rows.push({
      label: 'Hartslag bij je tempo',
      value: `${Math.round(ownHeart.mean)} bpm`,
      word: de >= COMPARE_PACE_PCT ? 'Beter' : de <= -COMPARE_PACE_PCT ? 'Slechter' : 'Normaal',
      note: 'hoeveel tempo je per hartslag haalde, tegen de eerdere lopen',
    });
  }
  const ownH = halvesOf(rd.kms);
  const theirH = others.map((o) => halvesOf(o.kms)).filter((h): h is Halves => !!h);
  if (ownH && theirH.length >= 3) {
    const theirSplit = medianOf(theirH.map((h) => Math.abs(h.diffSec)));
    const d = Math.abs(ownH.diffSec) - theirSplit;
    rows.push({
      label: 'Verdeling',
      value: `${Math.round(Math.abs(ownH.diffSec))} s tegen ${Math.round(theirSplit)} s`,
      word: d <= -COMPARE_SPLIT_SEC ? 'Beter' : d >= COMPARE_SPLIT_SEC ? 'Slechter' : 'Normaal',
      note: 'het verschil tussen je twee helften, kleiner is gelijkmatiger',
    });
  }
  const len = rd.kms.length;
  const medianPerKm: (number | null)[] = [];
  for (let i = 0; i < len; i++) {
    const v = others.map((o) => o.kms[i]).filter((k): k is RunKm => !!k && k.distanceM >= PACING.fullKmM).map((k) => k.paceSecKm);
    medianPerKm.push(v.length >= 3 ? medianOf(v) : null);
  }
  return { n: others.length, rows, medianPerKm };
}
