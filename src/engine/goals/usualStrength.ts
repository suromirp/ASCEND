// What a planned strength training usually comes down to for this person. The plan counts strength at full length and a
// fixed high effort, while what is logged is often shorter and lighter, so every week ahead looked heavier than it
// turned out. Only for the load of what is still to come: the plan, the leg index and what is done do not change.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { baseName } from '../week/trainingName';

const USUAL_WINDOW_DAYS = 56;
const USUAL_MAX_LOGS = 6;
/** Below this many logs with an effort, the plan itself counts. */
const USUAL_MIN_LOGS = 3;

export interface UsualStrength {
  minutes: number;
  effort: number;
  /** How many logs it comes from. */
  times: number;
  /** From this same training, or from all your strength trainings together. */
  from: 'same' | 'all';
  /** The plan is shorter than usual on purpose, so its own length counts and only the effort is as usual. */
  shortened?: true;
}

export type UsualStrengthOf = (session: PlannedSession, template: SessionTemplate, plannedMinutes: number) => UsualStrength | undefined;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The middle of your last logs of the same training, a block version ("Upper A (3)") counted as the same one. With too
 * few of those, the last logs of all strength. Undefined when there are too few of both.
 */
export function usualStrength(logs: readonly SessionLog[], templates: readonly SessionTemplate[], today: string): UsualStrengthOf {
  const nameOf = new Map(templates.map((t) => [t.id, baseName(t.name)]));
  const from = addDays(today, -USUAL_WINDOW_DAYS);
  const recent = logs
    .flatMap((l) => (l.type === 'strength' && l.rpe !== undefined && l.durationMinutes > 0 && l.completedDate >= from && l.completedDate <= today ? [{ ...l, rpe: l.rpe }] : []))
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate) || b.completedAt.localeCompare(a.completedAt));
  return (session, template, plannedMinutes) => {
    if (template.type !== 'strength') return undefined;
    const name = baseName(template.name);
    const same = recent.filter((l) => l.templateId === template.id || (name !== '' && nameOf.get(l.templateId) === name));
    const kind = same.length >= USUAL_MIN_LOGS ? 'same' : 'all';
    const used = (kind === 'same' ? same : recent).slice(0, USUAL_MAX_LOGS);
    if (used.length < USUAL_MIN_LOGS) return undefined;
    const minutes = Math.round(median(used.map((l) => l.durationMinutes)));
    const shortened = session.plannedMinutes !== undefined && plannedMinutes < template.durationVariants.full && plannedMinutes < minutes;
    return {
      minutes: shortened ? plannedMinutes : minutes,
      effort: median(used.map((l) => l.rpe)),
      times: used.length,
      from: kind,
      ...(shortened ? { shortened: true as const } : {}),
    };
  };
}
