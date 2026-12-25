// Where a training on a day you do not train could go: another day of that week. It uses the same rule as "no time
// today" and has no placement rule of its own. Nothing here is stored by itself: the planning run uses it for rows it only
// just made, and rows that stood there already stay.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { resolveHorizonZone, isDateInForecastRange } from './planningHorizon';
import { proposeNoTimeToday } from './scheduleProposals';
import { lockLevel } from '../week/weekValidator';
import { isDateAvailable } from '../week/openDays';
import { mondayOfWeek } from '../../utils/dates';
import { makeId } from '../../utils/id';

function buildPassiveSummary(items: PlanChangeItem[]): string {
  if (items.length === 0) return 'Geen aanpassingen nodig in de vervolgweken.';
  const counts: Partial<Record<PlanChangeItem['action'], number>> = {};
  for (const item of items) counts[item.action] = (counts[item.action] ?? 0) + 1;
  const parts: string[] = [];
  if (counts.remove) parts.push(`${counts.remove} overgeslagen`);
  if (counts.move) parts.push(`${counts.move} verplaatst`);
  return `${items.length} ${items.length === 1 ? 'training' : 'trainingen'} in de komende weken bijgewerkt: ${parts.join(', ')}.`;
}

export interface ForecastReplanInputs {
  // All sessions, not only those in the forecast range: the pass needs the whole week around a day.
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  availability: TrainingAvailability;
  asOf: string;
  // What is logged is fixed, and it counts in the spacing rules.
  logs?: SessionLog[];
  // Only these rows may move, in every week. Without it: every free row from two weeks ahead.
  only?: ReadonlySet<string>;
  // A day that takes nothing, such as a holiday, a race or the time after the goal.
  blocked?: (date: string) => boolean;
}

export interface ForecastReplanResult {
  proposal: PlanChangeProposal;
  passiveSummary: string;
}

export function computeForecastReplan(inputs: ForecastReplanInputs): ForecastReplanResult {
  const { plannedSessions, templates, availability, asOf, only, blocked } = inputs;
  const logs = inputs.logs ?? [];
  const logged = new Set<string | undefined>(logs.map((l) => l.plannedSessionId));

  const forecastSessions = plannedSessions.filter(
    (s) => s.status !== 'skipped' && (only ? only.has(s.id) : resolveHorizonZone(s.weekStartDate, asOf) === 'forecast'),
  );

  const items: PlanChangeItem[] = [];
  const handledIds = new Set<string>();

  const unavailableDates = [...new Set(forecastSessions.map((s) => s.scheduledDate))].filter(
    (d) => !isDateAvailable(d, availability),
  );
  // A test, a race, a logged row and a row with a lock (yours, or from a proposal) stay where they are: the
  // automatic planning never moves them. The others skip a day that is closed or next to a test and take the next
  // free day of the week. When nothing fits the row is dropped, and the notice says so.
  const anchored = new Set(plannedSessions.filter((s) => lockLevel(s, logged, asOf) < 3 || (only && !only.has(s.id))).map((s) => s.id));
  for (const date of unavailableDates) {
    const weekStart = mondayOfWeek(date);
    const weekSessions = plannedSessions.filter((s) => s.weekStartDate === weekStart && s.status !== 'skipped');
    const options = { isOpen: (d: string) => isDateAvailable(d, availability) && !blocked?.(d), stays: (s: PlannedSession) => anchored.has(s.id), window: 'week' as const, asOf };
    for (const proposal of proposeNoTimeToday(weekSessions, templates, date, logs, undefined, undefined, undefined, options)) {
      for (const change of proposal.changes) {
        if (handledIds.has(change.sessionId)) continue;
        // A change may not land in this week or the next: those only change through a proposal.
        if (!only && !isDateInForecastRange(change.toDate, asOf)) continue;
        handledIds.add(change.sessionId);
        items.push({
          plannedSessionId: change.sessionId,
          action: change.toDate === change.fromDate ? 'remove' : 'move',
          fromDate: change.fromDate,
          toDate: change.toDate,
          // The reason is stored on the item, because the availability can be different by the time someone reads
          // it.
          reason: `Beschikbaarheid: ${date} niet beschikbaar volgens de ingestelde trainingsbeschikbaarheid. ${proposal.reason}`,
          generatedBy: ['engine/adaptiveReplanner.ts#availability-pass', 'engine/scheduler.ts#proposeNoTimeToday'],
        });
      }
    }
  }

  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: 'new_training_data',
    issue: items.length > 0 ? 'Aanpassingen in de vervolgweken' : 'Geen aanpassingen nodig',
    changes: items,
    alternatives: [],
    consequences: '',
    explanation: 'Volgt de dagen en de tijd die je hebt ingesteld.',
    createdAt: new Date().toISOString(),
  };

  return { proposal, passiveSummary: buildPassiveSummary(items) };
}

/** The rows a planning run just made, on the days you train on. One that finds no room there is left out. */
export function madeOnOpenDays(made: PlannedSession[], standing: readonly PlannedSession[], input: Omit<ForecastReplanInputs, 'plannedSessions' | 'only'>): PlannedSession[] {
  // With no day left at all the choice is damaged, and every day counts as open (openDays.ts).
  if (input.availability.allowedDays.length === 0 || made.every((s) => isDateAvailable(s.scheduledDate, input.availability))) return made;
  const { changes } = computeForecastReplan({ ...input, plannedSessions: [...standing, ...made], only: new Set(made.map((s) => s.id)) }).proposal;
  const byId = new Map(changes.map((c) => [c.plannedSessionId, c]));
  return made.flatMap((s) => {
    const change = byId.get(s.id);
    if (!change) return [s];
    return change.action === 'remove' ? [] : [{ ...s, scheduledDate: change.toDate as string }];
  });
}
