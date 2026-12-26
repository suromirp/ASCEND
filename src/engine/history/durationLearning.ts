// A strength session has no planned minutes of its own, so its duration starts as an estimate per training. Once there
// are enough logs, the prediction follows what the full training really took. Today, Week and the daily time budget
// use it.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { reentryAdjustments, reentryWeeksAround } from '../body/reentry';
import { isWorkSet } from '../forge/session/workSets';
import { median } from '../../utils/stats';

// The median of the recent logs, so one session with a forgotten timer does not pull the prediction away.
export const MIN_LOGS_TO_LEARN = 3;
const RECENT_LOGS = 6;

export interface DurationPrediction {
  minutes: number;
  source: 'learned' | 'estimate' | 'default';
  // Logs used; 0 when not learned.
  basedOn: number;
}

/**
 * The short weeks of a long return teach no usual length. `weeks`: AppSettings.reentryWeeks. The one week of a short
 * break holds too few trainings to teach one, and leaving it out would change the lengths of a plan nobody asked about.
 */
export function withoutReturnWeeks(logs: readonly SessionLog[], weeks: unknown): SessionLog[] {
  const returns = reentryAdjustments(weeks).filter((w) => reentryWeeksAround(weeks, w.from).length > 1);
  return logs.filter((l) => !returns.some((w) => w.from <= l.completedDate && w.until >= l.completedDate));
}

// A step of the light start has its own sets, so it only learns from its own trainings.
const ofThisStep = (template: SessionTemplate) => (l: SessionLog) => l.templateId === template.id && (!template.stageAfter || l.completedDate > template.stageAfter);

// Full trainings of this template with a plausible duration, newest first.
function usableDurations(template: SessionTemplate, logs: SessionLog[]): number[] {
  return logs
    .filter(ofThisStep(template))
    .filter((l) => l.variant === 'full' && l.durationMinutes >= 10 && l.durationMinutes <= 240)
    .sort((a, b) => (a.completedDate < b.completedDate ? 1 : -1))
    .map((l) => l.durationMinutes);
}

export const usableLogCount = (template: SessionTemplate, logs: SessionLog[]): number => usableDurations(template, logs).length;

export function predictDuration(template: SessionTemplate, logs: SessionLog[], estimate: number | undefined): DurationPrediction {
  const recent = usableDurations(template, logs).slice(0, RECENT_LOGS);
  if (recent.length >= MIN_LOGS_TO_LEARN) {
    return { minutes: Math.max(10, Math.round(median(recent) / 5) * 5), source: 'learned', basedOn: recent.length };
  }
  if (estimate && estimate > 0) return { minutes: estimate, source: 'estimate', basedOn: 0 };
  return { minutes: template.durationVariants.full, source: 'default', basedOn: 0 };
}

export function learnedStrengthDurations(templates: SessionTemplate[], logs: SessionLog[], estimates: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of templates) {
    if (t.type !== 'strength' || t.weeklyProgression) continue;
    out[t.id] = predictDuration(t, logs, estimates?.[t.id]).minutes;
  }
  return out;
}

/**
 * Minutes per work set, learned from your own logs of this template in every variant, apart from what was prescribed.
 * A shortened training counts fairly: fewer sets in less time. A log with only a few sets would inflate the time per
 * set, hence the minimum. Undefined while there are too few logs.
 */
const MIN_SETS_PER_LOG = 6;
export function learnedMinutesPerSet(template: SessionTemplate, logs: SessionLog[]): number | undefined {
  const rates = logs
    .filter((l) => l.templateId === template.id && l.durationMinutes >= 10 && l.durationMinutes <= 240)
    .sort((a, b) => (a.completedDate < b.completedDate ? 1 : -1))
    .flatMap((l) => {
      const sets = (l.strengthData ?? []).reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0);
      return sets >= MIN_SETS_PER_LOG ? [l.durationMinutes / sets] : [];
    })
    .slice(0, RECENT_LOGS);
  return rates.length >= MIN_LOGS_TO_LEARN ? median(rates) : undefined;
}
