// The lines that describe one proposed loop.

import { plural } from '../../../text/plural';
import type { RouteProposal, RouteTarget, WalkRates } from '../../../models/route';
import { climbFact } from '../elevation';
import { formatNumberNL } from '../../../utils/number';
import { hikeMinutes, NORM_WALK_RATES, walkTimeText } from '../../goals/hikeTarget';
import { driveMinutes, roadKm, walkMinutes, WALKABLE_ROAD_KM } from '../trainingSpots';
import { CLOSE_ENOUGH, askedAscent, MIN_ASCENT_TARGET_M, SHORT_LIMIT } from './planInput';
import { runRouteText } from '../../../text/runRoute';
import { aboutMinutesText, askedRunMinutes, minutesText, runMinutes } from './runTime';
import { timeOffMatters, withinLoopBand } from './loopBand';
import { aimWord, tooShort, overLimitOf } from './loopScore';
import { climbStretch } from './lineClimbs';
import { ascentRepeatsLine, ascentCappedLine } from './hillRepeats';

const km = (meters: number) => `${formatNumberNL(Math.round(meters / 100) / 10, 1)} km`;
export const round10 = (m: number) => Math.round(m / 10) * 10;

const COUNT_WORD: Record<number, string> = { 2: 'twee', 3: 'drie', 4: 'vier' };
const countWord = (n: number) => COUNT_WORD[n] ?? String(n);

// The name says the shape: "Eén lus" only without a dead end. `spurWarned`: the amber line about
// there and back is already shown, so the title does not repeat it.
export function proposalTitle(p: RouteProposal, spurWarned = false): string {
  const ends = p.deadEnds ?? 0;
  if (p.style === 'simple') {
    const branches = ends > 1 ? ` over ${countWord(ends)} takken` : '';
    if (p.repeats) return `${p.repeats} × de helling op en af${branches ? `,${branches}` : ''}`;
    return branches ? `Heen en terug${branches}` : 'Heen en terug over hetzelfde pad';
  }
  if (ends > 0) {
    const base = !p.hills ? 'Lus' : p.hills === 1 ? 'Lus langs een helling' : `Lus langs ${p.hills} hellingen`;
    if (spurWarned && deadEndLine(p)) return base;
    return `${base} met ${ends === 1 ? 'een stuk' : `${countWord(ends)} stukken`} heen en terug`;
  }
  if (!p.hills) return 'Eén lus';
  return p.hills === 1 ? 'Eén lus langs een helling' : `Eén lus langs ${p.hills} hellingen`;
}

// The expected time of a loop on its real distance and ascent, without breaks: a walk on the walking norm or your own
// climbing pace (engine/goals/hikeTarget.ts#hikeMinutes), a run on your own pace (runTime.ts#runMinutes).
export function loopMinutes(p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget | undefined): number | undefined {
  if (target?.minutes === undefined) return runMinutes(p, target);
  return hikeMinutes({ km: p.distanceM / 1000, up: p.ascentM, down: p.ascentM }, target.rates);
}

// Distance and ascent, plus the expected time.
export function proposalFacts(p: RouteProposal, target?: RouteTarget): string {
  const facts = `${km(p.distanceM)} · ${climbFact(p.ascentM, p.targetAscentM !== undefined)}`;
  const minutes = loopMinutes(p, target);
  return minutes === undefined ? facts : `${facts} · ${target?.run ? runRouteText.about(aboutMinutesText(minutes)) : `ongeveer ${walkTimeText(minutes)}`}`;
}

// routeSheet.ts#loopLines recognises the amber line of a too long walk by this start: change
// them together.
export const LONGER_WALK_LEAD = 'Deze lus duurt ongeveer';
export const longerWalkLine = (loop: number, training: number): string => `${LONGER_WALK_LEAD} ${walkTimeText(loop)}, langer dan de ${walkTimeText(training)} van je training.`;

// Repeats on a slope stop at the climb the training asks. What is left, up to this share, is the easy running before and
// after, which is part of the training: said as a plain line, not as a loop that is too short.
const EASY_AROUND_MAX = 0.4;
const EASY_AROUND_MIN = 5;
export function easyAroundLine(p: RouteProposal, target: RouteTarget): string | undefined {
  const asked = askedRunMinutes(target);
  const loop = runMinutes(p, target);
  if (asked === undefined || loop === undefined || target.run?.moved || !target.hillRepeats || !p.repeats || p.ascentCapped) return undefined;
  if (withinLoopBand(p, target) || asked - loop < EASY_AROUND_MIN || loop < asked * (1 - EASY_AROUND_MAX)) return undefined;
  return runRouteText.easyAround(minutesText(asked));
}
// The amber line of a run whose loop takes clearly shorter or longer than the training.
function runTimeLine(p: RouteProposal, target: RouteTarget): string | undefined {
  const asked = askedRunMinutes(target);
  const loop = runMinutes(p, target);
  if (asked === undefined || loop === undefined || withinLoopBand(p, target) || easyAroundLine(p, target)) return undefined;
  // The length searched has a floor and a ceiling (routeTarget.ts), the minutes have not: equal texts say nothing.
  if (aboutMinutesText(loop) === minutesText(asked) || !timeOffMatters(loop, asked)) return undefined;
  if (target.run?.moved) return runRouteText[loop < asked ? 'shorterThanAsked' : 'longerThanAsked'](aboutMinutesText(loop));
  return runRouteText[loop < asked ? 'shorter' : 'longer'](aboutMinutesText(loop), minutesText(asked));
}

/** The same in a few words, for a row to choose from: "20 min langer". */
export function runTimeMark(p: RouteProposal, target: RouteTarget): string | undefined {
  const asked = askedRunMinutes(target);
  const loop = runMinutes(p, target);
  if (asked === undefined || loop === undefined || !runTimeLine(p, target)) return undefined;
  return runRouteText[loop < asked ? 'markShorter' : 'markLonger'](Math.abs(Math.round(loop) - asked));
}

// A walk is too long when its time is more than CLOSE_ENOUGH over the training's, also on the
// rounded numbers shown (5 minutes).
export function walkTooLong(p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean {
  const loop = loopMinutes(p, target);
  if (loop === undefined || target.minutes === undefined) return false;
  return loop > target.minutes * (1 + CLOSE_ENOUGH) && walkTimeText(loop) !== walkTimeText(target.minutes);
}

// What a walk's time rests on, in one muted line.
export function walkBasisLine(rates: WalkRates | undefined): string {
  if (!rates || rates.basis === 'norm') {
    return `Gerekend op de wandelnorm: ${formatNumberNL(NORM_WALK_RATES.flatKmh, 0)} km per uur, ${formatNumberNL(NORM_WALK_RATES.upMph, 0)} m per uur omhoog en ${formatNumberNL(NORM_WALK_RATES.downMph, 0)} omlaag. Zonder pauzes en zonder rugzak.`;
  }
  const up = `${formatNumberNL(round10(rates.upMph), 0)} m per uur omhoog`;
  const pack = rates.packKg !== undefined ? `, met ${formatNumberNL(rates.packKg, 1)} kg rugzak` : '';
  return `Op je eigen klimtempo: ${up}${pack}. Zonder pauzes.`;
}

// When the asked ascent does not fit the duration (duration wins), one line with what it costs
// and what fits. Else undefined.
export function walkFitLine(target: RouteTarget): string | undefined {
  const asked = askedAscent(target);
  if (target.minutes === undefined || !(asked > target.ascentM) || asked < MIN_ASCENT_TARGET_M) return undefined;
  const cost = hikeMinutes({ km: 0, up: asked, down: asked }, target.rates);
  const on = target.rates?.basis === 'own' ? 'op je eigen klimtempo' : 'op de wandelnorm';
  return `${formatNumberNL(asked, 0)} m op en af kost ${on} ${walkTimeText(cost)}. In ${walkTimeText(target.minutes)} past ${formatNumberNL(target.ascentM, 0)} m.`;
}

// The notice for a loop more than SHORT_LIMIT short (routeSheet.ts#loopLines recognises it).
export const shortLine = (p: Pick<RouteProposal, 'distanceM'>, target: RouteTarget): string => `${km(p.distanceM)}, korter dan de ${formatNumberNL(target.distanceKm, 1)} km van ${aimWord(target)}.`;

// A loop's ascent is out of bounds when more than double what was asked, or with flat over
// FLAT_ASCENT_NOTE_M (too little is covered by ascentNotice).
export const ASCENT_OVER_FACTOR = 2;
export const FLAT_ASCENT_NOTE_M = 100;
// Same shape as shortLine; routeSheet.ts#loopLines recognises it by its start, so change them
// together via ascentOverLead.
export const ascentOverLead = (p: Pick<RouteProposal, 'ascentM'>): string => `${formatNumberNL(round10(p.ascentM), 0)} hoogtemeters,`;
export function ascentOverLine(p: Pick<RouteProposal, 'ascentM'>, target: RouteTarget): string | undefined {
  const asked = askedAscent(target);
  if (asked >= MIN_ASCENT_TARGET_M) {
    if (!(p.ascentM > asked * ASCENT_OVER_FACTOR) || round10(p.ascentM) <= asked) return undefined;
    return `${ascentOverLead(p)} meer dan de ${formatNumberNL(asked, 0)} van ${aimWord(target)}.`;
  }
  if (target.flat && p.ascentM > FLAT_ASCENT_NOTE_M) return `${ascentOverLead(p)} terwijl je een vlakke wandeling vroeg.`;
  return undefined;
}

// A loop with a there-and-back stretch (approach excluded) is amber. routeSheet.ts#loopLines
// recognises this start.
const DEAD_END_LEAD = 'Deze lus heeft';
export const deadEndLine = (p: Pick<RouteProposal, 'style' | 'deadEnds'>): string | undefined =>
  p.style === 'adventure' && (p.deadEnds ?? 0) > 0 ? `${DEAD_END_LEAD} ${p.deadEnds === 1 ? 'een stuk' : `${countWord(p.deadEnds as number)} stukken`} heen en terug.` : undefined;

// From this length along a big road the loop says so: the request already avoids them.
export const BIG_ROAD_NOTE_M = 300;
// routeSheet.ts#loopLines recognises the line by this start: change them together through this
// constant.
export const BIG_ROAD_LEAD = 'Langs een grote weg:';
export const bigRoadLine = (meters: number): string => `${BIG_ROAD_LEAD} ${km(meters)}.`;

// When out and back starts at the foot, one line says how to get there: walking or driving,
// estimated as in trainingSpots.ts.
export function footStartLine(p: Pick<RouteProposal, 'footStartM'>): string | undefined {
  if (p.footStartM === undefined) return undefined;
  const straight = p.footStartM / 1000;
  const drive = Math.max(1, driveMinutes(straight));
  if (roadKm(straight) <= WALKABLE_ROAD_KM) {
    const walk = Math.max(1, walkMinutes(straight));
    return `Begint bij de voet van de helling, ${km(p.footStartM)} van je plek: ${walk} ${plural(walk, 'minuut', 'minuten')} lopen of ${drive} ${plural(drive, 'minuut', 'minuten')} rijden.`;
  }
  return `Begint bij de voet van de helling, ${drive} ${plural(drive, 'minuut', 'minuten')} rijden van je plek.`;
}

// What to know about the loop besides the numbers, in short sentences. `climbMarked`: the hill
// is marked on the map now.
export function proposalNotes(p: RouteProposal, target: RouteTarget, climbMarked = true): string[] {
  const notes: string[] = [];
  const foot = footStartLine(p);
  if (foot) notes.push(foot);
  if (p.style === 'simple' && p.climbM && p.climbLengthM) {
    const climb = `${formatNumberNL(Math.round(p.climbM), 0)} m omhoog over ${formatNumberNL(Math.round(p.climbLengthM / 10) * 10, 0)} m`;
    // Repeats: the hill is marked on the map, the line says what you do there.
    const repeats = (p.repeats ?? 0) > 1 ? `hier ${p.repeats} keer op, ` : '';
    notes.push(climbMarked && climbStretch(p) ? `Gemarkeerd op de kaart: ${repeats}${climb}.` : `De helling: ${repeats}${climb}.`);
  }
  if (p.style === 'simple' && (p.repeats ?? 0) > 1) notes.push('Op dezelfde helling kan je horloge naar het verkeerde stuk springen.');
  if (p.startGapM !== undefined) notes.push(`Het dichtstbijzijnde pad ligt ${formatNumberNL(round10(p.startGapM), 0)} m van je startpunt; dat stuk is een rechte lijn.`);
  const d = target.distanceKm * 1000;
  // Compare on the numbers shown (100 m): equal figures are not shorter.
  const shortBy = Math.round(d / 100) - Math.round(p.distanceM / 100);
  const walk = target.minutes !== undefined;
  // A running round loop shows its length as a number (routeSheet.ts#loopMark), not a sentence.
  const loopNumber = p.style === 'adventure' && !walk;
  const time = runTimeLine(p, target);
  // A run on time says it in time, and only when it is clearly off: its time already stands beside the distance.
  if (askedRunMinutes(target) !== undefined) {
    const around = easyAroundLine(p, target);
    if (time ?? around) notes.push((time ?? around) as string);
  } else if (!loopNumber && tooShort(p, target)) notes.push(shortLine(p, target));
  // A walk is a duration: too long is said in time, in amber, not in kilometres.
  else if (walk && walkTooLong(p, target)) notes.push(longerWalkLine(loopMinutes(p, target) as number, target.minutes as number));
  else if (!loopNumber && shortBy > 0) notes.push(`${km(shortBy * 100)} korter dan ${aimWord(target)}. Tot ${formatNumberNL(Math.round(SHORT_LIMIT * 100), 0)} procent korter is goed genoeg.`);
  else if (!loopNumber && !walk && p.distanceM > d * (1 + overLimitOf(target))) notes.push(`Langer dan de ${formatNumberNL(target.distanceKm, 1)} km van ${aimWord(target)}.`);
  const over = ascentOverLine(p, target);
  if (over) notes.push(over);
  if (p.ascentCapped) notes.push(p.ascentCapRepeats ? ascentRepeatsLine(target) : ascentCappedLine(target, p.ascentCapFactor));
  if (p.notice) notes.push(p.notice);
  const spur = deadEndLine(p);
  if (spur) notes.push(spur);
  if ((p.bigRoadM ?? 0) >= BIG_ROAD_NOTE_M) notes.push(bigRoadLine(p.bigRoadM as number));
  // For a walk: what the time rests on and whether the ascent fits in the duration.
  if (walk) {
    const fit = walkFitLine(target);
    if (fit) notes.push(fit);
    notes.push(walkBasisLine(target.rates));
  }
  return notes;
}
