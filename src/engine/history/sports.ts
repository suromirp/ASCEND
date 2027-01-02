// Which sport a session or log belongs to, and whether ASCEND may plan it. A sport that is off can still be logged.

import type { SessionTemplate, SessionLog } from '../../models/training';
import { hasRole, idHasRole } from '../planning/templateRoles';
import { sportOfLog } from './sportOfLog';
import { findModalityByKey, isCyclingModality, modalitySport } from '../../data/modalities';
import { SPORTS, SPORT_IDS, anySportDefinition, type SportId } from '../../data/sports';
import { capitalize } from '../../utils/capitalize';
import { strengthAllows } from '../forge/program/strengthTraining';

export type Sport = SportId;
export type EnabledSports = Record<Sport, boolean>;

export const SPORT_LABEL = Object.fromEntries(SPORTS.map((s) => [s.id, s.label])) as Record<Sport, string>;
export const SPORT_LIST: Sport[] = SPORT_IDS;

export const DEFAULT_ENABLED_SPORTS: EnabledSports = { running: true, hiking: true, cycling: false };

// Strength, recovery and adventure are none of these sports, so they are never filtered here.
export function templateSport(template: SessionTemplate): Sport | undefined {
  if (template.sport) return template.sport;
  // A sport that only counts (swimming, padel, football) is none of the planned sports.
  if (template.countedSport || template.customSport) return undefined;
  if (template.type === 'cardio') return 'running';
  if (template.type === 'hiking') return 'hiking';
  return undefined;
}

// One word for the kind of training, everywhere. The sport goes before the stored type, so a long run reads
// "Hardlopen" and not "Avontuur".
const TYPE_KIND: Record<SessionTemplate['type'], string> = {
  strength: 'Kracht',
  cardio: 'Conditie',
  hiking: 'Wandelen',
  recovery: 'Herstel',
  adventure: 'Tocht',
};

const WALK_JOG_KIND = 'Wandelen en joggen';
// A plain walk is of type recovery, so it never counts as a training, but it is shown as Wandelen and never as a
// rest day (decision 2026-11-16-walk-as-default.md).
export function isPlainWalk(template: SessionTemplate): boolean {
  return hasRole(template, 'plain_walk');
}

// A rest day or recovery day. The plain walk has the same type but is neither.
export function isRestTemplate(template: SessionTemplate | undefined): boolean {
  return template?.type === 'recovery' && !isPlainWalk(template);
}

export function sessionKindLabel(template: SessionTemplate): string {
  if (hasRole(template, 'plain_walk')) return 'Wandelen';
  // Walking and jogging in the beginner start is not running.
  if (hasRole(template, 'start_only')) return WALK_JOG_KIND;
  if (template.countedSport) return anySportDefinition(template.countedSport).label;
  if (template.customSport) return template.name;
  const sport = template.type === 'strength' || template.type === 'recovery' ? undefined : templateSport(template);
  return sport ? SPORT_LABEL[sport] : TYPE_KIND[template.type];
}

export function logKindLabel(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData' | 'countedSport'> & { customSport?: string; templateId?: string }): string {
  const { countedSport, customSport } = sportOfLog(log);
  if (countedSport) return anySportDefinition(countedSport).label;
  if (customSport) return customName(customSport);
  if (log.type === 'recovery' && log.templateId && idHasRole(log.templateId, 'plain_walk')) return 'Wandelen';
  if (log.templateId && idHasRole(log.templateId, 'start_only')) return WALK_JOG_KIND;
  const sport = log.type === 'strength' || log.type === 'recovery' ? undefined : logSport(log);
  return sport ? SPORT_LABEL[sport] : TYPE_KIND[log.type];
}

// "custom_rock_climbing" becomes "Rock climbing".
export function customName(id: string): string {
  const words = id.replace(/^custom_/, '').replace(/_/g, ' ').trim();
  return capitalize(words);
}

export function isSportEnabled(sport: Sport | undefined, enabled: Partial<EnabledSports> | undefined): boolean {
  if (!sport) return true;
  return { ...DEFAULT_ENABLED_SPORTS, ...enabled }[sport];
}

export function isTemplatePlannable(template: SessionTemplate, enabled: Partial<EnabledSports> | undefined): boolean {
  return isSportEnabled(templateSport(template), enabled);
}

// A ride logged on the slot of a run is cycling. The order: the sport of the log itself, the chosen modality, then the
// session type.
export function logSport(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData'> & { countedSport?: SessionLog['countedSport']; customSport?: string; templateId?: string }): Sport | undefined {
  // A swim, a padel match or a custom sport is stored as cardio but is no run, also in an older log that only names
  // its sport in the templateId.
  const counted = sportOfLog(log);
  if (counted.countedSport || counted.customSport) return undefined;
  // The way it was done goes before what came from the template, so a long run logged as a run counts as running in
  // older logs too.
  const modality = log.cardioData?.modality ?? log.outdoorData?.modality;
  const fromModality = modalitySport(modality);
  if (fromModality) return fromModality;
  if (log.sport) return log.sport;
  if (isCyclingModality(modality)) return 'cycling';
  if (log.type === 'cardio') return 'running';
  if (log.type === 'hiking') return 'hiking';
  return undefined;
}

// Walking, or a trek without another sport: a bike tour logged as an adventure is no walk.
export function isWalkOrTripLog(log: Pick<SessionLog, 'type' | 'sport' | 'cardioData' | 'outdoorData'>): boolean {
  const sport = logSport(log);
  return sport === 'hiking' || (log.type === 'adventure' && sport === undefined);
}

// A treadmill, or a bike on a trainer: no real terrain, so no climbing credit.
export function isIndoorLog(log: Pick<SessionLog, 'cardioData' | 'outdoorData'>): boolean {
  const data = log.cardioData ?? log.outdoorData;
  if (data?.environment === 'treadmill') return true;
  return findModalityByKey(data?.modality)?.environment === 'indoor';
}

// The weekday per template, 1 is Monday and 7 is Sunday. What is not in it is not in the weekly pattern. Unset means
// the pattern of the default program.
export interface WeekShape {
  days: Record<string, number>;
  // The days you can train on (1 to 7). A rest day chosen later spreads the trainings over these only.
  allowed?: number[];
  /** The goal that brought the third run (engine/running/thirdRun.ts), so its way back is one question. */
  thirdRunFor?: string;
  /** How many trainings a week you had before you chose fewer days, so the days back bring as many and no more. */
  usual?: number;
}

// The one list of templates a week shape may name. `tpl_lower_b` has no fixed day in the default pattern; only a week
// shape with four strength days gives it one. `tpl_full_body` is the one strength training beside three runs.
export const WEEK_SHAPE_STRENGTH: readonly string[] = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b', 'tpl_full_body'];
export const WEEK_SHAPE_CARDIO: readonly string[] = ['tpl_long_run', 'tpl_hill_intervals', 'tpl_easy_run'];
export const WEEK_SHAPE_TEMPLATE_IDS: readonly string[] = [...WEEK_SHAPE_STRENGTH, ...WEEK_SHAPE_CARDIO, 'tpl_herstel'];

// A file from elsewhere or a damaged value may hold anything: only known templates with a whole weekday get through.
// Otherwise the default pattern counts.
export function parseWeekShape(raw: unknown): WeekShape | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const days = (raw as { days?: unknown }).days;
  if (typeof days !== 'object' || days === null || Array.isArray(days)) return undefined;
  const clean: Record<string, number> = {};
  for (const [id, day] of Object.entries(days)) {
    if (!WEEK_SHAPE_TEMPLATE_IDS.includes(id)) continue;
    if (typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7) clean[id] = day;
  }
  // A shape without a single training is no shape.
  if (!Object.keys(clean).some((id) => id !== 'tpl_herstel')) return undefined;
  const allowedRaw = (raw as { allowed?: unknown }).allowed;
  const allowed = Array.isArray(allowedRaw)
    ? [...new Set(allowedRaw.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
    : [];
  const { thirdRunFor, usual } = raw as { thirdRunFor?: unknown; usual?: unknown };
  return { days: clean, ...(allowed.length > 0 ? { allowed } : {}), ...(typeof thirdRunFor === 'string' && thirdRunFor ? { thirdRunFor } : {}), ...(typeof usual === 'number' && Number.isInteger(usual) && usual >= 1 && usual <= 7 ? { usual } : {}) };
}

function applyWeekShape(pattern: SessionTemplate[], shape: WeekShape | undefined): SessionTemplate[] {
  const read = parseWeekShape(shape);
  if (!read) return pattern;
  return pattern.filter((t) => read.days[t.id] !== undefined).map((t) => ({ ...t, defaultDayOfWeek: read.days[t.id] }));
}

export interface PatternSettings {
  enabledSports?: Partial<EnabledSports>;
  sportFrequency?: Partial<Record<Sport, number>>;
  weekShape?: WeekShape;
  // With strength training off there is none in the pattern.
  strengthTraining?: unknown;
}

// Sports that are off drop out, and so does strength when it is off. A template without a fixed day joins only when
// your week shape gives it one.
export function weeklyPatternTemplates(templates: SessionTemplate[], settings: PatternSettings): SessionTemplate[] {
  const shaped = parseWeekShape(settings.weekShape)?.days ?? {};
  return applyWeekShape(templates.filter((t) => (t.defaultDayOfWeek || shaped[t.id] !== undefined) && isTemplatePlannable(t, settings.enabledSports) && strengthAllows(t, settings)), settings.weekShape);
}

// The weekly planning leaves the counts of these sports alone.
export function fixedFrequencySports(settings: PatternSettings): Sport[] {
  return (Object.entries(settings.sportFrequency ?? {}) as [Sport, number | undefined][])
    .filter(([sport, n]) => n !== undefined && n > 0 && isSportEnabled(sport, settings.enabledSports))
    .map(([sport]) => sport);
}
