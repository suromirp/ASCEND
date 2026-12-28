// The place rule: for a hill training, long run or walk with climb one advice: drive to real
// hills, a closer hill, or home. Pure; today comes in. It plans and stores nothing. Order: rule
// E (pain), then the kind (A repeats, B long run, C walk), then D (outdoor clock), then 0
// (driving only pays for a long training).

import { plural } from '../../text/plural';
import type { RoutePoint, RouteTarget } from '../../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Place, SavedRoute } from '../../models/place';
import type { TrainingSpot } from '../../data/trainingSpots';
import { findModalityByKey, getModalities } from '../../data/modalities';
import { defaultRolesOf } from '../../data/templateRoles';
import { addDays, daysBetween } from '../../utils/dates';
import { placesText } from '../../text/places';
import { formatNumberNL } from '../../utils/number';
import { significantPain } from '../body/pain';
import { descentOf } from '../goals/standing';
import { placeNeed, suggestPlace } from './places';
import { LEG_AREAS } from '../body/legFatigue';
import { MIN_ASCENT_TARGET_M, MIN_CLIMB_M, SHORT_ASCENT, askedAscent } from './planner/planInput';
import { driveLimitMinutes, resolveDriveLimit } from './routeClimbPlan';
import { hillRepeatsFor, walkKind } from './routeTarget';
import { templateSport } from '../history/sports';
import { hasRole } from '../planning/templateRoles';
import { WALKABLE_ROAD_KM, driveMinutes, roadKm, straightKm, walkMinutes } from './trainingSpots';
import { keyHikeOf, type KeyHike } from '../goals/keyHike';
import { plannedMinutesOf } from '../planning/substitutions';
import type { Program } from '../../models/program';

// Home ceiling: the descent you can reasonably get at home in one training with stairs or a
// declined treadmill. Deliberately not a setting.
export const HOME_CEILING_M = 150;
// A real descent is a logged outdoor training on a path with at least this much descent; stairs
// do not count.
const REAL_DESCENT_M = 300;
// A closer hill: at most this drive one way, about a quarter of an hour.
const NEARER_MAX_MIN = 15;
// Real hills to drive to: this much climb per climb, or a place for a long trip.
export const DRIVE_CLIMB_M = 30;
// Up to here it is a small hill, and the advice says what you miss there.
const SMALL_HILL_M = 15;
// Rule E looks this far back for logged pain, the same window as wellbeing.ts.
const PAIN_DAYS = 14;
// Areas descending loads; the Achilles belongs to the calf.
const DESCENT_PAIN_AREAS: readonly string[] = ['Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet'];

// Rule D term per phase in days to the trek. Beyond 16 weeks no demand, only one real descent
// per 6 weeks to keep the protection (Byrnes et al. 1985).
const CLOCK_FAR_DAYS = 112;
const CLOCK_MID_DAYS = 56;
const CLOCK_TERM_FAR = 42;
const CLOCK_TERM_MID = 28;
const CLOCK_TERM_NEAR = 14;
// No new or bigger descent in the last 10 days, the wide side of 7 to 10.
const CLOCK_TAPER_DAYS = 10;

export type DriveFactorSetting = 2 | 3 | 4 | 'never';
export const DRIVE_FACTOR_ADVICE: DriveFactorSetting = 3;
export const resolveDriveFactor = (raw: unknown): DriveFactorSetting => (raw === 2 || raw === 3 || raw === 4 || raw === 'never' ? raw : DRIVE_FACTOR_ADVICE);

// What you miss out on, per alternative.

export const MISS_TREADMILL = 'Bergop krijg je bijna dezelfde prikkel, maar je mist de afdaling en het oneffen pad, en een echt pad kost bij hetzelfde tempo ongeveer een tiende meer.';
// Rule A: short repeats on the treadmill miss almost nothing.
export const MISS_REPEATS_HOME = 'Je mist bijna niets: alleen het beetje dalen als je buiten terug naar beneden loopt.';
export const MISS_SMALL_HILL = 'Prima korte heuvels, maar elke klim en daling is maar 5 tot 15 m.';
type PlaceState = 'drive' | 'nearer' | 'home';
// Which rule decided: E pain, A repeats, B long run, C walk, D outdoor clock, K key hike (before
// the clock), 0 too short.
type PlaceRule = 'E' | 'A' | 'B' | 'C' | 'D' | 'K' | '0';
type PlaceNoneCause = 'flat' | 'start' | 'searching' | 'terrain' | 'height' | 'places' | 'fits';

export interface PlaceAdviceSpot {
  name: string;
  // One way in whole minutes; `travel` says drive or walk.
  minutes: number;
  travel: 'drive' | 'walk';
  point: RoutePoint;
  // From Trainingsplekken, or one of your saved places.
  spotId?: string;
  placeId?: string;
  // For an own place, the saved route that fits there.
  routeId?: string;
}

interface PlaceAdviceIndoor {
  // The treadmill on incline first; the StairMaster if nothing else works.
  main: 'treadmill';
  alternative: 'stairmaster';
  // The modalities of this training, when the template has them.
  mainKey?: string;
  alternativeKey?: string;
}

export type PlaceAdvice =
  | {
      kind: 'advice';
      state: PlaceState;
      rule: PlaceRule;
      spot?: PlaceAdviceSpot;
      indoor?: PlaceAdviceIndoor;
      miss?: string;
      reason: string;
      // A key hike: the dress rehearsal or first time at trek weight.
      key?: KeyHike;
      // Only for rule 0 when another rule wanted outdoors: from this length (minutes, rounded up
      // to 5) driving to `spot` pays. The longer proposal reads it.
      pays?: { minutes: number; spot: PlaceAdviceSpot };
    }
  | { kind: 'none'; cause: Exclude<PlaceNoneCause, 'fits'> }
  | { kind: 'none'; cause: 'fits'; ascentM: number; askedM: number };

// The loop from your start point (the chosen one of the search).
export type PlaceLoopState =
  | { status: 'searching' }
  | { status: 'failed' }
  // Missing `ascentM` means the height of the loop is unknown.
  | { status: 'found'; ascentM?: number };

export interface PlaceAdviceInput {
  template: SessionTemplate;
  // Training day and today, both YYYY-MM-DD.
  date: string;
  today: string;
  // Duration in minutes (ladder step or template).
  minutes: number;
  // The target of the loop.
  target: RouteTarget;
  // The chosen modality, if any (walking up and down a hill is a hill training).
  modalityKey?: string;
  // The chosen start; without one there is no advice, never a silently assumed "Thuis".
  start: RoutePoint | undefined;
  loop: PlaceLoopState;
  // Raw settings: drive time to hills and when the app advises the drive.
  driveLimit?: unknown;
  driveFactor?: unknown;
  // Your own places and the open ones.
  spots: readonly TrainingSpot[];
  // Not every place could be read. A place that is there still counts; that there is none is then not known.
  spotsIncomplete?: boolean;
  // Your saved places and routes.
  saved?: { places: readonly Place[]; routes: readonly SavedRoute[] };
  logs?: readonly SessionLog[];
  // The first day of the trek for rule D. Without it there is no mountain goal, and only rules A
  // and B apply.
  tripDate?: string;
  // The goal is a trail or hilly race (rule B).
  hillyRaceGoal?: boolean;
  // To find "the next one": planning and templates. Without them this training counts as first.
  sessionId?: string;
  plannedSessions?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
  // For the key hike: the pack ladder and pack goal.
  program?: Program | null;
}

const carries = (t: SessionTemplate, role: 'hills' | 'descent') => hasRole(t, role) || defaultRolesOf(t.id).includes(role);
const isStairSpot = (s: TrainingSpot) => s.stairs === true || /^Trap\b/.test(s.kind) || /met trap/.test(s.kind) || (s.uses.includes('trap') && !s.uses.includes('lange tocht') && (s.climbM ?? 0) < DRIVE_CLIMB_M);
// A real descent is outdoors on a path: no stairs, treadmill, StairMaster or other indoor way,
// even if the log has a descent.
function outdoorOnPath(l: SessionLog): boolean {
  if (l.templateId === 'tpl_stairs_down') return false;
  for (const d of [l.outdoorData, l.cardioData]) {
    if (!d) continue;
    if (d.environment === 'treadmill' || d.estimatedElevation) return false;
    if (/stair/.test(String(d.modality ?? ''))) return false;
    const way = findModalityByKey(d.modality);
    if (way && way.environment !== 'outdoor') return false;
  }
  return true;
}

type Kind = 'repeats' | 'long' | 'walk';

const optional = <K extends string>(key: K, value: string | undefined) => (value === undefined ? {} : ({ [key]: value } as Record<K, string>));

// Which rule: A for repeats, B for a run with climb, C for a walk.
function kindOf(template: SessionTemplate, target: RouteTarget, modalityKey: string | undefined): Kind | undefined {
  if (askedAscent(target) < MIN_ASCENT_TARGET_M) return undefined;
  // Walking up and down a hill is a hill training, also in a walk template: repeats first.
  if (target.hillRepeats === true || hillRepeatsFor(template, modalityKey)) return 'repeats';
  // Only running and walking: a bike ride with climb is no walk and gets no place rule.
  const sport = templateSport(template);
  if (walkKind(template) === 'walk' || sport === 'hiking') return 'walk';
  return sport === 'running' ? 'long' : undefined;
}

// A place from the list or a saved one, with travel time from the start.
function travelTo(start: RoutePoint, point: RoutePoint): { minutes: number; travel: 'drive' | 'walk' } {
  const straight = straightKm(start, point);
  return roadKm(straight) <= WALKABLE_ROAD_KM ? { minutes: Math.max(1, walkMinutes(straight)), travel: 'walk' } : { minutes: Math.max(1, driveMinutes(straight)), travel: 'drive' };
}

const withinLimit = (t: { minutes: number; travel: 'drive' | 'walk' }, limit: number | undefined) => t.travel === 'walk' || limit === undefined || (limit > 0 && t.minutes <= limit);

const byNearest = (a: PlaceAdviceSpot, b: PlaceAdviceSpot) => (a.travel === b.travel ? 0 : a.travel === 'walk' ? -1 : 1) || a.minutes - b.minutes || a.name.localeCompare(b.name, 'nl') || (a.spotId ?? a.placeId ?? '').localeCompare(b.spotId ?? b.placeId ?? '');

function spotOf(start: RoutePoint, s: TrainingSpot): PlaceAdviceSpot {
  return { name: s.name, ...travelTo(start, s), point: { lat: s.lat, lon: s.lon }, spotId: s.id };
}

// Real hills worth a drive: no stairs, but long descents or a long trip.
function driveSpots(input: PlaceAdviceInput, start: RoutePoint, limit: number | undefined): PlaceAdviceSpot[] {
  const out = input.spots
    .filter((s) => !isStairSpot(s) && s.uses.includes('bergaf') && ((s.climbM ?? 0) >= DRIVE_CLIMB_M || s.uses.includes('lange tocht')))
    .map((s) => spotOf(start, s))
    .filter((s) => s.travel === 'drive' && withinLimit(s, limit));
  if (input.saved) {
    const need = placeNeed(input.template, input.target, input.minutes);
    const here = input.loop.status === 'found' && input.loop.ascentM !== undefined ? { ascentM: input.loop.ascentM } : {};
    const own = suggestPlace(need, input.saved.places, input.saved.routes, start, Number.POSITIVE_INFINITY, here, input.logs);
    if (own) {
      const point = { lat: own.place.lat, lon: own.place.lon };
      const t = travelTo(start, point);
      if (t.travel === 'drive' && withinLimit(t, limit)) out.push({ name: own.place.name, ...t, point, placeId: own.place.id, routeId: own.route.id });
    }
  }
  return out.sort(byNearest);
}

interface NearerHill { spot: PlaceAdviceSpot; climbM: number }

// A closer hill: a slope of known height, walking or at most a quarter hour drive. Nearest first.
function nearerSpots(input: PlaceAdviceInput, start: RoutePoint, limit: number | undefined): NearerHill[] {
  const cap = Math.min(NEARER_MAX_MIN, limit ?? NEARER_MAX_MIN);
  return input.spots
    .filter((s) => !isStairSpot(s) && (s.climbM ?? 0) >= MIN_CLIMB_M && (s.uses.includes('bergop') || s.uses.includes('heuvelintervallen')))
    .map((s) => ({ spot: spotOf(start, s), climbM: s.climbM ?? 0 }))
    .filter(({ spot }) => spot.travel === 'walk' || (cap > 0 && spot.minutes <= cap))
    .sort((a, b) => byNearest(a.spot, b.spot));
}

function indoorOf(template: SessionTemplate): PlaceAdviceIndoor {
  const ways = getModalities(template.id) ?? [];
  const main = ways.find((m) => m.environment === 'treadmill' && m.fields?.inclinePercent);
  const alt = ways.find((m) => /stair/.test(m.key) && m.environment === 'indoor');
  return { main: 'treadmill', alternative: 'stairmaster', ...(main ? { mainKey: main.key } : {}), ...(alt ? { alternativeKey: alt.key } : {}) };
}

// Rule E: logged pain of 3 or more (or worse on the way, or on the bone) somewhere descending
// loads.
function descentPain(logs: readonly SessionLog[], today: string): string | undefined {
  return recentPain(logs, today, DESCENT_PAIN_AREAS)[0];
}

// Running on the flat loads the whole leg, hip and thigh included.
export function runningPain(logs: readonly SessionLog[], today: string): boolean {
  return recentPain(logs, today, LEG_AREAS).length > 0;
}

// The areas with logged pain that counts, in the order of the list.
function recentPain(logs: readonly SessionLog[], today: string, list: readonly string[]): string[] {
  const from = addDays(today, -PAIN_DAYS);
  const areas = new Set<string>();
  for (const l of logs) {
    if (l.completedDate < from || l.completedDate > today) continue;
    for (const p of significantPain(l)) if (list.includes(p.area)) areas.add(p.area);
  }
  return [...areas].sort((a, b) => list.indexOf(a) - list.indexOf(b));
}

export type OutdoorClock =
  // No trek, or the trek is past.
  | { phase: 'none' }
  | { phase: 'taper'; daysToTrip: number }
  | { phase: 'far' | 'mid' | 'near'; daysToTrip: number; termDays: number; lastDescent?: string; expired: boolean };

// The last real descent comes from your logs: outdoors, at least REAL_DESCENT_M, never stairs.
function lastRealDescent(logs: readonly SessionLog[], before: string): string | undefined {
  let last: string | undefined;
  for (const l of logs) {
    if (l.completedDate >= before || !outdoorOnPath(l) || descentOf(l) < REAL_DESCENT_M) continue;
    if (!last || l.completedDate > last) last = l.completedDate;
  }
  return last;
}

export function outdoorClock(input: { date: string; tripDate?: string; logs?: readonly SessionLog[] }): OutdoorClock {
  if (!input.tripDate) return { phase: 'none' };
  const daysToTrip = daysBetween(input.date, input.tripDate);
  if (daysToTrip < 0) return { phase: 'none' };
  if (daysToTrip <= CLOCK_TAPER_DAYS) return { phase: 'taper', daysToTrip };
  const phase = daysToTrip > CLOCK_FAR_DAYS ? 'far' : daysToTrip > CLOCK_MID_DAYS ? 'mid' : 'near';
  const termDays = phase === 'far' ? CLOCK_TERM_FAR : phase === 'mid' ? CLOCK_TERM_MID : CLOCK_TERM_NEAR;
  const lastDescent = lastRealDescent(input.logs ?? [], input.date);
  const expired = !lastDescent || daysBetween(lastDescent, input.date) > termDays;
  return { phase, daysToTrip, termDays, ...(lastDescent ? { lastDescent } : {}), expired };
}

// Whether this is the first training that can reach the clock (a walk, or a run with descent
// over the ceiling, long enough for the drive). Skipped or logged ones do not count. Length as
// in Week (plannedMinutesOf).
function isFirstEligible(input: PlaceAdviceInput, factor: number, driveMin: number): boolean {
  const { sessionId, plannedSessions, templates } = input;
  if (!sessionId || !plannedSessions || !templates) return true;
  const own = plannedSessions.find((p) => p.id === sessionId);
  if (!own) return true;
  const done = new Set((input.logs ?? []).map((l) => l.plannedSessionId).filter(Boolean));
  for (const p of plannedSessions) {
    if (p.id === sessionId || p.status === 'skipped' || done.has(p.id)) continue;
    if (p.scheduledDate < input.today) continue;
    const earlier = p.scheduledDate < own.scheduledDate || (p.scheduledDate === own.scheduledDate && p.id < own.id);
    if (!earlier) continue;
    const t = templates.find((x) => x.id === p.templateId);
    if (!t) continue;
    const asked = Math.max(0, t.outdoorTarget?.targetElevationM ?? 0);
    const kind = walkKind(t) === 'walk' ? 'walk' : templateSport(t) === 'running' && !carries(t, 'hills') && asked > HOME_CEILING_M ? 'long' : undefined;
    if (kind && plannedMinutesOf(p, t, input.program) >= factor * driveMin) return false;
  }
  return true;
}

export function placeAdvice(input: PlaceAdviceInput): PlaceAdvice {
  const kind = kindOf(input.template, input.target, input.modalityKey);
  if (!kind) return { kind: 'none', cause: 'flat' };
  const start = input.start;
  if (!start) return { kind: 'none', cause: 'start' };
  if (input.loop.status === 'searching') return { kind: 'none', cause: 'searching' };
  if (input.loop.status === 'failed') return { kind: 'none', cause: 'terrain' };
  if (input.loop.ascentM === undefined || !Number.isFinite(input.loop.ascentM)) return { kind: 'none', cause: 'height' };
  const asked = Math.round(askedAscent(input.target));
  const here = Math.round(Math.max(0, input.loop.ascentM));
  if (here >= asked * SHORT_ASCENT) return { kind: 'none', cause: 'fits', ascentM: here, askedM: asked };

  const limit = driveLimitMinutes(resolveDriveLimit(input.driveLimit));
  const factorSetting = resolveDriveFactor(input.driveFactor);
  const minutes = Math.max(0, Math.round(input.minutes));
  const logs = input.logs ?? [];
  const nearer = nearerSpots(input, start, limit);
  const indoor = indoorOf(input.template);
  const facts = { asked, here, minutes };

  // Do not drive: a closer hill if any, else home. With pain (rule E) no drive at all, only a
  // hill within walking distance. A small hill goes behind a larger one, except where more descent is
  // not wanted: with pain, short repeats and the taper.
  const larger = nearer.find((h) => h.climbM > SMALL_HILL_M) ?? nearer[0];
  const stay = (rule: PlaceRule, why: string, hill: NearerHill | null | undefined = larger): PlaceAdvice => {
    const near = hill?.spot;
    // Pain keeps its advice: the treadmill is always right then. Any other rule stays silent, also a training that is too
    // short for the drive: a nearer hill may be in the part that was not read.
    if (!near && input.spotsIncomplete && rule !== 'E') return { kind: 'none', cause: 'places' };
    return near
      ? { kind: 'advice', state: 'nearer', rule, spot: near, ...optional('miss', missNearer(input, near)), reason: `${why} ${nearerReason(near)}` }
      : { kind: 'advice', state: 'home', rule, indoor, miss: rule === 'A' ? MISS_REPEATS_HOME : MISS_TREADMILL, reason: `${why} ${homeReason(facts)}` };
  };

  // Rule E: pain.
  const pain = descentPain(logs, input.today);
  if (pain) return stay('E', `Je logde pijn in je ${pain.toLowerCase()}; met pijn adviseert de app geen rit voor de afdaling.`, nearer.find((h) => h.spot.travel === 'walk') ?? null);

  // Rule A: short hill repeats, never drive.
  if (kind === 'repeats') return stay('A', `Korte herhalingen vragen ${asked} m op een korte helling, en dat kan dichtbij.`, nearer[0] ?? null);

  // What would justify the drive? B: descent above the ceiling and (the clock or a hilly goal).
  // C: descent above the ceiling or the clock. Without a mountain goal no clock runs.
  const clock = outdoorClock({ date: input.date, tripDate: input.tripDate, logs });
  const overCeiling = asked > HOME_CEILING_M;
  const rule: PlaceRule = kind === 'long' ? 'B' : 'C';
  // A key hike goes before the outdoor clock and is worth the drive even under the ceiling.
  // Pain, the taper and rule 0 go first.
  const key = kind === 'walk'
    ? keyHikeOf({ template: input.template, date: input.date, today: input.today, minutes, ...(input.tripDate ? { tripDate: input.tripDate } : {}), program: input.program, logs, ...(input.sessionId ? { sessionId: input.sessionId } : {}), ...(input.plannedSessions ? { plannedSessions: input.plannedSessions } : {}), ...(input.templates ? { templates: input.templates } : {}) })
    : undefined;
  if (clock.phase === 'taper') return stay('D', `Je tocht begint over ${clock.daysToTrip} ${clock.daysToTrip === 1 ? 'dag' : 'dagen'}: nu geen nieuwe of grotere afdaling.`, nearer[0] ?? null);
  const clockDue = clock.phase !== 'none' && clock.expired;
  const wanted = key ? true : rule === 'B' ? overCeiling && (clockDue || input.hillyRaceGoal === true) : overCeiling || clockDue;
  if (!wanted) {
    if (!overCeiling) return stay(rule, `${asked} m daling haal je thuis, onder het plafond van ${HOME_CEILING_M} m.`);
    return stay(rule, `Een duurloop is de rit waard als je tocht een echte afdaling vraagt, of als je doel een trail is.`);
  }

  // A real hill you can walk to goes before any drive. A key hike keeps its drive: it tests a real trip.
  const walkable = nearer.find((h) => h.spot.travel === 'walk' && h.climbM >= DRIVE_CLIMB_M);
  const drive = driveSpots(input, start, limit)[0];
  if (walkable && (!key || !drive)) return stay(rule, placesText.walkableHill, walkable);

  // Rule 0: driving pays only when the training lasts at least the factor times the one way
  // drive.
  if (!drive) return stay(rule, input.spotsIncomplete ? placesText.notAllLoaded : `Binnen je rijtijd ligt geen echte heuvel.`);
  if (factorSetting === 'never') return stay('0', `Je koos dat de app nooit een rit adviseert.`);
  // One number, the length from which the drive pays, rounded up to 5. The rule switches on it
  // and the sentences name it, so the app never says "vanaf 75" for a 73 minute drive case.
  const from = Math.ceil((factorSetting * drive.minutes) / 5) * 5;
  if (minutes < from) {
    const short = stay('0', `${minutes} minuten training is te kort voor ${drive.minutes} ${plural(drive.minutes, 'minuut', 'minuten')} rijden: de rit loont vanaf ${from} minuten.`);
    return short.kind === 'advice' ? { ...short, ...(key ? { key } : {}), pays: { minutes: from, spot: drive } } : short;
  }
  // The clock goes to the next training that reaches it.
  if (clockDue && !key && !(rule === 'C' && overCeiling) && !(rule === 'B' && input.hillyRaceGoal) && !isFirstEligible(input, factorSetting, drive.minutes)) {
    return stay('D', `Een eerdere training haalt je echte afdaling al.`);
  }
  const why = key ? keyReason(key) : clock.phase !== 'none' && clock.expired
    ? clock.lastDescent
      ? `Je laatste echte afdaling was ${daysBetween(clock.lastDescent, input.date)} dagen geleden; voor je tocht hoort er één per ${clock.termDays} dagen.`
      : `Je logs hebben nog geen echte afdaling van ${REAL_DESCENT_M} m; voor je tocht hoort er één per ${clock.termDays} dagen.`
    : `${asked} m daling is meer dan de ${HOME_CEILING_M} m die je thuis haalt.`;
  return { kind: 'advice', state: 'drive', rule: key ? 'K' : clockDue ? 'D' : rule, spot: drive, ...(key ? { key } : {}), reason: `${why} ${minutes} minuten loont ${drive.minutes} minuten rijden.` };
}

// The reason of a key hike, the fact first; also used in "Langer en rijd".
export function keyReason(key: KeyHike): string {
  return key.kind === 'rehearsal'
    ? 'Dit is je generale repetitie: je test je spullen, je eten en je tempo op een echt pad.'
    : `Dit is je eerste tocht met je tochtgewicht van ${formatNumberNL(key.tripPackKg, 1)} kg: test je rugzak op een echt pad.`;
}

// A small hill (at most 15 m per climb) misses the long climb and descent; a bigger one nearby
// only misses length.
function missNearer(input: PlaceAdviceInput, spot: PlaceAdviceSpot): string | undefined {
  const s = input.spots.find((x) => x.id === spot.spotId);
  return s && (s.climbM ?? 0) <= SMALL_HILL_M ? MISS_SMALL_HILL : undefined;
}

const nearerReason = (s: PlaceAdviceSpot) => `${s.name} ligt op ${s.minutes} ${plural(s.minutes, 'minuut', 'minuten')} ${s.travel === 'walk' ? 'lopen' : 'rijden'}.`;
const homeReason = (f: { asked: number; here: number }) => `Je route haalt hier ${f.here} van je ${f.asked} hoogtemeters; de loopband op helling haalt ze wel.`;

export interface PlaceAdviceText {
  // The main sentence, the fact first.
  line: string;
  // Dimmed below it: what you miss.
  miss?: string;
  // Behind the info button: why, with the numbers.
  reason?: string;
}

const tripText = (s: PlaceAdviceSpot) => `${s.minutes} ${plural(s.minutes, 'minuut', 'minuten')} ${s.travel === 'walk' ? 'lopen' : 'rijden'}`;

export function placeAdviceText(advice: PlaceAdvice): PlaceAdviceText | undefined {
  if (advice.kind === 'none') {
    switch (advice.cause) {
      case 'flat':
        return undefined;
      case 'start':
        return { line: 'Kies eerst waar je begint. Dan zegt de app waar je dit het beste doet.' };
      case 'searching':
        return { line: 'Een route zoeken vanaf je plek.' };
      case 'terrain':
        return { line: 'De kaart antwoordde niet, dus geen advies over heuvels.' };
      case 'places':
        return { line: placesText.adviceUnread };
      case 'height':
        return { line: 'Hoogte van de route onbekend, dus geen advies over heuvels.' };
      case 'fits':
        return { line: `Doe het hier: je route haalt ${formatNumberNL(advice.ascentM, 0)} m, je training vraagt ${formatNumberNL(advice.askedM, 0)}.` };
    }
  }
  const miss = advice.miss ? { miss: advice.miss } : {};
  if (advice.state === 'drive' && advice.spot) return { line: `Rijden waard: ${advice.spot.name}, ${tripText(advice.spot)}.`, ...miss, reason: advice.reason };
  if (advice.state === 'nearer' && advice.spot) return { line: `Een heuvel dichterbij: ${advice.spot.name}, ${tripText(advice.spot)}.`, ...miss, reason: advice.reason };
  return { line: 'Doe het thuis: loopband op helling, of anders de StairMaster.', ...miss, reason: advice.reason };
}
