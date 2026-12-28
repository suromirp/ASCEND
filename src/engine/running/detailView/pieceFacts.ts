import type { RunKm, RunLap } from '../../../models/runDetail';
import { runDetailText } from '../../../text/runDetail';
import { formatNumberNL } from '../../../utils/number';
import { formatPace } from '../aerobicTrend';
import { clock, distanceLabel } from './detailText';
import type { TileFact } from './runTiles';

/** Every number that one kilometre or lap has, in a fixed order. */
export function pieceFacts(piece: RunKm | RunLap): TileFact[] {
  const p = piece as Partial<RunKm> & Partial<RunLap>;
  const t = runDetailText.fact;
  const out: TileFact[] = [{ value: clock(piece.sec), label: t.time }];
  const add = (v: number | undefined, label: string, unit?: string, decimals = 0) => {
    if (v !== undefined) out.push({ value: formatNumberNL(v, decimals), ...(unit ? { unit } : {}), label });
  };
  if ('startSec' in piece || p.partial) out.push({ value: distanceLabel(piece.distanceM), label: t.distance });
  if (p.paceSecKm !== undefined) out.push({ value: formatPace(p.paceSecKm), unit: '/km', label: t.pace });
  if (p.gapSecKm !== undefined) out.push({ value: formatPace(p.gapSecKm), unit: '/km', label: t.flatPace });
  add(p.hrAvg, t.heart, 'bpm');
  add(p.hrMax, t.heartMax, 'bpm');
  add(p.hrDropFirstMinute, t.drop);
  add(p.gainM, t.up, 'm');
  add(p.lossM, t.down, 'm');
  if (p.pauseSec !== undefined) out.push({ value: clock(p.pauseSec), label: t.stopped });
  if (p.headwindKmh !== undefined) add(Math.abs(p.headwindKmh), p.headwindKmh >= 0 ? t.headwind : t.tailwind, t.kmh);
  add(p.powerW, t.power, 'W');
  add(p.cadence, t.cadence);
  add(p.stanceTimeMs, t.contact, 'ms');
  add(p.stepLengthM === undefined ? undefined : p.stepLengthM * 100, t.step, 'cm');
  add(p.oscillationMm, t.bounce, 'mm');
  add(p.verticalRatioPct, t.ratio, '%', 1);
  add(p.stanceBalanceLeftPct, t.left, '%', 1);
  return out;
}
