// ASCEND: het blad Route voorstellen, het pure deel. In welke stand het blad staat, in welke volgorde
// de delen staan (de kaart bovenaan, dan de gekozen lus en de hoofdknop, dan de lussen als rijen), welke
// regels van een lus een melding zijn (amber) en welke uitleg, en de vaste hoogte van de kaart. Geen
// React, geen netwerk; components/RoutePanel.tsx rendert alleen. Plant niets en bewaart niets.
// Docs: docs/visie/Ontwerp Route en trainingsscherm.md (hoofdstuk 6 en 7, spoor 2), besluit
// docs/beslissingen/2026-11-11-briefing.md.

import type { RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../models/route';
import { loopRepeatedPieces, loopRepeatedShare } from './routeGeometry';
import type { TerrainFailure, TerrainServerFailure } from '../models/nearbyTerrain';
import { formatNumberNL } from '../utils/number';
import { BIG_ROAD_LEAD, BIG_ROAD_NOTE_M, LONGER_WALK_LEAD, LOOP_FAR, LOOP_HALF, lengthOff, loopRepeatOf, withinLoopBand, ascentOverLead, ascentOverLine, bigRoadLine, deadEndLine, longerWalkLine, loopMinutes, proposalFacts, proposalTitle, shortLine, tooShort, walkTooLong } from './routePlanner';
import { routeActionLine, type RouteFileLine, type RouteSendOutcome, type SendLine } from './routeSend';

// Zoveel regels in amber hoogstens in één rij van een lus.
export const MAX_WARN_LINES = 2;

// De kaart en de zoekstand hebben dezelfde vaste hoogte, zodat er niets verspringt als de lussen er zijn.
// Laag genoeg dat op 360 px (een scherm van 640 px hoog) de gekozen lus en de hoofdknop eronder nog in
// beeld staan; nooit hoger dan 340 px.
export const ROUTE_MAP_HEIGHT = 'clamp(180px, 34vh, 340px)';
// De lagere stand in de Briefing (spoor 5): kaart, lus en de vier vakken boven de vouw op 390 en 412 px
// (een scherm van ongeveer 800 px hoog); nooit hoger dan 240 px. Groter opent het blad met de volle kaart.
export const BRIEFING_MAP_HEIGHT = 'clamp(150px, 28vh, 240px)';

// Zonder verbinding zegt de regel dat, en niet "probeer het later" (eigenaar 14 november, op reis).
export const OFFLINE_LINE = 'Je hebt geen verbinding. Zonder netwerk is er geen route.';
export const TIMEOUT_LINE = 'De routeplanner antwoordde niet op tijd. Probeer het later nog eens.';
export const TERRAIN_TIMEOUT_LINE = 'Heuvels en paden zoeken duurde te lang. Probeer het later nog eens.';
export const SEARCH_TIMEOUT_LINE = 'Lussen zoeken duurde te lang. Probeer het later nog eens.';

// De regel als zoeken niet lukte: zonder verbinding dat, anders welke stap niet op tijd was (de stap
// waar findRoutes was, routeSearchSteps.ts). Je plek die niet op tijd kwam is de vraag (`ask`).
export function searchFailLine(kind: 'offline' | 'timeout', step: 'terrain' | 'routes' | undefined, online: boolean): string {
  if (kind === 'offline' || !online) return OFFLINE_LINE;
  if (step === 'terrain') return TERRAIN_TIMEOUT_LINE;
  if (step === 'routes') return TIMEOUT_LINE;
  return SEARCH_TIMEOUT_LINE;
}
// Achter de i: hoe de kaart werkt (stond eerder onder de kaart).
export const MAP_HINT = 'De ring is de start. Tik op de kaart voor een ander startpunt: Start hier geldt alleen voor deze zoektocht. Bewaar als plek maakt er Thuis van; je routes bij Thuis blijven.';
export const PICK_HINT = 'De gekozen lus is doorgetrokken, de andere gestreept. Tik een lus op de kaart of in de lijst om hem te kiezen.';

// Achter de i: bijsturen, per stuk en Groter (besluit 2026-11-14-route-kaart-vervolg.md).
export const ADJUST_HINT = 'Bijsturen geldt alleen voor deze lus; lukt het niet, dan blijft de lus zoals hij was.';

export const NO_PLACE_LINE = 'Kies eerst een plaats bij Instellingen, Vandaag en meldingen, Plaats. Daar begint de lus.';

export type RouteSheetStage =
  // Geen plaats ingesteld: de bestaande regel.
  | 'no-place'
  // De toestemming of het startpunt wordt nog gelezen: een lege regel met vaste hoogte.
  | 'reading'
  // De eerste keer: de bestaande eerste vraag, ongewijzigd.
  | 'first-question'
  // Je plek lukte niet: de vraag waar de lus begint (Opnieuw, Thuis, Andere plek); er wordt niet gezocht.
  | 'ask'
  | 'searching'
  | 'offline'
  | 'timeout'
  | 'plans';

export interface StageInput {
  hasPlace: boolean;
  consent: boolean | undefined;
  // Ja gezegd en een keuze voor het startpunt gemaakt.
  asked: boolean;
  savedKnown: boolean;
  // Je plek lukte niet en er is nog niets gekozen (engine/routeStart.ts#planStart, `ask`).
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

// De delen onder de kop, van boven naar onder. De kaart (of wat op haar plek staat) altijd eerst, dan
// de lussen als rijen om te kiezen en de hoofdknop voor de gekozen lus: dat staat boven de vouw op 390
// en 412 px. Daarna wat er op de kaart lag, Opnieuw zoeken en de bronnen. Nergens een uitklap.
// 'adjust': bijsturen en de gekozen lus per stuk (engine/routeAdjust.ts), onder de hoofdknop.
// I-160: 'mapMissing' de amberregel bovenaan als de kaart van de omgeving ontbrak, met Opnieuw proberen;
// 'priority' Hoogtemeters halen of Afstand houden onder de lussen; 'plus' buiten plus een trap of de loopband.
// Advies eerst (I-174, alleen het blad achter Groter in de Briefing): 'advice' de adviesregel met de amberregels,
// 'another' de tekstknop Anders kiezen; de rijen met lussen, Hoogtemeters of Afstand, Buiten plus, Bijsturen en
// Andere lus staan dan in dat blad (components/AnotherChoiceSheet.tsx).
export type RouteSheetPart = 'advice' | 'another' | 'ask' | 'searching' | 'failure' | 'mapMissing' | 'map' | 'chosen' | 'adjust' | 'loops' | 'priority' | 'ascent' | 'plus' | 'found' | 'retry' | 'sources';

export function routeSheetParts(stage: RouteSheetStage, plans?: { anyOk: boolean; anyFailed: boolean; mapMissing?: boolean; priority?: boolean; ascent?: boolean; plus?: boolean; adviceFirst?: boolean }): RouteSheetPart[] {
  if (stage === 'ask') return ['ask'];
  if (stage === 'searching') return ['searching'];
  // De regel en Opnieuw zoeken staan in een vak op de plek van de kaart.
  if (stage === 'offline' || stage === 'timeout') return ['failure'];
  if (stage !== 'plans' || !plans) return [];
  // Advies eerst: de regel, de kaart, de hoofdknop, Anders kiezen en de bronnen. Zonder een bruikbare lus staan
  // de lussen als tekst met hun reden en Opnieuw zoeken er nog, want die zegt waarom er niets is.
  if (plans.adviceFirst) {
    const head: RouteSheetPart[] = plans.mapMissing ? ['advice', 'mapMissing', 'map'] : ['advice', 'map'];
    // Het voorstel Minder hoogtemeters staat direct onder de regel waarom (I-399).
    if (plans.ascent) head.splice(1, 0, 'ascent');
    if (!plans.anyOk) return [...head, 'loops', 'another', 'retry', 'sources'];
    return [...head, 'chosen', 'another', 'sources'];
  }
  // Kaart, dan de rijen (de gekozen met vinkje), dan de hoofdknop direct eronder: titel en feiten van
  // een lus staan alleen in zijn rij (Pathfinder, 11 november).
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

// Ontbrak de kaart van de omgeving (heuvels en paden van OpenStreetMap), dan staat dat bovenaan in amber, met
// Opnieuw proberen: dat haalt alleen die kaart opnieuw op en zoekt daarna opnieuw (I-160). "Opnieuw zoeken"
// blijft het woord voor de lussen zelf.
export const MAP_MISSING_LINE = 'Er is geen actuele kaart van de omgeving, dus de lussen zijn zonder heuvels gezocht. Probeer het opnieuw voor je een route kiest.';
export const MAP_FETCHING_LINE = 'De kaart ophalen.';
export const MAP_FAILED_LINE = 'De kaart kwam niet binnen. Probeer het later nog eens.';
export type MapRetryState = 'idle' | 'busy' | 'failed';

// I-172: waarom de kaart niet binnenkwam, in één droge zin, per server die het probeerde. Zo is de telefoon de meting.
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
export function mapFailureLine(failure: TerrainFailure | undefined): string {
  if (!failure) return '';
  if (failure.gaveUpAfterS !== undefined) return `De kaart was er niet binnen ${failure.gaveUpAfterS} seconden en wordt nog opgehaald.`;
  if (failure.tries.length === 0) return '';
  if (failure.tries.some((t) => t.kind === 'offline')) return 'Je telefoon had geen netwerk.';
  const text = failure.tries.map((t) => `de ${SERVER_WORD[t.server]} ${tryText(t)}`).join(', ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

// `tries`: de hoeveel-ste poging (1 is de eerste). Lukt het opnieuw niet, dan staat er niet dezelfde zin als net:
// Opnieuw proberen geeft elke keer een nieuwe, zichtbare uitkomst (I-163). Met de reden (I-172) erbij.
export const mapFailedAgainLine = (tries: number, reason = ''): string => `De kaart kwam weer niet binnen (poging ${tries}).${reason ? ` ${reason}` : ''} Probeer het later nog eens.`;
export function mapRetryLine(state: MapRetryState, tries = 1, failure?: TerrainFailure): string {
  const reason = mapFailureLine(failure);
  if (state === 'busy') return MAP_FETCHING_LINE;
  if (state === 'failed') return tries > 1 ? mapFailedAgainLine(tries, reason) : reason ? `De kaart kwam niet binnen. ${reason} Probeer het later nog eens.` : MAP_FAILED_LINE;
  return reason ? `Er is geen actuele kaart van de omgeving, dus de lussen zijn zonder heuvels gezocht. ${reason} Probeer het opnieuw voor je een route kiest.` : MAP_MISSING_LINE;
}
// De kaart van de omgeving ontbrak echt (geen kaart, niet een oude): alleen dan de regel bovenaan.
export const mapMissing = (plans: { map?: 'none' | 'old' } | undefined): boolean => plans?.map === 'none';

// Wat er staat als de telefoon de kaart niet kan tekenen; de lussen staan dan als tekst in de rijen.
export function mapFallbackLine(kind: 'unsupported' | 'failed', hasRoutes: boolean): string {
  const first = kind === 'unsupported' ? 'Deze telefoon kan de kaart niet tekenen.' : 'De kaart kon niet laden.';
  return hasRoutes ? `${first} De lussen staan hieronder.` : first;
}

// De regels van een lus, gesplitst: een melding (te kort, of de hoogtemeters niet gehaald) staat in
// een eigen regel in amber; de rest is uitleg. De zinnen zelf komen uit engine/routePlanner.ts.
export function loopLines(p: RouteProposal, target: RouteTarget, notes: string[]): { warn: string[]; info: string[] } {
  const short = tooShort(p, target) ? `${formatNumberNL(Math.round(p.distanceM / 100) / 10, 1)} km, korter dan` : undefined;
  const high = ascentOverLine(p, target) ? ascentOverLead(p) : undefined;
  const spur = deadEndLine(p);
  const warn: string[] = [];
  const info: string[] = [];
  for (const note of notes) {
    // Te kort, de melding van de lus en een stuk langs een grote weg zijn let op (amber), hoogstens
    // MAX_WARN_LINES in een rij; wat overblijft staat bij de uitleg.
    // De grote weg gaat voor: hij raakt je veiligheid en valt nooit weg.
    // Een wandeling die langer duurt dan de training is ook let op (LONGER_WALK_LEAD).
    const isWarn = (p.notice && note === p.notice) || (short && note.startsWith(short)) || (high && note.startsWith(high)) || (spur && note === spur) || note.startsWith(BIG_ROAD_LEAD) || note.startsWith(LONGER_WALK_LEAD);
    if (isWarn) warn.push(note);
    else info.push(note);
  }
  const ordered = [...warn.filter((n) => n.startsWith(BIG_ROAD_LEAD)), ...warn.filter((n) => !n.startsWith(BIG_ROAD_LEAD))];
  return { warn: ordered.slice(0, MAX_WARN_LINES), info: [...ordered.slice(MAX_WARN_LINES), ...info] };
}

// ---------- Het ene getal bij een Rondje (besluit 2026-12-01-echte-lus.md) ----------
// Geen zin maar een getal naast de afstand: het deel dat je twee keer loopt buiten de aanloop ("6% dubbel"), anders
// het verschil in lengte buiten de band ("+0,8 km", "−0,6 km"). Hooguit één, dubbel gaat voor. Amber.

// Het dubbele deel en de stukken, eenmaal per lijn uitgerekend (de lijn verandert niet zolang de lus staat).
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

// Het dubbele deel in hele procenten zoals het getal het zegt; onder een half procent 0.
export const repeatPercent = (p: Pick<RouteProposal, 'style' | 'points'>): number => Math.round(loopShapeOf(p).share * 100);

// Het getal, of niets. Een wandeling zegt te lang in tijd (LONGER_WALK_LEAD), dus daar alleen dubbel.
export function loopMark(p: RouteProposal, target: RouteTarget): { kind: 'repeat' | 'length'; text: string } | undefined {
  if (p.style !== 'adventure') return undefined;
  const share = repeatPercent(p);
  if (share >= 1) return { kind: 'repeat', text: `${formatNumberNL(share, 0)}% dubbel` };
  if (target.minutes !== undefined || withinLoopBand(p, target)) return undefined;
  const diff = p.distanceM - target.distanceKm * 1000;
  const size = Math.round(Math.abs(diff) / 100) / 10;
  if (size === 0) return undefined;
  // Een echt minteken (U+2212), geen streepje.
  return { kind: 'length', text: `${diff > 0 ? '+' : '\u2212'}${size.toFixed(1).replace('.', ',')} km` };
}

// Een Rondje is schoon zonder tak en met hoogstens de instelling Dubbel lopen buiten de aanloop.
export const loopIsClean = (p: RouteProposal, target: RouteTarget): boolean =>
  p.style !== 'adventure' || ((p.deadEnds ?? 0) === 0 && loopShapeOf(p).share <= loopRepeatOf(target) + 1e-9);
// Meer dan LOOP_FAR naast de afstand: geen Rondje aanbieden; Heen en weer wordt het voorstel, met een knop.
export const loopTooFar = (p: RouteProposal, target: RouteTarget): boolean => p.style === 'adventure' && target.minutes === undefined && lengthOff(p, target) > LOOP_FAR;
// Geen schone lus bij Rondje: het aanbod Heen en weer onder de gekozen lus, als Heen en weer er is. Ligt de lus
// meer dan LOOP_FAR naast de afstand of is hij voor meer dan de helft dubbel (een dijk), dan met één regel; anders
// zegt het getal genoeg. Een knop, geen stille wissel.
export function loopFallback(p: RouteProposal, target: RouteTarget, simpleOk: boolean): { line?: string } | undefined {
  if (p.style !== 'adventure' || !simpleOk) return undefined;
  if (loopTooFar(p, target) || loopShapeOf(p).share > LOOP_HALF) return { line: noLoopLine(target) };
  return loopIsClean(p, target) ? undefined : {};
}
// Het aandeel dubbel telt de tweede keer: een lijn die voor de helft heen en terug is, heeft een kwart dubbel.
export const noLoopLine = (target: Pick<RouteTarget, 'distanceKm'>): string => `Hier ligt geen rondje van ${formatNumberNL(target.distanceKm, Number.isInteger(target.distanceKm) ? 0 : 1)} km.`;

// Een andere lus kiezen: in Vol een overgang van 150 ms, in Rustig en Uit meteen op de eindstand.
export const pickTransition = (motion: 'full' | 'calm' | 'off'): string =>
  motion === 'full' ? 'border-color 150ms ease-out, background-color 150ms ease-out' : 'none';

// Onder de hoofdknop alleen de uitkomst van een tik; voor een tik niets. Wat je daarna in Garmin
// Connect doet (SEND_HINT, SAVE_HINT) staat achter de i, niet nog eens onder de knop.
export function routeOutcomeLine(hasSender: boolean, done?: { send: RouteSendOutcome } | { file: RouteFileLine }): SendLine | undefined {
  if (!done) return undefined;
  if ('file' in done && done.file.ok) {
    return { text: done.file.where === 'folder' ? `Opgeslagen als ${done.file.name} in ${done.file.label}.` : `Gedownload als ${done.file.name}.`, warn: false };
  }
  return routeActionLine(hasSender, done);
}

// De Briefing toont op de kaart alleen de gekozen lus: één duidelijke lijn. De andere lus staat als regel
// met Kies onder de kaart, en gestreept op de grote kaart (besluit 2026-11-12-route-blok.md).
export function briefingRoutes<T extends { style: RouteStyle }>(routes: T[], picked: RouteStyle | undefined): T[] {
  if (!picked) return routes;
  const chosen = routes.filter((r) => r.style === picked);
  return chosen.length > 0 ? chosen : routes;
}

// De ruimte onder de pagina met een vaste knop: zijn hoogte en een marge, zodat de laatste regel (de lus
// en Groter) volledig boven de knop komt. Voor de eerste meting de oude 128 px.
export const footerRoom = (height: number | undefined): string => (height ? `${Math.ceil(height) + 16}px` : '128px');

// De titel van een lus naast zijn regels: staat de amberregel over het stuk heen en terug erbij
// (loopLines), dan noemt de titel het stuk niet nog eens.
export function loopTitle(p: RouteProposal, target: RouteTarget, notes: string[]): string {
  const spur = deadEndLine(p);
  return proposalTitle(p, !!spur && loopLines(p, target, notes).warn.includes(spur));
}

// De andere lus in één regel onder de gekozen lus in de Briefing, met zijn vorm: "Heen en weer, heen en
// terug: 6 km · vrijwel vlak" of "Heen en weer, 3 × de helling op en af: ...". Heen en weer loopt over hetzelfde
// pad terug; het Rondje is een lus (besluit 2026-11-12-route-blok.md).
export function otherLoopLine(name: string, p: RouteProposal, target?: RouteTarget): string {
  const spur = deadEndLine(p);
  // De amberregel eronder (otherLoopWarn) zegt het stuk heen en terug al: dan de titel zonder.
  const title = proposalTitle(p, !!spur && !!target && otherLoopWarn(p, target) === spur);
  const shape = p.style === 'simple'
    ? ((p.repeats ?? 0) > 1 ? title : (p.deadEnds ?? 0) > 1 ? title.replace(/^Heen/, 'heen') : 'heen en terug')
    : title.replace(/^Eén/, 'één').replace(/^Lus/, 'lus');
  return `${name}, ${shape}: ${proposalFacts(p, target)}`;
}

// De waarschuwing in de ingeklapte rij van de andere lus, in amber zoals bij de gekozen lus: een stuk
// langs een grote weg (dat weet je voor je op Kies tikt), anders te kort voor de training, veel meer hoogtemeters
// dan gevraagd of een stuk heen en terug. Anders niets.
// Te lang voor de wandeling alleen als de gekozen lus dat niet al in amber zegt: de tijd staat al in de
// regel zelf, en twee keer dezelfde waarschuwing op één kaart is ruis (Lookout, 15 november).
export function otherLoopWarn(p: RouteProposal, target: RouteTarget, picked?: RouteProposal): string | undefined {
  if ((p.bigRoadM ?? 0) >= BIG_ROAD_NOTE_M) return bigRoadLine(p.bigRoadM as number);
  // Een Rondje zegt lengte en dubbel als getal (loopMark), geen zin; een tak en te veel hoogte blijven een zin.
  const loopNumber = p.style === 'adventure' && target.minutes === undefined;
  if (!loopNumber && tooShort(p, target)) return shortLine(p, target);
  const over = ascentOverLine(p, target);
  if (over) return over;
  const spur = deadEndLine(p);
  if (spur) return spur;
  const mark = loopMark(p, target);
  if (mark) return mark.text;
  if (picked && walkTooLong(picked, target)) return undefined;
  return walkTooLong(p, target) ? longerWalkLine(loopMinutes(p, target) as number, target.minutes as number) : undefined;
}
