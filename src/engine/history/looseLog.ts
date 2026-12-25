// When a loose log (from a source, not linked) belongs to a planned training. Linking afterwards and counting an open
// training share this one measure, so they cannot drift apart. A log made by hand is always extra, never in place of a
// training. No log changes here.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { logSport, templateSport } from './sports';
import { sportOfLog } from './sportOfLog';
import { isHandLog } from '../integrations/activityImport/activityDraft';
import { watchPlaceOf } from '../integrations/watchWorkout';
import { isTestOrRace } from '../planning/templateRoles';
import type { PaceRange } from '../running/racePaces';
import { logSizeFits } from '../integrations/activityFit';
import { durationForVariant } from '../planning/substitutions';

// A rest day has no kind.
export function templateKind(t: SessionTemplate): string | undefined {
  if (t.type === 'recovery') return undefined;
  if (t.type === 'strength') return 'strength';
  return templateSport(t);
}
function logKind(l: SessionLog): string | undefined {
  if (l.type === 'recovery') return undefined;
  if (l.type === 'strength') return 'strength';
  return logSport(l);
}

// With `plannedIds` a log that points at a training that no longer exists (replanned with new ids) counts as loose
// too.
export function isLooseSourceLog(l: SessionLog, plannedIds?: ReadonlySet<string>): boolean {
  if (isHandLog(l)) return false;
  return !l.plannedSessionId || (!!plannedIds && !plannedIds.has(l.plannedSessionId));
}

// A test or race only matches a test or race, and the size must fit: not a run or trek of less than half the training,
// nor a log at walking pace for a run. `plannedMinutes` is the planned duration. Without it the shortest version of
// the template counts, so a shortened training never misses its log.
export function sameLinkKind(log: SessionLog, logTemplate: SessionTemplate | undefined, template: SessionTemplate, plannedMinutes?: number, easyPace?: PaceRange): boolean {
  const kind = logKind(log);
  if (!kind || templateKind(template) !== kind) return false;
  if ((!!logTemplate && isTestOrRace(logTemplate)) !== isTestOrRace(template)) return false;
  return logSizeFits(log, template, plannedMinutes ?? durationForVariant(template, 'minimum'), easyPace);
}

// A running training on the StairMaster is done as a walking workout, so a loose walking log of that day belongs to
// it. Only that day and that choice.
export function fitsChosenWayLog(log: SessionLog, session: PlannedSession, template: SessionTemplate, places: Readonly<Record<string, string>> | undefined): boolean {
  const counted = sportOfLog(log);
  if (!places || log.completedDate !== session.scheduledDate || logSport(log) !== 'hiking' || counted.countedSport || counted.customSport) return false;
  return !!watchPlaceOf(template, places[session.id]);
}

// The open trainings a loose log of the same day stands in for, by training id. A log covers at most one training;
// with two of the same kind the one closest in duration wins. What is left over is extra.
export function looseStandIns(input: {
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  minutesOf: (s: PlannedSession, t: SessionTemplate) => number;
  /** From your test, so that a slow run is not taken for a walk. */
  easyPace?: PaceRange;
}): Set<string> {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const plannedIds = new Set(input.plannedSessions.map((s) => s.id));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id && plannedIds.has(id)));
  const onDay = new Map<string, PlannedSession[]>();
  for (const s of input.plannedSessions) onDay.set(s.scheduledDate, [...(onDay.get(s.scheduledDate) ?? []), s]);
  const covered = new Set<string>();
  const loose = input.logs
    .filter((l) => isLooseSourceLog(l, plannedIds))
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt) || a.id.localeCompare(b.id));
  for (const log of loose) {
    const logTemplate = byId.get(log.templateId);
    const best = (onDay.get(log.completedDate) ?? [])
      .filter((s) => s.status !== 'skipped' && !logged.has(s.id) && !covered.has(s.id))
      .map((s) => ({ s, t: byId.get(s.templateId) }))
      .filter((x): x is { s: PlannedSession; t: SessionTemplate } => !!x.t && sameLinkKind(log, logTemplate, x.t, input.minutesOf(x.s, x.t), input.easyPace))
      .map((x) => ({ id: x.s.id, d: Math.abs(input.minutesOf(x.s, x.t) - log.durationMinutes) }))
      .sort((a, b) => a.d - b.d || a.id.localeCompare(b.id))[0];
    if (best) covered.add(best.id);
  }
  return covered;
}
