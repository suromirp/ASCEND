// ASCEND: het voorstel om de hoogtemeters van één training te verlagen naar wat in de buurt kan (I-399,
// besluit docs/beslissingen/2026-12-13-hoogte-voorstel.md). De amberregel in het blad Route klopt: de
// training vraagt meer dan de omgeving geeft. Dit is het voorstel erbij, met Akkoord en Niet nu, en de
// manieren om de meters toch te halen.
//
// De 300 meter komt uit het sjabloon (`outdoorTarget.targetElevationM`, bij de Lange duurloop) of uit de
// stap van de week (`elevationGainM`). Het doel zelf en het sjabloon blijven zoals ze zijn: het voorstel
// geldt voor deze ene geplande training, op dit toestel, tot de dag voorbij is (zoals de plek van Start
// bij, engine/startPlaceChoice.ts). Puur: het bewaren staat in storage/ascentAsk.ts. Plant niets stil.

import type { RouteTarget } from '../models/route';
import { MAX_REPEATS, MIN_ASCENT_TARGET_M, MIN_CLIMB_M, SHORT_ASCENT, askedAscent, type TerrainFound } from './routePlanner';
import type { OutdoorPlus } from './routeClimbPlan';
import { addDays } from '../utils/dates';
import { formatNumberNL } from '../utils/number';

export interface AscentAsk {
  // De dag van de geplande training: daarna vervalt het.
  date: string;
  // Akkoord: de vraag voor deze training is verlaagd van `from` naar `to` meter.
  lowered?: { from: number; to: number };
  // Niet nu: de vraag blijft `declined` meter en het voorstel komt er voor dat getal niet meer.
  declined?: number;
}
export type AscentAsks = Record<string, AscentAsk>;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENTRIES = 60;
const meters = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000;

function cleanAsk(raw: unknown): AscentAsk | undefined {
  const a = raw as Partial<AscentAsk> | null | undefined;
  if (!a || typeof a !== 'object' || typeof a.date !== 'string' || !ISO_DAY.test(a.date)) return undefined;
  const l = a.lowered as Partial<{ from: number; to: number }> | undefined;
  const lowered = l && typeof l === 'object' && meters(l.from) && meters(l.to) && l.to < l.from ? { from: l.from, to: l.to } : undefined;
  const declined = meters(a.declined) ? a.declined : undefined;
  if (!lowered && declined === undefined) return undefined;
  return { date: a.date, ...(lowered ? { lowered } : {}), ...(declined !== undefined ? { declined } : {}) };
}

// Wat er bewaard staat, gelezen; alles wat niet klopt valt weg.
export function cleanAsks(raw: unknown): AscentAsks {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: AscentAsks = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const a = cleanAsk(value);
    if (a) out[id] = a;
  }
  return out;
}

// De keuze voor deze geplande training op deze dag, zolang de dag niet voorbij is. Een training die naar een
// andere dag verschoof begint opnieuw.
export function askFor(map: AscentAsks, sessionId: string | undefined, date: string, today: string): AscentAsk | undefined {
  if (!sessionId) return undefined;
  const a = map[sessionId];
  return a && a.date === date && a.date >= today ? a : undefined;
}

// Zet of wist de keuze van één training; voorbije dagen en wat boven het plafond uitkomt gaan weg.
export function withAsk(map: AscentAsks, sessionId: string, ask: AscentAsk | undefined, today: string): AscentAsks {
  const next: AscentAsks = { ...map };
  if (ask) next[sessionId] = ask;
  else delete next[sessionId];
  const from = addDays(today, -1);
  const kept = Object.entries(next).filter(([, a]) => a.date >= from).sort((x, y) => (x[1].date < y[1].date ? 1 : -1)).slice(0, MAX_ENTRIES);
  return Object.fromEntries(kept);
}

// De vraag van een geplande training, na Akkoord: het verlaagde getal, anders niets (de training zelf).
export const loweredAscent = (ask: AscentAsk | undefined): number | undefined => ask?.lowered?.to;

// Het verlaagde getal van een geplande training op een dag, voor wie de vraag leest zonder het blad Route
// (Briefing, hartkaart, De avond ervoor): één helper, dezelfde regels als askFor.
export const loweredAscentFor = (map: AscentAsks | undefined, sessionId: string | undefined, date: string, today: string): number | undefined =>
  map ? loweredAscent(askFor(map, sessionId, date, today)) : undefined;

const round10 = (v: number) => Math.round(v / 10) * 10;
const hm = (v: number) => `${formatNumberNL(round10(v), 0)} m`;

export interface AscentAskInput {
  // De training zoals hij nu vraagt (met de verlaging, als die er is).
  target: RouteTarget;
  // De hoogste stijging van de lussen die er zijn; afwezig als er geen lus is.
  bestAscentM: number | undefined;
  found?: TerrainFound;
  // De rij Buiten plus (routeClimbPlan.ts#outdoorPlus): een helling of trap uit de gids, of de loopband.
  plus?: OutdoorPlus;
  ask?: AscentAsk;
  // De instelling Hoogtemeters verlagen voorstellen; afwezig is aan.
  enabled: boolean;
}

export type AscentAskView =
  | { kind: 'offer'; from: number; to: number; question: string; ways: string[] }
  | { kind: 'lowered'; from: number; to: number; line: string };

export const OFFER_TITLE = 'Minder hoogtemeters';
export const TREADMILL_COUNT_LINE = 'Op de loopband met helling telt het als schatting, niet als gemeten hoogtemeters.';

// De manieren om de gevraagde meters toch te halen, in de volgorde van de eigenaar: dezelfde helling herhalen,
// ernaartoe rijden, de loopband. Alleen wat er is en wat klopt; een manier zonder grond blijft weg.
export function ascentWays(asked: number, found: TerrainFound | undefined, plus: OutdoorPlus | undefined): string[] {
  const ways: string[] = [];
  if (found && found.hills > 0 && found.tallestM !== undefined && found.tallestM >= MIN_CLIMB_M) {
    const reps = Math.ceil(asked / found.tallestM);
    if (reps <= MAX_REPEATS) ways.push(`Dezelfde helling herhalen: ${formatNumberNL(Math.round(found.tallestM), 0)} m boven je plek, ${reps} keer op en neer.`);
  }
  if (plus?.kind === 'spot') ways.push(`Ernaartoe gaan: ${plus.spotLine}`);
  if (plus?.kind === 'treadmill') ways.push(TREADMILL_COUNT_LINE);
  return ways;
}

export function ascentAsk(i: AscentAskInput): AscentAskView | undefined {
  if (!i.enabled || i.target.plannedWalk || i.target.minutes !== undefined) return undefined;
  const lowered = i.ask?.lowered;
  if (lowered) return { kind: 'lowered', from: lowered.from, to: lowered.to, line: `De training vraagt voor nu ${hm(lowered.to)} in plaats van ${hm(lowered.from)}.` };
  const asked = askedAscent(i.target);
  if (asked < MIN_ASCENT_TARGET_M || i.bestAscentM === undefined || i.bestAscentM >= asked * SHORT_ASCENT) return undefined;
  if (i.ask?.declined === round10(asked)) return undefined;
  const to = round10(i.bestAscentM);
  if (to < MIN_ASCENT_TARGET_M || to >= asked) return undefined;
  return {
    kind: 'offer',
    from: round10(asked),
    to,
    question: `Hier haal je ongeveer ${hm(to)}; de training vraagt ${hm(asked)}. Vraag voor deze training ${hm(to)}?`,
    ways: ascentWays(asked, i.found, i.plus),
  };
}
