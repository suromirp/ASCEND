// The duration of a log as the app reads it. A strength workout left open in MacroFactor comes in with a duration of
// days. The stored log is never rewritten; only when reading, such a duration counts as the estimate for that
// training. Same limit as learning the duration.

import type { SessionLog, SessionTemplate } from '../../models/training';

const MAX_STRENGTH_MINUTES = 240;

export function plausibleStrengthMinutes(minutes: number | undefined): number | undefined {
  return minutes !== undefined && minutes > 0 && minutes <= MAX_STRENGTH_MINUTES ? minutes : undefined;
}

// A log that is already right stays the same object.
export function withPlausibleDurations(logs: SessionLog[], templates: SessionTemplate[]): SessionLog[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  let changed = false;
  const out = logs.map((log) => {
    if (log.type !== 'strength' || log.durationMinutes <= MAX_STRENGTH_MINUTES) return log;
    changed = true;
    return { ...log, durationMinutes: byId.get(log.templateId)?.durationVariants.full ?? 60 };
  });
  return changed ? out : logs;
}
