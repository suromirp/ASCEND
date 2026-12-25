// The hikes of a beginner with a trek, week by week. Each one grows from the hikes before it, so no phase of the plan
// can ask for a leap. Pure: programProgression.ts turns the program into weeks and hands out the result.

import { inDutch } from '../../text/language';
import { ladderText } from '../../text/ladder';
import { DAY_ONE_SHARE, FIRST_PACK_KG, HIKE_AROUND_RACE_MINUTES, HIKE_CLIMB_STEP, HIKE_METRES_PER_MINUTE, LIGHT_HIKE_SHARE, PACK_STEP_KG, SHARES_AFTER_RACE, SHORTEST_HIKE_MINUTES } from '../../data/trekLadder';

/** What the ordinary plan asks: the upper limit of every number. */
export interface HikeWeek {
  // 'none' has no hike, 'held' is around a race, 'repeat' is the week before once more.
  kind: 'none' | 'build' | 'light' | 'taper' | 'held' | 'repeat';
  minutes: number;
  metres: number;
  kg: number;
  /** Only in a taper: the part of the longest hike. */
  share?: number;
  /** The most that the days around a race or a trek leave of it. */
  left?: number;
  /** The hikes come back into the plan after a time without them. */
  again?: true;
}

export interface BeginnerHike {
  minutes: number;
  metres: number;
  kg: number;
  note: string;
}

// Dutch, like the notes of the ordinary steps: readers of a step know its rest week by the word.
const NOTE = inDutch(() => ({ ...ladderText.hikeNotes }));
const METRES_STEP = 50;
const round5 = (minutes: number) => Math.round(minutes / 5) * 5;
const floorMetres = (metres: number) => Math.floor(metres / METRES_STEP + 1e-9) * METRES_STEP;
const metresFor = (minutes: number) => floorMetres(minutes * HIKE_METRES_PER_MINUTE.value);

// The longest run of the last 30 days is the measure (engine/running/ladderLongRun.ts), and a hike has the same one.
const WINDOW_WEEKS = 4;

/**
 * `before` is the longest training ahead of the first hike, `step` one step of 110%. `steady`: no hike is more than a step
 * longer than the longest of the four weeks before it, also on the way back after a race.
 */
export function beginnerHikes(weeks: readonly HikeWeek[], before: number, step: (minutes: number) => number, steady = false): (BeginnerHike | undefined)[] {
  let top = { minutes: before, metres: 0, kg: 0 };
  let packNext = false;
  // The shares of the hikes that lead back to the longest one after a race.
  let back: number[] = [];
  let previous: BeginnerHike | undefined;
  let recent: number[] = [];
  const most = () => (steady && recent.some((m) => m > 0) ? step(Math.max(...recent)) : Infinity);
  const build = (w: HikeWeek): BeginnerHike => {
    const minutes = Math.min(w.minutes, step(top.minutes), most());
    if (top.kg === 0) {
      top = { minutes, metres: Math.min(w.metres, metresFor(minutes)), kg: Math.min(w.kg, FIRST_PACK_KG.value) };
      packNext = true;
      return { ...top, note: NOTE.first };
    }
    // Climbing and the pack never go up in the same week; they take turns, and one that is full gives its turn away.
    const metres = Math.min(w.metres, metresFor(minutes), Math.max(top.metres + METRES_STEP, floorMetres(top.metres * HIKE_CLIMB_STEP.value)));
    const kg = Math.min(w.kg, top.kg + PACK_STEP_KG.value);
    const heavier = kg > top.kg && (packNext || metres <= top.metres);
    const higher = !heavier && metres > top.metres;
    if (heavier || higher) packNext = higher;
    top = { minutes: Math.max(top.minutes, minutes), metres: higher ? metres : top.metres, kg: heavier ? kg : top.kg };
    return { minutes, metres: Math.min(top.metres, w.metres), kg: Math.min(top.kg, w.kg), note: heavier ? NOTE.heavier : higher ? NOTE.higher : NOTE.longer };
  };
  const lighter = (w: HikeWeek, share: number, note: string): BeginnerHike => {
    // A plan can begin its hikes in a light week. The next one then grows from the climb and the pack of this one.
    const first = top.kg === 0;
    if (first) build(w);
    const hike = {
      minutes: Math.min(w.minutes, most(), Math.max(SHORTEST_HIKE_MINUTES.value, round5(top.minutes * share))),
      metres: Math.min(w.metres, Math.max(METRES_STEP, floorMetres(top.metres * share))),
      kg: Math.min(w.kg, Math.max(FIRST_PACK_KG.value, top.kg - PACK_STEP_KG.value)),
      note,
    };
    if (first) {
      top = { minutes: before, metres: hike.metres, kg: hike.kg };
      packNext = false;
    }
    return hike;
  };
  const hikeOf = (w: HikeWeek): BeginnerHike | undefined => {
    if (w.again) {
      recent = [];
      top = { minutes: before, metres: 0, kg: 0 };
      back = [];
      previous = undefined;
    }
    if (w.kind === 'none') return undefined;
    if (w.kind === 'repeat' && previous) return previous;
    if (w.kind === 'held') {
      if (top.kg > 0) back = [...SHARES_AFTER_RACE.value];
      const minutes = Math.min(HIKE_AROUND_RACE_MINUTES.value, w.minutes);
      return { minutes, metres: Math.min(w.metres, metresFor(minutes)), kg: Math.min(w.kg, FIRST_PACK_KG.value), note: NOTE.light };
    }
    const share = back.shift() ?? 1;
    previous = w.kind === 'light' ? lighter(w, Math.min(share, LIGHT_HIKE_SHARE.value), NOTE.light)
      : w.kind === 'taper' ? lighter(w, Math.min(share, w.share ?? LIGHT_HIKE_SHARE.value), NOTE.taper)
      : share < 1 ? lighter(w, share, NOTE.longer)
      : build(w);
    return previous;
  };
  return weeks.map((w) => {
    const hike = hikeOf(w);
    recent = [...recent, Math.min(hike?.minutes ?? 0, w.left ?? Infinity)].slice(-WINDOW_WEEKS);
    return hike;
  });
}

/** The Saturday before it, when two days in a row are planned: the same pack. */
export function beginnerDayOne(second: BeginnerHike, ordinary: { minutes: number; metres: number }): BeginnerHike {
  const minutes = Math.min(ordinary.minutes, Math.floor((second.minutes * DAY_ONE_SHARE.value) / 5) * 5);
  return { ...second, minutes, metres: Math.min(ordinary.metres, second.metres, metresFor(minutes)) };
}
