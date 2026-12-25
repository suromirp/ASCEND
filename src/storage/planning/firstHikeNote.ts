import { firstHikeStep, type EnduranceDay, type FirstHikeStep } from '../../engine/planning/firstHikeStep';
import { plannedMinutesOf, withDurationScope, withFixedMinutesOf, type DurationScope } from '../../engine/planning/substitutions';
import { hasRole } from '../../engine/planning/templateRoles';
import { trekPhasesOn } from '../../engine/planning/trekPhases';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { SessionLogsRepo } from '../core/database';
import type { HorizonChangeInput } from './horizonPlan';

// Only for who agrees now that a trek counts, and without the ladder of a beginner.
export async function firstHikeNote(input: HorizonChangeInput, before: PlannedSession[], after: PlannedSession[], templates: SessionTemplate[], programs: { was: Program | null | undefined; now: Program | null | undefined }, registers: DurationScope | undefined, today: string): Promise<FirstHikeStep | undefined> {
  if (input.firstPlan || !trekPhasesOn(input.settings) || registers?.raceLadder) return undefined;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logs = (await SessionLogsRepo.getAll()).filter((l) => l.type !== 'strength' && l.type !== 'recovery').map((l) => ({ date: l.completedDate, minutes: l.durationMinutes, hike: false }));
  const days = (sessions: PlannedSession[], program: Program | null | undefined): EnduranceDay[] => withFixedMinutesOf(sessions, () => sessions.flatMap((s) => {
    const t = byId.get(s.templateId);
    if (!t || s.status === 'skipped' || s.scheduledDate < today || t.type === 'strength' || t.type === 'recovery' || hasRole(t, 'race')) return [];
    return [{ date: s.scheduledDate, minutes: plannedMinutesOf(s, t, program), hike: t.id === 'tpl_mountain_hike' }];
  }));
  return firstHikeStep(days(before, programs.was), [...logs, ...withDurationScope(registers, () => days(after, programs.now))], today);
}
