import type { RunDetail, RunKm } from '../../../models/runDetail';
import { formatPace } from '../aerobicTrend';
import { PACING } from '../runDetailRules';
import { isNum } from '../../../utils/guards';
import { pct, clock, sum, beats } from './detailText';
import type { RunKind } from './runKind';

// Pace per kilometre: the bars.

interface PaceBar {
  index: number;
  paceSecKm: number;
  distanceM: number;
  // 0 to 1, a faster piece is higher.
  height: number;
  // 0 to 1, width against a whole km.
  width: number;
  // A full piece this far off the mean: the amber dot.
  off?: 'fast' | 'slow';
  // Part of the best 5 km of a test (mint); the rest is dimmed.
  counts: boolean;
  partial: boolean;
  // A lap: work or recovery.
  kind?: 'work' | 'recovery';
}

export interface PaceBars {
  bars: PaceBar[];
  /** The pace the bars start at, and the mean as a dotted line. */
  basePace: number;
  meanPace: number;
  /** The mean as a height, 0 to 1. */
  meanHeight: number;
  by: 'km' | 'lap';
}

const speed = (pace: number) => 1000 / pace;

function barsOf(items: { index: number; paceSecKm: number; distanceM: number; partial: boolean; counts: boolean; kind?: 'work' | 'recovery' }[], by: 'km' | 'lap', meanPace: number): PaceBars | undefined {
  if (items.length === 0) return undefined;
  const paces = items.map((i) => i.paceSecKm);
  const slowest = Math.max(...paces);
  const fastest = Math.min(...paces);
  // Room under the slowest bar, rounded to 15 s, so differences show.
  const basePace = Math.ceil((slowest + Math.max(15, (slowest - fastest) * 0.35)) / 15) * 15;
  const lo = speed(basePace);
  const hi = speed(fastest);
  const h = (pace: number) => Math.max(0.06, Math.min(1, (speed(pace) - lo) / Math.max(1e-6, hi - lo)));
  const bars: PaceBar[] = items.map((it) => {
    const off = it.counts && !it.partial && it.distanceM >= PACING.fullKmM && Math.abs(pct(it.paceSecKm, meanPace)) >= PACING.sagPct ? (it.paceSecKm < meanPace ? 'fast' : 'slow') : undefined;
    return {
      index: it.index,
      paceSecKm: it.paceSecKm,
      distanceM: it.distanceM,
      height: h(it.paceSecKm),
      width: by === 'km' ? Math.max(0.3, Math.min(1, it.distanceM / 1000)) : 1,
      ...(off && by === 'km' ? { off } : {}),
      counts: it.counts,
      partial: it.partial,
      ...(it.kind ? { kind: it.kind } : {}),
    };
  });
  return { bars, basePace, meanPace, meanHeight: h(meanPace), by };
}

/** Per km; for repeats per lap. */
export function paceBars(rd: RunDetail, kind: RunKind): PaceBars | undefined {
  const meanPace = rd.totalM > 0 ? (rd.movingSec / rd.totalM) * 1000 : 0;
  const laps = (rd.laps ?? []).filter((l) => isNum(l.paceSecKm));
  if (kind === 'blocks' && laps.some((l) => l.kind === 'work') && laps.length >= 2) {
    return barsOf(
      laps.map((l) => ({ index: l.index, paceSecKm: l.paceSecKm as number, distanceM: l.distanceM, partial: false, counts: l.kind !== 'recovery', kind: l.kind })),
      'lap',
      meanPace,
    );
  }
  const best = kind === 'test' ? rd.bestFive : undefined;
  return barsOf(
    rd.kms.map((k) => {
      const mid = (k.startM + k.endM) / 2;
      return { index: k.index, paceSecKm: k.paceSecKm, distanceM: k.distanceM, partial: !!k.partial, counts: best ? mid >= best.startM && mid <= best.endM : true };
    }),
    'km',
    best ? best.sec / 5 : meanPace,
  );
}

// One kilometre in words.

/** Pieces for the second line of a row: "klim 14 m", "cadans 172", "stilgestaan 12 s". */
export function kmChips(km: Pick<RunKm, 'gainM' | 'lossM' | 'cadence' | 'pauseSec' | 'headwindKmh'>): string[] {
  const out: string[] = [];
  if ((km.gainM ?? 0) >= 3) out.push(`klim ${Math.round(km.gainM as number)} m`);
  if ((km.lossM ?? 0) >= 3) out.push(`daling ${Math.round(km.lossM as number)} m`);
  if (isNum(km.cadence)) out.push(`cadans ${Math.round(km.cadence)}`);
  if ((km.pauseSec ?? 0) >= 1) out.push(`stilgestaan ${clock(km.pauseSec as number)}`);
  if (isNum(km.headwindKmh) && Math.abs(km.headwindKmh) >= 5) out.push(`wind ${km.headwindKmh > 0 ? 'tegen' : 'mee'} ${Math.round(Math.abs(km.headwindKmh))} km/u`);
  return out;
}

/** What a mean hides inside one km, at most three sentences. */
export function kmBetween(rd: RunDetail, km: RunKm): string[] {
  const out: string[] = [];
  if ((km.gainM ?? 0) >= PACING.climbM) {
    out.push(
      isNum(km.gapSecKm)
        ? `Je klom ${Math.round(km.gainM as number)} m. Gecorrigeerd voor de helling was je tempo ${formatPace(km.gapSecKm)} per km.`
        : `Je klom ${Math.round(km.gainM as number)} m.`,
    );
  } else if ((km.lossM ?? 0) >= PACING.climbM) {
    out.push(`Je daalde ${Math.round(km.lossM as number)} m.`);
  }
  // The two halves of the km, from the reduced line.
  const l = rd.line;
  const mid = (km.startM + km.endM) / 2;
  const half = (a: number, b: number) => {
    const ps: number[] = [];
    for (let i = 0; i < l.n; i++) {
      const p = l.paceSecKm[i];
      if (l.distM[i] >= a && l.distM[i] < b && isNum(p)) ps.push(p);
    }
    return ps.length > 0 ? sum(ps) / ps.length : undefined;
  };
  const a = half(km.startM, mid);
  const b = half(mid, km.endM + (km.partial ? 1 : 0));
  if (a !== undefined && b !== undefined && Math.abs(pct(b, a)) >= PACING.sagPct && km.distanceM >= PACING.fullKmM) {
    out.push(`De eerste helft ging in ${formatPace(a)} per km, de tweede in ${formatPace(b)}.`);
  }
  if ((km.pauseSec ?? 0) >= 1) out.push(`Je stond ${clock(km.pauseSec as number)} stil. Die tijd telt niet mee in je tempo.`);
  if (isNum(km.hrMax) && isNum(km.hrAvg) && km.hrMax - km.hrAvg >= 10) out.push(`Je hartslag piekte op ${km.hrMax}, ${beats(km.hrMax - km.hrAvg)} boven het gemiddelde van deze kilometer.`);
  return out.slice(0, 3);
}

/** The word for a km in its own sheet, when the rules have one. */
export function kmWord(km: RunKm, meanPace: number): string | undefined {
  if (km.partial || km.distanceM < PACING.fullKmM) return undefined;
  const d = pct(km.paceSecKm, meanPace);
  if (d <= -PACING.sagPct) return 'Sneller dan je gemiddelde';
  if (d >= PACING.sagPct) return 'Trager dan je gemiddelde';
  return undefined;
}
