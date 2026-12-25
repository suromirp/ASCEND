// What a sport does to your body: its five traits become a load profile like that of any template, so the leg index,
// the spacing of heavy leg days and the week load need no code per sport.

import type { SportDefinition, TraitLevel } from '../../data/sports';
import type { LoadLevel, SessionStressProfile } from '../../models/prescription';

export type SportIntensity = 'low' | 'moderate' | 'high';

const LEVEL: Record<TraitLevel, LoadLevel> = { 0: 'none', 1: 'light', 2: 'moderate', 3: 'heavy' };
const CARDIO: Record<SportIntensity, LoadLevel> = { low: 'light', moderate: 'moderate', high: 'heavy' };

// Derived, not tested. The highest of impact, braking and stop-start decides the load on the legs, and the heart
// follows the intensity. A profile of the sport itself goes first.
export function stressProfileOf(sport: Pick<SportDefinition, 'traits' | 'typicalIntensity' | 'stressOverride'>, intensity: SportIntensity = sport.typicalIntensity): SessionStressProfile {
  const t = sport.traits;
  const legs = Math.max(t.impact, t.eccentric, t.stopStart) as TraitLevel;
  const base: SessionStressProfile = {
    lowerBodyLoad: LEVEL[legs],
    impact: LEVEL[t.impact],
    eccentricLoad: LEVEL[t.eccentric],
    intensity,
    upperBodyLoad: LEVEL[t.upperBody],
    cardioLoad: CARDIO[intensity],
  };
  return { ...base, ...(sport.stressOverride ?? {}), intensity };
}

// Hours without another heavy leg day after this load; derived, not tested. 72 after much descending on a trek and
// after a hard match with heavy impact and braking, 48 after any other heavy leg day.
export function legRestHours(profile: Pick<SessionStressProfile, 'lowerBodyLoad' | 'impact' | 'eccentricLoad' | 'intensity'>, opts: { hike?: boolean } = {}): 0 | 48 | 72 {
  if (profile.lowerBodyLoad !== 'heavy') return 0;
  if (opts.hike && profile.eccentricLoad !== 'none') return 72;
  if (profile.impact === 'heavy' && profile.eccentricLoad === 'heavy' && profile.intensity === 'high') return 72;
  return 48;
}
