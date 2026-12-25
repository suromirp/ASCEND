// The days on which you did a sport that counts, as the week check reads them: fixed days in the past with the profile
// of that sport. A heavy leg day within the rest after it is a LEG-SPACING finding, never repaired silently: it comes
// as a proposal with Akkoord. Derived, never stored.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { legRestHours, stressProfileOf, type SportIntensity } from './sportStress';
import { anySportDefinition, type CountedSportId } from '../../data/sports';
import { sportTemplate } from './sportTemplate';
import { sportOfLog } from './sportOfLog';

const SPORT_LOG_PREFIX = 'sportlog:';
// The longest rest is 72 hours, so an older sport no longer matters.
const LOOK_BACK_DAYS = 4;

export const isSportLogSession = (id: string): boolean => id.startsWith(SPORT_LOG_PREFIX);
export const sportLogIdOf = (id: string): string | undefined => (isSportLogSession(id) ? id.slice(SPORT_LOG_PREFIX.length) : undefined);

// From the RPE: 7 or more is high, 5 or 6 moderate, lower is low. Without your own answer the usual intensity of the
// sport.
export function intensityOfLog(log: Pick<SessionLog, 'rpe' | 'rpeAssumed'>, sport: CountedSportId): SportIntensity {
  if (log.rpe === undefined || log.rpeAssumed) return anySportDefinition(sport).typicalIntensity;
  return log.rpe >= 7 ? 'high' : log.rpe >= 5 ? 'moderate' : 'low';
}

// 72 and 48 hours as advised, or 48 and 24 with the short rest.
export function restHoursFor(sport: CountedSportId, intensity: SportIntensity, short: boolean): number {
  // Played easily it counts for the legs, but not as a heavy day.
  if (intensity === 'low') return 0;
  const hours = legRestHours(stressProfileOf(anySportDefinition(sport), intensity));
  return short && hours > 0 ? hours - 24 : hours;
}

export function sportDayTemplate(base: SessionTemplate, sport: CountedSportId, intensity: SportIntensity): SessionTemplate {
  const hours = restHoursFor(sport, intensity, !!base.restShort);
  return { ...sportTemplate(sport, intensity), id: `${base.id}@${intensity}`, legRestHours: hours, ...(base.restShort ? { restShort: true } : {}) };
}

// Only a sport that counts (its template is in `byId`) and that really loads your legs.
export function sportLogDays(logs: readonly SessionLog[], byId: ReadonlyMap<string, SessionTemplate>, today: string): { sessions: PlannedSession[]; templates: SessionTemplate[] } {
  const sessions: PlannedSession[] = [];
  const templates = new Map<string, SessionTemplate>();
  for (const log of logs) {
    // Also an older loose training that names its sport only in the templateId.
    const sport = sportOfLog(log).countedSport;
    if (!sport || log.completedDate > today || daysBetween(log.completedDate, today) > LOOK_BACK_DAYS) continue;
    const base = byId.get(log.templateId);
    if (!base || base.countedSport !== sport) continue;
    const intensity = intensityOfLog(log, sport);
    const tpl = sportDayTemplate(base, sport, intensity);
    if (!tpl.legRestHours) continue;
    templates.set(tpl.id, tpl);
    sessions.push({
      id: `${SPORT_LOG_PREFIX}${log.id}`,
      templateId: tpl.id,
      scheduledDate: log.completedDate,
      weekStartDate: mondayOfWeek(log.completedDate),
      status: 'planned',
      order: 99,
      // What you did is yours: the check never moves it.
      lock: { by: 'user', at: log.completedAt },
    });
  }
  return { sessions, templates: [...templates.values()] };
}

// "Je speelde gisteren padel."
export function sportDoneLine(sport: CountedSportId, date: string, today: string): string {
  const ago = daysBetween(date, today);
  const when = ago === 0 ? 'vandaag' : ago === 1 ? 'gisteren' : ago === 2 ? 'eergisteren' : `op ${weekdayName(date)}`;
  if (sport === 'swimming') return `Je zwom ${when}.`;
  return `Je speelde ${when} ${anySportDefinition(sport).label.toLowerCase()}.`;
}

function weekdayName(iso: string): string {
  const names = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
  const monday = mondayOfWeek(iso);
  for (let i = 0; i < 7; i++) if (addDays(monday, i) === iso) return names[i];
  return '';
}
