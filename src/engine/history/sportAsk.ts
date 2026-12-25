// "Je deed zwemmen. Hoe telt dit?" An activity of a sport without a role does not count yet, so Vandaag asks. The
// question is derived, never stored: it is gone as soon as you choose a role.

import { anySportDefinition, type CountedSportId, type SportRole } from '../../data/sports';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { sportRole, type RoleSettings } from './sportRole';
import type { FeltWord } from '../planning/sessionLoad';
import type { SessionLog } from '../../models/training';
import { sportOfLog } from './sportOfLog';
import { addDays } from '../../utils/dates';

export interface SportQuestion {
  sport: CountedSportId;
  // The newest activity of that sport.
  activity: ExternalActivity;
  count: number;
}

// The sports that wait for an answer, newest activity first. An activity in the future (a wrong clock) does not count.
export function pendingSports(activities: readonly ExternalActivity[], settings: RoleSettings, today: string): SportQuestion[] {
  const found = new Map<CountedSportId, SportQuestion>();
  for (const a of [...activities].sort((x, y) => y.start.localeCompare(x.start))) {
    if (!a.countedSport || a.start.slice(0, 10) > today) continue;
    if (sportRole(settings, a.countedSport) !== undefined) continue;
    const seen = found.get(a.countedSport);
    if (seen) seen.count++;
    else found.set(a.countedSport, { sport: a.countedSport, activity: a, count: 1 });
  }
  return [...found.values()];
}

// A log you filled in yourself for a sport without a role: the same question, without a watch activity.
export interface SportLogQuestion {
  sport: CountedSportId;
  // The newest log of that sport.
  log: SessionLog;
  count: number;
}

// An older log without a role does not suddenly ask something.
const ASK_LOG_DAYS = 14;

// The log itself stays as it is; without a role it counts nowhere. A log from the watch and a custom sport have a
// question of their own.
export function pendingSportLogs(logs: readonly SessionLog[], settings: RoleSettings, today: string): SportLogQuestion[] {
  const since = addDays(today, -ASK_LOG_DAYS);
  const found = new Map<CountedSportId, SportLogQuestion>();
  const sorted = [...logs].sort((x, y) => y.completedAt.localeCompare(x.completedAt));
  for (const log of sorted) {
    const sport = sportOfLog(log).countedSport;
    if (!sport || log.completedDate > today || log.completedDate < since) continue;
    if (log.externalId) continue;
    if (sportRole(settings, sport) !== undefined) continue;
    const seen = found.get(sport);
    if (seen) seen.count++;
    else found.set(sport, { sport, log, count: 1 });
  }
  return [...found.values()];
}

export function sportQuestionLine(q: Pick<SportQuestion, 'sport'>): string {
  return `Je deed ${anySportDefinition(q.sport).label.toLowerCase()}. Hoe telt dit?`;
}

// Without "Plan dit voor mij", because ASCEND cannot plan these sports.
export const ASK_ROLES: SportRole[] = ['fixed', 'count', 'off'];
export const ASK_ADVICE: SportRole = 'count';

// The word chosen beforehand for how heavy it felt: the usual intensity of the sport.
export function adviceFelt(sport: CountedSportId): FeltWord {
  const typical = anySportDefinition(sport).typicalIntensity;
  return typical === 'high' ? 'zwaar' : typical === 'low' ? 'rustig' : 'pittig';
}
