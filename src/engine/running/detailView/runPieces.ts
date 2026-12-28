// A piece of the run in numbers: a kilometre, a lap, a stretch or one spot under the finger. The top of "Run in
// detail" shows one of them at a time.

import type { RunKm, RunLap, RunLine } from '../../../models/runDetail';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import { WORKOUTS, type Intensity } from '../../../data/workoutStructure';
import { idHasRole } from '../../planning/templateRoles';
import { zoneBpm, type HeartRateSettings } from '../../body/heartRateZones';
import { isNum } from '../../../utils/guards';
import { movingSecBetween } from './halves';
import { sum } from './detailText';
import { easyOrLong, type RunKind } from './runKind';

export interface RunPiece {
  startM: number;
  endM: number;
  distanceM: number;
  sec: number;
  paceSecKm?: number;
  hr?: number;
  hrMax?: number;
  gainM?: number;
  lossM?: number;
}

// The heart rate of a piece speaks only when this share of its time has one.
const HEART_SHARE = 0.8;

/** Any stretch between two distances, from the kilometres it touches. */
export function pieceBetween(kms: RunKm[], startM: number, endM: number): RunPiece {
  const parts = kms
    .map((k) => ({ k, share: k.distanceM > 0 ? Math.max(0, Math.min(endM, k.endM) - Math.max(startM, k.startM)) / k.distanceM : 0 }))
    .filter((p) => p.share > 0);
  const sec = movingSecBetween(kms, startM, endM);
  const distanceM = endM - startM;
  const withHr = parts.filter((p) => isNum(p.k.hrAvg));
  const hrSec = sum(withHr.map((p) => p.k.sec * p.share));
  const total = (key: 'gainM' | 'lossM') => (parts.some((p) => p.k[key] !== undefined) ? sum(parts.map((p) => (p.k[key] ?? 0) * p.share)) : undefined);
  const out: RunPiece = { startM, endM, distanceM, sec };
  if (distanceM > 0 && sec > 0) out.paceSecKm = (sec / distanceM) * 1000;
  if (sec > 0 && hrSec / sec >= HEART_SHARE) {
    out.hr = sum(withHr.map((p) => (p.k.hrAvg as number) * p.k.sec * p.share)) / hrSec;
    const tops = withHr.map((p) => p.k.hrMax).filter(isNum);
    if (tops.length > 0) out.hrMax = Math.max(...tops);
  }
  const gainM = total('gainM');
  const lossM = total('lossM');
  if (gainM !== undefined) out.gainM = gainM;
  if (lossM !== undefined) out.lossM = lossM;
  return out;
}

export function pieceOf(p: RunKm | RunLap): RunPiece {
  const { startM, endM, distanceM, sec, paceSecKm, hrAvg, hrMax, gainM, lossM } = p;
  return { startM, endM, distanceM, sec, paceSecKm, hr: hrAvg, hrMax, gainM, lossM };
}

export interface RunSpot {
  distM: number;
  paceSecKm?: number;
  hr?: number;
  altitudeM?: number;
}

/** The point of the line nearest to a share of the distance, 0 to 1. */
export function spotIndex(line: RunLine, share: number): number {
  const target = Math.max(0, Math.min(1, share)) * (line.distM[line.n - 1] || 0);
  let best = 0;
  for (let i = 1; i < line.n; i++) if (Math.abs(line.distM[i] - target) < Math.abs(line.distM[best] - target)) best = i;
  return best;
}

export function spotAt(line: RunLine, i: number): RunSpot {
  const get = (list: (number | null)[]) => (isNum(list[i]) ? (list[i] as number) : undefined);
  return { distM: line.distM[i], paceSecKm: get(line.paceSecKm), hr: get(line.hr), altitudeM: get(line.altitudeM) };
}

export interface HeartBand {
  zone: Intensity;
  lo: number;
  hi: number;
}

export const isHillRun = (log: Pick<SessionLog, 'templateId'>, templates: SessionTemplate[]): boolean => idHasRole(log.templateId, 'hills', templates);

// The zone of the hard steps, from the structure of the training.
function workZone(templateId: string): Intensity | undefined {
  const steps = WORKOUTS[templateId]?.structure.flatMap((s) => ('steps' in s ? s.steps : [s])).filter((s) => s.kind === 'work') ?? [];
  return steps.length > 0 ? (Math.max(...steps.map((s) => s.intensity)) as Intensity) : undefined;
}

/** The heart rate this training asked for. A test or race asks for no zone, and a run nobody described has none. */
export function heartBand(log: Pick<SessionLog, 'templateId'>, kind: RunKind, hills: boolean, hr: HeartRateSettings | undefined): HeartBand | undefined {
  const zone = easyOrLong(kind) ? 2 : kind === 'blocks' || hills ? workZone(log.templateId) : undefined;
  const bpm = zone && zoneBpm(zone, hr);
  return zone && bpm ? { zone, lo: bpm[0], hi: bpm[1] } : undefined;
}
