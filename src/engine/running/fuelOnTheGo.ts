// What to eat on a long training or trek: a range of grams of carbohydrate and what that is in food.
// Only duration, kind and effort; no logging, calories or body weight, not medical advice.
// 30 to 60 g per hour for 1 to 2.5 hours (Thomas, Erdman and Burke 2016, ACSM); walking takes 30 to 40.
// Below 90 minutes no line (as engine/today/eveningBefore.ts#LONG_MINUTES). Heat changes no grams, only the
// water (engine/body/sweat.ts). Practising helps the gut (Jeukendrup 2017). Pure.

import type { SessionTemplate } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { templateSport } from '../history/sports';
import { dayCount } from '../week/leave';
import { isNum } from '../../utils/guards';
import { locale } from '../../text/language';

// The setting.

export interface FuelSettingsInput {
  fuelOnTheGo?: boolean;
}

/** Absent is on. */
export function fuelOn(s: FuelSettingsInput | undefined): boolean {
  return s?.fuelOnTheGo !== false;
}

// The limits.

/** From this duration (minutes) there is a line. */
export const FUEL_FROM_MINUTES = 90;

/** A trek day without its own walking time. Own assumption, named on the screen; a GR5 stage averages just
 * over five hours without breaks (official site). */
export const TREK_DAY_HOURS = 6;

export type FuelActivity = 'run' | 'walk';
export type FuelIntensity = 'easy' | 'hard';

// Grams per hour per kind and effort. Running: Thomas 2016, easy in the lower half, hard in the upper.
// Walking: 30 to 40, also when hard.
const PER_HOUR: Record<FuelActivity, Record<FuelIntensity, [number, number]>> = {
  run: { easy: [30, 45], hard: [45, 60] },
  walk: { easy: [30, 40], hard: [30, 40] },
};

// What you take.

export type FuelItemId = 'gel' | 'banaan' | 'krentenbol' | 'dadels' | 'boterham';

export interface FuelItem {
  id: FuelItemId;
  // Carbohydrate in one piece or portion, rounded to 5.
  grams: number;
  one: string;
  many: string;
}

/** Grams per piece are rounded from the NEVO table (RIVM) and common packaging. gel 25; banana 120 g: 25;
 * currant bun 60 g: 30; dried date 8 g: 5; slice of wholemeal bread 35 g: 15. */
export const FUEL_ITEMS: Record<FuelItemId, FuelItem> = {
  gel: { id: 'gel', grams: 25, one: 'gel', many: 'gels' },
  banaan: { id: 'banaan', grams: 25, one: 'banaan', many: 'bananen' },
  krentenbol: { id: 'krentenbol', grams: 30, one: 'krentenbol', many: 'krentenbollen' },
  dadels: { id: 'dadels', grams: 25, one: 'portie van 5 dadels', many: 'porties van 5 dadels' },
  boterham: { id: 'boterham', grams: 15, one: 'boterham', many: 'boterhammen' },
};

// The calculation.

export interface FuelEstimate {
  activity: FuelActivity;
  intensity: FuelIntensity;
  minutes: number;
  perHour: [number, number];
  // The whole training or day, rounded to 5 grams.
  grams: [number, number];
}

const round5 = (g: number) => Math.round(g / 5) * 5;

/** Nothing without a duration, below the limit or with a nonsense value. */
export function fuelFor(minutes: number | undefined | null, activity: FuelActivity, intensity: FuelIntensity = 'easy'): FuelEstimate | undefined {
  if (!isNum(minutes) || minutes < FUEL_FROM_MINUTES) return undefined;
  const perHour = PER_HOUR[activity][intensity];
  const hours = minutes / 60;
  return { activity, intensity, minutes, perHour, grams: [round5(perHour[0] * hours), round5(perHour[1] * hours)] };
}

// Running or walking, also a mountain trek or pack training. Cycling, strength and count-only sports get no line.
function fuelActivityOf(template: Pick<SessionTemplate, 'type' | 'sport' | 'countedSport' | 'customSport'>): FuelActivity | undefined {
  const sport = templateSport(template as SessionTemplate);
  if (sport === 'running') return 'run';
  if (sport === 'hiking') return 'walk';
  return undefined;
}

// Hard when the load profile of the training is high (tempo, intervals, a test).
function fuelIntensityOf(template: Pick<SessionTemplate, 'baseStressProfile'>): FuelIntensity {
  return template.baseStressProfile?.intensity === 'high' ? 'hard' : 'easy';
}

/** Undefined when it is no run or walk, or too short. */
export function fuelForTraining(template: SessionTemplate, minutes: number | undefined): FuelEstimate | undefined {
  const activity = fuelActivityOf(template);
  if (!activity) return undefined;
  return fuelFor(minutes, activity, fuelIntensityOf(template));
}

/** With the walking time when known (a stage), else the six-hour assumption. */
export interface TrekFuel extends FuelEstimate {
  hoursAssumed: boolean;
  days: number;
}

export function fuelForTrekDay(minutes?: number | null, days = 1): TrekFuel | undefined {
  const known = isNum(minutes) && minutes > 0;
  const est = fuelFor(known ? minutes : TREK_DAY_HOURS * 60, 'walk', 'easy');
  if (!est) return undefined;
  return { ...est, hoursAssumed: !known, days: isNum(days) && days >= 1 ? Math.floor(days) : 1 };
}

/** Whole pieces for the range, at least one. */
export function countFor(grams: [number, number], item: FuelItem): [number, number] {
  const lo = Math.max(1, Math.round(grams[0] / item.grams));
  const hi = Math.max(lo, Math.round(grams[1] / item.grams));
  return [lo, hi];
}

// The texts.

const range = ([lo, hi]: [number, number]) => (lo === hi ? `${lo}` : `${lo} tot ${hi}`);
const countText = (c: [number, number], item: FuelItem) => `${range(c)} ${c[1] === 1 ? item.one : item.many}`;
const gramsText = (g: [number, number]) => `${range(g)} g koolhydraten`;

// Running leans on gels, walking and treks on real food.
const MAIN_ITEM: Record<FuelActivity, FuelItemId> = { run: 'gel', walk: 'krentenbol' };

/** The shortest form, for a narrow cell on the Briefing: "2 tot 4 gels". */
export function fuelShortText(est: FuelEstimate): string {
  const item = FUEL_ITEMS[MAIN_ITEM[est.activity]];
  return countText(countFor(est.grams, item), item);
}

/** The line for "De avond ervoor", one sentence. */
export function fuelEveningLine(est: FuelEstimate): string {
  const item = FUEL_ITEMS[MAIN_ITEM[est.activity]];
  return `Eten mee: ${gramsText(est.grams)}, ${countText(countFor(est.grams, item), item)} of bananen.`;
}

// What a trek day rests on: the walking time of the stage, or the assumption.
function trekBasis(est: TrekFuel): string {
  const hours = (est.minutes / 60).toLocaleString(locale(), { maximumFractionDigits: 1 });
  return est.hoursAssumed ? `bij een aanname van ${hours} uur lopen` : `bij ${hours} uur lopen`;
}

/** A trek day has no walking time, so the assumption is in the sentence. */
export function trekEveningLine(est: TrekFuel): string {
  return `Eten voor de dag: ${gramsText(est.grams)}, ${trekBasis(est)}.`;
}

export const PRACTICE_LINE = 'Oefen het onderweg op lange trainingen: je darmen wennen eraan, en op de dag zelf weet je wat je verdraagt.';
const PRACTICE_SHORT = 'Oefen het onderweg op lange trainingen.';
export const NOT_MEDICAL = 'Een indicatie, geen medisch advies en geen voorschrift.';

/** The block on the training screen: the range with some food and the practice sentence. */
export function fuelCardLines(est: FuelEstimate): string[] {
  const head = `${gramsText(est.grams)} voor ${est.minutes} min`;
  if (est.activity === 'run') {
    const gel = FUEL_ITEMS.gel;
    return [`${head}: ${countText(countFor(est.grams, gel), gel)}, of per gel een banaan, krentenbol of vijf dadels.`, PRACTICE_SHORT];
  }
  const bun = FUEL_ITEMS.krentenbol;
  return [`${head}: ${countText(countFor(est.grams, bun), bun)}, of bananen, boterhammen of dadels.`, PRACTICE_SHORT];
}

function realFoodText(grams: [number, number]): string {
  const bun = FUEL_ITEMS.krentenbol;
  const banana = FUEL_ITEMS.banaan;
  const bread = FUEL_ITEMS.boterham;
  return `Dat is ${countText(countFor(grams, bun), bun)} (${bun.grams}\u00a0g), of een mix met bananen (${banana.grams}\u00a0g), boterhammen (${bread.grams}\u00a0g) of dadels.`;
}

/** Per day for a trek or stage, real food first. Water stands apart. */
export function trekFuelLines(est: TrekFuel): string[] {
  const lines = [`Per dag ongeveer ${gramsText(est.grams)}, ${trekBasis(est)}: ${range(est.perHour)} g per uur.`];
  lines.push(realFoodText(est.grams));
  if (est.days > 1) lines.push(`Voor ${est.days} dagen: ${gramsText([est.grams[0] * est.days, est.grams[1] * est.days])}, verdeeld over de dagen. Een ontbijt en avondeten komen erbij.`);
  lines.push(PRACTICE_LINE);
  return lines;
}

/** One line for the card Tochten. */
export function trekFuelSummary(est: TrekFuel): string {
  return `Eten per dag ongeveer ${gramsText(est.grams)} ${trekBasis(est)}, vooral echt eten. ${PRACTICE_SHORT}`;
}

/** A trek from "Vrij en vakantie": per day, with the six-hour assumption. */
export function fuelForTrekPeriod(period: Pick<LeavePeriod, 'kind' | 'startDate' | 'endDate'>): TrekFuel | undefined {
  if (period.kind !== 'trek') return undefined;
  return fuelForTrekDay(undefined, Math.max(1, dayCount(period)));
}
