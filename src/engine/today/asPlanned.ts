// "Gedaan zoals gepland" logs only what the plan fixes: the minutes, and for a hike the planned climb and pack.
// Distance, heart rate and effort stay empty, because nobody measured them.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { askedClimb } from '../running/ladderHikes';
import type { Program } from '../../models/program';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { progressionTarget } from '../planning/programProgression';
import { plannedRowMinutes } from '../week/weekRow';
import { isPlainWalk, templateSport } from '../history/sports';
import { flatChoice } from '../../data/modalities';
import { ACTIVE_RECOVERY_MINUTES } from '../../data/restDayCopy';

export interface AsPlannedLog {
  plannedSessionId: string;
  templateId: string;
  type: SessionLog['type'];
  sport?: SessionLog['sport'];
  variant: 'full';
  durationMinutes: number;
  completedDate?: string;
  outdoorData?: SessionLog['outdoorData'];
  cardioData?: SessionLog['cardioData'];
}

export function asPlannedLog(session: PlannedSession, template: SessionTemplate, program: Program | null | undefined, today: string, place?: string): AsPlannedLog {
  // A walk logs the length its row shows.
  const durationMinutes = isPlainWalk(template) ? plannedRowMinutes(session, template, program)
    : template.type === 'recovery' ? ACTIVE_RECOVERY_MINUTES : resolveEffectiveFullDuration(template, session.scheduledDate, program);
  // On the flat is not the training itself, so the log says so: no climb, no descent and no heavy leg day. A log has one
  // block: a long run is a hiking template and keeps its numbers in `outdoorData`, which most readers take first.
  const flat = flatChoice(template.id, place);
  const step = progressionTarget(template, program, session.scheduledDate)?.step;
  return {
    plannedSessionId: session.id,
    templateId: template.id,
    type: template.type,
    sport: templateSport(template),
    variant: 'full',
    durationMinutes,
    // Ticked off afterwards, it still happened on its own day.
    completedDate: session.scheduledDate < today ? session.scheduledDate : undefined,
    outdoorData: template.type === 'hiking'
      ? {
          durationMinutes,
          elevationGainM: flat ? undefined : askedClimb(template.id, step?.elevationGainM, durationMinutes),
          backpackWeightKg: step?.backpackKg,
          ...(flat ? { modality: flat } : {}),
          source: 'manual',
        }
      : undefined,
    ...(flat && template.type !== 'hiking' ? { cardioData: { durationMinutes, modality: flat, source: 'manual' as const } } : {}),
  };
}

// Strength logged elsewhere has its own button. A full rest day is nothing to tick off, a light recovery day is.
export function canTickOffAsPlanned(template: SessionTemplate, strengthExternal: boolean, restDayMode: 'rest' | 'active' = 'rest'): boolean {
  if (template.type === 'recovery') return restDayMode === 'active' || isPlainWalk(template);
  if (template.type === 'strength') return !strengthExternal;
  return true;
}
