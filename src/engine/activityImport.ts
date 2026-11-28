// ASCEND — an activity from outside becomes a draft log (docs/visie/Data
// zonder handwerk.md, idee 1 en stap 1).
//
// Pure and provider-free: an adapter (integrations/intervalsIcu.ts today, a
// FIT reader or Health Connect later) turns whatever the provider sends into
// an ExternalActivity, and everything here works from that one shape. Nothing
// in this file knows a vendor's field names.
//
// What this file does, and what it never does:
// - It proposes. A draft log and the planned session it seems to belong to
//   are a voorstel; nothing is stored until the user taps (the Today card).
// - History stays append-only. An import only ever makes a NEW log, and a
//   log that already carries the same externalId means: do nothing.
// - An activity that belongs to a training typed in by hand (same day, fitting
//   sort, about the same length) is no new proposal at all. Matching it up
//   with that log (engine/watchAlign.ts) is a separate, explicit step
//   (docs/beslissingen/2026-10-22-garmin-is-leidend.md).

import { watchPlaceOf } from './watchWorkout';
import type { MetricSource, PlannedSession, SessionLog, SessionTemplate, SourceNumbers, SubjectiveFeel } from '../models/training';
import { logSport, templateSport, type Sport } from './sports';
import { anySportDefinition, type CountedSportId } from '../data/sports';
import { countedSportOfTemplate } from './sportTemplate';
import { sportOfLog } from './sportOfLog';
import { formatNumberNL } from '../utils/number';
import type { RunDynamics, StreamKind } from '../models/activityDetail';
import { round } from '../utils/round';
import { findModalityByKey } from '../data/modalities';
import { formatHoursMinutesNL } from '../utils/dates';
import { hasRole, isTestOrRace } from './templateRoles';
import type { Program } from '../models/program';
import { fitIssueText, hardEffort, isEasyRun, isShortFor, isWalkLike, paceSecKm, wholeMinutes, type FitContext, type FitIssue, type MeasuredRun } from './activityFit';

export type ExternalActivityKind = 'run' | 'hike' | 'ride' | 'strength' | 'other';

// The general shape. Distances in meters, times in seconds, heights in
// meters; every optional number is simply absent when the source didn't
// measure it.
export interface ExternalActivity {
  // The id of the activity at its source, unique per provider
  // (e.g. "intervals.icu:i123"). Becomes SessionLog.externalId.
  externalId: string;
  // Where the measurement comes from (the watch), not which service passed it on.
  source: MetricSource;
  // Local start, "2026-10-18T08:12:03" (no time zone: the day on the watch).
  start: string;
  kind: ExternalActivityKind;
  name?: string;
  durationSec: number;
  // De totale tijd van start tot eind, met pauzes, als de bron die apart geeft (intervals.icu:
  // durationSec is daar de tijd in beweging). Alleen om dezelfde training uit twee bronnen te
  // herkennen (engine/sourcePrecedence.ts); het zit in de cache van de laatste ronde, niet in een log.
  elapsedSec?: number;
  distanceM?: number;
  elevationGainM?: number;
  elevationLossM?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  // Average cadence in steps (or pedal turns) per minute.
  avgCadence?: number;
  // How hard it felt, 1 to 10, when it was filled in on the watch.
  rpe?: number;
  feel?: SubjectiveFeel;
  // On a treadmill or trainer: any climbing is an estimate, not altitude.
  treadmill: boolean;
  // The averages of the running dynamics, when the source measured them
  // (models/activityDetail.ts). Comes with the activity, no extra request.
  dynamics?: RunDynamics;
  // The series this activity has at its source (heart rate, speed, altitude,
  // the running dynamics...). Only these are ever asked for.
  streamsAvailable?: StreamKind[];
  // The names of other series the source lists that ASCEND does not know (names only, no
  // values), so it can be seen later what else is there. At most 30.
  otherStreams?: string[];
  // A sport ASCEND does not plan but that can count (swimming, padel, football), when the source said so.
  // The adapter fills it from its own type names (data/sports.ts#countedSportOfExternalType); kind stays 'other'.
  countedSport?: CountedSportId;
  // An activity of a kind ASCEND does not know (tennis, rowing): its type at the source, so you can say how it
  // counts (engine/customSport.ts). Only with kind 'other' and no countedSport.
  otherType?: string;
}

const ACTIVITY_KIND_LABEL: Record<ExternalActivityKind, string> = {
  run: 'Loop',
  hike: 'Wandeling',
  ride: 'Fietstocht',
  strength: 'Krachttraining',
  other: 'Activiteit',
};

const KIND_SPORT: Partial<Record<ExternalActivityKind, Sport>> = { run: 'running', hike: 'hiking', ride: 'cycling' };

export function activityDate(activity: Pick<ExternalActivity, 'start'>): string {
  return activity.start.slice(0, 10);
}

// A yoga class has no place in the training types ASCEND plans, so it is never
// offered; the user can still log it by hand. A swim, padel or football counts
// once you chose that it does: then its derived template is in the list
// (engine/sportTemplate.ts) and the proposal is saved under it.
export function isImportable(activity: ExternalActivity): boolean {
  return (activity.kind !== 'other' || !!activity.countedSport || !!activity.otherType) && activity.durationSec > 0;
}

// A sport of your own: its derived template carries the id of the type (engine/customSport.ts).
const customIdOfType = (type: string) => `custom_${type.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

// "Duration in the neighbourhood": within 15 minutes or 35 percent of the
// other length, whichever is more. A 40-minute run done in 52 or 27 counts; a
// planned 3-hour hike that took 4 hours does not. Used for ticking off a planned
// training (engine/autoTick.ts) and for matching a typed-in log.
export const DURATION_MARGIN_MIN = 15;
export const DURATION_MARGIN_RATIO = 0.35;

export function durationIsClose(actualMinutes: number, otherMinutes: number): boolean {
  return Math.abs(actualMinutes - otherMinutes) <= Math.max(DURATION_MARGIN_MIN, otherMinutes * DURATION_MARGIN_RATIO);
}

// --- does this activity fit this template? ---------------------------------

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
      // A walk on a rest day is logged on the Herstel session, as the app does by hand.
      return templateSport(template) === 'hiking' || template.type === 'recovery';
    case 'strength':
      return template.type === 'strength';
    default:
      return false;
  }
}

// A run planned with the StairMaster chosen (engine/watchWorkout.ts#watchPlaceOf) is done as a walking workout,
// so the watch brings it in as a walk, or as a stair stepper when you started that. Such an activity fits that
// planned training, on its own day only; without the choice nothing changes
// (docs/beslissingen/2026-11-12-stairmaster-horloge.md). `places` is the stored choice per planned training.
export const STAIR_STEPPER_TYPE = 'StairStepper';
export function fitsChosenWay(activity: Pick<ExternalActivity, 'kind' | 'countedSport' | 'otherType'>, session: PlannedSession, template: SessionTemplate, places: Readonly<Record<string, string>> | undefined): boolean {
  if (!places || activity.countedSport) return false;
  if (activity.kind !== 'hike' && activity.otherType !== STAIR_STEPPER_TYPE) return false;
  return !!watchPlaceOf(template, places[session.id]);
}

// The chosen way, when this match came through it: what the new log says about how it was done.
export function chosenWayOf(activity: ExternalActivity, match: PlannedMatch | undefined, places: Readonly<Record<string, string>> | undefined): string | undefined {
  if (!match || match.session.scheduledDate !== activityDate(activity) || !fitsChosenWay(activity, match.session, match.template, places)) return undefined;
  return places?.[match.session.id];
}

export function templatesForKind(kind: ExternalActivityKind, templates: SessionTemplate[], countedSport?: CountedSportId, otherType?: string): SessionTemplate[] {
  return templates.filter((t) => fitsTemplate(kind, t, countedSport, otherType));
}

// --- which planned session does it belong to? -------------------------------

export interface PlannedMatch {
  session: PlannedSession;
  template: SessionTemplate;
}

export function plannedMinutes(match: PlannedMatch): number {
  return match.session.plannedMinutes ?? match.template.durationVariants.full;
}

// Planned sessions this activity could be ticked off against: no log yet,
// not skipped, a template of the right kind. Same day first (that is the
// proposal), then the other days of the same week, nearest first, for the
// "Andere training" choice (`notAfter`: nothing planned in the future).
// `sameDayOnly` gives just the proposal pool.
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

  // The kind of the training, or the way chosen for this one planned training on the day itself.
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
    // Een ijktocht is een meting op zijn eigen dag: een tocht van een andere dag wordt hem nooit, ook niet bij
    // Andere training. Anders wordt een gewone wandeling van een paar dagen ernaast de meting (I-170).
    if (distance !== 0 && hasRole(template, 'calibration')) continue;
    matches.push({ session, template, distance });
  }

  const fits = (m: PlannedMatch & { distance: number }) => fitsSession(m.session, m.template, m.distance);
  return matches
    .sort((a, b) => {
      // The right kind before anything else, a real session before a rest-day
      // walk, then the day, then the planned length closest to what happened.
      if (fits(a) !== fits(b)) return fits(a) ? -1 : 1;
      const restA = a.template.type === 'recovery' ? 1 : 0;
      const restB = b.template.type === 'recovery' ? 1 : 0;
      if (restA !== restB) return restA - restB;
      if (a.distance !== b.distance) return a.distance - b.distance;
      return Math.abs(plannedMinutes(a) - minutes) - Math.abs(plannedMinutes(b) - minutes) || a.session.order - b.session.order;
    })
    .map(({ session, template }) => ({ session, template }));
}

// The one proposal: same day, fitting kind, no log yet. Undefined when
// nothing on that day fits.
export function proposeMatch(
  activity: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  places?: Readonly<Record<string, string>>,
  exclude?: ReadonlySet<string>,
): PlannedMatch | undefined {
  return candidatePlanned(activity, planned, templates, logs, { sameDayOnly: true, places, exclude })[0];
}

// --- toetsen aan duur en intensiteit (engine/activityFit.ts) ------------------------

// Wat de kaart en het vanzelf afvinken nodig hebben om een activiteit te toetsen.
export interface ImportFit extends FitContext {
  program?: Program | null;
}

export function measuredOf(activity: ExternalActivity): MeasuredRun {
  return {
    minutes: activity.durationSec / 60,
    km: activity.distanceM !== undefined && activity.distanceM > 0 ? activity.distanceM / 1000 : undefined,
    avgHr: activity.avgHeartRate,
    treadmill: activity.treadmill,
    gainM: activity.elevationGainM,
  };
}

// Een loop in wandeltempo is een wandeling, als de keuze Soort van een loop toetsen aan staat (standaard).
// Alleen de soort verandert; wat het horloge mat blijft gelijk. Niet op een loopband, niet bij klimmen
// (engine/activityFit.ts#isWalkLike) en niet als hij als loop past op een looptraining van die dag die geen
// rustige loop is (`runMatch`: een heuveltraining met wandelend terug). Ook niet op wandelen en dribbelen van de
// beginnersstart (rol `start_only`): dat is gemiddeld rond 10:00 per km of trager, en anders telt de rem na de start
// (engine/substitutions.ts#recentSessionMaxima) het niet (Warden, 15 november).
export function effectiveActivity(activity: ExternalActivity, fit: ImportFit | undefined, runMatch?: PlannedMatch): ExternalActivity {
  if (!fit || fit.kindCheck === false || activity.kind !== 'run' || activity.countedSport || activity.otherType) return activity;
  if (runMatch && (hasRole(runMatch.template, 'start_only') || !isEasyRun(runMatch.template, runMatch.session.scheduledDate, fit.program))) return activity;
  return isWalkLike(measuredOf(activity)) ? { ...activity, kind: 'hike' } : activity;
}

// Waar een harde losse loop onder komt: een looptraining die hard is (matig of hoog), geen test of wedstrijd en
// geen eigen sport, en geen heuvel- of afdaaltraining (rol `hills` of `descent`): een vlakke loop wordt nooit
// heuvelintervallen. Eerst een training met blokken (rol `blocks`: Tempoloop, Intervallen), dan matig voor hoog,
// dan het id. Nooit de plek in de lijst: templates uit de opslag staan in sleutelvolgorde (Warden, 14 november).
const HARD_INTENSITY_RANK: Record<string, number> = { moderate: 0, high: 1 };
export function hardRunTemplate(templates: SessionTemplate[]): SessionTemplate | undefined {
  const rank = (t: SessionTemplate) => [hasRole(t, 'blocks') ? 0 : 1, HARD_INTENSITY_RANK[t.baseStressProfile?.intensity ?? ''] ?? 9] as const;
  return templates
    .filter((t) => templateSport(t) === 'running' && (rank(t)[1] < 9) && !hasRole(t, 'hills') && !hasRole(t, 'descent') && !isTestOrRace(t) && !t.customSport && !countedSportOfTemplate(t))
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1] || a.id.localeCompare(b.id))[0];
}

// Hard gelopen bij een rustige geplande training: dan geen vinkje vanzelf en geen "rustig".
export function hardOnEasyMatch(activity: ExternalActivity, match: PlannedMatch, fit: ImportFit | undefined) {
  if (!fit || activity.kind !== 'run') return undefined;
  if (!isEasyRun(match.template, match.session.scheduledDate, fit.program)) return undefined;
  return hardEffort(measuredOf(activity), fit);
}

// Waarom deze activiteit niet zonder meer bij de training past, of undefined.
function fitIssueOf(activity: ExternalActivity, original: ExternalActivity, match: PlannedMatch | undefined, template: SessionTemplate | undefined, fit: ImportFit | undefined, hardLoose: ReturnType<typeof hardEffort>): FitIssue | undefined {
  if (activity !== original && template) return { kind: 'walk', pace: paceSecKm(measuredOf(original)) ?? 0, as: template.name };
  if (hardLoose && template) return { kind: 'hard-loose', judgment: hardLoose, as: template.name };
  if (!match) return undefined;
  const minutes = wholeMinutes(activity.durationSec);
  const planned = plannedMinutes(match);
  if (isShortFor(minutes, planned)) return { kind: 'short', minutes, planned, name: match.template.name };
  // Een vlakke loop in wandeltempo die als loop bij een niet-rustige training bleef: zeg het, de keuze blijft bij jou.
  // Wandelen en dribbelen mag in wandeltempo: dat is de bedoeling, geen regel.
  if (activity.kind === 'run' && isWalkLike(measuredOf(activity)) && !hasRole(match.template, 'start_only')) return { kind: 'walk-match', pace: paceSecKm(measuredOf(activity)) ?? 0 };
  const hard = hardOnEasyMatch(activity, match, fit);
  if (hard) return { kind: 'hard', judgment: hard, name: match.template.name };
  return undefined;
}

// When nothing is planned for it: the template an unplanned activity is
// saved under, by kind. A short walk is a plain Wandeling; a real mountain day
// (300 m up or more) is a Bergtocht.
export function fallbackTemplate(activity: ExternalActivity, templates: SessionTemplate[]): SessionTemplate | undefined {
  const pool = templatesForKind(activity.kind, templates, activity.countedSport, activity.otherType);
  const byId = (id: string) => pool.find((t) => t.id === id);
  // A sport that counts: its own derived template, only there while the sport counts.
  if (activity.countedSport || activity.otherType) return pool[0];
  switch (activity.kind) {
    case 'run':
      return byId('tpl_easy_run') ?? pool[0];
    case 'ride':
      return byId('tpl_bike') ?? pool[0];
    case 'strength':
      return pool[0];
    case 'hike':
      // A plain walk is called Wandeling, as in Losse training (I-73); Herstel only when the list has no Wandeling.
      return ((activity.elevationGainM ?? 0) >= 300 ? byId('tpl_mountain_hike') : byId('tpl_walk') ?? byId('tpl_herstel')) ?? pool.find((t) => t.type === 'hiking') ?? pool[0];
    default:
      return undefined;
  }
}

// What the source measured, as numbers of the log (minutes, km with two
// decimals, whole metres and beats): the same rounding the log gets when it is
// made, so this is also the fingerprint kept on the log (SessionLog.sourceSync,
// engine/sourceCorrection.ts) and the numbers "Garmin is leidend" takes over.
export function sourceNumbers(activity: ExternalActivity): SourceNumbers {
  const out: SourceNumbers = { durationMinutes: Math.max(1, Math.round(activity.durationSec / 60)) };
  if (activity.distanceM !== undefined && activity.distanceM > 0) out.distanceKm = Math.round((activity.distanceM / 1000) * 100) / 100;
  if (activity.elevationGainM !== undefined) out.elevationGainM = Math.round(activity.elevationGainM);
  if (activity.elevationLossM !== undefined) out.elevationLossM = Math.round(activity.elevationLossM);
  if (activity.avgHeartRate !== undefined) out.avgHeartRate = Math.round(activity.avgHeartRate);
  if (activity.maxHeartRate !== undefined) out.maxHeartRate = Math.round(activity.maxHeartRate);
  if (activity.avgCadence !== undefined) out.cadence = Math.round(activity.avgCadence);
  return out;
}

// --- the draft log ------------------------------------------------------------

// A SessionLog without its id: the app gives that out when it stores it.
export type SessionLogDraft = Omit<SessionLog, 'id'>;


function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

// `way`: the way of training chosen for this planned training, when the activity was matched through it
// (fitsChosenWay): the new log says how it was done, like a log made by hand does.
export function activityToDraft(activity: ExternalActivity, template: SessionTemplate, planned?: PlannedSession, way?: string): SessionLogDraft {
  const durationMinutes = Math.max(1, Math.round(activity.durationSec / 60));
  const startMs = new Date(activity.start).getTime();
  const completedAt = new Date(startMs + activity.durationSec * 1000).toISOString();
  const gain = activity.elevationGainM !== undefined ? round(activity.elevationGainM) : undefined;
  // A way chosen for this training (StairMaster) says where it was done; an indoor way gets no environment,
  // as a log made by hand (logForm/manualLog.ts). A log is never rewritten, so a wrong field stays.
  const wayEnv = way ? findModalityByKey(way)?.environment : undefined;
  const indoorWay = !!way && wayEnv !== 'outdoor' && wayEnv !== 'treadmill';

  const metric = clean({
    durationMinutes,
    distanceKm: activity.distanceM !== undefined ? round(activity.distanceM / 1000, 2) : undefined,
    elevationGainM: gain,
    elevationLossM: activity.elevationLossM !== undefined ? round(activity.elevationLossM) : undefined,
    // A treadmill doesn't change altitude: its "climb" is flagged, like the
    // incline-treadmill estimate (models/training.ts#OutdoorMetric).
    estimatedElevation: activity.treadmill && gain !== undefined ? true : undefined,
    environment: activity.kind === 'strength' || indoorWay ? undefined : activity.treadmill ? ('treadmill' as const) : ('outdoor' as const),
    // The rest-day walk is logged the way the app logs it by hand.
    modality: template.type === 'recovery' && activity.kind === 'hike' ? 'recovery_walk' : way,
    avgHeartRate: activity.avgHeartRate,
    maxHeartRate: activity.maxHeartRate,
    cadence: activity.avgCadence !== undefined ? Math.round(activity.avgCadence) : undefined,
    dynamics: activity.kind === 'run' || activity.kind === 'hike' ? activity.dynamics : undefined,
    source: activity.source,
  });

  const draft: SessionLogDraft = {
    plannedSessionId: planned?.id,
    templateId: template.id,
    type: template.type,
    sport: KIND_SPORT[activity.kind],
    countedSport: activity.countedSport,
    customSport: template.customSport,
    completedDate: activity.start.slice(0, 10),
    completedAt,
    variant: 'custom',
    durationMinutes,
    rpe: activity.rpe !== undefined ? Math.min(10, Math.max(1, Math.round(activity.rpe))) : undefined,
    subjectiveFeel: activity.feel,
    cardioData: template.type === 'cardio' || template.type === 'recovery' ? metric : undefined,
    outdoorData: template.type === 'hiking' ? metric : undefined,
    externalId: activity.externalId,
    // The fingerprint: what the source said at the moment the log was made.
    sourceSync: { seen: sourceNumbers(activity), externalId: activity.externalId },
    source: activity.source,
  };
  return clean(draft);
}

// --- a training typed in by hand ----------------------------------------------

// A log made by hand: not tied to a watch activity. Only these are ever
// matched with an activity.
export function isHandLog(log: Pick<SessionLog, 'source' | 'externalId'>): boolean {
  return !log.externalId && (log.source ?? 'manual') === 'manual';
}

function logFitsKind(log: SessionLog, kind: ExternalActivityKind, countedSport?: CountedSportId): boolean {
  const own = sportOfLog(log);
  if (countedSport || own.countedSport) return !!countedSport && own.countedSport === countedSport;
  if (own.customSport) return false;
  if (kind === 'strength') return log.type === 'strength';
  // A walk on a rest day is logged as a Herstel session.
  if (kind === 'hike' && log.type === 'recovery') return true;
  const sport = KIND_SPORT[kind];
  return sport !== undefined && logSport(log) === sport;
}

export interface ManualPair {
  activity: ExternalActivity;
  log: SessionLog;
}

// Which activity is the same training as which log made by hand. Same day,
// a fitting sort, and either a length in the neighbourhood or the only one of
// that sort on that day on both sides. One log never takes two activities and
// one activity never two logs: with two runs on a day the closest lengths pair
// up, and what is left over stays what it is (a new training, or a log with no
// watch activity).
export function pairWithManualLogs(activities: ExternalActivity[], logs: SessionLog[]): ManualPair[] {
  const hand = logs.filter(isHandLog);
  if (hand.length === 0) return [];
  const pairs: ManualPair[] = [];
  const groups = new Map<string, { activities: ExternalActivity[]; kind: ExternalActivityKind; day: string; countedSport?: CountedSportId }>();
  for (const activity of activities) {
    if (!isImportable(activity)) continue;
    const key = `${activityDate(activity)}|${activity.kind}|${activity.countedSport ?? ''}`;
    const group = groups.get(key) ?? { activities: [], kind: activity.kind, day: activityDate(activity), countedSport: activity.countedSport };
    group.activities.push(activity);
    groups.set(key, group);
  }
  for (const { activities: acts, kind, day, countedSport } of groups.values()) {
    const candidates = hand.filter((l) => l.completedDate === day && logFitsKind(l, kind, countedSport));
    if (candidates.length === 0) continue;
    const sole = acts.length === 1 && candidates.length === 1;
    const options: { activity: ExternalActivity; log: SessionLog; gap: number }[] = [];
    for (const activity of acts) {
      for (const log of candidates) {
        const minutes = activity.durationSec / 60;
        if (sole || durationIsClose(minutes, log.durationMinutes)) options.push({ activity, log, gap: Math.abs(minutes - log.durationMinutes) });
      }
    }
    options.sort((a, b) => a.gap - b.gap || a.activity.start.localeCompare(b.activity.start) || a.log.id.localeCompare(b.log.id));
    const usedActivities = new Set<string>();
    const usedLogs = new Set<string>();
    for (const option of options) {
      if (usedActivities.has(option.activity.externalId) || usedLogs.has(option.log.id)) continue;
      usedActivities.add(option.activity.externalId);
      usedLogs.add(option.log.id);
      pairs.push({ activity: option.activity, log: option.log });
    }
  }
  return pairs;
}

// --- the whole proposal --------------------------------------------------------

export interface ImportProposal {
  activity: ExternalActivity;
  // The planned session it seems to belong to, when there is one.
  match?: PlannedMatch;
  // What it is saved under: the matched template, else the fallback by kind.
  template?: SessionTemplate;
  // A log from the same day that looks like the same training, made by hand
  // and already paired with another activity. Only a hint on the card; saving
  // stays the user's call.
  similarLog?: SessionLog;
  // De activiteit zoals het horloge hem gaf, als de soort anders werd (een loop in wandeltempo is een
  // wandeling): `activity` is dan de wandeling, dit de loop, voor Andere training.
  original?: ExternalActivity;
  // Waarom hij niet zonder meer past (engine/activityFit.ts#fitIssueText): kort, hard, wandeltempo.
  fitNote?: string;
}

// A log made by hand that day, of the same sport and about as long: probably
// the same training typed in earlier. proposeImport no longer offers such an
// activity at all; this stays for the loose hint on a card whose log was
// already paired with another activity.
export function findSimilarLog(activity: ExternalActivity, logs: SessionLog[]): SessionLog | undefined {
  const day = activityDate(activity);
  const minutes = activity.durationSec / 60;
  return logs.find((l) => {
    if (l.externalId || l.completedDate !== day) return false;
    const own = sportOfLog(l);
    if (activity.otherType || own.customSport) {
      if (!activity.otherType || own.customSport !== customIdOfType(activity.otherType)) return false;
    } else if (activity.countedSport || own.countedSport) {
      if (own.countedSport !== activity.countedSport) return false;
    } else if (activity.kind === 'strength') {
      if (l.type !== 'strength') return false;
    } else if (logSport(l) !== KIND_SPORT[activity.kind]) return false;
    return Math.abs(l.durationMinutes - minutes) <= Math.max(10, minutes * 0.25);
  });
}

// Nothing (undefined) when the activity is not for us or already stored:
// a log with the same externalId exists, or the kind has no place in ASCEND.
//
// An activity that is the same training as one typed in by hand is not a
// proposal either: `matchedIds` holds those (from pairWithManualLogs over all
// the activities, so two runs on one day are paired together); left out, only
// this activity is looked at.
export function proposeImport(
  original: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  matchedIds?: Set<string>,
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit & { exclude?: ReadonlySet<string> },
): ImportProposal | undefined {
  if (!isImportable(original)) return undefined;
  if (logs.some((l) => l.externalId === original.externalId)) return undefined;
  const matched = matchedIds ?? new Set(pairWithManualLogs([original], logs).map((p) => p.activity.externalId));
  if (matched.has(original.externalId)) return undefined;
  const runMatch = original.kind === 'run' ? proposeMatch(original, planned, templates, logs, places, fit?.exclude) : undefined;
  const activity = effectiveActivity(original, fit, runMatch);
  const match = activity === original && original.kind === 'run' ? runMatch : proposeMatch(activity, planned, templates, logs, places, fit?.exclude);
  // Een harde losse loop is geen rustige duurloop: met de keuze Soort van een loop toetsen een tempoloop.
  const hardLoose = !match && fit && fit.kindCheck !== false && activity.kind === 'run' ? hardEffort(measuredOf(activity), fit) : undefined;
  const hardTemplate = hardLoose ? hardRunTemplate(templates) : undefined;
  const template = match?.template ?? hardTemplate ?? fallbackTemplate(activity, templates);
  // A sport that does not count (yet): nothing to save it under, so no proposal.
  if ((activity.countedSport || activity.otherType) && !template) return undefined;
  const issue = fitIssueOf(activity, original, match, template, fit, hardTemplate ? hardLoose : undefined);
  return clean({
    activity,
    match,
    template,
    similarLog: findSimilarLog(activity, logs),
    original: activity !== original ? original : undefined,
    fitNote: issue ? fitIssueText(issue) : undefined,
  });
}

// Welke van twee activiteiten die naar dezelfde training wijzen hem houdt: eerst een duur in de buurt van
// gepland, dan het kleinste verschil, dan de eerste van de dag.
function claimRank(p: ImportProposal): [number, number, string] {
  const minutes = p.activity.durationSec / 60;
  const planned = p.match ? plannedMinutes(p.match) : 0;
  return [durationIsClose(minutes, planned) ? 0 : 1, Math.abs(minutes - planned), p.activity.start];
}
function compareRank(a: ImportProposal, b: ImportProposal): number {
  const [ca, ga, sa] = claimRank(a);
  const [cb, gb, sb] = claimRank(b);
  return ca - cb || ga - gb || sa.localeCompare(sb);
}

// The proposals the Today card works through, none for an activity that is stored or that the user said no
// to. Per day the newest day first; op één dag eerst wat bij een geplande training hoort. Twee activiteiten
// die naar dezelfde training wijzen krijgen hem niet allebei: de best passende houdt hem (claimRank), de
// andere zoekt verder of komt los, met een regel waarom (profiel horloge, 14 november).
export function pendingProposals(
  activities: ExternalActivity[],
  dismissedIds: string[],
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit,
): ImportProposal[] {
  const dismissed = new Set(dismissedIds);
  const matchedIds = new Set(pairWithManualLogs(activities, logs).map((p) => p.activity.externalId));
  const open = activities.filter((a) => !dismissed.has(a.externalId));
  const exclude = new Map<string, Set<string>>();
  // Zonder `fit` geen toetsen (zoals vroeger); alleen de uitsluiting van een training die een ander houdt.
  const propose = (a: ExternalActivity) => proposeImport(a, planned, templates, logs, matchedIds, places, fit ? { ...fit, exclude: exclude.get(a.externalId) } : { kindCheck: false, exclude: exclude.get(a.externalId) });
  let proposals = open.map(propose).filter((p): p is ImportProposal => !!p);
  const lostTo = new Map<string, string>();
  // Elke ronde houdt per training één activiteit hem; met weinig activiteiten per dag zijn een paar rondes genoeg.
  // Blijft er na vier rondes toch een dubbele over (zeldzaam), dan staan beide voorstellen er zoals voorheen.
  for (let round = 0; round < 4; round++) {
    const bySession = new Map<string, ImportProposal[]>();
    for (const p of proposals) if (p.match) bySession.set(p.match.session.id, [...(bySession.get(p.match.session.id) ?? []), p]);
    const losers = [...bySession.values()].filter((g) => g.length > 1).flatMap((g) => {
      const [winner, ...rest] = [...g].sort(compareRank);
      return rest.map((p) => ({ p, session: winner.match!.session.id, name: winner.match!.template.name }));
    });
    if (losers.length === 0) break;
    for (const { p, session, name } of losers) {
      const id = p.activity.externalId;
      exclude.set(id, new Set([...(exclude.get(id) ?? []), session]));
      lostTo.set(id, name);
    }
    const again = new Set(losers.map((l) => l.p.activity.externalId));
    proposals = proposals.map((p) => (again.has(p.activity.externalId) ? propose(p.original ?? p.activity) : p)).filter((p): p is ImportProposal => !!p);
  }
  proposals = proposals.map((p) => {
    const name = lostTo.get(p.activity.externalId);
    return name && !p.match && !p.fitNote ? { ...p, fitNote: fitIssueText({ kind: 'other-fits', name }) } : p;
  });
  return proposals.sort((a, b) => {
    const da = activityDate(a.activity);
    const db = activityDate(b.activity);
    if (da !== db) return db.localeCompare(da);
    if (!!a.match !== !!b.match) return a.match ? -1 : 1;
    return b.activity.start.localeCompare(a.activity.start);
  });
}

// --- words ------------------------------------------------------------------------

export function durationLabel(sec: number): string {
  return formatHoursMinutesNL(Math.max(1, Math.round(sec / 60)));
}

// One line: "Loop, 6,9 km, 55 min, +40 m".
export function describeActivity(activity: ExternalActivity): string {
  const parts: string[] = [activity.countedSport ? anySportDefinition(activity.countedSport).label : activity.otherType ? activity.otherType.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2') : ACTIVITY_KIND_LABEL[activity.kind]];
  if (activity.distanceM !== undefined && activity.distanceM > 0) parts.push(`${formatNumberNL(activity.distanceM / 1000, 1)} km`);
  parts.push(durationLabel(activity.durationSec));
  if (activity.elevationGainM !== undefined && activity.elevationGainM >= 1) {
    parts.push(`+${formatNumberNL(activity.elevationGainM, 0)} m${activity.treadmill ? ' (geschat)' : ''}`);
  }
  return parts.join(', ');
}

const FEEL_LABEL: Record<SubjectiveFeel, string> = { better: 'beter dan normaal', normal: 'zoals normaal', worse: 'zwaarder dan normaal' };

// What else came along, each number with a few words of explanation.
export function describeActivityDetails(activity: ExternalActivity): string[] {
  const lines: string[] = [];
  if (activity.elevationLossM !== undefined && activity.elevationLossM >= 1) {
    lines.push(`Gedaald: ${formatNumberNL(activity.elevationLossM, 0)} m`);
  }
  if (activity.avgHeartRate !== undefined) {
    lines.push(`Hartslag gemiddeld ${activity.avgHeartRate}${activity.maxHeartRate !== undefined ? `, hoogst ${activity.maxHeartRate}` : ''} slagen per minuut`);
  }
  if (activity.rpe !== undefined) lines.push(`Inspanning ${activity.rpe} van 10 (zoals je op je horloge invulde)`);
  if (activity.feel) lines.push(`Gevoel: ${FEEL_LABEL[activity.feel]}`);
  const form = describeRunForm(activity);
  if (form) lines.push(form);
  return lines;
}

// One fact about how a run was run, as it came from the watch: the contact time
// and the step length. A fact, no judgement: one run says little about form
// (docs/onderzoek/Loopgegevens en vooruitgang.md, hoofdstuk 3).
export function describeRunForm(activity: Pick<ExternalActivity, 'kind' | 'dynamics'>): string | undefined {
  const d = activity.dynamics;
  if (activity.kind !== 'run' || !d) return undefined;
  const parts: string[] = [];
  if (d.stanceTimeMs !== undefined) parts.push(`grondcontact ${formatNumberNL(d.stanceTimeMs, 0)} ms`);
  if (d.stepLengthM !== undefined) parts.push(`pas ${formatNumberNL(d.stepLengthM, 2)} m`);
  if (parts.length === 0) return undefined;
  const line = parts.join(', ');
  return `Loopvorm: ${line}`;
}
