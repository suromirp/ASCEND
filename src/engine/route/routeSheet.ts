// The pure part of the route sheet: state, order of parts, which loop lines are warnings
// (amber), and fixed map heights. No React or network; plans and stores nothing.

import type { RoutePoint, RouteProposal, RouteTarget } from '../../models/route';
import { loopRepeatedPieces, loopRepeatedShare } from './routeGeometry';
import type { TerrainFailure, TerrainServerFailure } from '../../models/nearbyTerrain';
import { formatNumberNL } from '../../utils/number';
import { runRouteText } from '../../text/runRoute';
import { askedRunMinutes, minutesText } from './planner/runTime';
import { BIG_ROAD_LEAD, LONGER_WALK_LEAD, ascentOverLead, ascentOverLine, deadEndLine, proposalTitle } from './planner/proposalText';
import { LOOP_FAR, LOOP_HALF, lengthOff, loopRepeatOf, withinLoopBand } from './planner/loopBand';
import { tooShort } from './planner/loopScore';
import type { WatchBrand } from '../integrations/watchBrand';
import { routeActionLine, type RouteFileLine, type RouteSendOutcome, type SendLine } from './routeSend';

// At most this many amber lines in one loop row.
export const MAX_WARN_LINES = 2;

// Map and searching state share this height so nothing jumps. Low enough that on a 360 px wide,
// 640 px high screen the chosen loop and main button stay visible.
export const ROUTE_MAP_HEIGHT = 'clamp(180px, 34vh, 340px)';
// The lower map in the Briefing, so map, loop and four boxes stay above the fold.
export const BRIEFING_MAP_HEIGHT = 'clamp(150px, 28vh, 240px)';

// Without a connection the line says so, not "try later".
export const OFFLINE_LINE = 'Je hebt geen verbinding. Zonder netwerk is er geen route.';
export const TIMEOUT_LINE = 'De routeplanner antwoordde niet op tijd. Probeer het later nog eens.';
export const TERRAIN_TIMEOUT_LINE = 'Heuvels en paden zoeken duurde te lang. Probeer het later nog eens.';
export const SEARCH_TIMEOUT_LINE = 'Lussen zoeken duurde te lang. Probeer het later nog eens.';

// The line when a search failed: offline, or which step was too slow. A location that was too
// slow is the question (`ask`).
export function searchFailLine(kind: 'offline' | 'timeout', step: 'terrain' | 'routes' | undefined, online: boolean): string {
  if (kind === 'offline' || !online) return OFFLINE_LINE;
  if (step === 'terrain') return TERRAIN_TIMEOUT_LINE;
  if (step === 'routes') return TIMEOUT_LINE;
  return SEARCH_TIMEOUT_LINE;
}
// Behind the i: how the map works.
export const MAP_HINT = 'De ring is de start. Tik op de kaart voor een ander startpunt: Start hier geldt alleen voor deze zoektocht. Bewaar als plek maakt er Thuis van; je routes bij Thuis blijven.';
export const PICK_HINT = 'De gekozen lus is groen, de andere blauwgrijs. Bij die lus staat wat er anders is. Tik erop om hem te kiezen.';

// Behind the i: adjusting, per segment and the bigger map.
export const ADJUST_HINT = 'Bijsturen geldt alleen voor deze lus; lukt het niet, dan blijft de lus zoals hij was.';

export const NO_PLACE_LINE = 'Kies eerst een plaats bij Instellingen, De app, Plaats. Daar begint de lus.';

export type RouteSheetStage =
  // No place set.
  | 'no-place'
  // Permission or start point still being read: an empty line of fixed height.
  | 'reading'
  // The first time: the first question.
  | 'first-question'
  // The location failed: ask where the loop starts; no search.
  | 'ask'
  | 'searching'
  | 'offline'
  | 'timeout'
  | 'plans';

export interface StageInput {
  hasPlace: boolean;
  consent: boolean | undefined;
  // Said yes and chose a start point.
  asked: boolean;
  savedKnown: boolean;
  // The location failed and nothing is chosen yet (engine/route/routeStart.ts#planStart, `ask`).
  ask?: boolean;
  search: 'busy' | { kind: 'offline' | 'timeout' | 'plans' };
}

export function routeSheetStage(i: StageInput): RouteSheetStage {
  if (!i.hasPlace) return 'no-place';
  if (i.consent === undefined) return 'reading';
  if (!i.asked) return 'first-question';
  if (!i.savedKnown) return 'reading';
  if (i.ask) return 'ask';
  if (i.search === 'busy') return 'searching';
  return i.search.kind;
}

// The parts under the header, top to bottom: the map (or its replacement), the loops as rows and
// the main button above the fold, then the rest. Nothing collapses. 'adjust': adjust and per
// segment. 'mapMissing': amber line with retry. With advice first (sheet behind "Groter"),
// 'advice' and 'another' replace the loop rows.
export type RouteSheetPart = 'advice' | 'another' | 'ask' | 'searching' | 'failure' | 'mapMissing' | 'map' | 'chosen' | 'adjust' | 'loops' | 'priority' | 'ascent' | 'plus' | 'found' | 'retry' | 'sources';

export function routeSheetParts(stage: RouteSheetStage, plans?: { anyOk: boolean; anyFailed: boolean; mapMissing?: boolean; priority?: boolean; ascent?: boolean; plus?: boolean; adviceFirst?: boolean }): RouteSheetPart[] {
  if (stage === 'ask') return ['ask'];
  if (stage === 'searching') return ['searching'];
  // The line and search again sit in a box where the map would be.
  if (stage === 'offline' || stage === 'timeout') return ['failure'];
  if (stage !== 'plans' || !plans) return [];
  // Advice first: line, map, main button, another choice, sources. With no usable loop the rows
  // with their reason and search again stay.
  if (plans.adviceFirst) {
    const head: RouteSheetPart[] = plans.mapMissing ? ['advice', 'mapMissing', 'map'] : ['advice', 'map'];
    // The "less ascent" proposal sits right under its reason.
    if (plans.ascent) head.splice(1, 0, 'ascent');
    if (!plans.anyOk) return [...head, 'loops', 'another', 'retry', 'sources'];
    return [...head, 'chosen', 'another', 'sources'];
  }
  // Map, rows (chosen one ticked), then the main button: title and facts of a loop are only in
  // its row.
  const parts: RouteSheetPart[] = plans.mapMissing ? ['mapMissing', 'map', 'loops'] : ['map', 'loops'];
  if (plans.priority) parts.push('priority');
  if (plans.ascent) parts.push('ascent');
  if (plans.plus) parts.push('plus');
  if (plans.anyOk) parts.push('chosen', 'adjust');
  parts.push('found');
  if (plans.anyFailed) parts.push('retry');
  parts.push('sources');
  return parts;
}

// A missing area map (OpenStreetMap hills and paths) is amber on top with retry, which fetches
// only the map and searches again. "Opnieuw zoeken" stays the word for the loops.
export const MAP_MISSING_LINE = 'Er is geen actuele kaart van de omgeving, dus de lussen zijn zonder heuvels gezocht. Probeer het opnieuw voor je een route kiest.';
export const MAP_FETCHING_LINE = 'De kaart ophalen.';
export const MAP_FAILED_LINE = 'De kaart kwam niet binnen. Probeer het later nog eens.';
export type MapRetryState = 'idle' | 'busy' | 'failed';

// Why the map did not arrive, per server tried, so the phone is the measurement.
const SERVER_WORD: Record<TerrainServerFailure['server'], string> = { main: 'kaartserver', spare: 'reserveserver' };
const seconds = (ms: number) => `${Math.max(1, Math.round(ms / 1000))} seconden`;
function tryText(t: TerrainServerFailure): string {
  if (t.kind === 'timeout') return `antwoordde niet binnen ${seconds(t.ms)}`;
  if (t.kind === 'network' || t.kind === 'offline') return 'was niet te bereiken';
  if (t.kind === 'unreadable') return 'gaf een onleesbaar antwoord';
  if (t.status === 429) return 'weigerde de vraag (status 429, te veel vragen)';
  if (t.status === 504) return 'weigerde de vraag (status 504, te druk)';
  return t.status !== undefined ? `weigerde de vraag (status ${t.status})` : 'weigerde de vraag';
}
function mapFailureLine(failure: TerrainFailure | undefined): string {
  if (!failure) return '';
  if (failure.gaveUpAfterS !== undefined) return `De kaart was er niet binnen ${failure.gaveUpAfterS} seconden en wordt nog opgehaald.`;
  if (failure.tries.length === 0) return '';
  if (failure.tries.some((t) => t.kind === 'offline')) return 'Je telefoon had geen netwerk.';
  const text = failure.tries.map((t) => `de ${SERVER_WORD[t.server]} ${tryText(t)}`).join(', ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

// `tries`: the attempt number. A second failure gives a different sentence so each retry visibly
// changes something.
const mapFailedAgainLine = (tries: number, reason = ''): string => `De kaart kwam weer niet binnen (poging ${tries}).${reason ? ` ${reason}` : ''} Probeer het later nog eens.`;
export function mapRetryLine(state: MapRetryState, tries = 1, failure?: TerrainFailure): string {
  const reason = mapFailureLine(failure);
  if (state === 'busy') return MAP_FETCHING_LINE;
  if (state === 'failed') return tries > 1 ? mapFailedAgainLine(tries, reason) : reason ? `De kaart kwam niet binnen. ${reason} Probeer het later nog eens.` : MAP_FAILED_LINE;
  return reason ? `Er is geen actuele kaart van de omgeving, dus de lussen zijn zonder heuvels gezocht. ${reason} Probeer het opnieuw voor je een route kiest.` : MAP_MISSING_LINE;
}
// Only when the area map is really missing, not merely old.
export const mapMissing = (plans: { map?: 'none' | 'old' } | undefined): boolean => plans?.map === 'none';

// Shown when the phone cannot draw the map; loops are then text in the rows.
export function mapFallbackLine(kind: 'unsupported' | 'failed', hasRoutes: boolean): string {
  const first = kind === 'unsupported' ? 'Deze telefoon kan de kaart niet tekenen.' : 'De kaart kon niet laden.';
  return hasRoutes ? `${first} De lussen staan hieronder.` : first;
}

// A loop's lines split into warnings (amber) and explanation. The sentences come from
// planner/proposalText.ts.
export function loopLines(p: RouteProposal, target: RouteTarget, notes: string[]): { warn: string[]; info: string[] } {
  const short = tooShort(p, target) ? `${formatNumberNL(Math.round(p.distanceM / 100) / 10, 1)} km, korter dan` : undefined;
  const high = ascentOverLine(p, target) ? ascentOverLead(p) : undefined;
  const spur = deadEndLine(p);
  const warn: string[] = [];
  const info: string[] = [];
  for (const note of notes) {
    // Too short, the loop notice, big road and a too long walk are amber, at most
    // MAX_WARN_LINES; the rest goes to explanation. Big road goes first: it is about safety and
    // never drops.
    const isWarn = (p.notice && note === p.notice) || (short && note.startsWith(short)) || (high && note.startsWith(high)) || (spur && note === spur) || note.startsWith(BIG_ROAD_LEAD) || note.startsWith(LONGER_WALK_LEAD) || note.startsWith(runRouteText.loopTime);
    if (isWarn) warn.push(note);
    else info.push(note);
  }
  const ordered = [...warn.filter((n) => n.startsWith(BIG_ROAD_LEAD)), ...warn.filter((n) => !n.startsWith(BIG_ROAD_LEAD))];
  return { warn: ordered.slice(0, MAX_WARN_LINES), info: [...ordered.slice(MAX_WARN_LINES), ...info] };
}

// One number beside a round loop, amber: the share walked twice outside the approach, else the
// length difference outside the band. Repeat wins.

// Computed once per line; the line does not change while the loop stands.
const shapes = new WeakMap<RoutePoint[], { share: number; pieces: RoutePoint[][] }>();
export function loopShapeOf(p: Pick<RouteProposal, 'style' | 'points'>): { share: number; pieces: RoutePoint[][] } {
  if (p.style !== 'adventure') return { share: 0, pieces: [] };
  const known = shapes.get(p.points);
  if (known) return known;
  const share = loopRepeatedShare(p.points);
  const shape = { share, pieces: share > 0 ? loopRepeatedPieces(p.points) : [] };
  shapes.set(p.points, shape);
  return shape;
}

// Repeated share as whole percent; under half a percent is 0.
export const repeatPercent = (p: Pick<RouteProposal, 'style' | 'points'>): number => Math.round(loopShapeOf(p).share * 100);

// The number or nothing. A walk and a run on time say it in time, so only repeats there.
export function loopMark(p: RouteProposal, target: RouteTarget): { kind: 'repeat' | 'length'; text: string } | undefined {
  if (p.style !== 'adventure') return undefined;
  const share = repeatPercent(p);
  if (share >= 1) return { kind: 'repeat', text: `${formatNumberNL(share, 0)}% dubbel` };
  if (target.minutes !== undefined || askedRunMinutes(target) !== undefined || withinLoopBand(p, target)) return undefined;
  const diff = p.distanceM - target.distanceKm * 1000;
  const size = Math.round(Math.abs(diff) / 100) / 10;
  if (size === 0) return undefined;
  // A real minus sign (U+2212), not a dash.
  return { kind: 'length', text: `${diff > 0 ? '+' : '\u2212'}${size.toFixed(1).replace('.', ',')} km` };
}

// A round loop is clean without a branch and within the repeat setting.
export const loopIsClean = (p: RouteProposal, target: RouteTarget): boolean =>
  p.style !== 'adventure' || ((p.deadEnds ?? 0) === 0 && loopShapeOf(p).share <= loopRepeatOf(target) + 1e-9);
// More than LOOP_FAR off: no round loop; out and back becomes the proposal, with a button.
export const loopTooFar = (p: RouteProposal, target: RouteTarget): boolean => p.style === 'adventure' && target.minutes === undefined && lengthOff(p, target) > LOOP_FAR;
// Without a clean round loop, offer out and back below. More than LOOP_FAR off or mostly
// repeated gets a line; else the number says enough. A button, never a silent swap.
export function loopFallback(p: RouteProposal, target: RouteTarget, simpleOk: boolean): { line?: string } | undefined {
  if (p.style !== 'adventure' || !simpleOk) return undefined;
  if (loopTooFar(p, target) || loopShapeOf(p).share > LOOP_HALF) return { line: noLoopLine(target) };
  return loopIsClean(p, target) ? undefined : {};
}
// The repeat share counts the second pass: a line half there-and-back has a quarter repeated.
export function noLoopLine(target: Pick<RouteTarget, 'distanceKm' | 'run'>): string {
  const minutes = askedRunMinutes(target);
  return runRouteText.noLoop(minutes === undefined ? `${formatNumberNL(target.distanceKm, Number.isInteger(target.distanceKm) ? 0 : 1)} km` : minutesText(minutes));
}

// Picking another loop: a 150 ms transition in full motion, instant otherwise.
export const pickTransition = (motion: 'full' | 'calm' | 'off'): string =>
  motion === 'full' ? 'border-color 150ms ease-out, background-color 150ms ease-out' : 'none';

// Under the main button only the outcome of a tap. The Garmin steps are behind the i.
export function routeOutcomeLine(hasSender: boolean, done?: { send: RouteSendOutcome } | { file: RouteFileLine }, brand?: WatchBrand): SendLine | undefined {
  if (!done) return undefined;
  if ('file' in done && done.file.ok) {
    return { text: done.file.where === 'folder' ? `Opgeslagen als ${done.file.name} in ${done.file.label}.` : `Gedownload als ${done.file.name}.`, warn: false };
  }
  return routeActionLine(hasSender, done, brand);
}

// Room below a page with a fixed button: its height plus margin; 128 px before the first
// measure.
export const footerRoom = (height: number | undefined): string => (height ? `${Math.ceil(height) + 16}px` : '128px');

// A loop title beside its lines: when the amber there-and-back line is shown, the title does not
// repeat it.
export function loopTitle(p: RouteProposal, target: RouteTarget, notes: string[]): string {
  const spur = deadEndLine(p);
  return proposalTitle(p, !!spur && loopLines(p, target, notes).warn.includes(spur));
}
