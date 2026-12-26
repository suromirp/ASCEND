// The hikes of a plan that follows the route of your trek (engine/goals/trekDay.ts): never longer or higher than a day
// of the trek asks, and for a harder trek more than the written plan. The steps stay those of weekendHikes.ts, so your
// route only moves the end and never the pace. A beginner has steps of their own (beginnerHikes.ts).
// Decision: ascend-admin/docs/decisions/2026-12-23-your-route-decides-the-hikes.md. Pure.

import { MOUNTAIN_HIKE_LADDER } from '../../data/hikeLadder';
import { DAY_ONE_SHARE, HIKE_CLIMB_STEP, HIKE_METRES_PER_MINUTE, LONG_TREK_DAY_ONE } from '../../data/trekLadder';
import type { Program, TrekDay } from '../../models/program';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import { FIRST_HIKE, knownHike, WEEKEND_STEP, type SmallerHike, type WeekendStep, type WrittenHike } from './weekendHikes';

export interface TrekWeek extends WrittenHike {
  /** The Saturday of the written plan, in a weekend of two days. */
  saturday?: SmallerHike;
}

export interface TrekHike extends SmallerHike {
  /** Undefined when neither the time nor the climb went up. */
  note?: string;
  saturday?: SmallerHike;
}

const LONGEST = Math.max(...MOUNTAIN_HIKE_LADDER.map((s) => s.targetMinutes));
const HIGHEST = Math.max(...MOUNTAIN_HIKE_LADDER.map((s) => s.elevationGainM ?? 0));
const METRES_STEP = 50;
// Dutch, like the notes of the ordinary steps: readers of a step know its rest week by the word.
const NOTE = inDutch(() => ({ ...ladderText.hikeNotes }));

const round5 = (minutes: number) => Math.round(minutes / 5) * 5;
const floorMetres = (metres: number) => Math.max(METRES_STEP, Math.floor(metres / METRES_STEP + 1e-9) * METRES_STEP);
/** The most a hike of this length climbs. */
export const metresFor = (minutes: number) => floorMetres(minutes * HIKE_METRES_PER_MINUTE.value);


/** Undefined for anything a back-up damaged. */
export function readTrekDay(program: Pick<Program, 'trekDay'> | null | undefined): TrekDay | undefined {
  const raw: unknown = program?.trekDay;
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { minutes, metres, days } = raw as Record<string, unknown>;
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!ok(minutes) || !ok(days) || (metres !== undefined && !ok(metres))) return undefined;
  return { minutes, days, ...(ok(metres) ? { metres } : {}) };
}

/** The upper limit of a written hike, without anything that makes it longer. */
export const withinTrekDay = <T extends SmallerHike>(hike: T, day: TrekDay | undefined): T =>
  (day ? { ...hike, minutes: Math.min(hike.minutes, day.minutes), metres: Math.min(hike.metres, day.metres ?? Infinity) } : hike);

/**
 * Every hike by Monday. Only with the smaller steps (`mark`) can a hike go above the written plan, because without them
 * nothing here limits a step. `step` is one step of 110%.
 */
export function trekHikes(weeks: readonly TrekWeek[], day: TrekDay, mark: WeekendStep | undefined, step: (minutes: number) => number): Map<string, TrekHike> {
  const out = new Map<string, TrekHike>();
  const most = { minutes: mark ? day.minutes : Math.min(day.minutes, LONGEST), metres: day.metres === undefined ? HIGHEST : mark ? day.metres : Math.min(day.metres, HIGHEST) };
  const longer = Math.max(1, most.minutes / LONGEST);
  const higher = Math.max(1, most.metres / HIGHEST);
  // What your legs are used to by the plan, the heaviest hike so far, and the same of the written plan.
  let level = 0;
  let top = { minutes: 0, metres: 0 };
  let written = { minutes: 0, metres: 0 };
  let hard = 0;
  let last: TrekHike | undefined;

  const built = (w: TrekWeek): SmallerHike => {
    if (w.kind === 'single') {
      const minutes = Math.min(w.minutes, most.minutes);
      const hike = { minutes, metres: Math.min(w.metres, most.metres, metresFor(minutes)) };
      level = Math.max(level, Math.min(hike.minutes, level === 0 ? hike.minutes : step(level)));
      return hike;
    }
    const asked = { minutes: Math.min(most.minutes, round5(w.minutes * longer)), metres: Math.min(most.metres, floorMetres(w.metres * higher)) };
    if (!mark) return { ...asked, metres: Math.min(asked.metres, metresFor(asked.minutes)) };
    const minutes = Math.min(asked.minutes, Math.max(Math.min(FIRST_HIKE, most.minutes), round5(Math.max(level, knownHike(mark, w.monday)) * WEEKEND_STEP)));
    level = Math.max(level, minutes);
    const climb = top.metres > 0 ? Math.max(top.metres + METRES_STEP, floorMetres(top.metres * HIKE_CLIMB_STEP.value)) : Infinity;
    return { minutes, metres: Math.min(asked.metres, metresFor(minutes), climb) };
  };

  // The written share of the heaviest hike so far. A longer hike in your log does not count above what the route allows,
  // or a light week would be as long as a hard one.
  const lighter = (w: TrekWeek): SmallerHike => {
    const from = w.kind !== 'single' && mark ? Math.min(most.minutes, Math.max(level, knownHike(mark, w.monday), FIRST_HIKE)) : top.minutes || Math.min(w.minutes, most.minutes);
    const base = { minutes: w.kind !== 'single' && mark ? LONGEST : written.minutes || w.minutes, metres: written.metres || w.metres };
    const minutes = Math.min(w.minutes, most.minutes, round5((from * w.minutes) / base.minutes));
    return { minutes, metres: Math.min(w.metres, metresFor(minutes), floorMetres(((top.metres || Math.min(w.metres, most.metres)) * w.metres) / base.metres)), shareOf: from };
  };

  const saturdayOf = (w: TrekWeek, sunday: SmallerHike): SmallerHike | undefined => {
    if (!w.saturday || day.days === 1) return undefined;
    const { from, shares } = LONG_TREK_DAY_ONE.value;
    const share = day.days < from ? DAY_ONE_SHARE.value : mark ? (w.light ? shares[0] : shares[Math.min(Math.max(hard, 1), shares.length) - 1]) : w.saturday.minutes / w.minutes;
    const minutes = Math.min(w.saturday.minutes, Math.floor((sunday.minutes * share) / 5 + 1e-9) * 5);
    return { minutes, metres: Math.min(w.saturday.metres, sunday.metres, metresFor(minutes)) };
  };

  for (const w of weeks) {
    if (w.repeated && last) {
      out.set(w.monday, last);
      continue;
    }
    const light = w.light || w.kind === 'taper';
    if (!light && w.kind === 'weekend') hard++;
    const hike = light ? lighter(w) : built(w);
    const note = w.kind === 'taper' ? NOTE.taper : w.light ? NOTE.light : top.minutes === 0 ? NOTE.first : hike.metres > top.metres ? NOTE.higher : hike.minutes > top.minutes ? NOTE.longer : undefined;
    if (!light) {
      top = { minutes: Math.max(top.minutes, hike.minutes), metres: Math.max(top.metres, hike.metres) };
      written = { minutes: Math.max(written.minutes, w.minutes), metres: Math.max(written.metres, w.metres) };
    }
    const saturday = saturdayOf(w, hike);
    last = { ...hike, ...(note ? { note } : {}), ...(saturday ? { saturday } : {}) };
    out.set(w.monday, last);
  }
  return out;
}
