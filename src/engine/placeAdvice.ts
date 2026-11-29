// ASCEND: de plekregel (I-173). Per heuveltraining, lange duurloop of wandeling met hoogtemeters één advies:
// rijden naar echte heuvels, een heuvel dichterbij, of thuis. Puur en deterministisch: geen React, geen
// netwerk, geen klok (vandaag komt binnen). Plant niets, bewaart niets en verandert nooit een training of een
// doel; wat de planning zou veranderen is een voorstel met Akkoord, en dat maakt deze module niet.
// Onderzoek: docs/onderzoek/Echte heuvels of thuis.md (hoofdstuk 4 de regel, hoofdstuk 5 het gemis).
// Ontwerp: docs/visie/Ontwerp advies eerst.md, deel A.
//
// API
//   placeAdvice(input: PlaceAdviceInput): PlaceAdvice
//     Eén advies of geen advies met de oorzaak. Twee keer dezelfde invoer geeft twee keer hetzelfde.
//     - { kind: 'advice', stand: 'drive' | 'nearer' | 'home', rule, spot?, indoor?, miss?, reason }
//       drive:  echte heuvels; `spot` met naam en rijtijd (enkele reis, minuten).
//       nearer: een heuvel dichterbij, hoogstens NEARER_MAX_MIN rijden of lopend; `spot` erbij.
//       home:   binnen; `indoor` zegt eerst de loopband op helling, de StairMaster als alternatief.
//       `miss`: wat je laat liggen, één zin uit hoofdstuk 5, of niets. `reason`: hoogstens ongeveer 40 woorden.
//     - { kind: 'none', cause }: 'flat' (geen hoogtemeters, geen wandeling), 'start' (geen startpunt),
//       'searching' (de lus wordt nog gezocht), 'terrain' (de kaart antwoordde niet), 'height' (de hoogte van
//       de lus ontbrak), 'fits' (de lus vanaf je start haalt het al; met de getallen).
//   placeAdviceText(advice: PlaceAdvice): PlaceAdviceText | undefined
//     De hoofdzin, het gemis en de reden, al opgemaakt; niets bij 'flat'.
//   resolveDriveFactor(raw: unknown): DriveFactorSetting      de instelling Wanneer adviseert de app de rit
//   outdoorClock(input): OutdoorClock                         regel D los, voor wie de termijn wil tonen
//
// Volgorde (hoofdstuk 4): eerst regel E (pijn), dan de soort training (A herhalingen, B duurloop, C wandeling),
// dan regel D (de buitenklok), dan regel 0 (rijden loont alleen bij een lange training).

import type { RoutePoint, RouteTarget } from '../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Place, SavedRoute } from '../models/place';
import { TRAINING_SPOTS, type TrainingSpot } from '../data/trainingSpots';
import { findModalityByKey, getModalities } from '../data/modalities';
import { defaultRolesOf } from '../data/templateRoles';
import { addDays, daysBetween } from '../utils/dates';
import { formatNumberNL } from '../utils/number';
import { significantPain } from './pain';
import { descentOf } from './standing';
import { placeNeed, suggestPlace } from './places';
import { MIN_ASCENT_TARGET_M, MIN_CLIMB_M, SHORT_ASCENT, askedAscent } from './routePlanner';
import { driveLimitMinutes, resolveDriveLimit } from './routeClimbPlan';
import { hillRepeatsFor, walkKind } from './routeTarget';
import { templateSport } from './sports';
import { hasRole } from './templateRoles';
import { WALKABLE_ROAD_KM, driveMinutes, roadKm, straightKm, walkMinutes } from './trainingSpots';
import { keyHikeOf, type KeyHike } from './keyHike';
import { plannedMinutesOf } from './substitutions';
import type { Program } from '../models/program';

// ---------- Constanten ----------

// Thuisplafond: zoveel daling haal je thuis redelijk in één training, met een trap of een dalende band in een
// kwartier tot een half uur (hoofdstuk 4, Begrippen). Bewust geen instelling (besluit I-173: één nieuwe
// instelling, de factor van regel 0); wie een hoog trappenhuis heeft, krijgt dat later als het gevraagd wordt.
export const HOME_CEILING_M = 150;
// Echte afdaling: een gelogde training buiten op een pad met minstens zoveel daling. Een trap telt niet.
export const REAL_DESCENT_M = 300;
// Een heuvel dichterbij: zo ver hoogstens rijden, enkele reis (ongeveer een kwartier).
export const NEARER_MAX_MIN = 15;
// Echte heuvels om naartoe te rijden: zoveel stijgen per klim, of een plek voor een lange tocht.
const DRIVE_CLIMB_M = 30;
// Regel E: zo ver terug telt een gelogde pijn (hetzelfde venster als engine/wellbeing.ts).
export const PAIN_DAYS = 14;
// De plekken waar dalen op drukt (data/bodyAreas.ts). De achillespees hoort bij de kuit.
export const DESCENT_PAIN_AREAS: readonly string[] = ['Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet'];

// Regel D, de buitenklok: de termijn per fase, in dagen tot de tocht. Meer dan 16 weken: geen eis, wel één
// echte afdaling per 6 weken om de bescherming niet te verliezen (Byrnes e.a. 1985).
export const CLOCK_FAR_DAYS = 112;
export const CLOCK_MID_DAYS = 56;
export const CLOCK_TERM_FAR = 42;
export const CLOCK_TERM_MID = 28;
export const CLOCK_TERM_NEAR = 14;
// De laatste 10 dagen: geen nieuwe of grotere afdaling (regel A9). De ruime kant van "7 tot 10 dagen".
export const CLOCK_TAPER_DAYS = 10;

// ---------- De instelling: Wanneer adviseert de app de rit (regel 0) ----------

export type DriveFactorSetting = 2 | 3 | 4 | 'never';
export const DRIVE_FACTOR_ADVICE: DriveFactorSetting = 3;
export const resolveDriveFactor = (raw: unknown): DriveFactorSetting => (raw === 2 || raw === 3 || raw === 4 || raw === 'never' ? raw : DRIVE_FACTOR_ADVICE);

// ---------- Wat het gemis is (hoofdstuk 5, letterlijk) ----------

export const MISS_TREADMILL = 'Bergop krijg je bijna dezelfde prikkel, maar je mist de afdaling en het oneffen pad, en een echt pad kost bij hetzelfde tempo ongeveer een tiende meer.';
export const MISS_STAIRMASTER = 'Goed voor je conditie en de klim, maar je daalt nul meter, en vaste treden leren je geen voetplaatsing.';
// Regel A (hoofdstuk 4): korte herhalingen op de band missen bijna niets.
export const MISS_REPEATS_HOME = 'Je mist bijna niets: alleen het beetje dalen als je buiten terug naar beneden loopt.';
export const MISS_SMALL_HILL = 'Prima korte heuvels, maar elke klim en daling is maar 5 tot 15 m.';
export const MISS_STAIRS = 'Echte remkracht voor je bovenbenen, maar met vaste treden en in korte stukken, dus geen lange daling en geen pad.';

// ---------- Typen ----------

export type PlaceStand = 'drive' | 'nearer' | 'home';
// Welke regel de doorslag gaf: E pijn, A herhalingen, B duurloop, C wandeling, D de buitenklok, K een sleuteltocht
// (engine/keyHike.ts, gaat voor de buitenklok), 0 te kort.
export type PlaceRule = 'E' | 'A' | 'B' | 'C' | 'D' | 'K' | '0';
export type PlaceNoneCause = 'flat' | 'start' | 'searching' | 'terrain' | 'height' | 'fits';

export interface PlaceAdviceSpot {
  name: string;
  // Enkele reis, in hele minuten; `travel` zegt of dat rijden of lopen is.
  minutes: number;
  travel: 'drive' | 'walk';
  point: RoutePoint;
  // Uit de gids Trainingsplekken, of een bewaarde plek van jezelf.
  spotId?: string;
  placeId?: string;
  // Bij een eigen plek: de bewaarde route die daar past (engine/places.ts#suggestPlace).
  routeId?: string;
}

export interface PlaceAdviceIndoor {
  // Eerst de loopband op helling; de StairMaster als het niet anders kan.
  main: 'treadmill';
  alternative: 'stairmaster';
  // De manieren van deze training (data/modalities.ts), als het sjabloon ze heeft.
  mainKey?: string;
  alternativeKey?: string;
}

export type PlaceAdvice =
  | {
      kind: 'advice';
      stand: PlaceStand;
      rule: PlaceRule;
      spot?: PlaceAdviceSpot;
      indoor?: PlaceAdviceIndoor;
      miss?: string;
      reason: string;
      // Een sleuteltocht (I-186): de generale repetitie of de eerste keer met het tochtgewicht.
      key?: KeyHike;
      // Alleen bij regel 0 als een andere regel buiten wilde: vanaf deze lengte (minuten, naar boven op 5) loont
      // de rit naar `spot`. Het voorstel Maak hem langer (engine/longerForDrive.ts) leest dit; de regel zelf
      // verandert niets aan de training.
      pays?: { minutes: number; spot: PlaceAdviceSpot };
    }
  | { kind: 'none'; cause: Exclude<PlaceNoneCause, 'fits'> }
  | { kind: 'none'; cause: 'fits'; ascentM: number; askedM: number };

// De stand van de lus vanaf je startpunt (de gekozen lus van de zoektocht).
export type PlaceLoopState =
  | { status: 'searching' }
  | { status: 'failed' }
  // `ascentM` ontbreekt: de hoogte van de lus is onbekend.
  | { status: 'found'; ascentM?: number };

export interface PlaceAdviceInput {
  template: SessionTemplate;
  // De dag van de training, en vandaag (beide JJJJ-MM-DD).
  date: string;
  today: string;
  // Hoe lang de training duurt, in minuten (de stap van de ladder of het sjabloon).
  minutes: number;
  // Het doel van de lus (engine/routeTarget.ts#routeTarget).
  target: RouteTarget;
  // De gekozen manier van deze training, als die er is (heuvel op en af wandelen is een heuveltraining).
  modalityKey?: string;
  // Het gekozen startpunt; zonder startpunt is er geen advies. Nooit een stil aangenomen Thuis.
  start: RoutePoint | undefined;
  loop: PlaceLoopState;
  // De instellingen, ruw: Rijtijd naar heuvels (routeDriveMinutes) en Wanneer adviseert de app de rit.
  driveLimit?: unknown;
  driveFactor?: unknown;
  // De gids; standaard TRAINING_SPOTS. Tests geven nagemaakte plekken.
  spots?: readonly TrainingSpot[];
  // Je bewaarde plekken en routes (engine/places.ts#suggestPlace).
  saved?: { places: readonly Place[]; routes: readonly SavedRoute[] };
  logs?: readonly SessionLog[];
  // Regel D: de eerste dag van de tocht (engine/descentClock.ts#descentClockContext geeft de tochten). Zonder:
  // geen bergdoel, dan gelden alleen regel A en B.
  tripDate?: string;
  // Het doel is een trail of een heuvelachtige wedstrijd (regel B, punt 2).
  hillyRaceGoal?: boolean;
  // Voor "de eerstvolgende": de planning en de sjablonen. Zonder telt deze training als de eerste.
  sessionId?: string;
  plannedSessions?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
  // Het programma, voor de sleuteltocht: de rugzakladder en het rugzakdoel (engine/keyHike.ts).
  program?: Program | null;
}

// ---------- Hulp ----------

const carries = (t: SessionTemplate, role: 'hills' | 'descent') => hasRole(t, role) || defaultRolesOf(t.id).includes(role);
const isStairSpot = (s: TrainingSpot) => /^Trap\b/.test(s.kind) || /met trap/.test(s.kind) || (s.uses.includes('trap') && !s.uses.includes('lange tocht') && (s.climbM ?? 0) < DRIVE_CLIMB_M);
// Een echte afdaling is buiten op een pad: geen trap, geen loopband, geen StairMaster en geen andere binnenmanier,
// ook niet als het log een daling (elevationLossM) heeft.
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

// Welke regel: A voor herhalingen, B voor een loop met hoogtemeters, C voor een wandeling.
function kindOf(template: SessionTemplate, target: RouteTarget, modalityKey: string | undefined): Kind | undefined {
  if (askedAscent(target) < MIN_ASCENT_TARGET_M) return undefined;
  // Heuvel op en af wandelen is een heuveltraining, ook in een wandelsjabloon: eerst de herhalingen.
  if (target.hillRepeats === true || hillRepeatsFor(template, modalityKey)) return 'repeats';
  // Alleen lopen en wandelen: een fietstocht met hoogtemeters is geen wandeling en krijgt geen plekregel.
  const sport = templateSport(template);
  if (walkKind(template) === 'walk' || sport === 'hiking') return 'walk';
  return sport === 'running' ? 'long' : undefined;
}

// Een plek uit de gids of van jezelf, met zijn reistijd vanaf de start.
function travelTo(start: RoutePoint, point: RoutePoint): { minutes: number; travel: 'drive' | 'walk' } {
  const straight = straightKm(start, point);
  return roadKm(straight) <= WALKABLE_ROAD_KM ? { minutes: Math.max(1, walkMinutes(straight)), travel: 'walk' } : { minutes: Math.max(1, driveMinutes(straight)), travel: 'drive' };
}

const withinLimit = (t: { minutes: number; travel: 'drive' | 'walk' }, limit: number | undefined) => t.travel === 'walk' || limit === undefined || (limit > 0 && t.minutes <= limit);

const byNearest = (a: PlaceAdviceSpot, b: PlaceAdviceSpot) => (a.travel === b.travel ? 0 : a.travel === 'walk' ? -1 : 1) || a.minutes - b.minutes || a.name.localeCompare(b.name, 'nl') || (a.spotId ?? a.placeId ?? '').localeCompare(b.spotId ?? b.placeId ?? '');

function spotOf(start: RoutePoint, s: TrainingSpot): PlaceAdviceSpot {
  return { name: s.name, ...travelTo(start, s), point: { lat: s.lat, lon: s.lon }, spotId: s.id };
}

// Echte heuvels voor een rit: geen trap, wel lang dalen of een lange tocht.
function driveSpots(input: PlaceAdviceInput, start: RoutePoint, limit: number | undefined): PlaceAdviceSpot[] {
  const out = (input.spots ?? TRAINING_SPOTS)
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

// Een heuvel dichterbij: een helling met een bekende hoogte, lopend of hoogstens een kwartier rijden.
function nearerSpots(input: PlaceAdviceInput, start: RoutePoint, limit: number | undefined): PlaceAdviceSpot[] {
  const cap = Math.min(NEARER_MAX_MIN, limit ?? NEARER_MAX_MIN);
  return (input.spots ?? TRAINING_SPOTS)
    .filter((s) => !isStairSpot(s) && (s.climbM ?? 0) >= MIN_CLIMB_M && (s.uses.includes('bergop') || s.uses.includes('heuvelintervallen')))
    .map((s) => spotOf(start, s))
    .filter((s) => s.travel === 'walk' || (cap > 0 && s.minutes <= cap))
    .sort(byNearest);
}

function indoorOf(template: SessionTemplate): PlaceAdviceIndoor {
  const ways = getModalities(template.id) ?? [];
  const main = ways.find((m) => m.environment === 'treadmill' && m.fields?.inclinePercent);
  const alt = ways.find((m) => /stair/.test(m.key) && m.environment === 'indoor');
  return { main: 'treadmill', alternative: 'stairmaster', ...(main ? { mainKey: main.key } : {}), ...(alt ? { alternativeKey: alt.key } : {}) };
}

// Regel E: een gelogde pijn van 3 of meer (of erger onderweg, of op het bot) op een plek waar dalen op drukt.
function descentPain(logs: readonly SessionLog[], today: string): string | undefined {
  const from = addDays(today, -PAIN_DAYS);
  const areas = new Set<string>();
  for (const l of logs) {
    if (l.completedDate < from || l.completedDate > today) continue;
    for (const p of significantPain(l)) if (DESCENT_PAIN_AREAS.includes(p.area)) areas.add(p.area);
  }
  return [...areas].sort((a, b) => DESCENT_PAIN_AREAS.indexOf(a) - DESCENT_PAIN_AREAS.indexOf(b))[0];
}

// ---------- Regel D, de buitenklok ----------

export type OutdoorClock =
  | { phase: 'none' } // geen tocht, of de tocht is voorbij
  | { phase: 'taper'; daysToTrip: number }
  | { phase: 'far' | 'mid' | 'near'; daysToTrip: number; termDays: number; lastDescent?: string; expired: boolean };

// De laatste echte afdaling komt uit je logs: buiten, minstens REAL_DESCENT_M, nooit een trap. Niets opgeslagen.
export function lastRealDescent(logs: readonly SessionLog[], before: string): string | undefined {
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

// Is deze training de eerstvolgende die de klok kan halen (een wandeling, of een loop met daling boven het
// thuisplafond, lang genoeg voor de rit)? Een overgeslagen of al gelogde training telt niet. De lengte is die van Week
// (substitutions.ts#plannedMinutesOf): een rij die Langer en rijd al langer maakte telt met die lengte (I-195).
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

// ---------- De regel ----------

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
  const nearer = nearerSpots(input, start, limit)[0];
  const indoor = indoorOf(input.template);
  const facts = { asked, here, minutes };

  // Niet rijden: een heuvel dichterbij als die er is, anders thuis. Bij pijn (regel E) geen rit, ook geen korte:
  // alleen een heuvel op loopafstand. Bij korte herhalingen (regel A) mis je thuis bijna niets.
  const stay = (rule: PlaceRule, why: string): PlaceAdvice => {
    const near = rule === 'E' && nearer?.travel === 'drive' ? undefined : nearer;
    return near
      ? { kind: 'advice', stand: 'nearer', rule, spot: near, ...optional('miss', missNearer(input, near)), reason: `${why} ${nearerReason(near)}` }
      : { kind: 'advice', stand: 'home', rule, indoor, miss: rule === 'A' ? MISS_REPEATS_HOME : MISS_TREADMILL, reason: `${why} ${homeReason(facts)}` };
  };

  // Regel E: pijn.
  const pain = descentPain(logs, input.today);
  if (pain) return stay('E', `Je logde pijn in je ${pain.toLowerCase()}; met pijn adviseert de app geen rit voor de afdaling.`);

  // Regel A: korte heuvelherhalingen, nooit rijden.
  if (kind === 'repeats') return stay('A', `Korte herhalingen vragen ${asked} m op een korte helling, en dat kan dichtbij.`);

  // Wat zou de rit rechtvaardigen? B: daling boven het plafond en (de klok of een heuvelachtig doel). C: daling
  // boven het plafond of de klok. Zonder bergdoel loopt er geen klok (alleen de daling telt dan).
  const clock = outdoorClock({ date: input.date, tripDate: input.tripDate, logs });
  const overCeiling = asked > HOME_CEILING_M;
  const rule: PlaceRule = kind === 'long' ? 'B' : 'C';
  // Een sleuteltocht gaat voor de buitenklok: hij is de rit waard, ook onder het plafond en ook als een eerdere
  // training de klok al haalt. Pijn en de afbouw gaan er wel voor, regel 0 ook.
  const key = kind === 'walk'
    ? keyHikeOf({ template: input.template, date: input.date, today: input.today, minutes, ...(input.tripDate ? { tripDate: input.tripDate } : {}), program: input.program, logs, ...(input.sessionId ? { sessionId: input.sessionId } : {}), ...(input.plannedSessions ? { plannedSessions: input.plannedSessions } : {}), ...(input.templates ? { templates: input.templates } : {}) })
    : undefined;
  if (clock.phase === 'taper') return stay('D', `Je tocht begint over ${clock.daysToTrip} ${clock.daysToTrip === 1 ? 'dag' : 'dagen'}: nu geen nieuwe of grotere afdaling.`);
  const clockDue = clock.phase !== 'none' && clock.expired;
  const wanted = key ? true : rule === 'B' ? overCeiling && (clockDue || input.hillyRaceGoal === true) : overCeiling || clockDue;
  if (!wanted) {
    if (!overCeiling) return stay(rule, `${asked} m daling haal je thuis, onder het plafond van ${HOME_CEILING_M} m.`);
    return stay(rule, `Een duurloop is de rit waard als je tocht een echte afdaling vraagt, of als je doel een trail is.`);
  }

  // Regel 0: rijden loont alleen als de training minstens de factor keer de enkele rijtijd duurt.
  const drive = driveSpots(input, start, limit)[0];
  if (!drive) return stay(rule, `Binnen je rijtijd ligt geen echte heuvel.`);
  if (factorSetting === 'never') return stay('0', `Je koos dat de app nooit een rit adviseert.`);
  // Eén getal: de lengte waarop de rit loont, naar boven op 5. De regel schakelt erop, de zin en het voorstel Maak hem
  // langer noemen het; zo zegt de app nooit "vanaf 75" bij een rit van 73 minuten (Warden 29 november).
  const from = Math.ceil((factorSetting * drive.minutes) / 5) * 5;
  if (minutes < from) {
    const short = stay('0', `${minutes} minuten training is te kort voor ${drive.minutes} minuten rijden: de rit loont vanaf ${from} minuten.`);
    return short.kind === 'advice' ? { ...short, ...(key ? { key } : {}), pays: { minutes: from, spot: drive } } : short;
  }
  // De klok gaat naar de eerstvolgende training die hem haalt.
  if (clockDue && !key && !(rule === 'C' && overCeiling) && !(rule === 'B' && input.hillyRaceGoal) && !isFirstEligible(input, factorSetting, drive.minutes)) {
    return stay('D', `Een eerdere training haalt je echte afdaling al.`);
  }
  const why = key ? keyReason(key) : clock.phase !== 'none' && clock.expired
    ? clock.lastDescent
      ? `Je laatste echte afdaling was ${daysBetween(clock.lastDescent, input.date)} dagen geleden; voor je tocht hoort er één per ${clock.termDays} dagen.`
      : `Je logs hebben nog geen echte afdaling van ${REAL_DESCENT_M} m; voor je tocht hoort er één per ${clock.termDays} dagen.`
    : `${asked} m daling is meer dan de ${HOME_CEILING_M} m die je thuis haalt.`;
  return { kind: 'advice', stand: 'drive', rule: key ? 'K' : clockDue ? 'D' : rule, spot: drive, ...(key ? { key } : {}), reason: `${why} ${minutes} minuten loont ${drive.minutes} minuten rijden.` };
}

// De reden van een sleuteltocht, het droge feit eerst. Ook in het blok Langer en rijd (engine/longerForDrive.ts, I-193).
export function keyReason(key: KeyHike): string {
  return key.kind === 'rehearsal'
    ? 'Dit is je generale repetitie: je test je spullen, je eten en je tempo op een echt pad.'
    : `Dit is je eerste tocht met je tochtgewicht van ${formatNumberNL(key.tripPackKg, 1)} kg: test je rugzak op een echt pad.`;
}

// Een kleine heuvel (hoogstens 15 m per klim) mist de lange klim en daling; een grotere heuvel dichtbij mist
// alleen de lengte, en daar heeft hoofdstuk 5 geen zin voor.
function missNearer(input: PlaceAdviceInput, spot: PlaceAdviceSpot): string | undefined {
  const s = (input.spots ?? TRAINING_SPOTS).find((x) => x.id === spot.spotId);
  return s && (s.climbM ?? 0) <= 15 ? MISS_SMALL_HILL : undefined;
}

const nearerReason = (s: PlaceAdviceSpot) => `${s.name} ligt op ${s.minutes} minuten ${s.travel === 'walk' ? 'lopen' : 'rijden'}.`;
const homeReason = (f: { asked: number; here: number }) => `Je lus haalt hier ${f.here} van je ${f.asked} hoogtemeters; de loopband op helling haalt ze wel.`;

// ---------- De tekst ----------

export interface PlaceAdviceText {
  // De hoofdzin, het droge feit eerst.
  line: string;
  // Gedempt eronder: wat je laat liggen.
  miss?: string;
  // Achter de i: waarom, met de getallen.
  reason?: string;
}

const tripText = (s: PlaceAdviceSpot) => `${s.minutes} minuten ${s.travel === 'walk' ? 'lopen' : 'rijden'}`;

export function placeAdviceText(advice: PlaceAdvice): PlaceAdviceText | undefined {
  if (advice.kind === 'none') {
    switch (advice.cause) {
      case 'flat':
        return undefined;
      case 'start':
        return { line: 'Kies eerst waar je begint. Dan zegt de app waar je dit het beste doet.' };
      case 'searching':
        return { line: 'Een lus zoeken vanaf je plek.' };
      case 'terrain':
        return { line: 'De kaart antwoordde niet, dus geen advies over heuvels.' };
      case 'height':
        return { line: 'Hoogte van de lus onbekend, dus geen advies over heuvels.' };
      case 'fits':
        return { line: `Doe het hier: je lus haalt ${formatNumberNL(advice.ascentM, 0)} m, je training vraagt ${formatNumberNL(advice.askedM, 0)}.` };
    }
  }
  const miss = advice.miss ? { miss: advice.miss } : {};
  if (advice.stand === 'drive' && advice.spot) return { line: `Rijden waard: ${advice.spot.name}, ${tripText(advice.spot)}.`, ...miss, reason: advice.reason };
  if (advice.stand === 'nearer' && advice.spot) return { line: `Een heuvel dichterbij: ${advice.spot.name}, ${tripText(advice.spot)}.`, ...miss, reason: advice.reason };
  return { line: 'Doe het thuis: loopband op helling, of anders de StairMaster.', ...miss, reason: advice.reason };
}

// Het gemis van de StairMaster, voor wie het alternatief toont.
export const missOf = (indoor: 'treadmill' | 'stairmaster' | 'stairs'): string => (indoor === 'treadmill' ? MISS_TREADMILL : indoor === 'stairmaster' ? MISS_STAIRMASTER : MISS_STAIRS);
