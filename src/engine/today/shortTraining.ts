// Below half of the planned work sets or planned minutes a finished training is called short, so no text claims it
// went as planned. This is text only: the training still counts as done, because that status comes from the log.

import type { Program } from '../../models/program';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { legacyExercisesForVariant, resolveVariantDuration } from '../planning/substitutions';
import { isWorkSet } from '../forge/session/workSets';
import { loggedMinutes } from '../history/sessionStatus';
import { hasRole } from '../planning/templateRoles';

export const SHORT_TRAINING_SHARE = 0.5;
export const SHORT_TRAINING_TEXT = 'Een korte training. Dat telt ook.';

// Sets from MacroFactor follow their own programme, not the sets of the template.
function fromMacroFactor(log: Pick<SessionLog, 'source' | 'externalId' | 'manualMeasured'>): boolean {
  return log.source === 'macrofactor' || !!log.externalId?.startsWith('macrofactor:') || !!log.manualMeasured?.strength;
}

// A log without sets was ticked off on purpose, and an old log without a usable duration is never short.
export function isShortTraining(
  log: Pick<SessionLog, 'variant' | 'durationMinutes' | 'completedDate' | 'strengthData' | 'source' | 'externalId' | 'manualMeasured'>,
  template: SessionTemplate,
  program: Program | null | undefined,
  // The length of the row (engine/planning/passedLengths.ts#measureOf). Only used when the whole training was done.
  sessionMinutes?: number | 'unknown',
): boolean {
  // An aborted test has its own verdict and is not a short training.
  if (template.type === 'recovery' || hasRole(template, 'test') || hasRole(template, 'race')) return false;
  const variant = log.variant ?? 'full';
  if (log.strengthData && !fromMacroFactor(log)) {
    const planned = legacyExercisesForVariant(template, variant).reduce((n, e) => n + (e.sets > 0 ? e.sets : 0), 0);
    const done = log.strengthData.reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0);
    if (planned > 0 && done < planned * SHORT_TRAINING_SHARE) return true;
  }
  const minutes = loggedMinutes(log);
  // A watch log (`custom`) has no variant of its own, so it is measured against the whole training.
  const whole = variant === 'custom' || variant === 'full';
  // Nobody noted how long it was planned, so the minutes say nothing.
  if (whole && sessionMinutes === 'unknown') return false;
  const plannedMinutes = whole && typeof sessionMinutes === 'number' && sessionMinutes > 0 ? sessionMinutes : resolveVariantDuration(template, whole ? 'full' : variant, log.completedDate, program);
  return minutes !== undefined && plannedMinutes > 0 && minutes < plannedMinutes * SHORT_TRAINING_SHARE;
}
