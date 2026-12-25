// Which source goes first when one training or morning comes in twice. intervals.icu goes before Health Connect,
// because it has the heart rate, the climb, the series and the corrections; Health Connect counts only where
// intervals.icu has nothing. A file that you picked yourself has its log already, so it holds back the same training from
// the other sources. Only the prefix of an id says where something came from.

import type { ExternalActivity } from './activityImport/externalActivity';
import type { SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import { madeOn } from '../history/dayCorrection';

// Sources that come after the others: what they bring is an addition.
export const FILE_SOURCE = 'file';
const SECONDARY_SOURCES: readonly string[] = ['health-connect', FILE_SOURCE];

// A duration is a range, because sources count differently: intervals.icu gives the moving time and the total time with
// pauses (`elapsedSec`), Health Connect counts from start to end. Two ranges that touch, with a small margin, are the
// same.
const SAME_START_MINUTES = 5;
const SAME_DURATION_MINUTES = 5;
const SAME_DURATION_RATIO = 0.1;
// A log from intervals.icu or a file knows only the moving time. A duration from start to end up to this many times
// longer still fits it (a trek with long stops).
const MOVING_ONLY_FACTOR = 1.5;
const MOVING_ONLY_SOURCES: readonly string[] = ['intervals.icu', FILE_SOURCE];

export interface Moment {
  externalId: string;
  startMs: number;
  /** The shortest and longest duration in minutes that fit this training. */
  minMinutes: number;
  maxMinutes: number;
  /** Strength and the rest are never the same training. */
  strength: boolean;
}

export function sourcePrefix(id: string): string {
  const at = id.indexOf(':');
  return at < 0 ? id : id.slice(0, at);
}

const isSecondary = (id: string): boolean => SECONDARY_SOURCES.includes(sourcePrefix(id));

/** Two ranges of minutes touch, with the margin in minutes or as a share, whichever is more. */
export function durationsMatch(a: Pick<Moment, 'minMinutes' | 'maxMinutes'>, b: Pick<Moment, 'minMinutes' | 'maxMinutes'>): boolean {
  const margin = Math.max(SAME_DURATION_MINUTES, Math.max(a.maxMinutes, b.maxMinutes) * SAME_DURATION_RATIO);
  return a.minMinutes <= b.maxMinutes + margin && b.minMinutes <= a.maxMinutes + margin;
}

/**
 * The start of an activity is local time without a zone, as when a log is made from it
 * (activityImport/activityDraft.ts#activityToDraft).
 */
export function momentOfActivity(a: Pick<ExternalActivity, 'externalId' | 'start' | 'durationSec' | 'elapsedSec' | 'kind'>): Moment {
  const minutes = a.durationSec / 60;
  const total = a.elapsedSec !== undefined && a.elapsedSec > a.durationSec ? a.elapsedSec / 60 : minutes;
  return { externalId: a.externalId, startMs: new Date(a.start).getTime(), minMinutes: minutes, maxMinutes: total, strength: a.kind === 'strength' };
}

// A MacroFactor log without a time gets 12:00 as its start: an estimate, not a moment to compare with.
function hasGuessedTime(l: Pick<SessionLog, 'externalId'>, startMs: number): boolean {
  if (!l.externalId?.startsWith('macrofactor:')) return false;
  const d = new Date(startMs);
  return d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0;
}

// The id of a file is its start. A training typed in by hand that took over the numbers of a file keeps its own
// completedAt, which is the moment of typing.
function startOfFileId(externalId: string): number | undefined {
  if (sourcePrefix(externalId) !== FILE_SOURCE) return undefined;
  const ms = new Date(externalId.slice(FILE_SOURCE.length + 1)).getTime();
  return Number.isFinite(ms) ? ms : undefined;
}

/** Whether the user took back the numbers of a file that holds this activity: the start is all that is left of it. */
export function isDeclinedFile(a: Pick<ExternalActivity, 'start'>, declined: readonly string[]): boolean {
  const startMs = new Date(a.start).getTime();
  return declined.some((id) => Math.abs((startOfFileId(id) ?? Infinity) - startMs) <= SAME_START_MINUTES * 60_000);
}

/**
 * Only a log with an id of a source counts here. A training typed in by hand is matched by the ordinary round of
 * proposals (activityImport/activityDraft.ts#pairWithManualLogs).
 */
export function momentOfLog(l: Pick<SessionLog, 'externalId' | 'completedAt' | 'completedDate' | 'dayCorrection' | 'durationMinutes' | 'type'>): Moment | undefined {
  if (!l.externalId) return undefined;
  const end = Date.parse(madeOn(l).at);
  if (!Number.isFinite(end) || !(l.durationMinutes > 0)) return undefined;
  const startMs = startOfFileId(l.externalId) ?? end - l.durationMinutes * 60_000;
  if (hasGuessedTime(l, startMs)) return undefined;
  const maxMinutes = MOVING_ONLY_SOURCES.includes(sourcePrefix(l.externalId)) ? l.durationMinutes * MOVING_ONLY_FACTOR : l.durationMinutes;
  return { externalId: l.externalId, startMs, minMinutes: l.durationMinutes, maxMinutes, strength: l.type === 'strength' };
}

export function isSameMoment(a: Moment, b: Moment): boolean {
  return a.strength === b.strength && Math.abs(a.startMs - b.startMs) <= SAME_START_MINUTES * 60_000 && durationsMatch(a, b);
}

// The counterpart from another source: the same moment, another prefix.
const twinIn = (m: Moment, others: readonly Moment[]) => others.some((o) => sourcePrefix(o.externalId) !== sourcePrefix(m.externalId) && isSameMoment(m, o));

/**
 * `primary` stays, except what is already a log from a secondary source. `secondary` also falls away when `primary` or
 * `alsoKnown` (the older list) has the same activity, or when another source already has a log of it. A log from the
 * same source leaves the activity in: the ordinary round sees that by its id.
 */
export function offeredActivities(
  primary: readonly ExternalActivity[],
  secondary: readonly ExternalActivity[],
  logs: readonly SessionLog[],
  alsoKnown: readonly ExternalActivity[] = [],
): ExternalActivity[] {
  const logMoments = logs.map(momentOfLog).filter((m): m is Moment => !!m);
  // Only a log from a secondary source holds back an activity of intervals.icu. A MacroFactor log next to a strength
  // training from the watch goes its own way (engine/integrations/macrofactorLink.ts).
  const secondaryLogMoments = logMoments.filter((m) => isSecondary(m.externalId));
  const keptPrimary = primary.filter((a) => !twinIn(momentOfActivity(a), secondaryLogMoments));
  const primaryMoments = [...primary, ...alsoKnown].map(momentOfActivity);
  const seen = new Set(keptPrimary.map((a) => a.externalId));
  const keptSecondary: ExternalActivity[] = [];
  for (const a of secondary) {
    if (seen.has(a.externalId)) continue;
    const m = momentOfActivity(a);
    if (twinIn(m, primaryMoments) || twinIn(m, logMoments)) continue;
    seen.add(a.externalId);
    keptSecondary.push(a);
  }
  return [...keptPrimary, ...keptSecondary];
}

/** A morning from a backup without an id and a source gets the id "import:<date>" (storage/core/migrationsBody.ts). */
export const isSourcelessMorning = (id: string): boolean => sourcePrefix(id) === 'import';

/**
 * Whoever reads a day takes the first number (engine/body/wellnessCheck.ts#dayRecord), so an additional source comes
 * after the others and a morning without a source comes last. The order inside each group stays.
 */
export function orderBySource(metrics: readonly RecoveryMetric[]): RecoveryMetric[] {
  const rank = (m: RecoveryMetric): number => (isSourcelessMorning(m.id) ? 2 : isSecondary(m.id) ? 1 : 0);
  return [0, 1, 2].flatMap((n) => metrics.filter((m) => rank(m) === n));
}
