// The kinds of day of a strength week. Here and not in weekFromRules.ts, because focusPlan.ts and forgeSlim.ts read
// them too and weekFromRules.ts imports those: that would be a circular import.

import type { SessionStressProfile } from '../../../models/prescription';
import { strengthBlockText } from '../../../text/strengthBlock';
import type { StrengthAim } from './strengthSettings/strengthChoices';

export type DayKind = 'heel_zwaar' | 'heel_licht' | 'heel_zonder_benen' | 'boven' | 'onder' | 'onder_licht' | 'zonder_benen' | 'duwen' | 'trekken';

/**
 * Everything about a kind of day in one table: the label, the family name of the training ("Upper A"), whether it
 * trains the upper body, how heavy the legs are, the load for the planner (which keeps a heavy leg day away from a
 * heavy run), and the lighter kind when a heavy leg day does not fit. The patterns, the regions and the cooldown
 * follow from `upper` and `legs`.
 * `label` is word for word what strengthBlockNames.ts puts back, so another label breaks that.
 */
export interface DayKindInfo {
  label: string;
  family: string;
  upper: boolean;
  /** Only half of the upper body: pressing (chest, shoulders, triceps) or pulling (back, rear delts, biceps). */
  half?: 'push' | 'pull';
  legs: 'zwaar' | 'licht' | 'geen';
  stress: SessionStressProfile;
  lighter?: DayKind;
  /** What the label means, shown beside it. The label itself is stored, so this is the only place to explain it. */
  meaning?: string;
}

export const DAY_KINDS: Readonly<Record<DayKind, DayKindInfo>> = {
  heel_zwaar: {
    label: 'Full body, zware benen', family: 'Full body', upper: true, legs: 'zwaar', lighter: 'heel_licht',
    stress: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'moderate', cardioLoad: 'none' },
  },
  heel_licht: {
    label: 'Full body, lichte benen', family: 'Full body', upper: true, legs: 'licht',
    stress: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'moderate', cardioLoad: 'none' },
  },
  heel_zonder_benen: {
    label: 'Full body zonder zware benen', family: 'Full body', upper: true, legs: 'geen',
    stress: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  },
  boven: {
    label: 'Upper', family: 'Upper', upper: true, legs: 'geen',
    stress: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  },
  onder: {
    label: 'Lower', family: 'Lower', upper: false, legs: 'zwaar', lighter: 'onder_licht',
    stress: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'none' },
  },
  onder_licht: {
    label: 'Lower licht', family: 'Lower', upper: false, legs: 'licht',
    stress: { lowerBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'light', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'none' },
  },
  zonder_benen: {
    label: 'Zonder benen', family: 'Zonder benen', upper: true, legs: 'geen',
    meaning: 'Zonder benen is alleen bovenlichaam, zonder beenwerk. Zo past die dag ook naast een zware loopdag.',
    stress: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  },
  // Heavy for the upper body, like the other days that train only that, so an injury reads them the same. The leg day
  // stands between them, because the planner keeps 48 hours between two of these.
  duwen: {
    label: strengthBlockText.layout.pushDay, family: strengthBlockText.layout.pushDay, upper: true, half: 'push', legs: 'geen',
    meaning: strengthBlockText.layout.push,
    stress: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  },
  trekken: {
    label: strengthBlockText.layout.pullDay, family: strengthBlockText.layout.pullDay, upper: true, half: 'pull', legs: 'geen',
    meaning: strengthBlockText.layout.pull,
    stress: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'heavy', cardioLoad: 'none' },
  },
};

/**
 * The layout of the week, also the value of `splitType`. `upper_heavy` (upper, lower, upper, no legs) is no choice on
 * the page but what Automatisch resolves to with 4 trainings and a heavy upper body: Akkoord stores that, so the
 * block does not choose again with every calculation. `push_pull_lower` is never the choice of Automatisch. It is not
 * called push_pull_legs, because that is free text in blocks from before the wizard, and those would get another week.
 */
export type BlockLayout = 'auto' | 'full_body' | 'upper_lower' | 'upper_lower_upper' | 'upper_heavy' | 'push_pull_lower';
const LAYOUTS: readonly BlockLayout[] = ['auto', 'full_body', 'upper_lower', 'upper_lower_upper', 'upper_heavy', 'push_pull_lower'];
export const UPPER_HEAVY_FOUR: readonly DayKind[] = ['boven', 'onder', 'boven', 'zonder_benen'];

/** `splitType` in storage is free text; only a known layout counts, the rest is read as Automatisch. */
export const asBlockLayout = (value: unknown): BlockLayout | undefined => (LAYOUTS as readonly unknown[]).includes(value) ? (value as BlockLayout) : undefined;

const trainingCount = (days: number): number => Math.min(5, Math.max(1, Math.round(days)));

/**
 * The kinds of day for Automatisch. More than 5 days count as 5. R is the number of running or hiking days that are
 * heavy for the legs. A single training holds the whole body, because no other day makes up for what it leaves out.
 */
export function dayKindsFor(days: number, r: number, aim: StrengthAim): DayKind[] {
  const n = trainingCount(days);
  if (n === 1) return ['heel_zwaar'];
  if (n === 2) return r >= 3 ? ['heel_zwaar', 'heel_zonder_benen'] : ['heel_zwaar', 'heel_licht'];
  // "Algemene fitheid" is always the full body with 3 days.
  if (n === 3) return (r <= 1 && aim !== 'lopen_bergen') || aim === 'fitheid' ? ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'] : ['boven', 'onder', 'boven'];
  const fourth: DayKind = r >= 1 ? 'onder_licht' : 'onder';
  if (n === 4) return ['boven', 'onder', 'boven', fourth];
  return ['boven', 'onder', 'boven', fourth, 'zonder_benen'];
}

/** The layouts that fit a number of trainings: Automatisch, the results dayKindsFor can give, and push, pull, lower. */
export function layoutsFor(days: number): BlockLayout[] {
  const n = trainingCount(days);
  if (n <= 2) return ['auto', 'full_body'];
  if (n === 3) return ['auto', 'full_body', 'upper_lower_upper', 'push_pull_lower'];
  return n === 5 ? ['auto', 'upper_lower', 'push_pull_lower'] : ['auto', 'upper_lower'];
}

/** A layout that does not fit the number counts as Automatisch. */
export function layoutKinds(layout: BlockLayout | undefined, days: number, r: number, aim: StrengthAim): DayKind[] {
  const n = trainingCount(days);
  if (n === 3 && layout === 'full_body') return ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'];
  if (n === 3 && layout === 'upper_lower_upper') return ['boven', 'onder', 'boven'];
  if (n === 4 && layout === 'upper_heavy') return [...UPPER_HEAVY_FOUR];
  if (n === 3 && layout === 'push_pull_lower') return ['duwen', 'onder', 'trekken'];
  // The second leg day is light next to heavy running days, as with the other layouts.
  if (n === 5 && layout === 'push_pull_lower') return ['boven', 'onder', 'duwen', r >= 1 ? 'onder_licht' : 'onder', 'trekken'];
  return dayKindsFor(days, r, aim);
}

/**
 * The layout that belongs to kinds of day, to store a fixed layout instead of Automatisch. The kinds are those from
 * before a heavy leg day becomes light.
 */
export function layoutOfKinds(kinds: readonly DayKind[]): BlockLayout {
  const n = trainingCount(kinds.length);
  if (kinds.some((k) => DAY_KINDS[k].half)) return 'push_pull_lower';
  if (n <= 2) return 'full_body';
  if (n === 3) return kinds.every((k) => k === 'heel_zwaar') ? 'full_body' : 'upper_lower_upper';
  if (n === 4 && kinds[3] === 'zonder_benen') return 'upper_heavy';
  return 'upper_lower';
}

/**
 * On how many days each region is trained: the upper body on days with `upper`, legs and glutes on days with legs.
 * Calves and trunk fit on every day.
 */
export function regionDays(kinds: readonly DayKind[]): { upper: number; lower: number } {
  return { upper: kinds.filter((k) => DAY_KINDS[k].upper).length, lower: kinds.filter((k) => DAY_KINDS[k].legs !== 'geen').length };
}

/**
 * On how many days a half of the upper body is trained. `both` is a group that needs the two halves (the arms):
 * then the half with the fewest days counts.
 */
export function halfDays(kinds: readonly DayKind[], half: 'push' | 'pull' | 'both'): number {
  const count = (h: 'push' | 'pull') => kinds.filter((k) => DAY_KINDS[k].upper && (DAY_KINDS[k].half ?? h) === h).length;
  return half === 'both' ? Math.min(count('push'), count('pull')) : count(half);
}
