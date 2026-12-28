// Without a goal: the minutes of your last weeks beside what each of them asked, counted as "Je week" on Ascend does. Pure.

import { DIRECTIONS } from '../../../data/directions';
import type { TrainingGoal } from '../../../models/goals';
import type { IllnessEpisode } from '../../../models/illness';
import type { LeavePeriod } from '../../../models/leave';
import type { SessionLog } from '../../../models/training';
import { addDays, isoWeekday, mondayOfWeek } from '../../../utils/dates';
import { waveShapeFor, waveWeek } from '../../planning/waves';
import { budgetFor, countedMinutesOfWeek, recentAverage, resolveWeekBudget } from '../../week/weekBudget';
import { isPauseDay } from '../../week/leave';
import { isIllnessDay } from '../../body/illness';
import { countOptions, yourWeek, type YourWeekInputs } from '../../week/yourWeek';
import { parseDirectionStart } from '../direction';
import type { DirectionWeeks } from './answerTypes';

const BACK = 6;

export function directionWeeks(input: YourWeekInputs & { goals: readonly TrainingGoal[]; leave?: LeavePeriod[]; illness?: IllnessEpisode[] }): DirectionWeeks | undefined {
  const now = yourWeek(input);
  if (!now) return undefined;
  const id = now.directionId;
  const { settings, logs, today } = input;
  const opts = countOptions(settings, input.templates, input.plannedSessions);
  const choice = resolveWeekBudget(settings.weekBudget);
  const shape = waveShapeFor(id, (settings as { waves?: unknown }).waves);
  const start = now.chosen ? parseDirectionStart(settings.directionStart) : undefined;
  const from = firstWholeWeek(logs, today);
  const weeks: DirectionWeeks['weeks'] = [];
  const away = (monday: string) => Array.from({ length: 7 }, (_, d) => addDays(monday, d)).some((d) => isPauseDay(d, input.leave) || isIllnessDay(d, input.illness, today));
  for (let back = BACK; back >= 1; back--) {
    const monday = addDays(now.weekStart, -7 * back);
    if (!from || monday < from) continue;
    const wave = shape ? waveWeek(start, monday, shape.weeks) : undefined;
    const history = id === 'improve' ? recentAverage(logs, wave?.startsOn ?? monday, opts) : undefined;
    const budget = budgetFor(id, { choice, history, wave, shape });
    weeks.push({ minutes: countedMinutesOfWeek(logs, monday, opts), target: input.startBudgets?.[monday] ?? budget.minutes, light: budget.light === true, off: away(monday) });
  }
  weeks.push({ minutes: now.progress.minutes, target: now.budget.minutes, light: now.budget.light === true, off: false });
  return { id, label: DIRECTIONS[id].label, target: now.budget.minutes, weeks };
}

/** A first week that you began halfway says nothing about keeping up a week. */
function firstWholeWeek(logs: readonly SessionLog[], today: string): string | undefined {
  const first = logs.map((l) => l.completedDate).filter((d) => d <= today).sort()[0];
  return first && (isoWeekday(first) <= 3 ? mondayOfWeek(first) : addDays(mondayOfWeek(first), 7));
}
