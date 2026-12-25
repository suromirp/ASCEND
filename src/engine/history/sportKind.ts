import type { SessionLog, SessionTemplate } from '../../models/training';
import { isPlainWalk, templateSport } from './sports';
import { BODYWEIGHT_TEMPLATE_ID } from '../forge/exercises/noGymDetails';
import { exerciseById } from '../../data/exercises';
import { matchExercise } from '../forge/exercises/exerciseMatch';
import { effectiveStrengthData } from '../forge/exercises/exerciseCorrection';

// The sport of a training. The colours and icons are in components/history/sportKind.ts.
export type SportKind = 'run' | 'strength' | 'walk' | 'mountain' | 'bike' | 'rest';

// Display only; the planner does not look at this. Works for a template and for a log.
export function isMountainTrip(item: { templateId?: string; id?: string; type: SessionTemplate['type'] }): boolean {
  return item.type === 'adventure' || (item.templateId ?? item.id) === 'tpl_mountain_hike';
}

export function sportKind(template: SessionTemplate): SportKind {
  if (template.type === 'recovery') return isPlainWalk(template) ? 'walk' : 'rest';
  if (template.type === 'strength') return 'strength';
  if (isMountainTrip(template)) return 'mountain';
  const sport = templateSport(template);
  if (sport === 'cycling') return 'bike';
  return sport === 'hiking' ? 'walk' : 'run';
}

// Strength without weights. Only the icon changes: the sport stays strength, so colour, logbook group and planning are
// the same.
const isBodyweightExercise = (e: { resistance?: string } | undefined) => e?.resistance === 'bodyweight';

export function isBodyweightTemplate(template: Pick<SessionTemplate, 'id' | 'type' | 'exercises'>): boolean {
  if (template.type !== 'strength') return false;
  if (template.id === BODYWEIGHT_TEMPLATE_ID) return true;
  const list = template.exercises ?? [];
  return list.length > 0 && list.every((x) => isBodyweightExercise(exerciseById(matchExercise(x.exerciseName) ?? '')));
}

export function isBodyweightLog(log: Pick<SessionLog, 'type' | 'strengthData' | 'exerciseCorrections'> & { templateId?: string }): boolean {
  if (log.type !== 'strength') return false;
  if (log.templateId === BODYWEIGHT_TEMPLATE_ID) return true;
  const list = effectiveStrengthData(log) ?? [];
  return list.length > 0 && list.every((x) => isBodyweightExercise(exerciseById(x.exerciseId)));
}
