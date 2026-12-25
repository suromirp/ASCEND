// How many kilos you carry in which week. Feet, skin, shoulders and hips adapt more slowly than your fitness, so the
// weight starts light and climbs in small steps to the pack weight of the goal. Pack and climb never go up in the
// same week (Orr et al. 2021: one variable at a time). This file has no imports; programProgression.ts turns the
// program into LadderWeeks.

// The first hikes with a pack.
const PACK_START_KG = 5;
// The first mountain hike, for a goal of 14 kg.
const PACK_HIKE_ENTRY_KG = 7;
// The heaviest weeks go above the goal, because a full tent with food for more days weighs more at the start than on
// average.
const PACK_PEAK_OVER_KG = 1;
const PACK_MIN_STEP_KG = 1;
export const PACK_MAX_STEP_KG = 2;
const PACK_REST_DROP_KG = 2;
// Lighter than this is no pack any more.
const PACK_FLOOR_KG = 4;
// Below the peak, in the first and the second week of the taper.
const PACK_TAPER_DROPS_KG = [3, 6];
// A third of a kilo per build week.
const WINTER_KG_PER_BUILD_WEEK = 1 / 3;

type LadderWeekKind = 'build' | 'rest' | 'taper';

export interface LadderWeek {
  kind: LadderWeekKind;
  /** The week has a mountain hike, so it is no ordinary build week of the winter. */
  hike: boolean;
  /** The climb of this week is higher than that of the previous build week, so the weight stays the same. */
  elevationRises: boolean;
}

const round05 = (kg: number) => Math.round(kg * 2) / 2;
const ceil05 = (kg: number) => Math.ceil(kg * 2) / 2;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The pack weight per week, in the order of `weeks` and in half kilos. */
export function packLadder(weeks: LadderWeek[], targetKg: number): number[] {
  const target = Number.isFinite(targetKg) && targetKg > 0 ? targetKg : PACK_START_KG;
  const start = round05(Math.min(PACK_START_KG, target));
  const floor = Math.min(PACK_FLOOR_KG, start);
  const peak = round05(target + PACK_PEAK_OVER_KG);
  const kg: number[] = new Array(weeks.length).fill(start);
  const builds = weeks.map((w, i) => (w.kind === 'build' ? i : -1)).filter((i) => i >= 0);
  const hikes = builds.filter((i) => weeks[i].hike);

  if (hikes.length > 0) {
    // Back from the peak: the weight went one step up in every week in which the climb stayed the same, and not in
    // the others. So the rule "never both" holds by itself, and the size of the step follows from what is left to
    // climb.
    const allowed = (j: number) => !weeks[hikes[j]].elevationRises;
    let steps = 0;
    for (let j = 1; j < hikes.length; j++) if (allowed(j)) steps++;
    const step = steps === 0 ? 0 : clamp(ceil05((peak - PACK_HIKE_ENTRY_KG) / steps), PACK_MIN_STEP_KG, PACK_MAX_STEP_KG);
    let level = peak;
    for (let j = hikes.length - 1; j >= 0; j--) {
      kg[hikes[j]] = Math.max(start, round05(level));
      if (j > 0 && allowed(j)) level -= step;
    }

    // The build weeks before the first mountain hike climb slowly towards it. A heavy goal starts earlier, with 1 kg
    // a week.
    const entry = kg[hikes[0]];
    let back = 0;
    for (let b = builds.indexOf(hikes[0]) - 1; b >= 0; b--) {
      back++;
      const winter = PACK_HIKE_ENTRY_KG - back * WINTER_KG_PER_BUILD_WEEK;
      kg[builds[b]] = Math.max(start, Math.min(entry, round05(Math.max(winter, entry - back * PACK_MIN_STEP_KG))));
    }

    // A build week without a mountain hike between two that have one keeps the weight of the week before.
    for (let b = builds.indexOf(hikes[0]) + 1; b < builds.length; b++) {
      const i = builds[b];
      if (i < hikes[hikes.length - 1] && !weeks[i].hike) kg[i] = kg[builds[b - 1]];
    }

    // Build weeks after the last mountain hike, in a plan without a goal date, stay on the goal weight.
    for (const i of builds) if (i > hikes[hikes.length - 1]) kg[i] = Math.min(peak, round05(target));
  }

  // A safety net in the order of the weeks: no step up in a week with more climbing, and never a step above the
  // maximum.
  let previous: number | undefined;
  for (const i of builds) {
    if (previous !== undefined) {
      if (weeks[i].hike && weeks[i].elevationRises && kg[i] > previous) kg[i] = previous;
      if (kg[i] > previous + PACK_MAX_STEP_KG) kg[i] = previous + PACK_MAX_STEP_KG;
    }
    previous = kg[i];
  }

  // Rest weeks and the taper depend on the build weeks, so they come last.
  const lastHike = hikes.length > 0 ? kg[hikes[hikes.length - 1]] : undefined;
  let lastBuild = start;
  let taperIndex = 0;
  weeks.forEach((w, i) => {
    if (w.kind === 'build') {
      lastBuild = kg[i];
    } else if (w.kind === 'rest') {
      kg[i] = round05(Math.max(floor, lastBuild - PACK_REST_DROP_KG));
    } else {
      const drop = PACK_TAPER_DROPS_KG[Math.min(taperIndex, PACK_TAPER_DROPS_KG.length - 1)];
      kg[i] = round05(Math.max(floor, (lastHike ?? lastBuild) - drop));
      taperIndex++;
    }
  });
  return kg;
}
