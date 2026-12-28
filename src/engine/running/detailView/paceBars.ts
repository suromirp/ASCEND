import type { RunDetail, RunKm } from '../../../models/runDetail';
import { formatPace } from '../aerobicTrend';
import { PACING } from '../runDetailRules';
import { isNum } from '../../../utils/guards';
import { pct, clock, sum, beats } from './detailText';
import type { RunKind } from './runKind';

// Pace per kilometre: the bars.

export interface PaceBar {
  index: number;
  startM: number;
  endM: number;
  /** What stands under it: the kilometre, or the number of the block. Absent for a warm-up, recovery or lap between. */
  label?: string;
  /** 0 to 1, a faster piece is higher. */
  height: number;
  hr?: number;
  /** Part of the best 5 km of a test, or a block; the rest is dimmed. */
  counts: boolean;
}

export interface PaceBars {
  bars: PaceBar[];
  by: 'km' | 'lap';
}

type Bare = Omit<PaceBar, 'height'> & { paceSecKm: number };

const speed = (pace: number) => 1000 / pace;

// Room under the slowest bar, rounded to 15 s, so differences show.
function barsOf(items: Bare[], by: 'km' | 'lap'): PaceBars | undefined {
  if (items.length === 0) return undefined;
  const paces = items.map((i) => i.paceSecKm);
  const slowest = Math.max(...paces);
  const fastest = Math.min(...paces);
  const lo = speed(Math.ceil((slowest + Math.max(15, (slowest - fastest) * 0.35)) / 15) * 15);
  const hi = speed(fastest);
  return { by, bars: items.map(({ paceSecKm, ...it }) => ({ ...it, height: Math.max(0.06, Math.min(1, (speed(paceSecKm) - lo) / Math.max(1e-6, hi - lo))) })) };
}

/** Per km; per lap for blocks and hills. */
export function paceBars(rd: RunDetail, kind: RunKind, hills = false): PaceBars | undefined {
  const laps = (rd.laps ?? []).filter((l) => isNum(l.paceSecKm));
  if ((kind === 'blocks' || hills) && laps.some((l) => l.kind === 'work') && laps.length >= 2) {
    const work = (rd.laps ?? []).filter((l) => l.kind === 'work');
    return barsOf(
      laps.map((l) => ({
        index: l.index,
        startM: l.startM,
        endM: l.endM,
        ...(l.kind === 'work' ? { label: String(work.indexOf(l) + 1) } : {}),
        ...(isNum(l.hrAvg) ? { hr: l.hrAvg } : {}),
        counts: l.kind !== 'recovery',
        paceSecKm: l.paceSecKm as number,
      })),
      'lap',
    );
  }
  const best = kind === 'test' ? rd.bestFive : undefined;
  return barsOf(
    rd.kms.map((k) => {
      const mid = (k.startM + k.endM) / 2;
      return {
        index: k.index,
        startM: k.startM,
        endM: k.endM,
        ...(k.partial ? {} : { label: String(k.index) }),
        ...(isNum(k.hrAvg) ? { hr: k.hrAvg } : {}),
        counts: best ? mid >= best.startM && mid <= best.endM : true,
        paceSecKm: k.paceSecKm,
      };
    }),
    'km',
  );
}

// One kilometre in words.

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
