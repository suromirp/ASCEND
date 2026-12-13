// ASCEND: advies eerst in de Briefing en het routeblad (I-174), het pure deel. Wat de adviesregel toont, welke
// rijen het blad Anders kiezen heeft en in welke volgorde, en welke regels van een lus amber blijven (veiligheid
// en een niet gehaald doel) en welke gedempte tekst worden. Geen React, geen netwerk; de componenten
// (PlaceAdviceLine, AnotherChoiceSheet, TrainingBriefing) renderen alleen. Plant niets en bewaart niets: de
// regel zegt waar je het het beste doet, en wat de planning zou veranderen is een voorstel met Akkoord.
// Ontwerp: docs/visie/Ontwerp advies eerst.md, deel B. (Niet engine/adviceFirst.ts: dat is de eerste adviesronde.)

import type { RouteProposal, RouteTarget } from '../models/route';
import type { TrainingGoal } from '../models/goals';
import { BIG_ROAD_LEAD, LONGER_WALK_LEAD, SHORT_ASCENT, ascentOverLead, deadEndLine, failureLine, type PlanOutcome } from './routePlanner';
import { loopLines, type RouteSheetStage } from './routeSheet';
import { goalKindOf } from './goalLabels';
import { placeAdviceText, type PlaceAdvice, type PlaceAdviceText, type PlaceLoopState } from './placeAdvice';
import { formatNumberNL } from '../utils/number';

// De woorden van advies eerst, op één plek.
export const ADVICE_TEXT = {
  why: 'Waarom dit advies',
  another: 'Anders kiezen',
  back: 'Terug naar het advies',
  backFailed: 'Terug naar het advies lukte niet. Je eigen keuze staat er nog.',
  tag: 'Advies',
  whereTrain: 'Waar train je?',
  startAt: 'Start bij',
  here: 'Waar je nu bent',
  home: 'Thuis',
  otherPlace: 'Andere plek',
  settingsDrive: 'Rijtijd naar heuvels',
  settingsWhen: 'Wanneer adviseert de app de rit',
  settingsLonger: 'Langer maken voor de rit',
  foundTitle: 'Op de kaart lag',
  ownChoice: (label: string) => `Je koos zelf: ${label}.`,
  // De standaardmanier is binnen en je koos niet zelf: er is geen lus buiten om een advies op te baseren.
  indoorDefault: 'Je doet dit nu binnen. Wil je buiten, kies dat via Anders kiezen.',
  loopFellBack: (first: string, got: string) => `${first} lukte niet, dit is een ${got}.`,
} as const;

// Planningszinnen (de binnen-zin, Anders kiezen, de plekregel) horen bij een training die nog moet; in de uitslag
// van een gedane training zeggen ze niets over wat je deed en kunnen ze het log tegenspreken (I-412).
export function showsPlanning(standKind: string): boolean {
  return standKind !== 'done';
}

// De instellingen waar het blad Waarom dit advies naartoe linkt: groep en rij (engine/settingsDefs/vandaag.ts).
export const ADVICE_SETTINGS = {
  drive: { page: 'vandaag', row: 'rijtijd-heuvels' },
  when: { page: 'vandaag', row: 'rijden-advies' },
  longer: { page: 'vandaag', row: 'langer-voor-rit' },
} as const;

// Een doel van de soort trail telt als heuvelachtige wedstrijd voor regel B.
export const hillyRaceGoal = (goals: readonly TrainingGoal[]): boolean => goals.some((g) => g.status === 'active' && goalKindOf(g) === 'trail');

// De stand van de lus voor de regel, uit de stand van het blad. Zonder zoektocht (of zonder bruikbare lus) is er
// niets te zeggen: dan staat er geen regel en geldt de bestaande indeling.
export function adviceLoopState(i: { stage: RouteSheetStage; okCount: number; ascentM?: number; mapMissing?: boolean }): PlaceLoopState | undefined {
  if (i.stage === 'searching') return { status: 'searching' };
  if (i.stage !== 'plans' || i.okCount === 0) return undefined;
  if (i.mapMissing) return { status: 'failed' };
  return { status: 'found', ...(i.ascentM !== undefined ? { ascentM: i.ascentM } : {}) };
}

// Waarom bij "Doe het hier": de lus haalt genoeg, met de getallen.
function fitsReason(advice: Extract<PlaceAdvice, { kind: 'none'; cause: 'fits' }>): string {
  return `De lus vanaf je start haalt ${formatNumberNL(advice.ascentM, 0)} van de ${formatNumberNL(advice.askedM, 0)} hoogtemeters die de training vraagt. Vanaf ${Math.round(SHORT_ASCENT * 100)} procent is dat genoeg om hier te blijven.`;
}

export interface AdviceLineView {
  // De hoofdzin (16 px), het gemis (gedempt, 14 px) en de reden achter de i; zonder reden geen i.
  line: string;
  miss?: string;
  reason?: string;
  // De lus wordt nog gezocht: een vaste hoogte van twee regels, zodat niets verspringt.
  searching: boolean;
  // De zin noemt zelf dat het doel niet helemaal gehaald is (Doe het hier met de getallen): dan staat de amberregel er niet dubbel.
  coversGoal?: boolean;
}

// Wat de regel toont. Geen regel bij een vlakke training, zonder startpunt, of als de kaart of de hoogte
// ontbrak: dan valt de Briefing terug op de bestaande standen (nooit een leeg scherm, nooit een stille Thuis).
// Heb je zelf een manier gekozen, dan zegt de regel dat en volgt het advies niet meer.
export function adviceLineView(advice: PlaceAdvice | undefined, own?: { label: string }): AdviceLineView | undefined {
  if (own) return { line: ADVICE_TEXT.ownChoice(own.label), searching: false };
  if (!advice) return undefined;
  if (advice.kind === 'none') {
    if (advice.cause === 'searching') return { line: placeAdviceText(advice)?.line ?? '', searching: true };
    if (advice.cause === 'fits') return { line: placeAdviceText(advice)?.line ?? '', reason: fitsReason(advice), searching: false, coversGoal: true };
    return undefined;
  }
  const text: PlaceAdviceText | undefined = placeAdviceText(advice);
  if (!text) return undefined;
  return { line: text.line, ...(text.miss ? { miss: text.miss } : {}), ...(text.reason ? { reason: text.reason } : {}), searching: false };
}

// Terug naar het advies in de Briefing (I-184, I-196): na het wissen. Lukte het niet, dan komt je keuze terug en
// toont het scherm de foutregel; koos je intussen al iets anders, dan blijft dat staan.
export function afterBackToAdvice(cleared: boolean, before: unknown): { failed: false } | { failed: true; restore: (now: unknown) => unknown } {
  return cleared ? { failed: false } : { failed: true, restore: (now: unknown) => (now === undefined ? before : now) };
}

// Een stille zin boven de bestaande indeling als er geen adviesregel is om een reden die de gebruiker mag
// weten: geen startpunt, kaart die niet antwoordde, hoogte onbekend.
export function adviceNote(advice: PlaceAdvice | undefined): string | undefined {
  if (advice?.kind !== 'none') return undefined;
  if (advice.cause === 'start' || advice.cause === 'terrain' || advice.cause === 'height') return placeAdviceText(advice)?.line;
  return undefined;
}

// Thuis adviseren heeft alleen zin als er een binnenmanier te kiezen is; anders liep het scherm dood (geen lus,
// geen Anders kiezen, geen hoofdknop). Dan geen thuisadvies: de bestaande indeling geldt.
export function usableAdvice(advice: PlaceAdvice | undefined, placeKeys: readonly string[]): PlaceAdvice | undefined {
  if (advice?.kind === 'advice' && advice.stand === 'home') {
    const main = advice.indoor?.mainKey;
    if (!main || placeKeys.length < 2 || !placeKeys.includes(main)) return undefined;
  }
  return advice;
}

// Plekken in de buurt in het blad Andere plek (I-216, I-222): niet als het advies thuis zegt of als je plek al
// past. Dan zou de lijst je wegsturen van een advies dat zegt dat het hier of binnen goed is (Pathfinder).
export const nearbyAllowed = (advice: PlaceAdvice | undefined): boolean =>
  !(advice?.kind === 'advice' && advice.stand === 'home') && !(advice?.kind === 'none' && advice.cause === 'fits');

// Staat de lus op de hoofdpagina? Bij binnen (home) staat de kaart van de manier, niet de lus, tenzij je
// zelf buiten koos.
export const showsLoop = (advice: PlaceAdvice | undefined, own: boolean): boolean => own || !(advice?.kind === 'advice' && advice.stand === 'home');

// De manier die het advies kiest, voor het woord Advies in Anders kiezen: binnen de loopband op helling, anders
// de standaard buiten.
export function advisedPlaceKey(advice: PlaceAdvice | undefined, outdoorDefault: string | undefined): string | undefined {
  if (advice?.kind !== 'advice') return undefined;
  return advice.stand === 'home' ? advice.indoor?.mainKey : outdoorDefault;
}

// De plek uit het advies als startplek, bij rijden en een heuvel dichterbij.
export function adviceSpot(advice: PlaceAdvice | undefined): { name: string; minutes: number; travel: 'drive' | 'walk'; lat: number; lon: number } | undefined {
  if (advice?.kind !== 'advice' || !advice.spot) return undefined;
  const { name, minutes, travel, point } = advice.spot;
  return { name, minutes, travel, lat: point.lat, lon: point.lon };
}

export const spotRowText = (s: { name: string; minutes: number; travel: 'drive' | 'walk' }): string => `${s.name}, ${s.minutes} minuten ${s.travel === 'walk' ? 'lopen' : 'rijden'}`;

// ---------- De regels van een lus: amber of gedempt ----------

export interface LoopNotes {
  // Amber: een stuk langs een grote weg (veiligheid, altijd en volledig) en een niet gehaald doel.
  amber: string[];
  // Gedempt: een stuk heen en terug en een wandeling die langer duurt dan de training.
  quiet: string[];
}

// Hoogstens twee amberregels op de hoofdpagina (`reserved`: wat er al staat, zoals de ontbrekende kaart). Het
// doel dat niet gehaald is staat er niet dubbel als de adviesregel het al zegt (`covered`).
export const MAX_AMBER = 2;
export function splitLoopNotes(p: RouteProposal, target: RouteTarget, notes: string[], opts: { covered?: boolean; reserved?: number } = {}): LoopNotes {
  const { warn } = loopLines(p, target, notes);
  const spur = deadEndLine(p);
  const road: string[] = [];
  const goal: string[] = [];
  const quiet: string[] = [];
  for (const line of warn) {
    if (line.startsWith(BIG_ROAD_LEAD)) road.push(line);
    // Meer hoogtemeters dan gevraagd is geen veiligheid en geen gemis: gedempt.
    else if ((spur && line === spur) || line.startsWith(LONGER_WALK_LEAD) || line.startsWith(ascentOverLead(p))) quiet.push(line);
    else goal.push(line);
  }
  const amber = [...road, ...(opts.covered ? [] : goal)].slice(0, Math.max(road.length, MAX_AMBER - (opts.reserved ?? 0)));
  return { amber, quiet };
}

// ---------- Het blad Anders kiezen ----------

export type AnotherRow = 'place' | 'start' | 'loopForm' | 'priority' | 'plus' | 'otherLoop' | 'adjust' | 'gpx' | 'back';

export interface AnotherInput {
  // Meer dan één manier bij deze training.
  manyPlaces: boolean;
  // Buiten met een lus: Start bij heeft zin.
  start: boolean;
  // Beide lussen er, dus Rondje of Heen en weer te kiezen.
  loopForm: boolean;
  // Hoogtemeters halen of Afstand houden verschillen.
  priority: boolean;
  // De lus buiten schiet tekort en er is een voorstel voor een trap of de loopband.
  plus: boolean;
  // Andere lus (alleen bij een lus over paden).
  otherLoop: boolean;
  // Bijsturen en Per stuk: er is een gekozen lus.
  adjust: boolean;
  // GPX downloaden als tekstknop, alleen met een koppeling (anders is het de hoofdknop).
  gpx: boolean;
  // Je wijkt af van het advies: een eigen manier.
  deviates: boolean;
}

// Vaste volgorde, van groot naar klein: eerst waar, dan welke vorm, dan hoe lang, dan fijn bijsturen. Een rij die
// niet past staat er niet.
export function anotherRows(i: AnotherInput): AnotherRow[] {
  const rows: AnotherRow[] = [];
  if (i.manyPlaces) rows.push('place');
  if (i.start) rows.push('start');
  if (i.loopForm) rows.push('loopForm');
  if (i.priority) rows.push('priority');
  if (i.plus) rows.push('plus');
  if (i.otherLoop) rows.push('otherLoop');
  if (i.adjust) rows.push('adjust');
  if (i.gpx) rows.push('gpx');
  if (i.deviates) rows.push('back');
  return rows;
}

// ---------- Als er geen lus kwam ----------

export interface LoopFailure {
  // Bij een zoektocht die niet antwoordde één regel voor alles; anders per lus (dan is het een uitkomst).
  style?: 'simple' | 'adventure';
  text: string;
}

// Antwoordde de routeplanner niet (geen netwerk, te lang), dan is dat één zaak van de zoektocht: één regel.
// Kwam er wel antwoord maar geen lus, dan is per lus de reden een uitkomst van het zoeken.
export function loopFailures(plans: Record<'simple' | 'adventure', PlanOutcome>, order: readonly ('simple' | 'adventure')[], plainFlat: boolean, target?: Parameters<typeof failureLine>[3]): LoopFailure[] {
  const failed = order.flatMap((style) => {
    const o = plans[style];
    return o.ok ? [] : [{ style, o }];
  });
  const silent = failed.find(({ o }) => o.reason !== 'nothing' && o.reason !== 'unmapped' && o.reason !== 'noElevation' && !o.farOff && o.at !== 'start');
  if (silent) return [{ text: failureLine(silent.style, silent.o, plainFlat, target) }];
  return failed.map(({ style, o }) => ({ style, text: failureLine(style, o, plainFlat, target) }));
}

// Bij een heuveltraining staat Heen en weer eerst; viel die weg en staat er een Rondje, dan zegt de regel het.
export function fellBackLine(first: 'simple' | 'adventure', picked: 'simple' | 'adventure' | undefined, firstOk: boolean, names: Record<'simple' | 'adventure', string>): string | undefined {
  if (!picked || picked === first || firstOk) return undefined;
  return ADVICE_TEXT.loopFellBack(names[first], names[picked]);
}
