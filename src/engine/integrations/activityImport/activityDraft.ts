// Turns an activity from outside into a draft log, or pairs it with a log typed in by hand.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { SourceNumbers } from '../../../models/sessionMeasures';
import { logSport, type Sport } from '../../history/sports';
import type { CountedSportId } from '../../../data/sports';
import { sportOfLog } from '../../history/sportOfLog';
import { round } from '../../../utils/round';
import { findModalityByKey } from '../../../data/modalities';
import { type ExternalActivityKind, type ExternalActivity, isImportable, activityDate } from './externalActivity';
import { durationIsClose } from './plannedMatch';
import { isOnDay } from '../../history/dayCorrection';
import { endOfDay, isNightAfter } from '../../history/trainingDay';

export const KIND_SPORT: Partial<Record<ExternalActivityKind, Sport>> = { run: 'running', hike: 'hiking', ride: 'cycling' };

/**
 * The rounding is the same as in the log, so this is also the fingerprint that the log keeps (SessionLog.sourceSync).
 */
export function sourceNumbers(activity: ExternalActivity): SourceNumbers {
  const out: SourceNumbers = { durationMinutes: Math.max(1, Math.round(activity.durationSec / 60)) };
  if (activity.distanceM !== undefined && activity.distanceM > 0) out.distanceKm = Math.round((activity.distanceM / 1000) * 100) / 100;
  if (activity.elevationGainM !== undefined) out.elevationGainM = Math.round(activity.elevationGainM);
  if (activity.elevationLossM !== undefined) out.elevationLossM = Math.round(activity.elevationLossM);
  if (activity.avgHeartRate !== undefined) out.avgHeartRate = Math.round(activity.avgHeartRate);
  if (activity.maxHeartRate !== undefined) out.maxHeartRate = Math.round(activity.maxHeartRate);
  if (activity.avgCadence !== undefined) out.cadence = Math.round(activity.avgCadence);
  return out;
}

/** Without its id: the app gives that out when it stores the log. */
export type SessionLogDraft = Omit<SessionLog, 'id'>;


export function clean<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;
}

/** `way` is the way of training chosen for this planned training, when the activity matched through it. */
export function activityToDraft(activity: ExternalActivity, template: SessionTemplate, planned?: PlannedSession, way?: string): SessionLogDraft {
  const durationMinutes = Math.max(1, Math.round(activity.durationSec / 60));
  const startMs = new Date(activity.start).getTime();
  const completedAt = new Date(startMs + activity.durationSec * 1000).toISOString();
  const gain = activity.elevationGainM !== undefined ? round(activity.elevationGainM) : undefined;
  // An indoor way such as the StairMaster gets no environment, like a log made by hand. A log is never rewritten, so a
  // wrong field would stay.
  const wayEnv = way ? findModalityByKey(way)?.environment : undefined;
  const indoorWay = !!way && wayEnv !== 'outdoor' && wayEnv !== 'treadmill';

  const metric = clean({
    durationMinutes,
    distanceKm: activity.distanceM !== undefined ? round(activity.distanceM / 1000, 2) : undefined,
    elevationGainM: gain,
    elevationLossM: activity.elevationLossM !== undefined ? round(activity.elevationLossM) : undefined,
    // A treadmill does not change altitude, so its climb is marked as an estimate.
    estimatedElevation: activity.treadmill && gain !== undefined ? true : undefined,
    environment: activity.kind === 'strength' || indoorWay ? undefined : activity.treadmill ? ('treadmill' as const) : ('outdoor' as const),
    // As the app logs a rest-day walk by hand.
    modality: template.type === 'recovery' && activity.kind === 'hike' ? 'recovery_walk' : way,
    avgHeartRate: activity.avgHeartRate,
    maxHeartRate: activity.maxHeartRate,
    cadence: activity.avgCadence !== undefined ? Math.round(activity.avgCadence) : undefined,
    dynamics: activity.kind === 'run' || activity.kind === 'hike' ? activity.dynamics : undefined,
    source: activity.source,
  });

  const draft: SessionLogDraft = {
    plannedSessionId: planned?.id,
    templateId: template.id,
    type: template.type,
    sport: KIND_SPORT[activity.kind],
    countedSport: activity.countedSport,
    customSport: template.customSport,
    completedDate: activity.start.slice(0, 10),
    completedAt,
    variant: 'custom',
    durationMinutes,
    rpe: activity.rpe !== undefined ? Math.min(10, Math.max(1, Math.round(activity.rpe))) : undefined,
    subjectiveFeel: activity.feel,
    cardioData: template.type === 'cardio' || template.type === 'recovery' ? metric : undefined,
    outdoorData: template.type === 'hiking' ? metric : undefined,
    trailRun: activity.trail,
    externalId: activity.externalId,
    // What the source said at the moment the log was made.
    sourceSync: { seen: sourceNumbers(activity), externalId: activity.externalId },
    source: activity.source,
  };
  // A run just after midnight that was planned for the evening before counts there, with the real day kept.
  if (planned && isNightAfter(activity.start, planned.scheduledDate)) {
    draft.dayCorrection = { wasDate: draft.completedDate, wasAt: completedAt, at: completedAt };
    draft.completedDate = planned.scheduledDate;
    draft.completedAt = new Date(endOfDay(planned.scheduledDate)).toISOString();
  }
  return clean(draft);
}

/** Not tied to a watch activity. Only these logs are ever matched with an activity. */
export function isHandLog(log: Pick<SessionLog, 'source' | 'externalId'>): boolean {
  return !log.externalId && (log.source ?? 'manual') === 'manual';
}

function logFitsKind(log: SessionLog, kind: ExternalActivityKind, countedSport?: CountedSportId): boolean {
  const own = sportOfLog(log);
  if (countedSport || own.countedSport) return !!countedSport && own.countedSport === countedSport;
  if (own.customSport) return false;
  if (kind === 'strength') return log.type === 'strength';
  // A walk on a rest day is logged as a "Herstel" session.
  if (kind === 'hike' && log.type === 'recovery') return true;
  const sport = KIND_SPORT[kind];
  return sport !== undefined && logSport(log) === sport;
}

interface ManualPair {
  activity: ExternalActivity;
  log: SessionLog;
}

interface PairOption extends ManualPair {
  gap: number;
}

/**
 * Same day, a fitting sort, and either a close length or the only one of that sort on both sides. One log never takes
 * two activities and the other way round: with two runs on a day the closest lengths pair up and the rest stays as it
 * is. A log that was put on another day looks at its chosen day first and then, only for a close length, at the day it
 * was made with.
 */
export function pairWithManualLogs(activities: ExternalActivity[], logs: SessionLog[]): ManualPair[] {
  const hand = logs.filter(isHandLog);
  if (hand.length === 0) return [];
  const groups = new Map<string, { activities: ExternalActivity[]; kind: ExternalActivityKind; day: string; countedSport?: CountedSportId }>();
  for (const activity of activities) {
    if (!isImportable(activity)) continue;
    const key = `${activityDate(activity)}|${activity.kind}|${activity.countedSport ?? ''}`;
    const group = groups.get(key) ?? { activities: [], kind: activity.kind, day: activityDate(activity), countedSport: activity.countedSport };
    group.activities.push(activity);
    groups.set(key, group);
  }
  const close: PairOption[] = [];
  const closeOnOldDay: PairOption[] = [];
  const sole: PairOption[] = [];
  for (const { activities: acts, kind, day, countedSport } of groups.values()) {
    const candidates = hand.filter((l) => isOnDay(l, day) && logFitsKind(l, kind, countedSport));
    const here = candidates.filter((l) => l.completedDate === day);
    for (const activity of acts) {
      for (const log of candidates) {
        const minutes = activity.durationSec / 60;
        const option = { activity, log, gap: Math.abs(minutes - log.durationMinutes) };
        if (durationIsClose(minutes, log.durationMinutes)) (log.completedDate === day ? close : closeOnOldDay).push(option);
        else if (acts.length === 1 && here.length === 1 && here[0] === log) sole.push(option);
      }
    }
  }
  const pairs: ManualPair[] = [];
  const usedActivities = new Set<string>();
  const usedLogs = new Set<string>();
  for (const options of [close, closeOnOldDay, sole]) {
    options.sort((a, b) => a.gap - b.gap || a.activity.start.localeCompare(b.activity.start) || a.log.id.localeCompare(b.log.id));
    for (const { activity, log } of options) {
      if (usedActivities.has(activity.externalId) || usedLogs.has(log.id)) continue;
      usedActivities.add(activity.externalId);
      usedLogs.add(log.id);
      pairs.push({ activity, log });
    }
  }
  return pairs;
}
