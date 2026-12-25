import { anySportDefinition, type CountedSportId } from '../../data/sports';
import type { SessionStressProfile } from '../../models/prescription';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import type { WeekDayIn } from '../forge/muscles/muscleWeek';
import { intensityOfLog } from '../history/sportDays';
import { sportOfLog } from '../history/sportOfLog';
import { legRestHours, stressProfileOf } from '../history/sportStress';
import { templateSport } from '../history/sports';
import { resolveEffectiveStressProfile } from './stressProfile';
import { hasRole } from '../planning/templateRoles';

export type OtherIn = WeekDayIn['other'][number];

const PICTO: Partial<Record<CountedSportId | 'cycling', string>> = { swimming: 'zwemmen', padel: 'padel', football: 'voetbal', cycling: 'fietsen' };

// 1 is leg-heavy (48 or 72 hours of rest), 0.5 moderate, 0 light or upper body.
function legLoadOf(profile: SessionStressProfile, hike: boolean): 0 | 0.5 | 1 {
  if (legRestHours(profile, { hike }) > 0) return 1;
  return profile.lowerBodyLoad === 'moderate' ? 0.5 : 0;
}

// A training that is not strength and counts as movement: running, walking, a trek, a sport that counts.
export function otherOfTemplate(template: SessionTemplate, done: boolean): OtherIn | undefined {
  const walk = hasRole(template, 'plain_walk');
  if (template.type === 'strength' || (template.type === 'recovery' && !walk)) return undefined;
  const sport = templateSport(template);
  const kind: OtherIn['kind'] = walk ? 'wandeling' : template.type === 'hiking' || template.type === 'adventure' ? 'tocht' : sport === 'running' ? 'loop' : 'sport';
  const picto = template.countedSport ? PICTO[template.countedSport] : sport === 'cycling' ? PICTO.cycling : undefined;
  const profile = resolveEffectiveStressProfile(template);
  return { kind, label: template.name, done, legLoad: legLoadOf(profile, sport === 'hiking' && profile.eccentricLoad !== 'none'), ...(picto ? { picto } : {}) };
}

export function otherOfLog(log: SessionLog, templateById: ReadonlyMap<string, SessionTemplate>): OtherIn | undefined {
  if (log.type === 'strength') return undefined;
  const counted = sportOfLog(log).countedSport;
  if (counted) {
    const def = anySportDefinition(counted);
    return { kind: 'sport', label: def.label, done: true, legLoad: legLoadOf(stressProfileOf(def, intensityOfLog(log, counted)), false), ...(PICTO[counted] ? { picto: PICTO[counted] } : {}) };
  }
  const template = templateById.get(log.templateId);
  return template ? otherOfTemplate(template, true) : undefined;
}

// A leg-heavy endurance day is a run or trek with a leg load of 1. A sport that only counts (padel, football,
// swimming) is no endurance day, and an easy run or a walk is not leg-heavy. It reads the same as the sheet Week per
// spier: what is logged that week, plus what is planned from today on (a missed run does not count).
export function legHeavyEnduranceDays(args: {
  // Any day in the week in question (Monday to Sunday).
  date: string;
  today: string;
  planned: readonly Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'>[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
}): number {
  const monday = mondayOfWeek(args.date);
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const heavy = (o: OtherIn | undefined) => !!o && (o.kind === 'loop' || o.kind === 'tocht') && o.legLoad === 1;
  const days = new Set<string>();
  const logged = new Set<string>();
  for (const log of args.logs) {
    if (log.plannedSessionId) logged.add(log.plannedSessionId);
    if (mondayOfWeek(log.completedDate) !== monday) continue;
    if (heavy(otherOfLog(log, byId))) days.add(log.completedDate);
  }
  for (const s of args.planned) {
    if (mondayOfWeek(s.scheduledDate) !== monday || s.status === 'skipped' || s.status === 'optional' || logged.has(s.id) || s.scheduledDate < args.today) continue;
    const template = byId.get(s.templateId);
    if (template && heavy(otherOfTemplate(template, false))) days.add(s.scheduledDate);
  }
  return days.size;
}
