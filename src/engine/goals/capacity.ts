// What you have been doing over the last weeks (exposure), as opposed to readiness.ts, which says how ready you are
// now. The two are never averaged: a light pack and a bad night are not the same problem. The targets are simple
// heuristics of our own.

import type { SessionLog } from '../../models/training';
import { addDays, todayISO } from '../../utils/dates';
import { logSport, isIndoorLog } from '../history/sports';

export interface CapacityBreakdown {
  strength: number;
  cardio: number;
  climbing: number;
  endurance: number;
  packCapability: number;
  overall: number;
}

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// Only for someone whose goal sets no pack weight. It is a reference, never a limit on what you may carry.
const DEFAULT_PACK_TARGET_KG = 15;

export function computeCapacity(
  logs: SessionLog[],
  windowDays = 28,
  asOf: string = todayISO(),
  // From the active goal, see engine/goals/demand.ts#targetPackWeightKg.
  packWeightTargetKg?: number,
): CapacityBreakdown {
  const since = addDays(asOf, -windowDays);
  const recentLogs = logs.filter((l) => l.completedDate >= since && l.completedDate <= asOf);

  // Target: three sessions a week.
  const strengthTarget = Math.max(1, Math.round((windowDays / 7) * 3));
  const strengthDone = recentLogs.filter((l) => l.type === 'strength').length;
  const strength = clampPct((strengthDone / strengthTarget) * 100);

  // Target: two sessions a week.
  const cardioTarget = Math.max(1, Math.round((windowDays / 7) * 2));
  const cardioDone = recentLogs.filter((l) => l.type === 'cardio').length;
  const cardio = clampPct((cardioDone / cardioTarget) * 100);

  // Target: 1000 m of climbing in four weeks.
  const elevationTarget = (windowDays / 28) * 1000;
  // A ride counts for half its height outdoors and not at all indoors, the same factor as in capability.ts.
  const elevationDone = recentLogs.reduce((sum, l) => {
    const gain = l.outdoorData?.elevationGainM ?? l.cardioData?.elevationGainM ?? 0;
    if (logSport(l) !== 'cycling') return sum + gain;
    return isIndoorLog(l) ? sum : sum + gain * 0.5;
  }, 0);
  const climbing = clampPct((elevationDone / elevationTarget) * 100);

  // Target: 40 km in four weeks.
  const distanceTarget = (windowDays / 28) * 40;
  // Time on feet only: kilometres on the bike do not carry over.
  const distanceDone = recentLogs.reduce(
    (sum, l) => sum + (logSport(l) === 'cycling' ? 0 : (l.outdoorData?.distanceKm ?? l.cardioData?.distanceKm ?? 0)),
    0,
  );
  const endurance = clampPct((distanceDone / distanceTarget) * 100);

  const packTarget = packWeightTargetKg && packWeightTargetKg > 0 ? packWeightTargetKg : DEFAULT_PACK_TARGET_KG;
  const maxPack = recentLogs.reduce((max, l) => Math.max(max, l.outdoorData?.backpackWeightKg ?? 0), 0);
  const packCapability = clampPct((maxPack / packTarget) * 100);

  const overall = clampPct((strength + cardio + climbing + endurance + packCapability) / 5);

  return { strength, cardio, climbing, endurance, packCapability, overall };
}
