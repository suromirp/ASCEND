// Emphasis as a level per group (Onderhouden, Normaal, Meer) with zero to three places for Meer. It calculates the
// direct sets per week per group, what goes down when it does not fit, what is refused and why, and the target per
// muscle that Forge slim and Week per spier read. Only for a block with `focus.levels`; the old `focus.muscles` goes
// through focusTargets. When equal, the order of FOCUS_LEVEL_GROUPS wins.

import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { StrengthLevel } from '../../../data/goalGrowth';
import { UPPER_HEAVY_FOUR, halfDays, layoutKinds, regionDays, type BlockLayout, type DayKind } from './blockLayout';
import { FOCUS_LABEL, focusAllowed } from './focusAdvice';
import { slimMaxima, slimTargets } from './aimBudget';
import { BUDGET_ADVICE, legsForRunLoad, type Budget } from '../muscles/muscleBudget';
import { FOCUS_LEVEL_GROUPS, MAX_FOCUS_MORE, type FocusLevel, type FocusLevelGroup, type FocusLevels } from './strengthSettings/focusLevels';
import { SETS_PER_SESSION_ADVICE, type FocusPlaces, type StrengthAim } from './strengthSettings/strengthChoices';
import type { BudgetChange } from './strengthSettings/budgetChange';

export type PlanGroup = FocusLevelGroup;

// Direct sets per week per level. An absent value does not exist for that goal: calves and trunk have no Onderhouden,
// glutes no Meer for the mountain, because the leg exercises already give them more than that.
interface LevelSets {
  onderhouden?: number;
  normaal: number;
  meer?: number;
}

// The small groups for Hypertrofie. Onderhouden for the shoulders is 4 and not 3, because a muscle needs at least 4
// with the half sets included and the side delts get nothing from any big exercise.
const SMALL: Record<'schouders' | 'armen' | 'bil' | 'kuit', LevelSets> = {
  schouders: { onderhouden: 4, normaal: 6, meer: 9 },
  armen: { onderhouden: 2, normaal: 4, meer: 6 },
  bil: { onderhouden: 2, normaal: 4, meer: 6 },
  kuit: { normaal: 4, meer: 6 },
};
const big = (normal: number, more?: number): LevelSets => ({ onderhouden: BUDGET_ADVICE.onderhoud, normaal: normal, ...(more !== undefined ? { meer: more } : {}) });

// More chest while the goal stays the mountain. One and a half times Normaal, as the page says.
const MOUNTAIN_CHEST_MORE = 9;

// For "Kracht" the 10 of "Meer" is the ceiling. With "Kracht" and "Fitheid" the small groups keep the values of Hypertrofie.
const LEVEL_SETS: Record<StrengthAim, Partial<Record<PlanGroup, LevelSets>>> = {
  hypertrofie: { rug: big(10, 15), borst: big(10, 15), benen: big(10, 15), ...SMALL },
  kracht: { rug: big(8, 10), borst: big(8, 10), benen: big(8, 10), ...SMALL },
  fitheid: { rug: big(6, 9), borst: big(6, 9), benen: big(6, 9), ...SMALL },
  lopen_bergen: {
    rug: big(6, 15),
    borst: big(6, MOUNTAIN_CHEST_MORE),
    schouders: { onderhouden: 4, normaal: 6, meer: 9 },
    armen: { onderhouden: 2, normaal: 4, meer: 6 },
    benen: big(8, 10),
    bil: { onderhouden: 2, normaal: 4 },
    kuit: { normaal: 6, meer: 8 },
    romp: { normaal: 2, meer: 4 },
  },
};

// How far Normaal may go down. The rule of at least 4 sets does not hold for the calves: they get nothing from a big
// exercise and stay at 3, or a week of 47 out of 48 sets would be full.
const FLOOR: Record<PlanGroup, number> = { rug: 6, borst: 6, benen: 6, schouders: 4, armen: 3, bil: 3, kuit: 3, romp: 2 };
// Then Meer goes down to 12 for the big groups, and in proportion for the small ones.
const MORE_FLOOR_RATIO = 12 / 15;
// The number of sets per training is for an hour; 45 and 75 minutes go in proportion.
const MINUTES_PER_MEASURE = 60;
// From two heavy running days there is no Meer for legs and glutes. From three they go down to at most 6
// (legsForRunLoad) and a place may go too.
const SPARE_LEGS_DAYS = 2;
const RUN_LOAD_DAYS = 3;
const LEGS_UNDER_LOAD = 6;
// The reason in budgetChanges that cancels a target of your own.
const BACK_TO_LEVEL = 'terug naar het niveau';

export type FocusRefusal = 'te_veel' | 'geen_plek' | 'past_niet' | 'fase' | 'lopen' | 'geen_onderhouden' | 'geen_meer' | 'een_dag';

export interface FocusPlanInput {
  aim: StrengthAim;
  days: number;
  minutes: number;
  levels: FocusLevels;
  /** Heavy leg days of running or mountains in the week. */
  legHeavyDays?: number;
  /** The phase of your goal; some phases allow no Meer for legs and glutes (focusAllowed). */
  phaseId?: string;
  /** From the settings; without them the advice holds. */
  places?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  /** Your own targets per muscle from Week per spier; they go before the level. */
  own?: Partial<Record<MuscleGroup, number>>;
  /**
   * The kinds of day of the layout. With them the upper body fits only on the days that train it, and legs and glutes
   * only on days with legs. Without them only the room of the week counts.
   */
  dayKinds?: readonly DayKind[];
  /** Your level with weights per group; without a value it counts as Gevorderd. */
  groupLevels?: Partial<Record<PlanGroup, StrengthLevel>>;
  /** A block without Akkoord on the mountain goal: the chest has no Meer there, as when the block was made. */
  noChestMore?: boolean;
}

/**
 * The input of focusPlan from separate fields, in one place for all callers. A field without a value stays out, so
 * the advice holds.
 */
export interface FocusPlanFields {
  aim: StrengthAim;
  days: number;
  minutes: number;
  levels: FocusLevels;
  legHeavyDays: number;
  phaseId?: string | undefined;
  places?: FocusPlaces | undefined;
  setsPerSession?: number | undefined;
  spareLegs?: boolean | undefined;
  fewerPlacesWhenRunning?: boolean | undefined;
  own?: Partial<Record<MuscleGroup, number>> | undefined;
  /** The level at the start of the block (groupLevelsFor); without it Gevorderd. */
  groupLevels?: Partial<Record<PlanGroup, StrengthLevel>> | undefined;
  noChestMore?: boolean;
}

export function focusPlanInput(f: FocusPlanFields): FocusPlanInput {
  return {
    aim: f.aim,
    days: f.days,
    minutes: f.minutes,
    levels: f.levels,
    legHeavyDays: f.legHeavyDays,
    ...(f.phaseId ? { phaseId: f.phaseId } : {}),
    ...(f.places !== undefined ? { places: f.places } : {}),
    ...(f.setsPerSession !== undefined ? { setsPerSession: f.setsPerSession } : {}),
    ...(f.spareLegs !== undefined ? { spareLegs: f.spareLegs } : {}),
    ...(f.fewerPlacesWhenRunning !== undefined ? { fewerPlacesWhenRunning: f.fewerPlacesWhenRunning } : {}),
    ...(f.own ? { own: f.own } : {}),
    ...(f.groupLevels ? { groupLevels: f.groupLevels } : {}),
    ...(f.noChestMore ? { noChestMore: true } : {}),
  };
}

export interface FocusPlan {
  /** Direct sets per week per group, only the groups of this goal. */
  groups: Partial<Record<PlanGroup, number>>;
  /** The level that really holds: a refused choice stands on Normaal. */
  levels: Partial<Record<PlanGroup, FocusLevel>>;
  places: number;
  used: number;
  capacity: number;
  /** With kinds of day: the room for the upper body and for legs and glutes. */
  regions?: { upper: number; lower: number };
  total: number;
  refused: { group: PlanGroup; reason: FocusRefusal; text: string }[];
  /** Groups below the value of their level, in the fixed order. */
  lowered: PlanGroup[];
  /** Without Meer it did not fit either, and everything went down towards Onderhouden. */
  holding: boolean;
  holdingText?: string;
  fits: boolean;
  /** The target per muscle, with the half sets of the big exercises included for the arms. */
  targets: Budget;
}

/**
 * A beginner gets at most these sets for the big groups, whatever the goal. Gevorderd and Ervaren use the values
 * above. The small groups and the trunk follow no level.
 */
export const BEGINNER_SETS = { normaal: 8, meer: 12 } as const;
const BIG_GROUPS: ReadonlySet<PlanGroup> = new Set(['rug', 'borst', 'benen']);
function setsOf(input: Pick<FocusPlanInput, 'aim' | 'groupLevels' | 'noChestMore'>, g: PlanGroup): LevelSets {
  const listed = LEVEL_SETS[input.aim][g]!;
  const sets = input.noChestMore && input.aim === 'lopen_bergen' && g === 'borst' ? big(listed.normaal) : listed;
  if (input.groupLevels?.[g] !== 'beginner' || !BIG_GROUPS.has(g)) return sets;
  return { ...sets, normaal: Math.min(sets.normaal, BEGINNER_SETS.normaal), ...(sets.meer !== undefined ? { meer: Math.min(sets.meer, BEGINNER_SETS.meer) } : {}) };
}

/** The level per group from a level per part: calves follow Benen en bil, the trunk follows no part. */
export function groupLevelsFor(levels: { boven: StrengthLevel; benen: StrengthLevel }): Partial<Record<PlanGroup, StrengthLevel>> {
  return { rug: levels.boven, borst: levels.boven, schouders: levels.boven, armen: levels.boven, benen: levels.benen, bil: levels.benen, kuit: levels.benen };
}

/** Normaal for a big group, for the sentence in the proposal ("Normaal wordt 10 sets per week in plaats van 8"). */
export function normalBigSets(aim: StrengthAim, level: StrengthLevel, group: 'rug' | 'borst' | 'benen' = 'rug'): number {
  return setsOf({ aim, groupLevels: { [group]: level } }, group).normaal;
}

const groupsOf = (aim: StrengthAim): PlanGroup[] => FOCUS_LEVEL_GROUPS.filter((g) => LEVEL_SETS[aim][g] !== undefined);
const labelOf = (g: PlanGroup): string => (g === 'romp' ? 'Romp' : FOCUS_LABEL[g]);
const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

// The regions with room of their own. Calves and trunk fit on every day and count only in the room of the week.
const UPPER_GROUPS: ReadonlySet<PlanGroup> = new Set(['rug', 'borst', 'schouders', 'armen']);
const LOWER_GROUPS: ReadonlySet<PlanGroup> = new Set(['benen', 'bil']);
type Region = 'upper' | 'lower';
const REGION_WORDS: Record<Region, string> = { upper: 'je bovenlichaam', lower: 'je benen' };

/** The room per region: the number of days that train it times the sets that fit in a training. */
export function regionCapacity(kinds: readonly DayKind[], minutes: number, setsPerSession = SETS_PER_SESSION_ADVICE): { upper: number; lower: number } {
  const per = focusCapacity(1, minutes, setsPerSession);
  const d = regionDays(kinds);
  return { upper: d.upper * per, lower: d.lower * per };
}

export function focusCapacity(days: number, minutes: number, setsPerSession = SETS_PER_SESSION_ADVICE): number {
  const n = Math.max(0, Math.round(days));
  return n * Math.round((setsPerSession * Math.max(0, minutes)) / MINUTES_PER_MEASURE);
}

const regionOf = (g: PlanGroup): Region | undefined => (UPPER_GROUPS.has(g) ? 'upper' : LOWER_GROUPS.has(g) ? 'lower' : undefined);

// Which half of the upper body trains a group; only a layout with push and pull days makes a difference.
const HALF_OF: Partial<Record<PlanGroup, 'push' | 'pull' | 'both'>> = { borst: 'push', rug: 'pull', schouders: 'push', armen: 'both' };
// The ceiling per muscle per training (sessionCap) times the days that train it: the week cannot plan more for this
// group. No limit without kinds of day or without a day.
function groupDayRoom(g: PlanGroup, dayKinds: readonly DayKind[] | undefined): number {
  const region = regionOf(g);
  if (!region || !dayKinds) return Infinity;
  const half = HALF_OF[g];
  const n = half ? halfDays(dayKinds, half) : regionDays(dayKinds)[region];
  return n > 0 ? n * BUDGET_ADVICE.sessionCap : Infinity;
}

// Whether this group may be on Meer, apart from the places: undefined when it may, else the reason.
function moreBlocked(aim: StrengthAim, g: PlanGroup, input: Pick<FocusPlanInput, 'phaseId' | 'legHeavyDays' | 'spareLegs' | 'dayKinds' | 'groupLevels' | 'noChestMore'>): FocusRefusal | undefined {
  const sets = setsOf({ ...input, aim }, g);
  if (sets.meer === undefined) return 'geen_meer';
  if ((g === 'benen' || g === 'bil') && !focusAllowed(g, input.phaseId)) return 'fase';
  if ((g === 'benen' || g === 'bil') && (input.spareLegs ?? true) && (input.legHeavyDays ?? 0) >= SPARE_LEGS_DAYS) return 'lopen';
  // A Meer that gives no more sets than Normaal on the days there are brings nothing and still costs a place.
  const room = groupDayRoom(g, input.dayKinds);
  // With three or more heavy running days legs and glutes go down to at most 6, so Meer gives nothing.
  const loadCap = (g === 'benen' || g === 'bil') && (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS ? LEGS_UNDER_LOAD : Infinity;
  const gain = (v: number) => Math.min(v, room, loadCap);
  if (gain(sets.meer) <= gain(sets.normaal)) return loadCap <= room ? 'lopen' : 'een_dag';
  return undefined;
}

/**
 * Never more than the trainings minus one, never more than three, and never more than fits with the rest at its
 * floor. A place weighs the same for every group, so the test takes the most expensive ones. A fixed number from the
 * settings goes before the calculation.
 */
export function focusPlaces(input: FocusPlanInput): number {
  if (input.places !== undefined && input.places !== 'auto') return input.places;
  const aim = input.aim;
  const capacity = focusCapacity(input.days, input.minutes, input.setsPerSession);
  const legLoad = (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS;
  let base = 0;
  const extra: number[] = [];
  for (const g of groupsOf(aim)) {
    const sets = setsOf(input, g);
    const own = input.levels[g] === 'onderhouden' && sets.onderhouden !== undefined;
    const floor = own ? sets.onderhouden! : Math.min(FLOOR[g], sets.normaal);
    base += floor;
    if (!own && moreBlocked(aim, g, input) === undefined) {
      const more = legLoad && (g === 'benen' || g === 'bil') ? Math.min(sets.meer!, LEGS_UNDER_LOAD) : sets.meer!;
      extra.push(more - floor);
    }
  }
  extra.sort((a, b) => b - a);
  let fit = 0;
  let total = base;
  for (const e of extra) {
    if (total + e > capacity) break;
    total += e;
    fit++;
  }
  let places = Math.max(0, Math.min(Math.round(input.days) - 1, MAX_FOCUS_MORE, fit));
  if (input.fewerPlacesWhenRunning && legLoad) places = Math.max(0, places - 1);
  return places;
}

// Legs and glutes together on Meer cost one place.
function placesUsed(more: readonly PlanGroup[]): number {
  return more.filter((g) => !(g === 'bil' && more.includes('benen'))).length;
}

/** The refusal when Meer gives no more sets than Normaal on the days of the region. */
export const oneDayText = (group: PlanGroup): string => {
  const lowerBody = LOWER_GROUPS.has(group);
  return `${labelOf(group)} op Meer past niet op één ${lowerBody ? 'beendag' : 'bovendag'}. Meer vraagt een tweede ${lowerBody ? 'beenmoment' : 'bovenmoment'}.`;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function focusPlan(input: FocusPlanInput): FocusPlan {
  const aim = input.aim;
  const groups = groupsOf(aim);
  const capacity = focusCapacity(input.days, input.minutes, input.setsPerSession);
  const regions = input.dayKinds ? regionCapacity(input.dayKinds, input.minutes, input.setsPerSession) : undefined;
  const places = focusPlaces(input);
  const legLoad = (input.legHeavyDays ?? 0) >= RUN_LOAD_DAYS;
  const days = Math.max(0, Math.round(input.days));
  const where = `${days} ${days === 1 ? 'training' : 'trainingen'} van ${Math.round(input.minutes)} minuten`;
  const refused: FocusPlan['refused'] = [];
  const refuse = (group: PlanGroup, reason: FocusRefusal, region?: Region) => {
    const regionDaysOf = region && input.dayKinds ? regionDays(input.dayKinds)[region] : 0;
    const text = {
      te_veel: 'Hoogstens drie groepen op Meer.',
      geen_plek: `Geen plek meer: ${plural(places, 'plek', 'plekken')} bij ${where}.`,
      past_niet: region
        ? `Geen plek meer: ${lower(labelOf(group))} op Meer past niet in ${plural(regionDaysOf, 'training', 'trainingen')} voor ${REGION_WORDS[region]}.`
        : `Geen plek meer: ${lower(labelOf(group))} op Meer past niet in ${where}.`,
      fase: `${labelOf(group)} op Meer past niet in deze fase van je doel.`,
      lopen: `${labelOf(group)} op Meer niet bij twee of meer zware loopdagen in de week.`,
      geen_onderhouden: `${labelOf(group)} heeft geen Onderhouden.`,
      geen_meer: `${labelOf(group)} heeft bij dit doel geen Meer.`,
      een_dag: oneDayText(group),
    }[reason];
    refused.push({ group, reason, text });
  };

  // Step 1, the level that holds. A choice that cannot be falls back to Normaal, with the reason.
  const levels: Partial<Record<PlanGroup, FocusLevel>> = {};
  const more: PlanGroup[] = [];
  for (const g of groups) {
    const want = input.levels[g] ?? 'normaal';
    const sets = setsOf(input, g);
    if (want === 'onderhouden' && sets.onderhouden === undefined) {
      refuse(g, 'geen_onderhouden');
      levels[g] = 'normaal';
      continue;
    }
    if (want === 'meer') {
      const blocked = moreBlocked(aim, g, input);
      if (blocked) {
        refuse(g, blocked);
        levels[g] = 'normaal';
        continue;
      }
      if (placesUsed([...more, g]) > MAX_FOCUS_MORE) {
        refuse(g, 'te_veel');
        levels[g] = 'normaal';
        continue;
      }
      if (placesUsed([...more, g]) > places) {
        refuse(g, 'geen_plek');
        levels[g] = 'normaal';
        continue;
      }
      more.push(g);
    }
    levels[g] = want;
  }

  const startValue = (g: PlanGroup): number => {
    const sets = setsOf(input, g);
    const v = sets[levels[g] ?? 'normaal'] ?? sets.normaal;
    const loaded = legLoad && (g === 'benen' || g === 'bil') ? Math.min(v, LEGS_UNDER_LOAD) : v;
    // Never promise more than the days of the region can carry, because the week will not plan it.
    return Math.min(loaded, groupDayRoom(g, input.dayKinds));
  };

  // Step 2, going down when it does not fit, in full rounds of one set per group in the fixed order.
  let values: Partial<Record<PlanGroup, number>> = {};
  let holding = false;
  let fits = false;
  for (;;) {
    values = Object.fromEntries(groups.map((g) => [g, startValue(g)]));
    const sumOf = (who: (g: PlanGroup) => boolean) => groups.reduce((n, g) => n + (who(g) ? values[g] ?? 0 : 0), 0);
    // Which room is too full: the week, the upper body, or legs and glutes. Only the groups in that room go down.
    const overWeek = () => sumOf(() => true) > capacity;
    const overRegion = (r: Region) => regions !== undefined && sumOf((g) => (r === 'upper' ? UPPER_GROUPS : LOWER_GROUPS).has(g)) > regions[r];
    const over = () => overWeek() || overRegion('upper') || overRegion('lower');
    const pressed = (): ((g: PlanGroup) => boolean) => {
      const week = overWeek();
      const upper = overRegion('upper');
      const lowerBody = overRegion('lower');
      return (g) => week || (upper && UPPER_GROUPS.has(g)) || (lowerBody && LOWER_GROUPS.has(g));
    };
    const round = (who: (g: PlanGroup) => boolean, floor: (g: PlanGroup) => number): boolean => {
      const press = pressed();
      let moved = false;
      for (const g of groups) {
        if (!who(g) || !press(g) || values[g]! <= floor(g)) continue;
        values[g] = values[g]! - 1;
        moved = true;
      }
      return moved;
    };
    const normal = (g: PlanGroup) => levels[g] === 'normaal';
    const isMore = (g: PlanGroup) => levels[g] === 'meer';
    const normalFloor = (g: PlanGroup) => Math.min(FLOOR[g], startValue(g));
    const moreFloor = (g: PlanGroup) => Math.max(setsOf(input, g).normaal, Math.round(setsOf(input, g).meer! * MORE_FLOOR_RATIO));
    const keepFloor = (g: PlanGroup) => Math.min(setsOf(input, g).onderhouden ?? FLOOR[g], startValue(g));
    while (over() && round(normal, normalFloor));
    while (over() && more.length > 0 && round(isMore, moreFloor));
    const press = pressed();
    const last = [...more].reverse().find((g) => press(g));
    if (over() && last !== undefined) {
      // Step 3: it does not fit with Meer at 12 either, so the last Meer in the full room goes, with the reason.
      more.splice(more.indexOf(last), 1);
      const region: Region | undefined = overWeek() ? undefined : UPPER_GROUPS.has(last) ? 'upper' : 'lower';
      refuse(last, 'past_niet', region);
      levels[last] = 'normaal';
      continue;
    }
    if (over()) {
      // Step 4: without Meer it still does not fit, so on towards Onderhouden.
      holding = true;
      while (over() && round(normal, keepFloor));
    }
    fits = !over();
    break;
  }

  const total = groups.reduce((n, g) => n + (values[g] ?? 0), 0);
  const lowered = groups.filter((g) => values[g]! < startValue(g));
  return {
    groups: values,
    levels,
    places,
    used: placesUsed(more),
    capacity,
    ...(regions ? { regions } : {}),
    total,
    refused,
    lowered,
    holding,
    ...(holding ? { holdingText: 'In deze week houd je vast wat je hebt. Groeien vraagt meer tijd.' } : {}),
    fits,
    targets: targetsFromGroups(aim, values, input),
  };
}

/**
 * The kinds of day focusPlan uses. With Automatisch, 4 trainings and levels it picks upper, lower, upper, no legs
 * when the upper body does not fit on two days and fits completely in that layout. Without levels never.
 */
export { UPPER_HEAVY_FOUR };
export function focusDayKinds(input: Omit<FocusPlanInput, 'dayKinds'> & { layout?: BlockLayout }, r = input.legHeavyDays ?? 0): DayKind[] {
  const kinds = layoutKinds(input.layout, input.days, r, input.aim);
  const auto = input.layout === undefined || input.layout === 'auto';
  if (!auto || Math.round(input.days) !== 4 || Object.keys(input.levels).length === 0) return kinds;
  // `layout` goes along in the input; focusPlan ignores it.
  const rest: FocusPlanInput = input;
  const upperShort = (p: FocusPlan) => p.lowered.some((g) => UPPER_GROUPS.has(g)) || p.refused.some((x) => x.reason === 'past_niet' && UPPER_GROUPS.has(x.group));
  if (!upperShort(focusPlan({ ...rest, dayKinds: kinds }))) return kinds;
  const alt = focusPlan({ ...rest, dayKinds: UPPER_HEAVY_FOUR });
  return alt.fits && alt.lowered.length === 0 && !alt.refused.some((x) => x.reason === 'past_niet' || x.reason === 'een_dag') ? [...UPPER_HEAVY_FOUR] : kinds;
}

// From direct sets per group to a target per muscle:
// - every muscle of a group gets the sets of that group, and a shared muscle the highest;
// - biceps and triceps also get half the sets of back and chest, because rowing and pressing count half for them
//   (weightOf);
// - the tibialis keeps the target of your goal, and everything stays within the maxima of your goal (slimMaxima);
// - the rule for heavy leg days and your own targets come last.
function targetsFromGroups(aim: StrengthAim, v: Partial<Record<PlanGroup, number>>, input: FocusPlanInput): Budget {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  const g = (k: PlanGroup) => v[k] ?? 0;
  const direct: Partial<Record<MuscleGroup, number>> = {
    lats: g('rug'),
    upper_back: g('rug'),
    rear_delts: Math.max(g('rug'), g('schouders')),
    chest: g('borst'),
    side_delts: g('schouders'),
    biceps: g('armen'),
    triceps: g('armen'),
    quadriceps: g('benen'),
    hamstrings: g('benen'),
    glutes: Math.max(g('benen'), g('bil')),
    calves: g('kuit'),
    core: g('romp'),
  };
  const half: Partial<Record<MuscleGroup, number>> = { biceps: g('rug') / 2, triceps: g('borst') / 2 };
  // The ceiling of the mountain goal keeps an old block without levels at 6 for the chest; Meer goes above it.
  const max = aim === 'lopen_bergen' ? { ...slimMaxima(aim), chest: MOUNTAIN_CHEST_MORE } : slimMaxima(aim);
  for (const m of MUSCLE_GROUPS) {
    const value = (direct[m] ?? 0) + (half[m] ?? 0);
    out[m] = max[m] > 0 ? Math.min(value, max[m]) : value;
  }
  out.tibialis = slimTargets(aim).tibialis;
  const legs = legsForRunLoad(out, input.legHeavyDays ?? 0);
  for (const [m, to] of Object.entries(input.own ?? {}) as [MuscleGroup, number][]) legs[m] = to;
  return legs;
}

/**
 * Your own targets from budgetChanges, which is append-only and only read here: per muscle the last row from the
 * start of the block. A row with the reason BACK_TO_LEVEL cancels it.
 */
export function ownTargets(rows: readonly BudgetChange[] | undefined, from: string): Partial<Record<MuscleGroup, number>> {
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const row of rows ?? []) {
    if (row.date < from) continue;
    if (row.reason === BACK_TO_LEVEL) delete out[row.muscle];
    else out[row.muscle] = row.to;
  }
  return out;
}

/** The judgement in words, the same everywhere. */
export type FocusVerdictId = 'te_weinig' | 'vasthouden' | 'vooruit' | 'groeien' | 'ruim';
export function focusVerdict(sets: number): { id: FocusVerdictId; text: string; warn: boolean } {
  if (sets < 4) return { id: 'te_weinig', text: 'te weinig', warn: true };
  if (sets < 6) return { id: 'vasthouden', text: 'vasthouden', warn: false };
  if (sets < 10) return { id: 'vooruit', text: 'genoeg om vooruit te gaan', warn: false };
  if (sets < 13) return { id: 'groeien', text: 'genoeg om te groeien', warn: false };
  return { id: 'ruim', text: 'ruim', warn: false };
}
