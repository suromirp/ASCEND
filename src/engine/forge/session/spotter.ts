// Never to failure without a spotter: at a barbell exercise where failure is dangerous (a bar on your chest or
// shoulders) Forge asks at least 1 rep in reserve, unless your gym has safety arms or you switched the setting off.
// It is a prescription and not a block: you can always fill in 0, and that is stored as you did it.

import type { Exercise } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import type { ResolvedStrengthSettings } from '../program/strengthSettings/strengthSettingsShape';

export const SPOTTER_MIN_RIR = 1;

export function spotterApplies(exercise: Exercise | undefined, s: Pick<ResolvedStrengthSettings, 'noSpotter' | 'profile'>): boolean {
  return !!exercise?.failureRisk && s.noSpotter && !s.profile.spotterRack;
}

/** The day this rule started. Older trainings were done without it and must not be counted differently afterwards. */
export const SPOTTER_SINCE = '2026-10-28';

/** With the gym of the log, or the active one when that gym no longer exists. */
export function spotterAppliesOnLog(
  exercise: Exercise | undefined,
  s: Pick<ResolvedStrengthSettings, 'noSpotter' | 'profile' | 'profiles'>,
  logDate: string,
  gymProfileId?: string,
): boolean {
  if (logDate < SPOTTER_SINCE) return false;
  const gym = (gymProfileId ? s.profiles.find((p) => p.id === gymProfileId) : undefined) ?? s.profile;
  return spotterApplies(exercise, { noSpotter: s.noSpotter, profile: gym });
}

export interface SpotterSlot {
  slot: ExercisePrescription;
  // Per work set, in order, whether the prescription went up.
  raised: boolean[];
}

/**
 * Undefined when there is nothing to raise. A set to failure ("9+") becomes an open set with 1 in reserve: at least
 * the bottom of the range, and stopping with 1 left.
 */
export function spotterSlot(slot: ExercisePrescription): SpotterSlot | undefined {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const raised = slot.setTargets.map((t) => t.rir < SPOTTER_MIN_RIR);
    if (!raised.some(Boolean)) return undefined;
    const setTargets = slot.setTargets.map((t, i) => {
      if (!raised[i]) return t;
      const { failure, ...rest } = t;
      return { ...rest, rir: SPOTTER_MIN_RIR, ...(failure ? { open: true } : {}) };
    });
    return { slot: { ...slot, setTargets }, raised };
  }
  // An RPE of 10 is 0 in reserve, 9 is 1.
  if (slot.rpe !== undefined && 10 - slot.rpe < SPOTTER_MIN_RIR) {
    return { slot: { ...slot, rpe: 10 - SPOTTER_MIN_RIR }, raised: Array.from({ length: Math.max(1, slot.sets) }, () => true) };
  }
  return undefined;
}

export const SPOTTER_SIGN = '1 over, zonder spotter';
export const SPOTTER_EXPLAIN = 'Zonder spotter of veiligheidsarmen kan een stang op je borst of schouders je klem zetten. Daarom schrijft Forge hier minstens 1 herhaling in reserve voor. Ging het toch tot 0, vul dan 0 in. Dat wordt bewaard zoals je het deed.';
export const SPOTTER_HOW = 'Heeft je sportschool veiligheidsarmen of een rek met vangers, zet dat dan aan bij Je sportschool. Dan mag het 0 zijn. Je kunt dit ook uitzetten bij Zonder spotter.';
