import type { Exercise } from '../../../../models/exercise';
import { cleanLearnedWeights } from '../strengthSettings/weightLists';
import type { ResolvedStrengthSettings } from '../strengthSettings/strengthSettingsShape';
import { countsForProfile, hasStack } from '../../exercises/machineWeights';
import { dumbbellsAsTotal, usedWeights } from '../strengthWeights';
import { readSessionsLeftAsOwn } from '../../session/assumedSets';
import type { SetLog } from '../../../../models/sessionMeasures';
import { isWorkSet } from '../../session/workSets';
import { scaledSession } from './scaledSession';
import type { SessionInput } from './sessionAnalysis';
import { EPLEY_DIVISOR } from './setEstimate';

/**
 * The weights used on this exercise before the day of the proposal, for a stack that learns (the setting "Gewichten
 * van toestellen leren"). A cable or stack with stands in this gym gives its stands instead of the raw log: a stand
 * you struck out (a typo of 77) is not proposed again, even though the log keeps it.
 */
export function usedBefore(input: { sessions: SessionInput[]; date: string; settings: ResolvedStrengthSettings; exercise?: Exercise }): number[] | undefined {
  if (input.settings.stackWeights === 'profile') return undefined;
  const learned = hasStack(input.exercise) && input.exercise ? cleanLearnedWeights(input.settings.profile.exerciseStandsKg?.[input.exercise.id]) : undefined;
  const usedOnly = input.settings.stackWeights === 'used_only';
  if (learned && !usedOnly) return learned.kg;
  // Only what was used in this gym: the same cable weighs differently in another one.
  const sets = input.sessions.filter((s) => s.date < input.date && countsForProfile(s.gymProfileId, input.settings.profile.id)).flatMap((s) => s.sets);
  if (!learned) return usedWeights(sets);
  // A weight Forge asked and you only ticked is not among the stored ones, and with "Alleen wat je gebruikte" you did
  // use it.
  const ticked = usedWeights(sets.filter((s) => s.weightKg === (s.forgeKg ?? s.weightKgAsked))) ?? [];
  return [...new Set([...learned.kg, ...ticked])].sort((a, b) => a - b);
}

// A training Forge asked as a total and that was ticked that way: its strength is nearer to twice the training before
// it than to that training itself (the middle of 1 and 2 on a scale of ratios).
const LOOKS_TOTAL_RATIO = Math.SQRT2;
// The last day Forge asked a total after a history from such a source. Later trainings are read as you typed them, or a
// weight per hand that is heavier than the last one would be halved again and again.
const ASKED_TOTAL_UNTIL = '2026-12-24';
// How near the logged weight lies to the weight Forge asked for it to count as followed. Someone who types a weight
// per hand under a total, or the other way round, is far outside this.
const FOLLOWED_SHARE = 0.25;
// The level a training is compared with: the best of this many before it, so that one light day does not make the next
// ordinary training look twice as strong.
const LEVEL_SESSIONS = 5;

// A plain estimate on the weight as written down, only to compare two trainings of the same exercise.
function writtenStrength(sets: SetLog[]): number | undefined {
  const values = sets.filter((x) => isWorkSet(x) && x.reps > 0 && (x.weightKg ?? 0) > 0).map((x) => (x.weightKg ?? 0) * (1 + (x.reps + (x.rir ?? 0)) / EPLEY_DIVISOR));
  return values.length > 0 ? Math.max(...values) : undefined;
}

const followedForge = (sets: SetLog[]): boolean => sets.some((x) => {
  const asked = x.forgeKg ?? x.weightKgAsked;
  return isWorkSet(x) && x.weightKg !== undefined && asked !== undefined && asked > 0 && Math.abs(x.weightKg - asked) <= FOLLOWED_SHARE * asked;
});

/**
 * One way of writing down two dumbbells for the whole history of an exercise: per dumbbell, because that is what you
 * take from the rack and type in Forge. A source that logs the total of two (`totalSource`) counts for half. Only when
 * your own logs hold totals (a weight above the heaviest dumbbell that is also far above half of what the source
 * logged) the total stays the basis, and then an own log per dumbbell counts twice.
 * Forge itself asked totals for a while after a history from such a source. A training that followed that until
 * `ASKED_TOTAL_UNTIL` is recognised by its strength (`LOOKS_TOTAL_RATIO`) and counts for half too; it says nothing
 * about how you write weights down yourself.
 * Only with "Vanzelf herkennen". What comes out carries `perHand` or `asTotal`, so nothing tests a halved weight for a
 * total again and a second pass changes nothing. Nothing is written back.
 */
export function onDumbbellBasis<S extends SessionInput>(exercise: Exercise | undefined, settings: ResolvedStrengthSettings, sessions: S[]): S[] {
  if (settings.dumbbellLog !== 'auto' || exercise?.resistance !== 'dumbbell' || exercise.oneDumbbell) return sessions;
  const source = sessions.filter((s) => s.totalSource);
  if (source.length === 0) return sessions;
  const aboveRack = (s: S) => dumbbellsAsTotal(exercise, 'auto', settings.profile, s.sets.map((x) => x.weightKg ?? 0));
  const since = source.reduce((min, s) => (s.date < min ? s.date : min), source[0].date);
  const followedTotal = (s: S) => s.date > since && s.date <= ASKED_TOTAL_UNTIL && followedForge(s.sets);
  const half = Math.max(0, ...source.map((s) => writtenStrength(s.sets) ?? 0)) / 2;
  const ownTotal = (s: S) => !s.totalSource && aboveRack(s) && (writtenStrength(s.sets) ?? 0) > LOOKS_TOTAL_RATIO * half;
  if (sessions.some((s) => ownTotal(s) && !followedTotal(s))) {
    // A total below the rack that followed a total of Forge is one too.
    const isTotal = (s: S) => s.totalSource || ownTotal(s) || (followedTotal(s) && (writtenStrength(s.sets) ?? 0) > LOOKS_TOTAL_RATIO * half);
    return sessions.map((s) => ({ ...(isTotal(s) ? s : scaledSession(s, 2)), totalSource: undefined, asTotal: true as const }));
  }
  const levels: number[] = [];
  const out = new Map<S, S>();
  for (const s of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    const written = writtenStrength(s.sets);
    const askedAsTotal = !s.totalSource && written !== undefined && levels.length > 0 && written > LOOKS_TOTAL_RATIO * Math.max(...levels.slice(-LEVEL_SESSIONS)) && followedTotal(s);
    const read = { ...(s.totalSource || askedAsTotal ? scaledSession(s, 0.5) : s), totalSource: undefined, perHand: true as const };
    const level = writtenStrength(read.sets);
    if (level !== undefined) levels.push(level);
    out.set(s, read);
  }
  return sessions.map((s) => out.get(s) ?? s);
}

/**
 * The sessions as the model reads them: on one basis for two dumbbells (`onDumbbellBasis`) and, with "Gelaten doel telt als
 * antwoord", a set you touched with the target left standing as a RIR of your own (assumedSets.ts). A copy; the log
 * never changes.
 */
export function onReadBasis<S extends SessionInput>(exercise: Exercise | undefined, settings: ResolvedStrengthSettings, sessions: S[]): S[] {
  return readSessionsLeftAsOwn(onDumbbellBasis(exercise, settings, sessions), settings.leftCounts);
}

/**
 * Whether this exercise is logged as the total of two dumbbells, from the setting and the weights in its own log
 * before the day of the proposal.
 */
export function dumbbellTotalFor(input: { exercise?: Exercise; sessions: SessionInput[]; date: string; settings: ResolvedStrengthSettings }): boolean {
  const { exercise, settings } = input;
  if (exercise?.resistance !== 'dumbbell') return false;
  const before = onDumbbellBasis(exercise, settings, input.sessions.filter((s) => s.date < input.date));
  if (settings.dumbbellLog === 'auto') {
    if (before.some((s) => s.asTotal)) return true;
    if (before.some((s) => s.perHand)) return false;
  }
  return dumbbellsAsTotal(exercise, settings.dumbbellLog, settings.profile, before.flatMap((s) => s.sets.map((x) => x.weightKg ?? 0)));
}

/** The last day before `date` among these days, for `lastStrengthDate`. */
export function lastDateBefore(dates: Iterable<string>, date: string): string | undefined {
  let best: string | undefined;
  for (const d of dates) if (d < date && (best === undefined || d > best)) best = d;
  return best;
}
