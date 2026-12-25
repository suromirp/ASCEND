// The rows of a replay as Week shows them, and what changed between two of them.

import type { Program } from '../models/program';
import { plannedMinutesOf } from '../engine/planning/substitutions';
import { primePlanningRegisters } from '../state/planningSync';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo } from '../storage/core/database';
import { addDays, mondayOfWeek } from '../utils/dates';

export interface Row { id: string; date: string; template: string; minutes: number; rest: boolean }
export interface Change { day: string; what: 'moved' | 'swapped' | 'gone' | 'new' | 'minutes'; was?: Row; now?: Row }

export async function facts() {
  const [settings, goals, milestones, logs, templates, programs, planned, strategies] = await Promise.all([
    SettingsRepo.get(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), StrengthProgramStrategiesRepo.getAll(),
  ]);
  return { settings, goals, milestones, logs, templates, program: programs[0] as Program | undefined, planned, strategies };
}
export type Facts = Awaited<ReturnType<typeof facts>>;

export const rowsOf = ({ planned, templates, program }: Pick<Facts, 'planned' | 'templates' | 'program'>, from: string): Row[] => {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return planned.filter((s) => s.status !== 'skipped' && s.scheduledDate >= from)
    .map((s) => ({ id: s.id, date: s.scheduledDate, template: s.templateId, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program), rest: byId.get(s.templateId)?.type === 'recovery' && s.templateId !== 'tpl_walk' }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.template.localeCompare(b.template));
};
/** What Week shows from this day on. */
export async function weekRows(from: string): Promise<Row[]> {
  await primePlanningRegisters();
  const [planned, templates, programs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll()]);
  return rowsOf({ planned, templates, program: programs[0] }, from);
}

export function compareRows(day: string, was: readonly Row[], now: readonly Row[]): Change[] {
  const after = new Map(now.map((r) => [r.id, r]));
  const before = new Set(was.map((r) => r.id));
  // A race stands months ahead of them, so it is not the last one.
  const end = addDays(mondayOfWeek(was.filter((r) => r.template !== 'tpl_race').at(-1)?.date ?? day), 6);
  return [
    ...was.flatMap((r): Change[] => {
      const n = after.get(r.id);
      if (!n) return [{ day, what: 'gone', was: r }];
      if (n.template !== r.template) return [{ day, what: 'swapped', was: r, now: n }];
      if (n.date !== r.date) return [{ day, what: 'moved', was: r, now: n }];
      return n.minutes !== r.minutes && !r.rest ? [{ day, what: 'minutes', was: r, now: n }] : [];
    }),
    // The plan grows a few weeks at a time: rows behind the last one are no change.
    ...now.filter((r) => !before.has(r.id) && r.date <= end).map((r): Change => ({ day, what: 'new', now: r })),
  ];
}
