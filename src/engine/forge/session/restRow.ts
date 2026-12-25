// The second line of a rest day in "Week", with what really happens that day: an open training is named instead of a
// quiet day, and a log without a planned training counts too.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import { REST_ROW_QUIET, type PlanDay } from '../../week/dayPlan';

export function restRowText(
  day: Pick<PlanDay, 'date' | 'strip'>,
  logs: readonly Pick<SessionLog, 'plannedSessionId' | 'templateId' | 'completedDate'>[] = [],
  templateById?: ReadonlyMap<string, Pick<SessionTemplate, 'name'>>,
): string {
  const done = day.strip.filter((e) => e.done).map((e) => e.template.name);
  const loose = logs.filter((l) => !l.plannedSessionId && l.completedDate === day.date).map((l) => templateById?.get(l.templateId)?.name ?? 'Training');
  const open = day.strip.filter((e) => !e.done);
  const doneSets = [...done, ...loose];
  const doneText = doneSets.length === 0 ? '' : doneSets.length === 1 ? `${doneSets[0]} gedaan` : `${doneSets.length} trainingen gedaan`;
  if (open.length === 0) return doneText || REST_ROW_QUIET;
  const openText = doneSets.length === 0
    ? (open.length === 1 ? `${open[0].template.name} staat nog open` : `${open.length} trainingen staan nog open`)
    : `${open.length} nog open`;
  return doneText ? `${doneText}, ${openText}` : openText;
}
