// Advice first in the Briefing and route sheet, the pure part: what the advice line shows, which
// rows "Anders kiezen" has and in what order, and which loop notes stay amber. Plans and stores
// nothing. (Not engine/today/adviceFirst.ts, which is the first advice round.)

import { plural } from '../../text/plural';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import type { TrainingGoal } from '../../models/goals';
import type { BriefingState } from '../today/briefing/briefingModel';
import { BIG_ROAD_LEAD, LONGER_WALK_LEAD, ascentOverLead, deadEndLine } from './planner/proposalText';
import { MIN_ASCENT_TARGET_M, SHORT_ASCENT, type PlanOutcome } from './planner/planInput';
import { failureLine } from './planner/outcomeNotes';
import { loopLines, type RouteSheetStage } from './routeSheet';
import { goalKindOf } from '../goals/goalLabels';
import { placeAdviceText, type PlaceAdvice, type PlaceAdviceText, type PlaceLoopState } from './placeAdvice';
import { formatNumberNL } from '../../utils/number';

// The words of advice first, in one place.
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
  // The default way is indoors and you did not choose: there is no loop to base advice on.
  indoorDefault: 'Je doet dit nu binnen. Wil je buiten, kies dat via Kies waar je traint.',
  loopFellBack: (first: string, got: string) => `${first} lukte niet, dit is een ${got}.`,
} as const;

// Planning sentences belong to a training still to come; in the outcome of a done one they say
// nothing about what you did and can contradict the log.
export function showsPlanning(stateKind: BriefingState['kind']): boolean {
  return stateKind !== 'done';
}

// "You are doing this indoors" is only true without a loop, advice or choice of your own, when the training is indoors
// now, and only worth saying when the goal asks climbing and there is a way outdoors.
export function showsIndoorNote(i: { resultMode: boolean; own: boolean; advised: boolean; savedShown: boolean; routeMap: boolean; placeOutdoor: boolean; outdoorChoice: boolean; ascentM: number }): boolean {
  return !i.resultMode && !i.own && !i.advised && !i.savedShown && !i.routeMap && !i.placeOutdoor && i.outdoorChoice && i.ascentM >= MIN_ASCENT_TARGET_M;
}

// Settings the sheet "Waarom dit advies" links to: group and row.
export const ADVICE_SETTINGS = {
  drive: { page: 'app', row: 'rijtijd-heuvels' },
  when: { page: 'app', row: 'rijden-advies' },
  longer: { page: 'laat-zien', row: 'langer-voor-rit' },
} as const;

// A trail goal counts as a hilly race for rule B.
export const hillyRaceGoal = (goals: readonly TrainingGoal[]): boolean => goals.some((g) => g.status === 'active' && goalKindOf(g) === 'trail');

// The loop state for the rule, from the sheet's state. Without a search (or usable loop) there
// is nothing to say and the existing layout applies.
export function adviceLoopState(i: { stage: RouteSheetStage; okCount: number; ascentM?: number; mapMissing?: boolean }): PlaceLoopState | undefined {
  if (i.stage === 'searching') return { status: 'searching' };
  if (i.stage !== 'plans' || i.okCount === 0) return undefined;
  if (i.mapMissing) return { status: 'failed' };
  return { status: 'found', ...(i.ascentM !== undefined ? { ascentM: i.ascentM } : {}) };
}

// Why for "Doe het hier": the loop has enough, with the numbers.
function fitsReason(advice: Extract<PlaceAdvice, { kind: 'none'; cause: 'fits' }>): string {
  return `De lus vanaf je start haalt ${formatNumberNL(advice.ascentM, 0)} van de ${formatNumberNL(advice.askedM, 0)} hoogtemeters die de training vraagt. Vanaf ${Math.round(SHORT_ASCENT * 100)} procent is dat genoeg om hier te blijven.`;
}

export interface AdviceLineView {
  // Main sentence (16 px), the miss (dimmed, 14 px) and the reason behind the info button; no
  // reason, no button.
  line: string;
  miss?: string;
  reason?: string;
  // While the loop is searched: a fixed height of two lines, so nothing jumps.
  searching: boolean;
  // The sentence already says the goal is not fully met, so the amber line is not repeated.
  coversGoal?: boolean;
}

// No line for a flat training, without start point or when map or height were missing, so the
// Briefing falls back to the existing states. A way you chose yourself is named instead of the
// advice.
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

// The loop you tapped yourself, when the advice would now keep you home and take the map away: your choice stays on
// the screen, and the line names it instead of the advice.
export function ownLoop(advice: PlaceAdvice | undefined, chosen: RouteStyle | undefined, picked: RouteStyle | undefined): RouteStyle | undefined {
  return advice?.kind === 'advice' && advice.state === 'home' && chosen !== undefined && chosen === picked ? picked : undefined;
}

// After "Terug naar het advies": if clearing failed your choice returns with the error line; if
// you picked something else meanwhile, that stays.
export function afterBackToAdvice(cleared: boolean, before: unknown): { failed: false } | { failed: true; restore: (now: unknown) => unknown } {
  return cleared ? { failed: false } : { failed: true, restore: (now: unknown) => (now === undefined ? before : now) };
}

// A quiet sentence when there is no advice for a reason the user may know: no start, map silent,
// height unknown or not every place read.
export function adviceNote(advice: PlaceAdvice | undefined): string | undefined {
  if (advice?.kind !== 'none') return undefined;
  if (advice.cause === 'start' || advice.cause === 'terrain' || advice.cause === 'height' || advice.cause === 'places') return placeAdviceText(advice)?.line;
  return undefined;
}

// Home advice only makes sense with an indoor way to choose, or the screen would be a dead end.
export function usableAdvice(advice: PlaceAdvice | undefined, placeKeys: readonly string[]): PlaceAdvice | undefined {
  if (advice?.kind === 'advice' && advice.state === 'home') {
    const main = advice.indoor?.mainKey;
    if (!main || placeKeys.length < 2 || !placeKeys.includes(main)) return undefined;
  }
  return advice;
}

// No places nearby when the advice says home or your place already fits, or the list would send
// you away from it.
export const nearbyAllowed = (advice: PlaceAdvice | undefined): boolean =>
  !(advice?.kind === 'advice' && advice.state === 'home') && !(advice?.kind === 'none' && advice.cause === 'fits');

// Whether the loop is on the main page: at home the card shows the way, not the loop, unless you
// chose outdoors.
export const showsLoop = (advice: PlaceAdvice | undefined, own: boolean): boolean => own || !(advice?.kind === 'advice' && advice.state === 'home');

// The way the advice picks, for the word "Advies" in "Anders kiezen": indoors the treadmill,
// otherwise the outdoor default.
export function advisedPlaceKey(advice: PlaceAdvice | undefined, outdoorDefault: string | undefined): string | undefined {
  if (advice?.kind !== 'advice') return undefined;
  return advice.state === 'home' ? advice.indoor?.mainKey : outdoorDefault;
}

// The place of the advice as a start, for driving and a closer hill.
export function adviceSpot(advice: PlaceAdvice | undefined): { name: string; minutes: number; travel: 'drive' | 'walk'; lat: number; lon: number } | undefined {
  if (advice?.kind !== 'advice' || !advice.spot) return undefined;
  const { name, minutes, travel, point } = advice.spot;
  return { name, minutes, travel, lat: point.lat, lon: point.lon };
}

export const spotRowText = (s: { name: string; minutes: number; travel: 'drive' | 'walk' }): string => `${s.name}, ${s.minutes} ${plural(s.minutes, 'minuut', 'minuten')} ${s.travel === 'walk' ? 'lopen' : 'rijden'}`;

export interface LoopNotes {
  // Amber: a stretch along a main road (safety, always) and a missed goal.
  amber: string[];
  // Dimmed: an out and back piece and a walk longer than the training.
  quiet: string[];
}

// At most two amber lines on the main page (`reserved` for what is already there). The missed
// goal is not doubled when the advice line says it (`covered`).
const MAX_AMBER = 2;
export function splitLoopNotes(p: RouteProposal, target: RouteTarget, notes: string[], opts: { covered?: boolean; reserved?: number } = {}): LoopNotes {
  const { warn } = loopLines(p, target, notes);
  const spur = deadEndLine(p);
  const road: string[] = [];
  const goal: string[] = [];
  const quiet: string[] = [];
  for (const line of warn) {
    if (line.startsWith(BIG_ROAD_LEAD)) road.push(line);
    // More climb than asked is neither safety nor loss: dimmed.
    else if ((spur && line === spur) || line.startsWith(LONGER_WALK_LEAD) || line.startsWith(ascentOverLead(p))) quiet.push(line);
    else goal.push(line);
  }
  const amber = [...road, ...(opts.covered ? [] : goal)].slice(0, Math.max(road.length, MAX_AMBER - (opts.reserved ?? 0)));
  return { amber, quiet };
}

export type AnotherRow = 'place' | 'start' | 'loopForm' | 'priority' | 'plus' | 'otherLoop' | 'adjust' | 'gpx' | 'back';

export interface AnotherInput {
  // More than one way for this training.
  manyPlaces: boolean;
  // Outdoors with a loop: a start choice makes sense.
  start: boolean;
  // Both loops exist, so "Rondje" or "Heen en weer" can be chosen.
  loopForm: boolean;
  // Height or distance differ.
  priority: boolean;
  // The outdoor loop falls short and there is a proposal for stairs or treadmill.
  plus: boolean;
  // "Andere lus", only for a loop over paths.
  otherLoop: boolean;
  // "Bijsturen" and "Per stuk": there is a chosen loop.
  adjust: boolean;
  // GPX download as a text button, only with a watch link; otherwise it is the main button.
  gpx: boolean;
  // You deviate from the advice with your own way.
  deviates: boolean;
  // The chosen way is indoors: the last search is still in the model, but says nothing now.
  indoor?: boolean;
}

const LOOP_ROWS: readonly AnotherRow[] = ['start', 'loopForm', 'priority', 'plus', 'otherLoop', 'adjust', 'gpx'];

// Fixed order from big to small: where, then which shape, how long, then fine tuning. A row that
// does not apply is absent.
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
  return i.indoor ? rows.filter((r) => !LOOP_ROWS.includes(r)) : rows;
}

export interface LoopFailure {
  // One line for a search that did not answer; otherwise per loop, as an outcome.
  style?: 'simple' | 'adventure';
  text: string;
}

// A silent router is one fact about the search. With an answer but no loop, the reason per loop
// is an outcome.
export function loopFailures(plans: Record<'simple' | 'adventure', PlanOutcome>, order: readonly ('simple' | 'adventure')[], plainFlat: boolean, target?: Parameters<typeof failureLine>[3]): LoopFailure[] {
  const failed = order.flatMap((style) => {
    const o = plans[style];
    return o.ok ? [] : [{ style, o }];
  });
  const silent = failed.find(({ o }) => o.reason !== 'nothing' && o.reason !== 'unmapped' && o.reason !== 'noElevation' && !o.farOff && o.at !== 'start');
  if (silent) return [{ text: failureLine(silent.style, silent.o, plainFlat, target) }];
  return failed.map(({ style, o }) => ({ style, text: failureLine(style, o, plainFlat, target) }));
}

// A hill training puts "Heen en weer" first; if that dropped and a "Rondje" shows, the line says
// so.
export function fellBackLine(first: 'simple' | 'adventure', picked: 'simple' | 'adventure' | undefined, firstOk: boolean, names: Record<'simple' | 'adventure', string>): string | undefined {
  if (!picked || picked === first || firstOk) return undefined;
  return ADVICE_TEXT.loopFellBack(names[first], names[picked]);
}
