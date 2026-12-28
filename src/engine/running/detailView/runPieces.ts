// A piece of the run in numbers: a kilometre, a lap, a stretch or one spot under the finger. The top of "Run in
// detail" shows one of them at a time.

import type { RunDetail, RunKm, RunLap, RunLine } from '../../../models/runDetail';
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
  /** Absent when nothing measured this exact piece. */
  sec?: number;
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

// The share of a stretch that must have a reading before it gets a pace.
const LINE_SHARE = 0.9;

/** A stretch that cuts through kilometres: its time and heart rate from the line, because the mean of a kilometre says
 * nothing about a part of it. No pace when the line has holes there. */
export function pieceAlong(rd: RunDetail, startM: number, endM: number): RunPiece {
  const { line } = rd;
  let metres = 0;
  let sec = 0;
  let hrSec = 0;
  let beats = 0;
  for (let i = 1; i < line.n; i++) {
    const lo = Math.max(startM, line.distM[i - 1]);
    const hi = Math.min(endM, line.distM[i]);
    const paces = [line.paceSecKm[i - 1], line.paceSecKm[i]].filter(isNum);
    if (hi <= lo || paces.length === 0) continue;
    const part = ((hi - lo) * sum(paces)) / paces.length / 1000;
    metres += hi - lo;
    sec += part;
    const hr = line.hr[i] ?? line.hr[i - 1];
    if (isNum(hr)) {
      hrSec += part;
      beats += hr * part;
    }
  }
  const { gainM, lossM } = pieceBetween(rd.kms, startM, endM);
  const distanceM = endM - startM;
  const out: RunPiece = { startM, endM, distanceM, gainM, lossM };
  if (distanceM <= 0 || metres / distanceM < LINE_SHARE) return out;
  const paceSecKm = (sec / metres) * 1000;
  return { ...out, paceSecKm, sec: (paceSecKm * distanceM) / 1000, ...(hrSec / sec >= HEART_SHARE ? { hr: beats / hrSec } : {}) };
}

/** Laps taken together, without what lies between them. */
export function pieceOfLaps(laps: RunLap[]): RunPiece {
  const distanceM = sum(laps.map((l) => l.distanceM));
  const sec = sum(laps.map((l) => l.sec));
  const withHr = laps.filter((l) => isNum(l.hrAvg));
  const hrSec = sum(withHr.map((l) => l.sec));
  return {
    startM: laps[0].startM,
    endM: laps[laps.length - 1].endM,
    distanceM,
    sec,
    ...(distanceM > 0 && sec > 0 ? { paceSecKm: (sec / distanceM) * 1000 } : {}),
    ...(sec > 0 && hrSec / sec >= HEART_SHARE ? { hr: sum(withHr.map((l) => (l.hrAvg as number) * l.sec)) / hrSec } : {}),
    ...(laps.some((l) => l.gainM !== undefined) ? { gainM: sum(laps.map((l) => l.gainM ?? 0)) } : {}),
  };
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
