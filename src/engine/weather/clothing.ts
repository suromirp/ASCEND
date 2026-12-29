// What to wear for an outdoor training. The numbers are common practice, not a validated table.
// T is the felt temperature plus a bonus per sport; Th is half that bonus, for hands and feet.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { WeatherForecast } from '../../models/weather';
import { templateSport } from '../history/sports';
import { weatherForTraining, weatherLine, windOnlyPhrase, type SessionWeather } from './weather';
import { capitalize } from '../../utils/capitalize';
import { joinNL } from '../../utils/joinNL';
import { weatherText } from '../../text/weather';

export type ClothingKind =
  | 'easy_run' | 'long_run' | 'tempo' | 'intervals' | 'race'
  | 'ruck_walk' | 'mountain' | 'rest_walk' | 'bike';

// Degrees Celsius added to the felt temperature. Our own estimate: only the direction is
// certain, harder is warmer.
const WARMTH_BONUS_C: Record<ClothingKind, number> = {
  easy_run: 6,
  long_run: 5,
  tempo: 8,
  // Rest between the reps, so a bit under a race.
  intervals: 9,
  race: 9,
  ruck_walk: 4,
  // Plus an extra layer in the pack: breaks, descents and summit wind cool fast.
  mountain: 4,
  rest_walk: 2,
  // Less heat than running; riding wind is not in the felt temperature.
  bike: 2,
};

const KIND_BY_TEMPLATE: Record<string, ClothingKind> = {
  tpl_easy_run: 'easy_run',
  tpl_recovery_run: 'easy_run',
  tpl_walk_jog: 'easy_run',
  tpl_walk_jog_long: 'easy_run',
  tpl_strides_run: 'easy_run',
  tpl_long_run: 'long_run',
  tpl_tempo_run: 'tempo',
  tpl_progression_run: 'tempo',
  tpl_test_run: 'tempo',
  tpl_intervals: 'intervals',
  tpl_hill_intervals: 'intervals',
  tpl_hills_descent: 'intervals',
  tpl_fartlek: 'intervals',
  tpl_race: 'race',
  tpl_ruck_walk: 'ruck_walk',
  tpl_bergconditie: 'ruck_walk',
  tpl_hike_day_one: 'ruck_walk',
  tpl_mountain_hike: 'mountain',
  tpl_bike: 'bike',
};

// Undefined for strength and rest. Your own template falls back on its sport.
export function clothingKind(template: SessionTemplate): ClothingKind | undefined {
  if (template.type === 'strength' || template.type === 'recovery') return undefined;
  const known = KIND_BY_TEMPLATE[template.id];
  if (known) return known;
  const sport = templateSport(template);
  if (sport === 'running') return 'easy_run';
  if (sport === 'hiking') return 'ruck_walk';
  if (sport === 'cycling') return 'bike';
  return undefined;
}

const isRun = (k: ClothingKind) => k === 'easy_run' || k === 'long_run' || k === 'tempo' || k === 'intervals' || k === 'race';
const isWalk = (k: ClothingKind) => k === 'ruck_walk' || k === 'mountain' || k === 'rest_walk';

// A heat acclimation session. Recognised by id or name because no template exists for it, so it
// never gets advice to dress lighter.
export function isHeatSession(template: Pick<SessionTemplate, 'id' | 'name'>): boolean {
  return /heat|hitte|warmtetraining/i.test(`${template.id} ${template.name}`);
}

// Degrees Celsius unless said otherwise.
const CLOTHING_RULES = {
  // Torso bands on T, from cycling and running sources; certainty low to medium.
  torsoLight: 22,
  torsoShort: 15,
  torsoThinLong: 10,
  torsoThermo: 5,
  torsoSecondLayer: 0,
  // Legs: the sources put the switch from short to long between 10 and 15.
  shortsFrom: 12,
  // Hands and head, on Th. Cycling: Th is the felt temperature minus 2.
  glovesThin: 8,
  glovesWarm: 2,
  headBand: 6,
  headHat: 0,
  bikeHandsPenalty: 2,
  // Cycling overshoes below this felt temperature.
  overshoesFeels: 4,
  // Wind: our own choice, about Beaufort 4. The weather verdict starts much higher; a thin
  // jacket costs little.
  windKmh: 20,
  gustKmh: 40,
  windJacketBelow: 16,
  windSkipIntervalsAbove: 8,
  // Rain: 1 mm is the limit of the weather verdict; a 60 percent chance counts too.
  rainMm: 1,
  rainProbWet: 60,
  rainProbShower: 30,
  rainRunNoJacketFrom: 16,
  rainBikeLongMinutes: 45,
  rainDryKitBelowFeels: 8,
  rainDryKitMinutes: 60,
  showerLongMinutes: 90,
  // Sun: WHO UV bands (3, and 6 or more); the 45 minutes is our own choice.
  uvSunscreen: 3,
  uvStrong: 6,
  sunMinutes: 45,
  hotT: 22,
  hotFeels: 25,
  // A pleasant day: T from the short sleeve band (15) up to 22 and dry. A lower bound would
  // clash with torso(), which says long sleeves under 15.
  pleasantFrom: 15,
  pleasantTo: 22,
  // The first ten minutes feel cool when T is this far above the felt temperature, and only when
  // it is cool at all.
  startCoolExtraC: 5,
  startCoolBelowFeels: 14,
  // Warm-up jacket for intervals and race: same idea, with its own limit.
  warmupJacketBelowFeels: 12,
  // Skin: the "cold" limit of the weather verdict.
  skinCoverFeels: -5,
  // Rucksack sentence: walks with a rucksack longer than this, and every mountain hike.
  packMinutes: 90,
  packWarmLayerBelow: 14,
  packDryShirtBelow: 10,
  packHatGlovesBelow: 6,
  // At most this many lines; the rucksack sentence comes on top.
  maxLines: 4,
} as const;

// From this duration the advice names sunscreen; engine/route/outdoorSun.ts follows it.
export const SUNSCREEN_MINUTES = CLOTHING_RULES.sunMinutes;

export interface ClothingInput {
  kind: ClothingKind;
  minutes: number;
  feelsC: number;
  windKmh: number;
  gustKmh: number;
  precipMm: number;
  precipProb?: number;
  uvIndex?: number;
  dark: boolean;
  snow?: boolean;
  heatSession?: boolean;
  // Your own nudge in degrees for this sport: plus means you run warm.
  adjustC?: number;
}

// What you put on, as one picture each; the words are weatherText.wear.
export type WearItem =
  | 'airyShirt' | 'shortSleeves' | 'thinLongSleeves' | 'thermalLongSleeves' | 'thermal' | 'thinMidLayer' | 'warmMidLayer' | 'windproofLayer'
  | 'shorts' | 'longTights' | 'linedTights' | 'longTrousers' | 'secondLegLayer'
  | 'windJacket' | 'rainJacket' | 'warmUpJacket' | 'rainCap'
  | 'headband' | 'hatOverEars' | 'glovesThin' | 'glovesWarm';

export interface ClothingAdvice {
  // From the shirt outward. Empty when only the sentence says enough, as for a heat session.
  wear: WearItem[];
  // Cold enough to harm bare skin; a warning, so a picture names it too.
  coverSkin?: true;
  // At most four short lines, in fixed order: torso and legs, hands and head, outer layer and
  // feet, sun or dark.
  lines: string[];
  // On a hike: what goes in the rucksack, one sentence.
  packLine?: string;
  // True when one line is about darkness (it can drop on a crowded day); the weather line then
  // leaves darkness out.
  darkShown?: boolean;
  // True when any line names sunscreen.
  sunscreenShown?: boolean;
  // What a picture of clothes cannot carry: the lines about the feet and the sun, for a screen that shows `wear` as
  // pictures instead of `lines`.
  extras?: string[];
  // The wind as the weather line names it. With the weather line off the clothing sentence says
  // it (clothingLinesWithWind).
  wind?: string;
}

type BodyItem = Exclude<WearItem, 'windJacket' | 'rainJacket' | 'warmUpJacket' | 'rainCap' | 'headband' | 'hatOverEars' | 'glovesThin' | 'glovesWarm'>;

const sentence = (s: string) => `${capitalize(s)}.`;

type SunItem = 'sunscreen' | 'sunglasses' | 'cap' | 'water';
type PackItem = 'warmLayer' | 'hat' | 'gloves' | 'dryShirt' | 'windJacket' | 'rainJacket' | 'sunglasses' | 'drySocks' | 'gaiters';
const itemWords = (items: readonly (SunItem | PackItem)[]): string[] => items.map((i) => weatherText.item[i]);

type Slot = 'body' | 'ext' | 'outer' | 'feet' | 'sun' | 'dark';

export function clothingAdvice(input: ClothingInput): ClothingAdvice {
  const R = CLOTHING_RULES;
  const { kind } = input;
  const minutes = input.minutes > 0 ? input.minutes : 60;
  const adj = input.adjustC ?? 0;
  const bonus = WARMTH_BONUS_C[kind];
  const feels = input.feelsC;
  const T = feels + bonus + adj;
  const Th = kind === 'bike' ? feels - R.bikeHandsPenalty + adj : feels + bonus / 2 + adj;
  const bike = kind === 'bike';
  const run = isRun(kind);
  const walk = isWalk(kind);

  const wet = input.precipMm >= R.rainMm || (input.precipProb ?? 0) >= R.rainProbWet;
  const shower = !wet && (input.precipProb ?? 0) >= R.rainProbShower;
  const windy = input.windKmh >= R.windKmh || input.gustKmh >= R.gustKmh;
  const snow = !!input.snow;

  const lines: { slot: Slot; text: string; head?: string; hands?: string; skin?: string }[] = [];
  const packItemsList = packItems(input, minutes);
  const packLine = packSentence(input, packItemsList);

  // A heat session: dress for the heat on purpose, never lighter.
  if (input.heatSession) {
    lines.push({ slot: 'body', text: weatherText.clothes.heatSession });
    if (input.dark) lines.push({ slot: 'dark', text: darkText(kind) });
    return { wear: [], lines: lines.map((l) => l.text), packLine, darkShown: input.dark };
  }

  const extra = T - feels;
  let startText: string | undefined;
  let warmUpJacket = false;
  if (extra > R.startCoolExtraC && feels < R.startCoolBelowFeels && (run || kind === 'ruck_walk' || bike)) {
    startText = weatherText.clothes.coolStart;
  }
  if ((kind === 'intervals' || kind === 'race') && extra > R.startCoolExtraC && feels < R.warmupJacketBelowFeels) {
    warmUpJacket = true;
    startText = kind === 'race'
      ? weatherText.clothes.warmUpRace
      : weatherText.clothes.warmUpReps;
  }

  const sunParts: SunItem[] = [];
  if ((input.uvIndex ?? 0) >= R.uvSunscreen && minutes >= R.sunMinutes) {
    sunParts.push('sunscreen');
    if ((input.uvIndex ?? 0) >= R.uvStrong || kind === 'mountain') sunParts.push('sunglasses', 'cap');
  }
  if (snow && kind === 'mountain' && !sunParts.includes('sunglasses')) sunParts.push('sunglasses');
  const hot = T >= R.hotT || feels >= R.hotFeels;
  if (hot) {
    if (!sunParts.includes('cap')) sunParts.push('cap');
    sunParts.push('water');
  }

  const outerWear: WearItem[] = [];
  const outerParts = outerSentences();
  const body = torso();
  const feetText = feetSentence();
  const pleasant = T >= R.pleasantFrom && T < R.pleasantTo && !wet && !shower && !windy && !input.dark && sunParts.length === 0 && !feetText && !startText;
  if (pleasant) {
    // On a walk trousers are a given, so only the shirt is named.
    return { wear: body, lines: [walk ? weatherText.clothes.pleasantWalk : weatherText.clothes.pleasant], packLine };
  }

  lines.push({ slot: 'body', text: sentence(joinNL(body.map((item) => weatherText.clothes[item]))) + (startText ? ` ${startText}` : '') });

  const handWear = Th < R.glovesWarm ? 'glovesWarm' : Th < R.glovesThin ? 'glovesThin' : undefined;
  const headWear = Th < R.headHat ? 'hatOverEars' : Th < R.headBand ? 'headband' : undefined;
  const hands = handWear && weatherText.clothes[handWear];
  const head = headWear && weatherText.clothes[headWear];
  const skin = feels <= R.skinCoverFeels ? weatherText.clothes.coverSkin : undefined;
  if (hands || head || skin) {
    const items = [hands, head].filter((p): p is string => !!p);
    const parts = [...(items.length ? [sentence(joinNL(items))] : []), ...(skin ? [skin] : [])];
    lines.push({ slot: 'ext', text: parts.join(' '), hands, head, skin });
  }

  if (outerParts.length) lines.push({ slot: 'outer', text: outerParts.join(' ') });
  if (feetText) lines.push({ slot: 'feet', text: feetText });
  if (sunParts.length) lines.push({ slot: 'sun', text: sentence(joinNL(itemWords(sunParts))) });
  if (input.dark) lines.push({ slot: 'dark', text: darkText(kind) });

  // Too many lines: sun goes first, then the head, then the feet, never the torso.
  const drop = (slot: Slot) => {
    const i = lines.findIndex((l) => l.slot === slot);
    if (i >= 0) lines.splice(i, 1);
  };
  if (lines.length > R.maxLines) drop('sun');
  if (lines.length > R.maxLines) {
    const ext = lines.find((l) => l.slot === 'ext');
    if (ext) {
      const rest = [ext.hands].filter((p): p is string => !!p);
      const parts = [...(rest.length ? [sentence(joinNL(rest))] : []), ...(ext.skin ? [ext.skin] : [])];
      if (parts.length === 0) drop('ext');
      else ext.text = parts.join(' ');
    }
  }
  if (lines.length > R.maxLines) drop('feet');

  const extras = lines.filter((l) => l.slot === 'feet' || l.slot === 'sun').map((l) => l.text);
  const sunscreen = sunParts.includes('sunscreen');
  const sunscreenShown = sunscreen && lines.some((l) => l.slot === 'sun');
  // One jacket is enough: with one to run in, the one for the warm-up adds nothing.
  if (warmUpJacket && !body.includes('windproofLayer') && !outerWear.includes('windJacket') && !outerWear.includes('rainJacket')) outerWear.push('warmUpJacket');
  return {
    wear: [...body, ...outerWear, ...(headWear ? [headWear] as const : []), ...(handWear ? [handWear] as const : [])],
    ...(skin ? { coverSkin: true as const } : {}),
    lines: lines.map((l) => l.text),
    packLine,
    darkShown: lines.some((l) => l.slot === 'dark'),
    ...(sunscreenShown ? { sunscreenShown } : {}),
    ...(extras.length ? { extras } : {}),
  };

  function torso(): BodyItem[] {
    const items: BodyItem[] =
      T >= R.torsoLight ? ['airyShirt']
        : T >= R.torsoShort ? ['shortSleeves']
          : T >= R.torsoThinLong ? ['thinLongSleeves']
            : T >= R.torsoThermo ? ['thermalLongSleeves']
              : T >= R.torsoSecondLayer ? ['thermal', 'thinMidLayer']
                : ['thermal', 'warmMidLayer', 'windproofLayer'];
    // On a walk trousers are a given, so only the extremes are said.
    if (T >= R.shortsFrom) {
      if (!walk || T >= R.torsoLight) items.push('shorts');
    } else if (T < R.torsoSecondLayer) {
      items.push(walk ? 'secondLegLayer' : 'linedTights');
    } else if (!walk) {
      items.push(bike ? 'longTrousers' : 'longTights');
    }
    return items;
  }

  function outerSentences(): string[] {
    const wear = weatherText.clothes;
    const out: string[] = [];
    if (wet) {
      outerWear.push(run && T >= R.rainRunNoJacketFrom ? 'rainCap' : 'rainJacket');
      if (run) {
        out.push(T >= R.rainRunNoJacketFrom ? wear.rainCapOnly : wear.rainThinJacket);
      } else if (bike) {
        out.push(minutes > R.rainBikeLongMinutes ? wear.rainBikeLong : wear.rainJacketOn);
      } else {
        out.push(wear.rainJacketOn);
      }
      if (feels < R.rainDryKitBelowFeels && minutes > R.rainDryKitMinutes) out.push(wear.dryKit);
      return out;
    }
    if (shower) {
      if (kind === 'rest_walk') out.push(wear.showerJacket);
      else if (walk) {
        if (!packItemsList?.includes('rainJacket')) out.push(wear.showerPack);
      }
      else if (minutes >= R.showerLongMinutes) out.push(wear.showerLight);
    }
    if (windy && T >= R.torsoSecondLayer) {
      const skipForEffort = (kind === 'intervals' || kind === 'race') && T > R.windSkipIntervalsAbove;
      if (!skipForEffort) {
        if (T < R.windJacketBelow) {
          out.push(wear.windJacketOn);
          outerWear.push('windJacket');
        }
        else if (walk && !packItemsList?.includes('windJacket')) out.push(wear.windJacketPack);
      }
    }
    return out;
  }

  function feetSentence(): string | undefined {
    if (bike && feels < R.overshoesFeels) return weatherText.clothes.overshoes;
    if (walk && snow) return weatherText.clothes.snowShoes;
    return undefined;
  }
}

function darkText(kind: ClothingKind): string {
  if (kind === 'bike') return weatherText.clothes.darkBike;
  if (kind === 'mountain') return weatherText.clothes.darkMountain;
  return weatherText.clothes.dark;
}

function packItems(input: ClothingInput, minutes: number): PackItem[] | undefined {
  const R = CLOTHING_RULES;
  const { kind } = input;
  const mountain = kind === 'mountain';
  if (!(mountain || (kind === 'ruck_walk' && minutes > R.packMinutes))) return undefined;
  const feels = input.feelsC;
  const windy = input.windKmh >= R.windKmh || input.gustKmh >= R.gustKmh;
  const items: PackItem[] = [];
  if (mountain || feels < R.packWarmLayerBelow) items.push('warmLayer');
  if (feels < R.packHatGlovesBelow) items.push('hat', 'gloves');
  if (feels < R.packDryShirtBelow) items.push('dryShirt');
  if (mountain || windy) items.push('windJacket');
  if (mountain) items.push('rainJacket', 'sunglasses');
  if (input.snow) items.push('drySocks', 'gaiters');
  return items.length === 0 ? undefined : items;
}

function packSentence(input: ClothingInput, items: PackItem[] | undefined): string | undefined {
  if (!items) return undefined;
  const list = joinNL(itemWords(items));
  return input.kind === 'mountain' ? weatherText.clothes.packMountain(list) : weatherText.clothes.pack(list);
}

// Weather of the usual hours, then the clothes. Undefined without an outdoor training or a
// forecast; the caller checks the setting.
export function clothingForTraining(input: {
  forecast: WeatherForecast | undefined;
  template: SessionTemplate;
  logs: SessionLog[];
  date: string;
  durationMinutes: number;
  adjustC?: number;
  now?: Date;
}): ClothingAdvice | undefined {
  const kind = clothingKind(input.template);
  if (!kind) return undefined;
  const w = weatherForTraining({ forecast: input.forecast, template: input.template, logs: input.logs, date: input.date, durationMinutes: input.durationMinutes, now: input.now });
  if (!w) return undefined;
  const advice = clothingFromWeather(w, kind, input.durationMinutes, { heatSession: isHeatSession(input.template), adjustC: input.adjustC });
  const wind = windOnlyPhrase(w);
  return wind ? { ...advice, wind } : advice;
}

// With the weather line off the first line starts with the wind, otherwise nothing says why a
// wind jacket is named.
export function clothingLinesWithWind(advice: Pick<ClothingAdvice, 'lines' | 'wind'>, weatherOn: boolean): string[] {
  if (weatherOn || !advice.wind || advice.lines.length === 0) return advice.lines;
  const [first, ...rest] = advice.lines;
  return [`${advice.wind.charAt(0).toUpperCase()}${advice.wind.slice(1)}. ${first}`, ...rest];
}

// The clothes for weather that is already worked out, such as the hour picked on the page Weer en kleding.
export function clothingForWeather(w: SessionWeather, template: SessionTemplate, durationMinutes: number, adjustC?: number): ClothingAdvice | undefined {
  const kind = clothingKind(template);
  return kind ? clothingFromWeather(w, kind, durationMinutes, { heatSession: isHeatSession(template), adjustC }) : undefined;
}

function clothingFromWeather(w: SessionWeather, kind: ClothingKind, minutes: number, opts: { heatSession?: boolean; adjustC?: number } = {}): ClothingAdvice {
  return clothingAdvice({
    kind,
    minutes,
    feelsC: w.feelsC,
    windKmh: w.windKmh,
    gustKmh: w.gustKmh,
    precipMm: w.precipMm,
    precipProb: w.precipProb,
    uvIndex: w.uvIndex,
    dark: !!w.daylight?.lampNeeded,
    snow: w.watch.includes('sneeuw') || w.bad.includes('zware sneeuw'),
    heatSession: opts.heatSession,
    adjustC: opts.adjustC,
  });
}

// Leaves darkness out when the clothing advice already mentions it.
export function weatherLineForTraining(input: Parameters<typeof clothingForTraining>[0] & { clothingOn: boolean }): string | undefined {
  const w = weatherForTraining({ forecast: input.forecast, template: input.template, logs: input.logs, date: input.date, durationMinutes: input.durationMinutes, now: input.now });
  if (!w) return undefined;
  if (!input.clothingOn) return w.line;
  const advice = clothingForTraining(input);
  return advice?.darkShown ? weatherLine(w, { darkInClothing: true }) : w.line;
}
