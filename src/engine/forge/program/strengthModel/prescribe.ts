// The strength model: strength per set (KR-1) and per training (KR-2), smoothed (KR-3), the next weight (KR-4) within a
// sensible step (KR-5) and rounded to the gym (KR-6), warm-up sets (KR-7) and a sentence why (KR-8). The estimate only
// compares sets of the same exercise. It is no true maximum, so the user reads "geschatte kracht" and never "je max".
// Only the very first weight of a free-weight exercise may come from another one (relatedStart.ts). The numbers are starting values unless a source is named.

import type { Exercise } from '../../../../models/exercise';
import type { SetLog } from '../../../../models/sessionMeasures';
import { daysBetween } from '../../../../utils/dates';
import { kgLabel } from '../../../../utils/kg';
import { ownWeightsFor } from '../../exercises/machineWeights';
import { gymCandidates, nearestIndex, stepAt, usedOnlyWeights, type Candidate } from '../strengthWeights';
import { median } from '../../../../utils/stats';
import { CONFIRMED_TOP_TRAININGS } from '../../session/assumedSets';
import { EPLEY_DIVISOR, expectedReps, heaviestReaching, type LoadContext } from './setEstimate';
import { BREAK_DAYS, analyseSessions, deriveRange, type TopSet, type SessionPoint, type RepRange } from './sessionAnalysis';
import { FATIGUE_PER_SET, HARD_SET_EXTRA, learnFatigue, learnAfterHard } from './setFatigue';
import { formatWeight, raisedText, type PlannedSet, type PrescriptionKind, type Prescription, type PrescribeInput } from './prescription';
import { warmupSets } from './warmupSets';
import { usedBefore, onReadBasis, dumbbellTotalFor } from './readBasis';

// After more days than this without the exercise the proposal counts with a little less strength. Bosquet (2013)
// finds more loss the longer the break; the line of four weeks comes from a secondary review (Stronger By Science).
const LIGHTER_AFTER_DAYS = 28;
const LIGHTER_AFTER_BREAK = 0.05;

// KR-5 limits the estimated strength and not the weight: how much it may rise per training and per week and fall per
// training, set against the strength from before the last training. The weight then follows from that strength and
// the goal of this time, so a wave in the rep range (4 to 6, then 7 to 9, then 2 to 4; Moesgaard 2022) moves the
// weight where it should.
const MAX_RAISE_PER_TRAINING = 0.05;
const MAX_RAISE_PER_WEEK = 0.1;
const MAX_DROP_PER_TRAINING = 0.1;
// Two trainings in a row clearly under what was expected: this much lighter.
const UNDER_EXPECTATION_REPS = 2;
const UNDER_EXPECTATION_DROP = 0.05;
// A step down of more than this share of the weight is too coarse for a later set: the weight stays and the bottom of
// the range goes down a little.
const COARSE_STEP = 0.1;

// The same choice, but the lightest weight when none reaches the bottom.
function heaviestWith(candidates: Candidate[], strengthKg: number, rir: number, minReps: number, maxIndex: number): number {
  return Math.max(0, heaviestReaching(candidates, strengthKg, rir, minReps, maxIndex));
}

// About a tenth of a kilo: a weight written in pounds (135 lb is 61.23 kg) still counts as the plate it was.
const WEIGHT_MATCH_KG = 0.1;

export const WEIGHT_MISMATCH_TEXT = 'Dit gewicht past niet bij je sportschool. Klopt dat niet? Pas je sportschool aan, in het menu van de oefening of in de instellingen.';

function candidatesOf(input: PrescribeInput, lastExternalKg: number, total: boolean): Candidate[] | undefined {
  return gymCandidates(input.exercise, input.settings.profile, { bodyKg: input.bodyKg, lastExternalKg, usedKg: usedBefore(input), stackWeights: input.settings.stackWeights, dumbbellTotal: total });
}

// Only free weights are fully described by the profile; a cable or machine stack differs per machine and per gym, so a
// logged weight there is taken as a real position on that stack.
const rackKnown = (exercise: Exercise | undefined): boolean => exercise?.resistance === 'barbell' || exercise?.resistance === 'dumbbell';

const onRack = (candidates: Candidate[], weightKg: number): boolean => candidates.some((c) => Math.abs(c.externalKg - weightKg) < WEIGHT_MATCH_KG);

export function lastWeightMismatch(raw: PrescribeInput): boolean {
  const input = { ...raw, sessions: onReadBasis(raw.exercise, raw.settings, raw.sessions) };
  const { exercise, settings } = input;
  if (!exercise?.resistance) return false;
  // The last weight can be one the gym profile cannot make (an EZ bar of 12.5 kg when the lightest bar is 15).
  if (!rackKnown(exercise)) return false;
  const dumbbellTotal = dumbbellTotalFor(input);
  const ctx: LoadContext = { exercise, bodyKg: input.bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal };
  const points = analyseSessions(input.sessions.filter((s) => s.date < input.date), ctx);
  const last = points.filter((p) => p.top).at(-1);
  if (!last?.top) return false;
  const candidates = candidatesOf(input, last.top.weightKg, dumbbellTotal);
  if (!candidates) return false;
  return !onRack(candidates, last.top.weightKg);
}

// The heaviest work set of last time that the gym cannot make, while the top set can. The sets are asked with
// weights of the rack, so without a sentence this one would change unseen.
function lighterSetOffRack(exercise: Exercise | undefined, last: SessionPoint, candidates: Candidate[]): number | undefined {
  if (!rackKnown(exercise)) return undefined;
  const off = last.workSets.filter((x) => x.reps > 0).flatMap((x) => (x.weightKg !== undefined && x.weightKg > 0 && !onRack(candidates, x.weightKg) ? [x.weightKg] : []));
  return off.length > 0 ? Math.max(...off) : undefined;
}

// The smoothed strength from before a training: that of the nearest point before it.
function smoothedBefore(points: SessionPoint[], point: SessionPoint): number | undefined {
  return points.slice(0, points.indexOf(point)).reverse().find((p) => p.smoothed !== undefined)?.smoothed;
}

// "Forge rekent mee" with a RIR you did not fill in (rirAssumed, or a set to failure): only this many reps or more
// over the top of the range is a clear sign. The top of "7+" is 7, so 10 is the sign.
const ASSUMED_RAISE_REPS = 3;

/** Whether this set went so far over the top of its range that the weight may go up without a RIR. */
export function assumedRaise(set: Pick<SetLog, 'reps' | 'rir' | 'rirAssumed'>, target: { repsHigh: number; failure?: boolean }): boolean {
  const unsure = !!set.rirAssumed || set.rir === undefined || (!!target.failure && set.rir === 0);
  return unsure && set.reps >= target.repsHigh + ASSUMED_RAISE_REPS;
}

export function prescribe(raw: PrescribeInput): Prescription | undefined {
  const input = { ...raw, sessions: onReadBasis(raw.exercise, raw.settings, raw.sessions) };
  const { exercise, settings } = input;
  const dumbbellTotal = dumbbellTotalFor(input);
  // "Afvinken telt als het doel": old logs read with the bottom of the range of the plan (or the derived one).
  const planBottom = input.plan?.low !== undefined && input.plan.low > 0 && input.plan.high !== undefined && input.plan.high >= input.plan.low ? input.plan.low : undefined;
  const confirm = settings.assumedCounts ? { confirm: planBottom !== undefined ? { rangeLow: planBottom } : {} } : {};
  const ctx: LoadContext = { exercise, bodyKg: input.bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal, ...confirm };
  const points = analyseSessions(input.sessions.filter((s) => s.date < input.date), ctx);
  const last = points.filter((p) => p.top).at(-1);
  const rawStrength = [...points].reverse().find((p) => p.smoothed !== undefined)?.smoothed;
  if (!last?.top || rawStrength === undefined) return undefined;
  const candidates = candidatesOf(input, last.top.weightKg, dumbbellTotal);
  if (!candidates) return undefined;
  const earlier = input.sessions.filter((s) => s.date < input.date);
  const fatiguePerSet = settings.fatigue === 'learned' ? learnFatigue(earlier, ctx, settings.workSets === 'equal', input.fatigueStart).perSet : FATIGUE_PER_SET;
  const fatigueAfterHard = settings.fatigue === 'learned' ? learnAfterHard(earlier, ctx, settings.workSets === 'equal', fatiguePerSet).extra : HARD_SET_EXTRA;
  // On a cable or stack with "Alleen wat je gebruikte" only the used weights exist, and the proposal never invents
  // another one.
  const usedOnly = settings.stackWeights === 'used_only' && (exercise?.resistance === 'cable' || exercise?.resistance === 'machine_stack') && !ownWeightsFor(settings.profile, exercise) && !!usedOnlyWeights(usedBefore(input));
  const mismatch = lastWeightMismatch(input);
  if (mismatch && !input.nearestOnMismatch) return undefined;
  // A lighter weight may be put down to a lower strength only when the smoothed strength really went down with the
  // last training.
  const before = smoothedBefore(points, last);
  const strengthDropped = before !== undefined && rawStrength < before - 1e-9;

  const derived = deriveRange(points);
  const planLow = input.plan?.low;
  const planHigh = input.plan?.high;
  const planned = planLow !== undefined && planHigh !== undefined && planLow > 0 && planHigh >= planLow ? { low: planLow, high: planHigh } : undefined;
  const range: RepRange = planned ? { low: planned.low, high: planned.high, rir: input.plan?.rir ?? derived.rir } : { ...derived, rir: input.plan?.rir ?? derived.rir };
  const { low, high, rir } = range;
  const legsTired = !!input.tired && !!exercise?.loadsLegs;
  const lastIdx = nearestIndex(candidates, last.top.weightKg);
  // With a last weight the gym cannot make, everything is compared with the nearest weight it can make, so rounding
  // to it never counts as a step.
  const lastLoad = mismatch ? candidates[lastIdx].loadKg : last.top.loadKg;
  const lastExternal = mismatch ? candidates[lastIdx].externalKg : last.top.weightKg;
  // One step up from what you really lifted. A last weight rounded up already is that step, or 24 kg would go over 25
  // to 27.5.
  const stepUp = mismatch && candidates[lastIdx].externalKg > last.top.weightKg ? lastIdx : lastIdx + 1;

  // KR-5: how far the strength may move in one training and in one week, set against the strength from before the
  // last training (`before`) and before the first training of the last seven days.
  const windowStart = points.find((p) => p.top && daysBetween(p.date, input.date) < 7 && daysBetween(p.date, input.date) > 0);
  const weekBase = windowStart ? smoothedBefore(points, windowStart) : undefined;
  const capHigh = before === undefined ? undefined : Math.min((1 + MAX_RAISE_PER_TRAINING) * before, weekBase === undefined ? Infinity : (1 + MAX_RAISE_PER_WEEK) * weekBase);
  const capLow = before === undefined ? undefined : (1 - MAX_DROP_PER_TRAINING) * before;
  const cappedStrength = capHigh === undefined || capLow === undefined ? rawStrength : Math.min(capHigh, Math.max(capLow, rawStrength));
  const weekBound = capHigh !== undefined && weekBase !== undefined && (1 + MAX_RAISE_PER_WEEK) * weekBase < (1 + MAX_RAISE_PER_TRAINING) * (before ?? 0) - 1e-9;

  // Two trainings in a row clearly under what was expected, without tired legs.
  const lastTwo = points.filter((p) => p.shortfall !== undefined).slice(-2);
  const twoUnder = lastTwo.length === 2 && lastTwo.every((p) => (p.shortfall ?? 0) >= UNDER_EXPECTATION_REPS && !p.legsTired && !p.partnerTired);

  // After more than four weeks without this exercise: a little less strength to start with, and the weight does not
  // hold on to that of last time. Only when it was a break from strength training: Bosquet (2013) is about stopping,
  // and an exercise that rested while other strength training went on starts at its last level.
  const pauseDays = daysBetween(last.date, input.date);
  const trainedMeanwhile = input.lastStrengthDate !== undefined && daysBetween(input.lastStrengthDate, input.date) <= LIGHTER_AFTER_DAYS;
  const longBreak = settings.lighterAfterBreak && !legsTired && pauseDays > LIGHTER_AFTER_DAYS && !trainedMeanwhile;
  const reentryLighter = settings.lighterAfterBreak && !legsTired && !!input.reentry;
  const lighter = longBreak || reentryLighter;
  const factor = lighter ? 1 - LIGHTER_AFTER_BREAK : 1;

  // The goal of last time is not stored with a set, so it is derived: it is the same goal when the middle of the reps
  // of the last training lies in the range of today, give or take one rep. With another goal the weight may follow
  // the conversion freely, also lighter than last time (a wave: 4 to 6, 7 to 9, 2 to 4).
  const lastReps = last.workSets.map((x) => x.reps).filter((r) => r > 0);
  const sameGoal = lastReps.length === 0 || Math.abs(median(lastReps) - (low + high) / 2) <= (high - low) / 2 + 1;

  // "Forge rekent mee": the top of the range, reached with the reps in reserve asked, is the sign for the next weight
  // of the list, without asking. On a stack with "Alleen wat je gebruikte" the heaviest used weight stays the end,
  // because the next one is unknown. Only on a measured RIR: the line says "met 2 over", so that must be what you
  // felt.
  const topReached = last.top.reps >= high && last.top.rir !== undefined && !last.top.rirAssumed && last.top.rir >= rir && last.top.reps >= low && sameGoal && !lighter;
  // Without a RIR you filled in, only 3 or more reps over the top of the range is a clear enough sign.
  const assumedReached = !topReached && last.top.reps >= low && assumedRaise(last.top, { repsHigh: high }) && sameGoal && !lighter;
  // "Afvinken telt als het doel": a confirmed top set counts, but stricter than a measured RIR: every working set
  // reached the top of the range, or the top set did so twice in a row on the same weight. It is read with
  // `confirmedRir`, the same number the strength uses. The next training on the new weight then asks "Hoeveel over?"
  // (forgeReckon.ts).
  const readTopRir = (t: TopSet): number | undefined => (t.confirmed ? t.confirmedRir : t.rir);
  const atTopBefore = (p: SessionPoint | undefined): boolean => {
    if (!p?.top || p.top.reps < high || Math.abs(p.top.loadKg - last.top!.loadKg) >= 1e-6) return false;
    if (p.top.rirAssumed && !p.top.confirmed) return false;
    const r = readTopRir(p.top);
    return r !== undefined && r >= rir;
  };
  const withTop = points.filter((p) => p.top);
  const topTwice = withTop.slice(-CONFIRMED_TOP_TRAININGS).length === CONFIRMED_TOP_TRAININGS && withTop.slice(-CONFIRMED_TOP_TRAININGS).every(atTopBefore);
  // Every working set at the top, and each one counts: confirmed, or with a RIR you chose yourself of at least the
  // aim. A set that was not confirmed (or under the range) stops the step.
  const allAtTop = last.workSets.length > 0 && last.workSets.every((x, i) => {
    // An empty set (import, by hand) does not count.
    if (x.reps <= 0) return true;
    if (x.reps < high) return false;
    const own = last.workConfirmedRir?.[i];
    if (own !== undefined) return own >= rir;
    return !x.rirAssumed && x.rir !== undefined && x.rir >= rir;
  });
  const lastTopRir = readTopRir(last.top);
  const confirmedReached = settings.assumedCounts && !topReached && !!last.top.rirAssumed && !!last.top.confirmed && lastTopRir !== undefined && lastTopRir >= rir && last.top.reps >= high && last.top.reps >= low && (allAtTop || topTwice) && sameGoal && !lighter;
  const reckonRaise = settings.reckon && settings.progression !== 'reps_first' && (topReached || assumedReached || confirmedReached) && !legsTired;

  // KR-4: the weight for the first set, for a given strength. `raise` is the step after the top of the range.
  const pick = (strengthKg: number, raise = true): number => {
    const lastExpected = expectedReps(strengthKg, candidates[lastIdx].loadKg, rir);
    if (legsTired) return lastIdx;
    if (!lighter && settings.progression === 'reps_first' && lastExpected >= low && lastExpected < high && last.top!.reps < high) return lastIdx;
    let i = heaviestWith(candidates, strengthKg, rir, low, candidates.length - 1);
    // The smoothing lags behind a good day (half the way up), so right after a better training the plain rule could
    // ask for less weight than you just did. When you reached the bottom of the range with at least the reps in
    // reserve asked, for the same goal, the weight does not go down. A training on tired legs, a bad day that is
    // explained, does not lower it either.
    const held = ((last.top!.rir !== undefined && last.top!.rir >= rir && last.top!.reps >= low) || last.legsTired || last.partnerTired) && sameGoal && !lighter;
    if (i < lastIdx && held && !twoUnder) i = lastIdx;
    // Double progression: with "eerst herhalingen" the top of the range, reached with the reps in reserve asked, is
    // the sign for one step heavier.
    if (settings.progression === 'reps_first' && held && last.top!.reps >= high && i <= lastIdx) i = stepUp;
    else if (raise && reckonRaise && i <= lastIdx && stepUp < candidates.length) i = stepUp;
    return Math.min(i, candidates.length - 1);
  };
  const strengthKg = (legsTired ? rawStrength : cappedStrength) * factor;
  let idx = pick(strengthKg);
  if (lighter && idx > lastIdx) idx = lastIdx;
  // The gentler return says "begint 5% lichter", so the first set must be lighter than last time and not only the
  // strength: the weight nearest to 95% of that of last time, at least one step down.
  const reentryStep = reentryLighter && !longBreak && idx >= lastIdx && lastIdx > 0;
  if (reentryStep) {
    let best = lastIdx - 1;
    for (let k = lastIdx - 1; k >= 0; k--) {
      if (Math.abs(candidates[k].loadKg - factor * lastLoad) < Math.abs(candidates[best].loadKg - factor * lastLoad)) best = k;
    }
    idx = best;
  }
  // The brake counts when it changed the weight: the same strength without the brake would have given another weight.
  const free = legsTired ? idx : Math.min(pick(rawStrength * factor), lighter ? lastIdx : Infinity);
  const cappedUp = idx < free;
  const cappedDown = idx > free;
  if (twoUnder && !legsTired) {
    let j = idx;
    while (j > 0 && candidates[j].loadKg > (1 - UNDER_EXPECTATION_DROP) * lastLoad + 1e-9) j--;
    idx = Math.min(idx, j);
  }

  let first = candidates[idx];
  let expectedFirst = expectedReps(strengthKg, first.loadKg, rir);
  const shift = legsTired ? 1 : 0;
  // `loRange` is the bottom of the range; `lo` is the bottom for the first set, which goes down when a coarse step
  // makes the heavier weight the smaller miss.
  const loRange = Math.max(1, low - shift);
  let lo = loRange;
  let hi = Math.max(lo, high - shift);
  let widened = false;
  let coarseHeavier: { lighterKg: number; reps: number } | undefined;
  let shownRir = rir;
  // With only used weights the heaviest one is the end. Asking for more strength than that, or having reached the top
  // of the range with reps in reserve, is no reason to invent a weight or to widen the range.
  const readyHeavier = last.top.reps >= high && last.top.rir !== undefined && last.top.rir >= rir && Math.abs(first.externalKg - lastExternal) < 1e-6;
  const atTop = usedOnly && !legsTired && idx === candidates.length - 1 && (expectedFirst > hi || readyHeavier);
  const atBottom = usedOnly && !legsTired && idx === 0 && expectedFirst < lo;
  if (!legsTired && !cappedUp && !atTop && expectedFirst > hi) {
    // A coarse step: no weight lands in the range. The lighter weight is too easy by some reps, the next heavier one
    // too hard. Take the side with the smaller miss, and the lighter side when equal. The heavier side lowers the
    // bottom of this set, so only with the setting "Bereik verbreden", and not where the heavier weight would go
    // against a brake (two weak trainings, a pause, the cap on the strength).
    const heavier = candidates[idx + 1];
    const brakes = twoUnder || cappedDown || (lighter && idx + 1 > lastIdx) || reentryStep;
    if (settings.widenRange && heavier && !brakes) {
      const expectedHeavier = expectedReps(strengthKg, heavier.loadKg, rir);
      // The misses are compared before rounding down: rounded reps tilt the choice about one rep toward the lighter
      // side. The rounded number stays what is shown.
      const exact = (loadKg: number) => EPLEY_DIVISOR * (strengthKg / loadKg - 1) - rir;
      if (expectedHeavier < lo && lo - exact(heavier.loadKg) < exact(first.loadKg) - hi) {
        coarseHeavier = { lighterKg: first.externalKg, reps: expectedHeavier };
        idx += 1;
        first = heavier;
        lo = Math.max(1, expectedHeavier);
        expectedFirst = expectedHeavier;
      }
    }
  }
  if (!coarseHeavier && !legsTired && !cappedUp && !atTop && expectedFirst > hi) {
    if (settings.widenRange) {
      // The step is too coarse to stay inside the range: the range grows for this training.
      hi = expectedFirst;
      widened = true;
    } else {
      shownRir = rir + (expectedFirst - hi);
    }
  }
  // "Forge rekent mee" made the step only when the plain rule would have kept the weight.
  // It counts from the weight you lifted, not from the nearest one of the gym: 10 to 11.5 kg is 1.5 kg more.
  const raised = reckonRaise && idx === stepUp && !coarseHeavier && first.loadKg > last.top.loadKg + 1e-6 && pick(strengthKg, false) < stepUp
    ? { fromKg: last.top.weightKg, stepKg: Math.abs(first.externalKg - last.top.weightKg), reps: last.top.reps, ...(topReached ? { rir: last.top.rir! } : {}) }
    : undefined;
  const sameWeight = !raised && Math.abs(first.externalKg - lastExternal) < 1e-6;
  // Same weight: one more than last time if the model expects it, never fewer than last time, because the smoothing
  // lags half a step behind a good day. On tired legs one rep fewer than last time is the aim, as the reason says.
  const targetReps = Math.min(hi, Math.max(lo, sameWeight ? (legsTired ? Math.min(last.top.reps, expectedFirst) - 1 : Math.max(last.top.reps, Math.min(last.top.reps + 1, expectedFirst))) : expectedFirst));

  // Each earlier working set costs the next a share of the strength. A later set goes down to the heaviest weight
  // that still gives the bottom of the range. With coarse steps (a drop of more than a tenth) it keeps the weight
  // instead, with a lower bottom (down to two fewer): 8 kg for 10 reps is better than 6 kg for 17. The range of a
  // later set is never stretched.
  const setCount = Math.min(6, Math.max(1, last.workSets.length || 3));
  const sets: PlannedSet[] = [{ weightKg: first.externalKg, repsLow: lo, repsHigh: hi, rir: shownRir }];
  let prevIdx = idx;
  for (let n = 1; n < setCount; n++) {
    if (settings.workSets === 'equal') {
      sets.push({ ...sets[0] });
      continue;
    }
    const tiredStrength = strengthKg * (1 - fatiguePerSet) ** n;
    let j = prevIdx;
    for (let k = prevIdx; k >= 0; k--) {
      if (expectedReps(tiredStrength, candidates[k].loadKg, rir) >= loRange) {
        j = k;
        break;
      }
    }
    const here = candidates[prevIdx].loadKg;
    const stay = expectedReps(tiredStrength, here, rir);
    if (j < prevIdx && (here - candidates[j].loadKg) / here > COARSE_STEP && stay >= loRange - 2) j = prevIdx;
    const bottom = j === prevIdx ? Math.max(1, Math.min(loRange, stay)) : loRange;
    sets.push({ weightKg: candidates[j].externalKg, repsLow: bottom, repsHigh: Math.max(bottom, hi), rir: shownRir });
    prevIdx = j;
  }

  // The sentence for a lighter weight that follows what happened and is not a guess about strength: the strength did
  // not go down (see strengthDropped).
  const whyLighter = (): string => {
    const top = last.top!;
    // Another goal than last time (a wave in the rep range): say so, instead of describing last time with the range
    // of today.
    if (!sameGoal) {
      const lastMid = median(lastReps);
      return lastMid < (low + high) / 2
        ? `Deze keer vraagt het programma ${low} tot ${high} herhalingen, meer dan vorige keer, dus een lichter gewicht.`
        : `Deze keer vraagt het programma ${low} tot ${high} herhalingen, minder dan vorige keer. Je geschatte kracht vraagt toch een lichter gewicht.`;
    }
    if (top.reps < low) return `Vorige keer zat je onder de ${low} tot ${high} herhalingen, dus iets lichter om in het bereik te blijven.`;
    if (top.rir !== undefined && top.rir < rir) return `Vorige keer was het zwaarder dan bedoeld (${top.rir} over, het streven is ${rir}), dus iets lichter.`;
    return `Een stap lichter past beter bij ${low} tot ${high} herhalingen met ${rir} over.`;
  };

  const assisted = exercise?.resistance === 'assisted_bodyweight';
  // The nearest weight to one the gym cannot make is no step, but it is not the same weight either.
  const nearestInstead = mismatch && idx === lastIdx;
  let kind: PrescriptionKind;
  let reason: string;
  if (legsTired) {
    kind = 'tired';
    reason = `Je benen zijn nog moe van ${input.tired!.because}, dus het gewicht blijft ${nearestInstead ? 'zo dicht mogelijk bij vorige keer' : 'gelijk'} en één herhaling minder is normaal.`;
  } else if (twoUnder) {
    kind = 'two_under';
    const dropped = 1 - first.loadKg / lastLoad;
    reason = assisted
      ? 'Twee keer achter elkaar haalde je minder dan verwacht, dus nu meer hulp.'
      : dropped > 0.07
        ? 'Twee keer achter elkaar haalde je minder dan verwacht, dus nu een stap lichter.'
        : 'Twee keer achter elkaar haalde je minder dan verwacht, dus nu 5% lichter.';
  } else if (atTop) {
    kind = 'used_top';
    reason = readyHeavier
      ? 'Je haalde de bovenkant van het bereik met genoeg over, dus je bent klaar voor zwaarder. Dit is het zwaarste gewicht dat je op dit toestel gebruikte. Kies zelf het volgende gewicht.'
      : 'Dit is het zwaarste gewicht dat je op dit toestel gebruikte, dus het blijft staan en de herhalingen gaan omhoog tot de bovenkant van het bereik.';
  } else if (atBottom) {
    kind = 'used_bottom';
    reason = 'Dit is het lichtste gewicht dat je op dit toestel gebruikte. Een lichter gewicht kent Forge hier niet. Is dit te zwaar, kies dan zelf iets lichter.';
  } else if (reentryLighter && !longBreak) {
    kind = 'pause';
    reason = first.loadKg < lastLoad - 1e-6
      ? 'Je deed meer dan tien dagen geen krachttraining en koos een rustiger instap, dus je eerste werkset is lichter dan vorige keer. Na deze training volgt een nieuw voorstel.'
      : 'Je deed meer dan tien dagen geen krachttraining en koos een rustiger instap, dus het voorstel rekent met 5% minder kracht. Na deze training volgt een nieuw voorstel.';
  } else if (raised) {
    kind = 'up';
    reason = raisedText(raised, assisted);
  } else if (coarseHeavier) {
    kind = 'coarse_heavier';
    reason = `De stap is hier te grof voor ${low} tot ${high} herhalingen. Met ${formatWeight(exercise, first.externalKg, dumbbellTotal)} haal je er naar verwachting ${coarseHeavier.reps}, dichter bij je doel dan ${formatWeight(exercise, coarseHeavier.lighterKg, dumbbellTotal)}.`;
  } else if (widened) {
    kind = 'widened';
    const step = stepAt(candidates, idx);
    reason = `Een stap van ${kgLabel(step, 2)} is hier te grof voor ${low} tot ${high} herhalingen, daarom is het bereik nu tijdelijk verbreed.`;
  } else if (longBreak) {
    kind = 'pause';
    reason = 'Je deed dit meer dan vier weken niet, dus het voorstel begint iets lichter. Na deze training volgt een nieuw voorstel.';
  } else if (pauseDays > BREAK_DAYS) {
    kind = 'pause';
    reason = 'Je deed dit een tijd niet, dus het voorstel begint op je laatste niveau. Na deze training volgt een nieuw voorstel.';
  } else if (nearestInstead) {
    kind = 'same';
    reason = `Dit gewicht ligt het dichtst bij dat van vorige keer. Probeer ${targetReps === last.top.reps ? 'weer ' : ''}${targetReps} te halen.`;
  } else if (cappedUp) {
    kind = 'capped';
    reason = weekBound
      ? 'Je geschatte kracht is gestegen. Forge rekent met hooguit 10% meer kracht per week, dus het gewicht gaat rustig omhoog.'
      : 'Je geschatte kracht is gestegen. Forge rekent met hooguit 5% meer kracht per training, dus het gewicht gaat rustig omhoog.';
  } else if (cappedDown) {
    kind = 'capped';
    reason = 'Je geschatte kracht is gedaald. Forge rekent met hooguit 10% minder kracht per training, dus het gewicht gaat rustig omlaag.';
  } else if (first.loadKg > lastLoad + 1e-6) {
    kind = 'up';
    reason = before === undefined
      ? assisted ? 'Vorige keer had je ruimte over, dus een stap minder hulp.' : 'Vorige keer had je ruimte over, dus een stap zwaarder.'
      : assisted ? 'Je geschatte kracht is gestegen, dus een stap minder hulp.' : 'Je geschatte kracht is gestegen, dus een stap zwaarder.';
  } else if (first.loadKg < lastLoad - 1e-6) {
    kind = 'down';
    reason = strengthDropped ? (assisted ? 'Je geschatte kracht is wat lager dan eerder, dus iets meer hulp.' : 'Je geschatte kracht is wat lager dan eerder, dus iets lichter.') : whyLighter();
  } else {
    kind = 'same';
    const same = assisted ? 'Zelfde hulp' : 'Zelfde gewicht';
    reason =
      settings.progression === 'reps_first'
        ? `Eerst herhalingen: ${same.toLowerCase()}, tot je ${high} haalt.`
        : targetReps > last.top.reps
          ? `${same} als vorige keer, probeer er één herhaling meer te halen.`
          : `${same} als vorige keer, probeer weer ${targetReps} te halen.`;
  }

  const kg = (weightKg: number) => formatWeight(exercise, weightKg, dumbbellTotal);
  const offRack = mismatch ? undefined : lighterSetOffRack(exercise, last, candidates);
  // Never a weight it asks: the reps of today, the fatigue of earlier exercises and a light week may each still change
  // the one below this sentence.
  const notice = mismatch
    ? `Je vorige gewicht (${kg(last.top.weightKg)}) past niet bij je sportschool. Forge vraagt alleen gewichten die je wel hebt. Klopt dat niet? Pas je sportschool aan, in het menu van de oefening of in de instellingen.`
    : offRack !== undefined
      ? `Een lichtere set van vorige keer (${kg(offRack)}) past niet bij je sportschool. Forge vraagt alleen gewichten die je wel hebt. Klopt dat niet? Pas je sportschool aan, in het menu van de oefening of in de instellingen.`
      : undefined;

  return {
    sets,
    warmups: warmupSets(settings, exercise, candidates, first.externalKg, strengthKg, input.warm ?? 'full', input.bodyKg, dumbbellTotal),
    kind,
    reason,
    widened,
    fatiguePerSet,
    fatigueAfterHard,
    strengthKg,
    range,
    targetReps,
    stepKg: stepAt(candidates, idx),
    lastWeightKg: last.top.weightKg,
    ...(dumbbellTotal ? { dumbbellTotal } : {}),
    ...(raised ? { raised } : {}),
    ...(notice ? { notice } : {}),
  };
}
