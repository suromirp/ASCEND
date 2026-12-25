// A template carries a base profile and a prescription may override some fields for one occurrence. What a session
// turned out to be, from its log, is a separate matter and is never merged into the planned profile.

import type { SessionLog } from '../../models/training';
import type { LoadLevel, SessionStressProfile } from '../../models/prescription';

// Lives here and not in scheduler.ts, which reads this file: there it would give a circular import.
const LEGACY_LEG_HEAVY_TEMPLATE_IDS = new Set(['tpl_lower_a', 'tpl_lower_b', 'tpl_bergconditie']);

export function isLegHeavy(templateId: string): boolean {
  return LEGACY_LEG_HEAVY_TEMPLATE_IDS.has(templateId);
}

/** The fallback for a template without a baseStressProfile of its own. */
export function legacyIsLegHeavyToStressProfile(templateId: string): SessionStressProfile {
  return isLegHeavy(templateId)
    ? { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'moderate' }
    : { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'none', intensity: 'moderate' };
}

/**
 * Every guardrail check goes through this function and never reads the stress fields of a template or prescription
 * directly.
 */
export function resolveEffectiveStressProfile(
  template: { baseStressProfile?: SessionStressProfile; id: string },
  prescription?: { stressProfileOverride?: Partial<SessionStressProfile> },
): SessionStressProfile {
  const base = template.baseStressProfile ?? legacyIsLegHeavyToStressProfile(template.id);
  return { ...base, ...(prescription?.stressProfileOverride ?? {}) };
}

function bumpLoad(level: LoadLevel, min: LoadLevel): LoadLevel {
  const order: LoadLevel[] = ['none', 'light', 'moderate', 'heavy'];
  return order.indexOf(level) >= order.indexOf(min) ? level : min;
}

/**
 * What the logged data shows, whatever was planned. Only for judging evidence afterwards, never for a guardrail check
 * while planning.
 */
export function deriveObservedStressFromLog(log: SessionLog): Partial<SessionStressProfile> {
  const observed: Partial<SessionStressProfile> = {};
  const elevationLossM = log.outdoorData?.elevationLossM;
  const elevationGainM = log.outdoorData?.elevationGainM ?? log.cardioData?.elevationGainM;
  const backpackWeightKg = log.outdoorData?.backpackWeightKg;

  // Real descent is at least 'light' eccentric load.
  if (elevationLossM !== undefined && elevationLossM > 0) {
    observed.eccentricLoad = bumpLoad('light', 'light');
    if (elevationLossM >= 500) observed.eccentricLoad = 'heavy';
    else if (elevationLossM >= 150) observed.eccentricLoad = 'moderate';
  }

  // Climbing and a heavy pack both raise the load on the legs.
  if ((elevationGainM !== undefined && elevationGainM > 0) || (backpackWeightKg !== undefined && backpackWeightKg >= 8)) {
    observed.lowerBodyLoad = 'moderate';
  }
  if (backpackWeightKg !== undefined && backpackWeightKg >= 12) {
    observed.lowerBodyLoad = 'heavy';
  }

  if (log.rpe !== undefined) {
    observed.intensity = log.rpe >= 8 ? 'high' : log.rpe <= 4 ? 'low' : 'moderate';
  }

  return observed;
}
