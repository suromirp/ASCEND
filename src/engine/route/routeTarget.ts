// What a running training asks of a route (distance and ascent) and the settings around route
// proposals. Distance comes from the training, else from its minutes, your pace on the flat (recent
// runs, else the test pace, else a calm default) and the climb it asks. A walk is a duration and goes through
// engine/goals/hikeTarget.ts. Pure; never changes the planning.

import type { SessionLog, SessionTemplate, TemplateRole } from '../../models/training';
import { askedClimb } from '../running/ladderHikes';
import type { Program } from '../../models/program';
import type { RoutePoint, RouteStyle, RouteTarget } from '../../models/route';
import type { PaceRange } from '../running/racePaces';
import { progressionTarget } from '../planning/programProgression';
import { resolveEffectiveFullDuration, walkJogOn } from '../planning/substitutions';
import { ownRunPace } from '../running/recentRunPace';
import { templateSport } from '../history/sports';
import { hasRole } from '../planning/templateRoles';
import { climbPace, type ClimbPaceState } from '../running/climbPace';
import { walkRates, walkTarget, walkTimeText } from '../goals/hikeTarget';
import { MIN_ASCENT_TARGET_M, askedAscent } from './planner/planInput';
import { runRouteText } from '../../text/runRoute';
import { median } from '../../utils/stats';
import { askedRunMinutes, kmWithClimb, minutesText } from './planner/runTime';
import { resolveRunOver } from './routeClimbPlan';
import { leaveDays } from '../week/leave';
import type { LeavePeriod } from '../../models/leave';
import { defaultRolesOf } from '../../data/templateRoles';
import { getModalities, getModality, isFlatWay, modalitySport } from '../../data/modalities';

// Without own runs or test: 6:30 per km, a calm pace.
export const DEFAULT_PACE_SEC_KM = 390;
// A hill training without a number: about three metres of climb per training minute.
const HILL_ASCENT_PER_MIN = 3;
const MIN_ROUTE_KM = 2;
// A run on time may be shorter, or a first run of a quarter of an hour gets a loop that is too long. The search finds no
// loop below this.
const MIN_TIMED_KM = 1;
// Jogging and walking in turn without own runs: a slow jog of 8:00 and a walk of 5 km per hour.
const JOG_SEC_KM = 480;
const WALK_SEC_KM = 720;
export const MAX_ROUTE_KM = 40;

export const resolveRouteStyle = (raw: unknown): RouteStyle => (raw === 'simple' ? 'simple' : 'adventure');

// The modality that is repeating up and down a hill (data/modalities.ts).
const HILL_REPEAT_MODALITY = 'walking_hill_repeats';

// A hill training, where out and back fits: hill intervals, hill sprints and descending, and
// walking hill repeats. Everything else with ascent gets a round loop. Recognised by role and
// modality, never by id.
export function hillRepeatsFor(template: SessionTemplate, modalityKey?: string): boolean {
  if (modalityKey === HILL_REPEAT_MODALITY) return true;
  if (carries(template, 'hills')) return true;
  return carries(template, 'descent') && templateSport(template) === 'running';
}

// Which loop comes first: out and back for a hill training, round loop for other ascent; without
// ascent the setting decides.
export function firstLoopStyle(target: Pick<RouteTarget, 'hillRepeats'>, setting: unknown): RouteStyle {
  if (target.hillRepeats === true) return 'simple';
  if (target.hillRepeats === false) return 'adventure';
  return resolveRouteStyle(setting);
}

// `hillRepeats` on a target, only when the training asks ascent.
const repeatsField = (template: SessionTemplate, modalityKey: string | undefined, askedM: number): Pick<RouteTarget, 'hillRepeats'> =>
  askedM >= MIN_ASCENT_TARGET_M ? { hillRepeats: hillRepeatsFor(template, modalityKey) } : {};

// A stored template from before a role does not know it: also the roles of its id (as
// engine/planning/trainingKind.ts).
const carries = (t: SessionTemplate, role: TemplateRole) => hasRole(t, role) || defaultRolesOf(t.id).includes(role);

// A walk training that gets a loop: a trek, walking day, rucksack walk or climbing on foot
// ('walk'), or a recovery walk ('recovery', only after a tap). Stair descent is a place,
// calibration walks your fixed route. Kind comes from the template, never a pace.
export type WalkKind = 'walk' | 'recovery';
export function walkKind(template: SessionTemplate | undefined): WalkKind | undefined {
  if (!template || template.type === 'strength') return undefined;
  if (template.type === 'recovery') return getModalities(template.id)?.some((m) => m.key === 'recovery_walk') ? 'recovery' : undefined;
  if (templateSport(template) !== 'hiking' || carries(template, 'descent') || carries(template, 'calibration')) return undefined;
  return 'walk';
}

// A route exists for every running or walking training in the planning, not strength or another
// sport.
export const wantsRoute = (template: SessionTemplate | undefined): boolean =>
  !!template && template.type !== 'strength' && (templateSport(template) === 'running' || walkKind(template) !== undefined);

// A walk longer than this never searches by itself: the hills come from a 3 km cache, which is
// tight above about 12 km.
const AUTO_SEARCH_MAX_WALK_MIN = 180;

// May the Briefing search on open? A recovery walk only after a tap, unless the setting is
// 'withRecovery'; a walk over AUTO_SEARCH_MAX_WALK_MIN only after a tap.
export function searchesOnOpen(template: SessionTemplate | undefined, target?: Pick<RouteTarget, 'minutes'>, walkRoute?: unknown): boolean {
  const kind = walkKind(template);
  if (kind === 'recovery' && walkRoute !== 'withRecovery') return false;
  if (kind && target?.minutes !== undefined && !(target.minutes <= AUTO_SEARCH_MAX_WALK_MIN)) return false;
  return true;
}

// A trek day in the planning gets no loop: you walk your stage.
export function isTrekDay(periods: LeavePeriod[] | undefined, date: string): boolean {
  return leaveDays(periods).get(date)?.kind === 'trek';
}

// Does a route fit this training at this place? Only outdoors and on foot. Without a choice the
// training itself decides.
export function wantsRouteAt(template: SessionTemplate | undefined, modalityKey: string | undefined): boolean {
  if (!wantsRoute(template)) return false;
  const modality = modalityKey ? getModality(template!.id, modalityKey) : undefined;
  if (!modality) return true;
  if (modality.environment !== 'outdoor') return false;
  const sport = modalitySport(modality.key);
  return sport === undefined || sport === 'running' || sport === 'hiking';
}

export interface RouteTargetInput {
  template: SessionTemplate;
  date: string;
  program?: Program | null;
  logs?: SessionLog[];
  // The test pace for this training, if any.
  testPace?: PaceRange;
  // Walking: body weight for the rucksack on your climbing pace; absent means no conversion.
  bodyKg?: number;
  // Walking: your climbing pace; absent is computed from `logs`.
  climb?: ClimbPaceState;
  // Walking settings: pace source ('own' or 'norm') and what wins when duration and ascent
  // clash.
  walkPace?: unknown;
  walkClash?: unknown;
  // The chosen modality: walking hill repeats makes it a hill training. Absent: the training
  // itself.
  modalityKey?: string;
  // Running: the setting for how much longer a loop may be (routeRunOver, unread); absent is the
  // advice. Every place that builds a running target passes it on, so all screens share the
  // limit.
  runOver?: unknown;
  // Running: the ascent asked for this one training after accepting "Minder hoogtemeters"; only
  // counts when lower than the training's. Template and week step stay.
  loweredAscentM?: number;
  // Running: the distance of the race this training is (the goal knows it, the template does not). Only read for a
  // training with the role race.
  raceKm?: number;
}

const clampKm = (km: number, min = MIN_ROUTE_KM) => Math.min(MAX_ROUTE_KM, Math.max(min, Math.round(km * 2) / 2));
// A walk has no 2 km floor, or a short walk would become too long; never shorter than the
// shortest "Korter" loop (1 km).
export const MIN_WALK_KM = 1;
const clampWalkKm = (km: number) => Math.min(MAX_ROUTE_KM, Math.max(MIN_WALK_KM, Math.round(km * 2) / 2));

// Your pace on the flat for this run: the median of your last runs of this training (at most three, so one fast short
// run does not count), else of your easy runs, else the test, else the default.
function runPaceSecKm({ template, date, program, logs = [], testPace }: RouteTargetInput): number {
  const own = ownRunPace(logs, template, date);
  if (own) return median(own.paces);
  if (hasRole(template, 'start_only')) {
    const { jog, walk } = walkJogOn(template, date, program) ?? { jog: 1, walk: 1 };
    return (jog + walk) / (jog / JOG_SEC_KM + walk / WALK_SEC_KM);
  }
  return testPace && testPace.fast > 0 && testPace.slow > 0 ? (testPace.fast + testPace.slow) / 2 : DEFAULT_PACE_SEC_KM;
}

// The climb a run asks: the week step, else the template, else what a hill training of that length usually has. A
// lowered number ("Minder hoogtemeters") counts when it is lower.
export function askedRunClimb(template: SessionTemplate, date: string, program: Program | null | undefined, loweredM?: number): number {
  const asked = progressionTarget(template, program, date)?.step.elevationGainM ?? template.outdoorTarget?.targetElevationM;
  const minutes = resolveEffectiveFullDuration(template, date, program);
  const usual = asked ?? (hasRole(template, 'hills') ? Math.round((minutes * HILL_ASCENT_PER_MIN) / 10) * 10 : 0);
  return Math.max(0, loweredM !== undefined && Number.isFinite(loweredM) && loweredM >= 0 && loweredM < usual ? loweredM : usual);
}

export function routeTarget(input: RouteTargetInput): RouteTarget {
  if (walkKind(input.template)) return walkRouteTarget(input);
  const { template, date, program } = input;
  // The minutes as every screen shows them, so a shortened or capped training gets a shorter route.
  const minutes = resolveEffectiveFullDuration(template, date, program);
  const paceSecKm = runPaceSecKm(input);
  // The flat version asks no climb: the same minutes, so more kilometres.
  const ascentM = isFlatWay(input.modalityKey) ? 0 : askedRunClimb(template, date, program, input.loweredAscentM);
  const shared = { ascentM, ...repeatsField(template, input.modalityKey, ascentM), overLimit: resolveRunOver(input.runOver) };
  // A race is its own distance, not what the minutes of the template would give at your easy pace.
  const raceKm = carries(template, 'race') && input.raceKm !== undefined && input.raceKm > 0 ? input.raceKm : undefined;
  const fixedKm = raceKm ?? template.cardioTarget?.targetDistanceKm ?? template.outdoorTarget?.targetDistanceKm;
  if (fixedKm !== undefined) return { distanceKm: clampKm(fixedKm), ...shared, run: { paceSecKm } };
  const flatKm = Math.min(MAX_ROUTE_KM, Math.max(MIN_TIMED_KM, (minutes * 60) / paceSecKm));
  return { distanceKm: clampKm(kmWithClimb(flatKm, ascentM), MIN_TIMED_KM), ...shared, run: { paceSecKm, flatKm, minutes } };
}

// A walking training: duration, ascent and rucksack from the week step or template, to a
// distance and the ascent that fits the duration (hikeTarget.ts#walkTarget). Duration leads;
// `ascentM` is the planner's aim, `askedAscentM` the training's ask.
function walkRouteTarget({ template, date, program, logs = [], bodyKg, climb, walkPace, walkClash, modalityKey }: RouteTargetInput): RouteTarget {
  const step = progressionTarget(template, program, date);
  const minutes = resolveEffectiveFullDuration(template, date, program);
  const asked = askedClimb(template.id, step?.step.elevationGainM ?? template.outdoorTarget?.targetElevationM, minutes);
  const pack = step?.step.backpackKg ?? template.outdoorTarget?.backpackWeightKg;
  const packKg = typeof pack === 'number' && Number.isFinite(pack) && pack > 0 ? pack : undefined;
  const rates = walkRates(climb ?? climbPace(logs, date), { packKg, bodyKg, pace: walkPace });
  const t = walkTarget(minutes, asked, rates, walkClash);
  const askedAscentM = t.askedAscentM;
  return {
    distanceKm: clampWalkKm(t.distanceKm),
    ascentM: t.ascentM,
    minutes: t.minutes,
    rates,
    ...(packKg !== undefined ? { packKg } : {}),
    ...(askedAscentM > 0 ? { askedAscentM } : {}),
    ...repeatsField(template, modalityKey, Math.max(askedAscentM, t.ascentM)),
  };
}

// The rounded start point: two decimals (about a kilometre), like the weather place, and never a name. With an exact
// start ("Waar je nu bent", "Thuis") the search sends that point itself.
export function roundStart(place: { lat: number; lon: number }): RoutePoint {
  return { lat: Math.round(place.lat * 100) / 100, lon: Math.round(place.lon * 100) / 100 };
}

const kmWord = (km: number) => `${String(km).replace('.', ',')} km`;

// A walking training in the route sheet; parts without ascent or rucksack drop out.
function walkTargetText(target: RouteTarget & { minutes: number }): string {
  const asked = askedAscent(target);
  const parts = [
    ...(asked >= 20 ? [`${Math.round(asked / 10) * 10} hoogtemeters`] : []),
    ...(target.packKg !== undefined && target.packKg > 0 ? [`${String(Math.round(target.packKg * 10) / 10).replace('.', ',')} kg rugzak`] : []),
  ];
  const time = walkTimeText(target.minutes);
  return parts.length > 0 ? `${time} met ${parts.join(' en ')}` : time;
}

// A walking training in one short line for the Briefing and the evening before; undefined for
// running.
export function walkShortText(target: RouteTarget): string | undefined {
  return target.minutes === undefined ? undefined : `${walkTimeText(target.minutes)}, ongeveer ${kmWord(target.distanceKm)}`;
}

// The distance and climb of a running training, for a line that already stands beside its minutes.
export function runSizeText(target: RouteTarget): string {
  const km = kmWord(target.distanceKm);
  const asked = askedAscent(target);
  return asked >= 20 ? `${km}, ${Math.round(asked / 10) * 10} hoogtemeters` : km;
}

// The ascent the training asks, not what fits the duration. A walk and a run on time say their duration.
export function targetText(target: RouteTarget): string {
  if (target.minutes !== undefined) return walkTargetText({ ...target, minutes: target.minutes });
  const minutes = askedRunMinutes(target);
  return minutes === undefined ? runSizeText(target) : runRouteText.asks(minutesText(minutes), runSizeText(target));
}
