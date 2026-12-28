// What a planned strength training usually comes down to for this person. The plan counts strength at full length and a
// fixed high effort, while what is logged is often shorter and lighter, so every week ahead looked heavier than it
// turned out. Only for the load of what is still to come: the plan, the leg index and what is done do not change.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { median } from '../../utils/stats';
import { BODYWEIGHT_TEMPLATE_ID } from '../forge/exercises/noGymDetails';
import { isGymStrengthTemplate } from '../planning/templateRoles';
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
  /** The plan is shorter than usual, so its length counts and only the effort is as usual. */
  planLength?: true;
}

export type UsualStrengthOf = (template: SessionTemplate, plannedMinutes: number) => UsualStrength | undefined;

/**
 * The middle of your last logs of the same training, a block version ("Upper A (3)") counted as the same one. With too
 * few of those, the last logs of all gym strength. Undefined when there are too few of both. The minutes never go above
 * those of the plan: these already hold what was learned, a calm return, a step of the light start and a length of your
 * own. Bodyweight is a training apart, on both sides.
 */
export function usualStrength(logs: readonly SessionLog[], templates: readonly SessionTemplate[], today: string): UsualStrengthOf {
  const nameOf = new Map(templates.map((t) => [t.id, baseName(t.name)]));
  const from = addDays(today, -USUAL_WINDOW_DAYS);
  const recent = logs
    .flatMap((l) => (l.type === 'strength' && l.rpe !== undefined && l.durationMinutes > 0 && l.completedDate >= from && l.completedDate <= today ? [{ ...l, rpe: l.rpe }] : []))
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate) || b.completedAt.localeCompare(a.completedAt));
  return (template, plannedMinutes) => {
    if (template.type !== 'strength') return undefined;
    const bodyweight = !isGymStrengthTemplate(template);
    // A step of the light start has its own sets and weights, so the steps before it say nothing about this one.
    const comparable = recent.filter((l) => (l.templateId === BODYWEIGHT_TEMPLATE_ID) === bodyweight && (!template.stageAfter || l.completedDate > template.stageAfter));
    const name = baseName(template.name);
    const same = comparable.filter((l) => l.templateId === template.id || (name !== '' && nameOf.get(l.templateId) === name));
    const kind = same.length >= USUAL_MIN_LOGS ? 'same' : 'all';
    const used = (kind === 'same' ? same : comparable).slice(0, USUAL_MAX_LOGS);
    if (used.length < USUAL_MIN_LOGS) return undefined;
    const minutes = Math.round(median(used.map((l) => l.durationMinutes)));
    const planCounts = plannedMinutes < minutes;
    return {
      minutes: planCounts ? plannedMinutes : minutes,
      // In halves, so the row shows exactly what is multiplied.
      effort: Math.round(median(used.map((l) => l.rpe)) * 2) / 2,
      times: used.length,
      from: kind,
      ...(planCounts ? { planLength: true as const } : {}),
    };
  };
}
