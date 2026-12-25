// The week of the block as the planner lays it out: strength and the other trainings per weekday, for the bar chart.
// Read only.

import type { PlanChangeItem } from '../../../../models/planChange';
import type { Program } from '../../../../models/program';
import type { PlannedSession, SessionTemplate } from '../../../../models/training';
import { addDays, isoWeekday } from '../../../../utils/dates';
import { templateSport } from '../../../history/sports';
import { plannedRowMinutes } from '../../../week/weekRow';
import { runKindOf } from '../../../running/detailView/runKind';
import { isStrengthTemplate } from '../strengthTraining';
import type { DayKind } from '../blockLayout';

export type WeekBarSport = 'strength' | 'run' | 'walk' | 'other';

/** What a bar says below the chart; the screen puts the words on it. */
export type WeekBarLabel = DayKind | 'strength' | 'easy' | 'long' | 'blocks' | 'test' | 'race' | 'run' | 'walk' | 'stroll' | 'other';

interface WeekBarPart {
  sport: WeekBarSport;
  label: WeekBarLabel;
  minutes: number;
}

export interface WeekBarDay {
  /** 0 is Monday. */
  weekday: number;
  parts: WeekBarPart[];
}

// A training says in its name what it works, both the ones a block makes and the usual own ones. Otherwise: Kracht.
const NAMES: readonly (readonly [RegExp, DayKind])[] = [
  [/^(upper|bovenlichaam|zonder benen)\b/i, 'boven'],
  [/^(lower|onderlichaam|benen)\b/i, 'onder'],
  [/^full body\b/i, 'heel_zwaar'],
  [/^(push|duwen)\b/i, 'duwen'],
  [/^(pull|trekken)\b/i, 'trekken'],
];
const kindOfName = (name: string): DayKind | undefined => NAMES.find(([re]) => re.test(name))?.[1];

/** The days with a training on them; a walk as rest does not count. */
export const trainingDays = (days: readonly WeekBarDay[]): number => days.filter((d) => d.parts.some((p) => p.label !== 'stroll')).length;

/**
 * The first week from `monday` on that holds a training of the block, at most eight weeks ahead, so a holiday does not
 * show a week in which the block does nothing. Without one it stays `monday`.
 */
export function weekWithBlock(args: { sessions: readonly PlannedSession[]; ids: ReadonlySet<string>; monday: string }): string {
  for (let i = 0; i < 8; i += 1) {
    const monday = addDays(args.monday, i * 7);
    const end = addDays(monday, 6);
    if (args.sessions.some((s) => args.ids.has(s.templateId) && s.status !== 'skipped' && s.status !== 'optional' && s.scheduledDate >= monday && s.scheduledDate <= end)) return monday;
  }
  return args.monday;
}

/**
 * How many runs Akkoord takes off and how many it moves. The planner only protects recovery, so a run can be swapped
 * out; a sentence that runs stay comes from these changes, never from the week after them.
 */
export function runChanges(changes: readonly PlanChangeItem[], sessions: readonly PlannedSession[], templates: readonly SessionTemplate[]): { gone: number; moved: number } {
  const isRun = (c: PlanChangeItem) => {
    const id = sessions.find((s) => s.id === c.plannedSessionId)?.templateId;
    const t = templates.find((x) => x.id === id);
    return t !== undefined && !isStrengthTemplate(t) && templateSport(t) === 'running';
  };
  return {
    gone: changes.filter((c) => c.action === 'remove' && isRun(c)).length,
    moved: changes.filter((c) => (c.action === 'move' || c.action === 'swap') && isRun(c)).length,
  };
}

export function weekBars(args: {
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  monday: string;
  // The planned length, also of a training that is done. The minutes of a run grow with the program, so
  // without it a bar would show another length than Week.
  program: Program | null | undefined;
}): WeekBarDay[] {
  const { sessions, templates, monday, program } = args;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const days: WeekBarDay[] = Array.from({ length: 7 }, (_, weekday) => ({ weekday, parts: [] }));
  const end = addDays(monday, 6);
  for (const s of sessions) {
    if (s.scheduledDate < monday || s.scheduledDate > end || s.status === 'skipped' || s.status === 'optional') continue;
    const t = byId.get(s.templateId);
    if (!t) continue;
    const minutes = plannedRowMinutes(s, t, program);
    const strength = isStrengthTemplate(t);
    const played = strength ? undefined : templateSport(t);
    // A walk of type recovery is rest, not a training.
    const stroll = !strength && t.type === 'recovery';
    const sport: WeekBarSport = strength ? 'strength' : played === 'running' ? 'run' : played === 'hiking' || stroll ? 'walk' : 'other';
    const kind = sport === 'run' ? runKindOf({ templateId: t.id }, [...templates]) : undefined;
    const label: WeekBarLabel = strength ? kindOfName(t.name) ?? 'strength' : kind ?? (sport === 'run' ? 'run' : stroll ? 'stroll' : sport === 'walk' ? 'walk' : 'other');
    days[isoWeekday(s.scheduledDate) - 1].parts.push({ sport, label, minutes });
  }
  // Strength first, so it sits at the bottom of the bar.
  for (const d of days) d.parts.sort((a, b) => Number(a.sport !== 'strength') - Number(b.sport !== 'strength'));
  return days;
}
