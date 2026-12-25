// The real pace of your last runs, for the distance Vandaag names and the length of a route. As on the flat: the climb of
// those runs is counted, so hilly runs do not make a flat run too short, nor the other way round. Only an estimate;
// planning stays. Pure.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { logSport } from '../history/sports';
import { addDays } from '../../utils/dates';
import { hasRole, idHasRole } from '../planning/templateRoles';
import { flatMeters } from '../route/planner/runTime';
import { runClimb } from './runClimb';
import type { PaceRange } from './racePaces';

const LAST_RUNS = 3;
const LOOKBACK_DAYS = 90;
const MIN_KM = 3;
// One or two runs say little about spread, so a margin goes around.
const MARGIN = 0.03;

export interface RecentRunPace {
  range: PaceRange;
  runs: number;
  // Paces on the flat (sec/km), newest first, without margin; the route reads the middle one.
  paces: number[];
}

/**
 * The pace the route and the distance on Vandaag share: your runs of this training, else your easy runs of any kind. Not for
 * a start with walking breaks, which has its own pace.
 */
export function ownRunPace(logs: SessionLog[], template: Pick<SessionTemplate, 'id' | 'roles'>, today: string): RecentRunPace | undefined {
  const same = paceOf(logs, (id) => id === template.id, today);
  return same ?? (hasRole(template, 'start_only') ? undefined : paceOf(logs, (id) => idHasRole(id, 'easy_pace'), today));
}

// Up to three runs in the last three months: total time, stops included, by distance and climb.
function paceOf(logs: SessionLog[], counts: (templateId: string) => boolean, today: string): RecentRunPace | undefined {
  const since = addDays(today, -LOOKBACK_DAYS);
  const paces = logs
    .filter((l) => counts(l.templateId) && logSport(l) === 'running' && l.completedDate >= since && l.completedDate <= today)
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
    .flatMap((l) => {
      const d = l.cardioData ?? l.outdoorData;
      const km = d?.distanceKm ?? 0;
      const minutes = d?.durationMinutes || l.durationMinutes;
      return km >= MIN_KM && minutes > 0 ? [(minutes * 60_000) / flatMeters({ distanceM: km * 1000, ascentM: runClimb(l)?.gainM ?? 0 })] : [];
    })
    .slice(0, LAST_RUNS);
  if (paces.length === 0) return undefined;
  return { range: { fast: Math.min(...paces) * (1 - MARGIN), slow: Math.max(...paces) * (1 + MARGIN) }, runs: paces.length, paces };
}
