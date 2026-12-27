// The pace your training asks, for the screen of a guided run: the same range as the Briefing shows, with its zone.

import { trainingPace } from '../../today/missionFacts';
import { idHasRole } from '../../planning/templateRoles';
import type { PaceRange, RacePaces } from '../../running/racePaces';

export interface PaceAim {
  range: PaceRange;
  /** As the sheet Zones pairs them: easy is 2, threshold is 3, the 5 km pace is 4. */
  zone: 2 | 3 | 4;
  /** The whole run asks it; otherwise only the hard blocks do. */
  whole: boolean;
}

export function paceAim(templateId: string | undefined, paces: RacePaces | undefined): PaceAim | undefined {
  const range = templateId && paces ? trainingPace(templateId, paces).range : undefined;
  if (!templateId || !paces || !range) return undefined;
  return { range, zone: range === paces.easy ? 2 : range === paces.threshold ? 3 : 4, whole: idHasRole(templateId, 'easy_pace') };
}

// So that a narrow range still has room for its name.
const LEAST_SIDE_SEC = 20;
const SIDE_SHARE = 0.8;

export interface PaceBand {
  /** Shares of the band, from slower on the left to faster on the right. */
  from: number;
  to: number;
  /** Where you are; it stays in sight when you are far off. */
  at?: number;
}

export function paceBand({ fast, slow }: PaceRange, secPerKm?: number): PaceBand {
  const side = Math.max(LEAST_SIDE_SEC, (slow - fast) * SIDE_SHARE);
  const share = (sec: number) => (slow + side - sec) / (slow - fast + 2 * side);
  return { from: share(slow), to: share(fast), ...(secPerKm === undefined ? {} : { at: Math.max(0.03, Math.min(0.97, share(secPerKm))) }) };
}

// Slower than this is standing or strolling, and says nothing about your run.
const SLOWEST_SEC_KM = 20 * 60;

export function paceOfSpeed(speedMps: number | undefined): number | undefined {
  if (!speedMps || speedMps <= 0) return undefined;
  const sec = 1000 / speedMps;
  return sec <= SLOWEST_SEC_KM ? sec : undefined;
}
