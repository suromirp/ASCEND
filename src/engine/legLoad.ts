// ASCEND: hoe zwaar een training die geen kracht is op de benen drukt, en hoeveel beenzware duurdagen een week heeft
// (Forge slim, K1: docs/ontwerp/Forge slim ontwerp 2026-12-02.md, paragraaf 5). Was een deel van
// components/forge/useMuscleWeek.ts; hier zodat de engine (forgeSlim.ts) dezelfde telling gebruikt als het blad Week per
// spier. Puur: geen React, geen opslag.

import { anySportDefinition, type CountedSportId } from '../data/sports';
import type { SessionStressProfile } from '../models/prescription';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import type { WeekDayIn } from './muscleWeek';
import { intensityOfLog } from './sportDays';
import { sportOfLog } from './sportOfLog';
import { legRestHours, stressProfileOf } from './sportStress';
import { templateSport } from './sports';
import { resolveEffectiveStressProfile } from './stressProfile';
import { hasRole } from './templateRoles';

export type OtherIn = WeekDayIn['other'][number];

const PICTO: Partial<Record<CountedSportId | 'cycling', string>> = { swimming: 'zwemmen', padel: 'padel', football: 'voetbal', cycling: 'fietsen' };

// 1 beenzwaar (48 of 72 uur rust), 0,5 matig, 0 licht of bovenlichaam (ontwerp week per spier 12).
export function legLoadOf(profile: SessionStressProfile, hike: boolean): 0 | 0.5 | 1 {
  if (legRestHours(profile, { hike }) > 0) return 1;
  return profile.lowerBodyLoad === 'moderate' ? 0.5 : 0;
}

// Een training die geen kracht is en meetelt als beweging: hardlopen, wandelen, een tocht, een sport die meetelt.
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

// K1: een beenzware duurdag is een loop of tocht met beenbelasting 1 (lange loop, intervallen, heuvels, tocht). Een
// sport die alleen meetelt (padel, voetbal, zwemmen) is geen duurdag, een rustige loop of een wandeling is niet
// beenzwaar. Uitleg waar het ontwerp open is: dezelfde bronnen als het blad Week per spier (weekDaysFor): wat in die
// week gelogd is, plus wat nog gepland staat vanaf vandaag (een gemiste loop telt niet). Een dag telt één keer.
export function legHeavyEnduranceDays(args: {
  // Een dag in de week die het gaat (maandag tot en met zondag).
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
