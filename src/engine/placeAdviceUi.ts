// ASCEND: advies eerst in de Briefing en het routeblad (I-174), het pure deel. Wat de adviesregel toont, welke
// rijen het blad Anders kiezen heeft en in welke volgorde, en welke regels van een lus amber blijven (veiligheid
// en een niet gehaald doel) en welke gedempte tekst worden. Geen React, geen netwerk; de componenten
// (PlaceAdviceLine, AnotherChoiceSheet, TrainingBriefing) renderen alleen. Plant niets en bewaart niets: de
// regel zegt waar je het het beste doet, en wat de planning zou veranderen is een voorstel met Akkoord.
// Ontwerp: docs/visie/Ontwerp advies eerst.md, deel B. (Niet engine/adviceFirst.ts: dat is de eerste adviesronde.)

import type { RouteProposal, RouteTarget } from '../models/route';
import type { TrainingGoal } from '../models/goals';
import { BIG_ROAD_LEAD, LONGER_WALK_LEAD, SHORT_ASCENT, deadEndLine } from './routePlanner';
import { loopLines, type RouteSheetStage } from './routeSheet';
import { goalKindOf } from './goalLabels';
import { placeAdviceText, type PlaceAdvice, type PlaceAdviceText, type PlaceLoopState } from './placeAdvice';
import { formatNumberNL } from '../utils/number';

// De woorden van advies eerst, op één plek.
export const ADVICE_TEXT = {
  why: 'Waarom dit advies',
  another: 'Anders kiezen',
  back: 'Terug naar het advies',
  tag: 'Advies',
  whereTrain: 'Waar train je?',
  startAt: 'Start bij',
  here: 'Waar je nu bent',
  home: 'Thuis',
  otherPlace: 'Andere plek',
  settingsDrive: 'Rijtijd naar heuvels',
  settingsWhen: 'Wanneer adviseert de app de rit',
  foundTitle: 'Op de kaart lag',
  ownChoice: (label: string) => `Je koos zelf: ${label}.`,
} as const;

// De instellingen waar het blad Waarom dit advies naartoe linkt: groep en rij (engine/settingsDefs/vandaag.ts).
export const ADVICE_SETTINGS = {
  drive: { page: 'vandaag', row: 'rijtijd-heuvels' },
  when: { page: 'vandaag', row: 'rijden-advies' },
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
}

// Wat de regel toont. Geen regel bij een vlakke training, zonder startpunt, of als de kaart of de hoogte
// ontbrak: dan valt de Briefing terug op de bestaande standen (nooit een leeg scherm, nooit een stille Thuis).
// Heb je zelf een manier gekozen, dan zegt de regel dat en volgt het advies niet meer.
export function adviceLineView(advice: PlaceAdvice | undefined, own?: { label: string }): AdviceLineView | undefined {
  if (own) return { line: ADVICE_TEXT.ownChoice(own.label), searching: false };
  if (!advice) return undefined;
  if (advice.kind === 'none') {
    if (advice.cause === 'searching') return { line: placeAdviceText(advice)?.line ?? '', searching: true };
    if (advice.cause === 'fits') return { line: placeAdviceText(advice)?.line ?? '', reason: fitsReason(advice), searching: false };
    return undefined;
  }
  const text: PlaceAdviceText | undefined = placeAdviceText(advice);
  if (!text) return undefined;
  return { line: text.line, ...(text.miss ? { miss: text.miss } : {}), ...(text.reason ? { reason: text.reason } : {}), searching: false };
}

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
    else if ((spur && line === spur) || line.startsWith(LONGER_WALK_LEAD)) quiet.push(line);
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
