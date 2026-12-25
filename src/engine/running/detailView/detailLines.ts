// What "Run in detail" shows around the run: pauses, notes, the source and the row that leads to it.

import { activityFileText } from '../../../text/activityFile';
import type { RunDetail, RunKm, RunLap } from '../../../models/runDetail';
import type { SessionLog } from '../../../models/training';
import { formatPace } from '../aerobicTrend';
import { testTotals } from '../racePrediction';
import { zoneBpm, type HeartRateSettings } from '../../body/heartRateZones';
import { MAX_GAP_SEC } from '../bestEffort';
import type { EdgePauses } from '../detail/buildRunDetail';
import { isNum } from '../../../utils/guards';
import { clock, distanceLabel } from './detailText';

// Standing still before the start and after the end.

/** A copy for the screen: a pause before the first or after the last movement is not standing still in the
 * run; moving time and distance stay. Edges need the full series (edgePausesOfStreams); the stored line
 * cannot tell a pause after the end from a stop just before it. */
export function withoutEdgePauses(rd: RunDetail, found?: EdgePauses): { rd: RunDetail; edge: EdgePauses } {
  const headSec = Math.min(Math.max(0, Math.round(found?.headSec ?? 0)), rd.pauseSec);
  const tailSec = Math.min(Math.max(0, Math.round(found?.tailSec ?? 0)), rd.pauseSec - headSec);
  const edge = { headSec: headSec > MAX_GAP_SEC ? headSec : 0, tailSec: tailSec > MAX_GAP_SEC ? tailSec : 0 };
  if (edge.headSec === 0 && edge.tailSec === 0) return { rd, edge };
  const trim = (k: RunKm): RunKm => {
    let cut = 0;
    if (edge.headSec > 0 && k.startM <= 0.5) cut += edge.headSec;
    if (edge.tailSec > 0 && k.endM >= rd.totalM - 0.5) cut += edge.tailSec;
    if (cut === 0 || !k.pauseSec) return k;
    const left = Math.round((k.pauseSec - cut) * 10) / 10;
    const out = { ...k };
    if (left >= 0.5) out.pauseSec = left;
    else delete out.pauseSec;
    return out;
  };
  return {
    edge,
    rd: {
      ...rd,
      pauseSec: Math.max(0, rd.pauseSec - edge.headSec - edge.tailSec),
      kms: rd.kms.map(trim),
      // A lap keeps only moving seconds, so the tail never shows there.
      ...(rd.laps ? { laps: rd.laps } : {}),
      ...(rd.bestFive ? { bestFive: { ...rd.bestFive, kms: rd.bestFive.kms.map(trim) } } : {}),
    },
  };
}

/** No standing still at all until the edges are read: a stop that may be the tail is not said yet. */
export function withPausesHidden(rd: RunDetail): RunDetail {
  if (rd.pauseSec <= 0 && !rd.kms.some((k) => k.pauseSec) && !rd.bestFive?.kms.some((k) => k.pauseSec)) return rd;
  const strip = (k: RunKm): RunKm => {
    if (k.pauseSec === undefined) return k;
    const out = { ...k };
    delete out.pauseSec;
    return out;
  };
  return {
    ...rd,
    pauseSec: 0,
    kms: rd.kms.map(strip),
    ...(rd.bestFive ? { bestFive: { ...rd.bestFive, kms: rd.bestFive.kms.map(strip) } } : {}),
  };
}

/** One quiet line about the time the watch ran without you. */
export function edgePauseLine(edge: EdgePauses): string | undefined {
  const head = edge.headSec > 0 ? `voor de start stond je horloge al ${clock(edge.headSec)} aan` : undefined;
  const tail = edge.tailSec > 0 ? `na afloop liep je horloge nog ${clock(edge.tailSec)} door` : undefined;
  const parts = [head, tail].filter((x): x is string => !!x);
  if (parts.length === 0) return undefined;
  const text = parts.join(' en ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}. Die tijd telt nergens mee.`;
}

// The screen as a whole.

/** "Per ronde" only with two or more. */
export function lapsForList(rd: RunDetail): RunLap[] {
  return (rd.laps ?? []).length >= 2 ? (rd.laps as RunLap[]) : [];
}

/** The note under the charts when heart rate is missing or thin. */
export function heartNote(rd: RunDetail, coveragePct: number | undefined): string | undefined {
  if (!rd.kms.some((k) => isNum(k.hrAvg))) return 'Geen hartslag gemeten bij deze loop.';
  if (isNum(coveragePct) && coveragePct < 80) return `Hartslag over ${Math.round(coveragePct)} procent van de tijd gemeten. Dat is te weinig om iets over te zeggen.`;
  return undefined;
}

/** Where the numbers come from and how complete they are. */
export function sourceLine(coveragePct: number | undefined, file = false): string {
  const base = file ? activityFileText.detail.from : 'Gegevens van je horloge via intervals.icu.';
  return isNum(coveragePct) ? `${base} Hartslag over ${Math.round(coveragePct)} procent van de tijd gemeten.` : base;
}

/** The line on the log sheet that opens the screen: "12,00 km in 5:48 per km". */
export function runDetailRowLine(rd: RunDetail, totals?: RunTotals): string {
  const t = totals ?? { km: rd.totalM / 1000, sec: rd.movingSec };
  const pace = t.km > 0 ? t.sec / t.km : 0;
  return `${distanceLabel(t.km * 1000)} in ${formatPace(pace)} per km`;
}

// Totals as the log has them (as the line "Hele run: ..." of a test); without a distance on the log those
// of the detail.
export interface RunTotals { km: number; sec: number }
export function runTotalsOf(log: SessionLog, rd: RunDetail): RunTotals {
  const { km, minutes } = testTotals(log);
  if (km > 0 && minutes > 0) return { km, sec: minutes * 60 };
  return { km: rd.totalM / 1000, sec: rd.movingSec };
}

// Heart rate zones for the strip under the heart rate line.

/** ASCEND's own split (body/heartRateZones.ts): 1 to 4 its bands, above 4 is 5. Undefined without a
 * threshold or maximum. */
export function hrZoneOf(bpm: number | null | undefined, hr: HeartRateSettings | undefined): 1 | 2 | 3 | 4 | 5 | undefined {
  if (!isNum(bpm)) return undefined;
  const bands = ([1, 2, 3, 4] as const).map((i) => zoneBpm(i, hr));
  if (bands.some((b) => !b)) return undefined;
  const b = bands as [number, number][];
  if (bpm >= b[3][1]) return 5;
  if (bpm >= b[3][0]) return 4;
  if (bpm >= b[2][0]) return 3;
  if (bpm >= b[1][0]) return 2;
  return 1;
}
