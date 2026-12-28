// How many blocks the threshold runs of a race preparation have, by date and only those ahead, for the proposal about it. Pure.

import type { PlannedSession, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import { withFixedMinutesOf } from '../../planning/substitutions';
import type { RaceLeadIn } from '../../running/raceLeadIn';
import { TEMPO_TEMPLATE_ID } from '../../running/runKinds';
import { buildWorkoutPlan } from './workoutPlan';

export function thresholdBlocks({ from, steady, raceDate }: Pick<RaceLeadIn, 'from' | 'steady' | 'raceDate'>, sessions: PlannedSession[], templates: readonly SessionTemplate[], program: Program | null | undefined): number[] {
  const tempo = templates.find((t) => t.id === TEMPO_TEMPLATE_ID);
  if (!tempo) return [];
  return withFixedMinutesOf(sessions, () => sessions
    .filter((s) => s.templateId === TEMPO_TEMPLATE_ID && s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate >= (steady ?? from) && s.scheduledDate < raceDate)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((s) => buildWorkoutPlan(tempo, s.scheduledDate, program)?.repeats ?? 0));
}
