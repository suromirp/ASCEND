export type ProgressionFirst = 'weight_first' | 'reps_first';
export type WorkSetsMode = 'descending' | 'equal';
export type WarmupMode = 'smart' | 'scheme' | 'off';
/** Who gets the full build-up: the first heavy exercise of a body part, or every compound exercise. */
export type WarmupScope = 'group' | 'exercise';
/** What happens when the rest timer of the workout screen runs out. */
export type RestAlert = 'sound_vibrate' | 'vibrate' | 'sound' | 'off';
/**
 * How long the rest between sets is against the advice (estimatedRest in workoutRest.ts), and which rest follows the
 * last set of an exercise (restAfterLast). Your own time per exercise always goes first.
 */
export type RestLength = 'shorter' | 'advice' | 'longer';
export type RestSwitch = 'next' | 'previous' | 'none';
/**
 * What the cards on Forge show per exercise: the estimated 1RM (with the MacroFactor one next to it) or the weight
 * you can handle at your rep range.
 */
export type OneRmView = 'one_rm' | 'work_weight';
/**
 * How the weights you log with dumbbells are read: recognised per exercise (the advice), always per dumbbell, or
 * always as the total of two.
 */
export type DumbbellLog = 'auto' | 'each' | 'total';
// How much strength each earlier working set costs the next: learned per exercise from your own sets (the advice) or
// a fixed 3%.
export type FatigueMode = 'learned' | 'fixed';
/**
 * The weights ASCEND proposes on a cable or a machine with a stack: learned from what you used and estimated in
 * between (the advice), only what you used, or the steps of your gym profile.
 */
export type StackWeights = 'learned' | 'used_only' | 'profile';

/** The two moments Forge compares the number of now with, in weeks back. */
export type CompareWeeks = '4_8' | '2_4' | '8_12' | '12_26';
/** The order of the exercises: most trained first, last trained first, or by name. */
export type ForgeSort = 'most' | 'recent' | 'name';
// What the RIR field of a working set holds before you fill it in: nothing, with the target as a dimmed hint
// ('hint'), or the target itself as the value ('target'). In both cases a set you did not touch gets the mark
// `rirAssumed`.
export type RirPrefill = 'hint' | 'target';
// When "Hoeveel over na een set" is asked (asksReserve in forgeReckon.ts): only when it went differently than asked
// ('twijfel', the advice), also after the first and the last working set ('vaker'), or never ('uit').
export type QuickRirMode = 'twijfel' | 'vaker' | 'uit';
export type CalibrationMode = 'vragen' | 'automatisch' | 'uit';
export type WarmupTimer = 'zelf' | 'vanzelf' | 'uit';
// "Zwaarder voorstellen in de training": Forge sets it ('zelf', the default), asks first ('vragen'), or does nothing
// ('uit').
export type HeavierMode = 'zelf' | 'vragen' | 'uit';
/** 'vast' shortens by label (the advice), 'slim' by what every muscle already got this week (muscleBudget.ts). */
export type ForgeMode = 'slim' | 'vast';
/** What strength training is for: it decides the target per muscle, with 'slim' and with 'vast'. */
export type StrengthAim = 'hypertrofie' | 'kracht' | 'lopen_bergen' | 'fitheid';
// When it does not fit: the time goes first (the advice), or the minimum per muscle does.
export type ForgeWhenStuck = 'tijd' | 'minimum';
// Which set goes first when a training gets shorter (`order` of trimByBudget in muscleBudget.ts).
export type ForgeTrimOrder = 'rendement' | 'vulgraad';
/** How long a merged training may be at most. 'grens' is your own time limit (the advice), or 90 without one. */
export type MergeCap = 'grens' | 75 | 90;
export const MERGE_CAPS: readonly MergeCap[] = ['grens', 75, 90];
export const MERGE_CAP_ADVICE: MergeCap = 'grens';
// Filling up missed sets: at most this percentage of extra sets on the receiving training, and which part of the
// shortfall above your core comes back (below the core everything always does).
export type TopUpExtra = 10 | 20 | 30;
export const TOP_UP_EXTRAS: readonly TopUpExtra[] = [10, 20, 30];
export const TOP_UP_EXTRA_ADVICE: TopUpExtra = 20;
export type TopUpAbove = 'niets' | 'helft' | 'alles';
export const TOP_UP_ABOVES: readonly TopUpAbove[] = ['niets', 'helft', 'alles'];
export const TOP_UP_ABOVE_ADVICE: TopUpAbove = 'helft';
export const TOP_UP_ABOVE_SHARE: Record<TopUpAbove, number> = { niets: 0, helft: 0.5, alles: 1 };
/** An exercise you left out: back later in the week by itself with a notice (the advice), after a question, or not. */
export type LeftOutMode = 'auto' | 'ask' | 'off';
export const LEFT_OUT_MODES: readonly LeftOutMode[] = ['auto', 'ask', 'off'];
export const LEFT_OUT_ADVICE: LeftOutMode = 'auto';
/** Places for emphasis: automatic (the advice) or a fixed number. */
export type FocusPlaces = 'auto' | 1 | 2 | 3;
export const FOCUS_PLACES: readonly FocusPlaces[] = ['auto', 1, 2, 3];
export const FOCUS_PLACES_ADVICE: FocusPlaces = 'auto';
/** Sets per training of 60 minutes; 45 and 75 minutes go in proportion (12 and 20 with 16). */
export const SETS_PER_SESSION: readonly number[] = [12, 14, 16, 18, 20];
export const SETS_PER_SESSION_ADVICE = 16;
export type CarryMode = 'equal' | 'shift' | 'off';
// 'uiterlijk' is the older name of 'hypertrofie'. It is still read, from old backups and drafts, and only the new
// value is written.
const STRENGTH_AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'];
export function readStrengthAim(v: unknown): StrengthAim | undefined {
  if (v === 'uiterlijk') return 'hypertrofie';
  return STRENGTH_AIMS.find((a) => a === v);
}
export const FORGE_MODE_ADVICE: ForgeMode = 'vast';
export const STRENGTH_AIM_ADVICE: StrengthAim = 'hypertrofie';
/** '4_8' to [4, 8]. */
export const compareMoments = (c: CompareWeeks): [number, number] => {
  const [a, b] = c.split('_').map(Number);
  return [a, b];
};
