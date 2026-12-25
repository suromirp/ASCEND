// What a run changed in a stored training without a repair of the week check: the walk before a trek, the length of a
// race, and every other kind or day that nothing else told. For the notice "Planning bijgewerkt", in the words of the other lines there. Pure.

import type { Program } from '../../models/program';
import type { PlannedSession } from '../../models/training';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { LADDER_SATURDAY } from '../today/calmStart';
import { RACE_TEMPLATE_ID } from './ladderRaceDays';
import type { RaceBlock } from './raceBlock';
import { daysBeforeTrek } from './walkBeforeTrek';

export function aroundGoalLines(stored: ReadonlyMap<string, PlannedSession>, after: readonly PlannedSession[], blocks: readonly RaceBlock[], program: Program, told: ReadonlySet<string>, name: { training: (s: PlannedSession) => string; day: (date: string) => string }): { id: string; line: string }[] {
  const label = (s: PlannedSession) => `${name.training(s)} op ${name.day(s.scheduledDate)}`;
  const eves = daysBeforeTrek(blocks, program);
  return inDutch(() => after.flatMap((s) => {
    const was = stored.get(s.id);
    if (!was || was.status === 'skipped') return [];
    if (s.plannedMinutes !== undefined && eves.has(s.scheduledDate) && !was.raceEase && s.raceEase && s.templateId === LADDER_SATURDAY) return [{ id: s.id, line: goalsText.trek.walkBefore(label({ ...was, scheduledDate: s.scheduledDate }), s.plannedMinutes) }];
    if (s.plannedMinutes !== undefined && s.templateId === RACE_TEMPLATE_ID && was.templateId === s.templateId && s.plannedMinutes !== was.plannedMinutes) return [{ id: s.id, line: goalsText.trek.raceLength(label(was), s.plannedMinutes) }];
    if (told.has(s.id) || s.status === 'skipped') return [];
    return [
      ...(was.templateId !== s.templateId ? [{ id: s.id, line: goalsText.trek.otherKind(label(was), name.training(s)) }] : []),
      ...(was.scheduledDate !== s.scheduledDate ? [{ id: s.id, line: goalsText.trek.otherDay(label(was), name.day(s.scheduledDate)) }] : []),
    ];
  }));
}
