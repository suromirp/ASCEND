// Which planned training an activity from outside belongs to.

import { flatWayOf } from '../../../data/modalities';
import { isHilly } from '../../route/planner/planInput';
import { watchPlaceOf } from '../watchWorkout';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { templateSport } from '../../history/sports';
import type { CountedSportId } from '../../../data/sports';
import { countedSportOfTemplate } from '../../history/sportTemplate';
import { hasRole, isTestOrRace } from '../../planning/templateRoles';
import { isNightAfter } from '../../history/trainingDay';
import { addDays } from '../../../utils/dates';
import { type ExternalActivityKind, type ExternalActivity, activityDate } from './externalActivity';

// Must give the same id as engine/history/customSport.ts gives the derived template.
export const customIdOfType = (type: string) => `custom_${type.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

// Within the margin in minutes or the share of the other length, whichever is more: 52 minutes fits a planned 40, but 4
// hours does not fit a planned 2 hours and 30 minutes.
const DURATION_MARGIN_MIN = 15;
const DURATION_MARGIN_RATIO = 0.35;

export function durationIsClose(actualMinutes: number, otherMinutes: number): boolean {
  return Math.abs(actualMinutes - otherMinutes) <= Math.max(DURATION_MARGIN_MIN, otherMinutes * DURATION_MARGIN_RATIO);
}

function fitsTemplate(kind: ExternalActivityKind, template: SessionTemplate, countedSport?: CountedSportId, otherType?: string): boolean {
  if (otherType || template.customSport) return !!otherType && !countedSport && template.customSport === customIdOfType(otherType);
  const own = countedSportOfTemplate(template);
  if (countedSport || own) return !!countedSport && own === countedSport;
  switch (kind) {
    case 'run':
      return templateSport(template) === 'running';
    case 'ride':
      return templateSport(template) === 'cycling';
    case 'hike':
      // A walk on a rest day is logged on the "Herstel" session, as the app does by hand.
      return templateSport(template) === 'hiking' || template.type === 'recovery';
    case 'strength':
      return template.type === 'strength';
    default:
      return false;
  }
}

// A run planned with the StairMaster chosen goes to the watch as a walking workout, so it comes back as a walk or as a
// stair stepper. Such an activity fits that planned training, on its own day only. `places` is the stored choice per
// planned training.
const STAIR_STEPPER_TYPE = 'StairStepper';
function fitsChosenWay(activity: Pick<ExternalActivity, 'kind' | 'countedSport' | 'otherType'>, session: PlannedSession, template: SessionTemplate, places: Readonly<Record<string, string>> | undefined): boolean {
  if (!places || activity.countedSport) return false;
  if (activity.kind !== 'hike' && activity.otherType !== STAIR_STEPPER_TYPE) return false;
  return !!watchPlaceOf(template, places[session.id]);
}

/**
 * The chosen way when this match came through it, so that the new log says how it was done. The flat version comes back
 * as an ordinary run outside: only the choice says that it was flat, and the choice itself does not last. The choice was a
 * plan, so a run that measured hills is not logged as flat.
 */
export function chosenWayOf(activity: ExternalActivity, match: PlannedMatch | undefined, places: Readonly<Record<string, string>> | undefined): string | undefined {
  if (!match || match.session.scheduledDate !== activityDate(activity)) return undefined;
  const way = places?.[match.session.id];
  if (way !== undefined && way === flatWayOf(match.template.id)) return activity.kind === 'run' && !activity.treadmill && !isHilly(activity.elevationGainM ?? 0, activity.distanceM ?? 0) ? way : undefined;
  return fitsChosenWay(activity, match.session, match.template, places) ? way : undefined;
}

export function templatesForKind(kind: ExternalActivityKind, templates: SessionTemplate[], countedSport?: CountedSportId, otherType?: string): SessionTemplate[] {
  return templates.filter((t) => fitsTemplate(kind, t, countedSport, otherType));
}

export interface PlannedMatch {
  session: PlannedSession;
  template: SessionTemplate;
}

export function plannedMinutes(match: PlannedMatch): number {
  return match.session.plannedMinutes ?? match.template.durationVariants.full;
}

/**
 * Without a log, not skipped and of a fitting kind: the same day first, then the same week, nearest first, for the
 * choice "Andere training". `notAfter` leaves out what is planned later; `sameDayOnly` gives only what stands on the day itself.
 */
export function candidatePlanned(
  activity: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  options: { sameDayOnly?: boolean; anyKind?: boolean; notAfter?: string; places?: Readonly<Record<string, string>>; exclude?: ReadonlySet<string> } = {},
): PlannedMatch[] {
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const day = activityDate(activity);
  const dayMs = Date.parse(`${day}T00:00:00Z`);
  const minutes = activity.durationSec / 60;

  const fitsSession = (session: PlannedSession, template: SessionTemplate, distance: number) =>
    fitsTemplate(activity.kind, template, activity.countedSport, activity.otherType) || (distance === 0 && fitsChosenWay(activity, session, template, options.places));
  const matches: (PlannedMatch & { distance: number })[] = [];
  for (const session of planned) {
    if (logged.has(session.id) || session.status === 'skipped' || options.exclude?.has(session.id)) continue;
    if (options.notAfter && session.scheduledDate > options.notAfter) continue;
    const template = templateById.get(session.templateId);
    if (!template) continue;
    const distance = Math.abs(Date.parse(`${session.scheduledDate}T00:00:00Z`) - dayMs) / 86_400_000;
    if (!options.anyKind && !fitsSession(session, template, distance)) continue;
    if (options.sameDayOnly ? distance !== 0 : distance > 6) continue;
    // A calibration trek is a measurement on its own day. Otherwise an ordinary walk a few days off becomes the
    // measurement.
    if (distance !== 0 && hasRole(template, 'calibration')) continue;
    matches.push({ session, template, distance });
  }

  const fits = (m: PlannedMatch & { distance: number }) => fitsSession(m.session, m.template, m.distance);
  return matches
    .sort((a, b) => {
      // The right kind first, then a real session before a rest-day walk, then the day, then the closest planned
      // length.
      if (fits(a) !== fits(b)) return fits(a) ? -1 : 1;
      const restA = a.template.type === 'recovery' ? 1 : 0;
      const restB = b.template.type === 'recovery' ? 1 : 0;
      if (restA !== restB) return restA - restB;
      if (a.distance !== b.distance) return a.distance - b.distance;
      return Math.abs(plannedMinutes(a) - minutes) - Math.abs(plannedMinutes(b) - minutes) || a.session.order - b.session.order;
    })
    .map(({ session, template }) => ({ session, template }));
}

// The long run of tomorrow, done today: the right kind and close to its length, but not clearly shorter. An
// ordinary run of 50 minutes is not the 75 of tomorrow, and pairing it would take that training off the plan.
const EARLY_MIN_SHARE = 0.8;
function longADayEarly(activity: ExternalActivity, candidates: readonly PlannedMatch[]): PlannedMatch | undefined {
  if (activity.kind !== 'run') return undefined;
  const tomorrow = addDays(activityDate(activity), 1);
  const minutes = activity.durationSec / 60;
  return candidates.find((m) => m.session.scheduledDate === tomorrow && hasRole(m.template, 'long')
    && minutes >= plannedMinutes(m) * EARLY_MIN_SHARE && durationIsClose(minutes, plannedMinutes(m)));
}

/** The open training of the evening before, for a training that began just after midnight and is about as long. */
export function eveningBefore(activity: ExternalActivity, candidates: readonly PlannedMatch[]): PlannedMatch | undefined {
  return candidates.find((m) => m.template.type !== 'recovery' && isNightAfter(activity.start, m.session.scheduledDate) && durationIsClose(activity.durationSec / 60, plannedMinutes(m)));
}

/**
 * Just after midnight first the open training of the evening before. Then the training of the day itself. Only when
 * none is planned, or its length is far off, the long run of the next day: other trainings look too much alike to
 * guess. It stays a proposal, because ticking off by itself (engine/core/autoTick.ts) looks at the day alone.
 */
export function proposeMatch(
  activity: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  places?: Readonly<Record<string, string>>,
  exclude?: ReadonlySet<string>,
): PlannedMatch | undefined {
  const all = candidatePlanned(activity, planned, templates, logs, { places, exclude });
  const evening = eveningBefore(activity, all);
  if (evening) return evening;
  const own = candidatePlanned(activity, planned, templates, logs, { sameDayOnly: true, places, exclude })[0];
  if (own && (isTestOrRace(own.template) || durationIsClose(activity.durationSec / 60, plannedMinutes(own)))) return own;
  return longADayEarly(activity, all) ?? own;
}
