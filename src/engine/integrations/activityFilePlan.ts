// What a picked file means for the logbook. It only says so; the user decides and the screen writes.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays } from '../../utils/dates';
import { logSport } from '../history/sports';
import { KIND_SPORT, pairWithManualLogs } from './activityImport/activityDraft';
import { activityDate, type ExternalActivity } from './activityImport/externalActivity';
import { durationIsClose } from './activityImport/plannedMatch';
import { proposeImport, type ImportFit, type ImportProposal } from './activityImport/proposeImport';
import { isOnDay } from '../history/dayCorrection';
import { durationsMatch, FILE_SOURCE, isSameMoment, momentOfActivity, momentOfLog, sourcePrefix } from './sourcePrecedence';
import { alignItemFor, isAligned, type AlignItem } from './watchAlign';

export type ActivityFilePlan =
  | { kind: 'new'; proposal: ImportProposal }
  /** A log typed in by hand takes over the numbers. `other`: what it is when it was another training after all. */
  | { kind: 'align'; item: AlignItem; other?: ImportProposal }
  | { kind: 'equal'; log: SessionLog }
  /** `other`: only when nothing but the day and the length says so, and it may be another training after all. */
  | { kind: 'already'; log: SessionLog; other?: ImportProposal }
  /** ASCEND has no training for this sport. */
  | { kind: 'no-place' }
  | { kind: 'future' };

export interface ActivityFileInput {
  activity: ExternalActivity;
  /** What the watch gave last, so that the same training from two sources is seen as one. */
  known: readonly ExternalActivity[];
  planned: PlannedSession[];
  templates: SessionTemplate[];
  logs: SessionLog[];
  today: string;
  places?: Readonly<Record<string, string>>;
  fit?: ImportFit;
}

// A log typed in by hand that took over the numbers of a watch keeps the moment of typing, so its start says nothing.
// When the watch no longer lists the activity, the day, the sport and the length are what is left to compare.
function sameAsAligned(activity: ExternalActivity, log: SessionLog): boolean {
  if (!isAligned(log) || !isOnDay(log, activityDate(activity)) || logSport(log) !== KIND_SPORT[activity.kind]) return false;
  const { minMinutes, maxMinutes } = momentOfActivity(activity);
  return durationsMatch({ minMinutes, maxMinutes }, { minMinutes: log.durationMinutes, maxMinutes: log.durationMinutes });
}

const MAX_ZONE_MINUTES = 14 * 60;
const ZONE_STEP_MINUTES = 15;

// A file without a time zone gets the clock of the phone, so after a journey the same file starts whole quarters earlier
// or later. The distance and the length are then the same to the letter.
function sameOnAnotherClock(activity: ExternalActivity, log: SessionLog): boolean {
  const own = momentOfLog(log);
  const km = (log.cardioData ?? log.outdoorData)?.distanceKm;
  if (!own || !km || !activity.distanceM || logSport(log) !== KIND_SPORT[activity.kind]) return false;
  const apart = Math.abs(own.startMs - momentOfActivity(activity).startMs) / 60_000;
  const step = apart % ZONE_STEP_MINUTES;
  return apart <= MAX_ZONE_MINUTES && Math.min(step, ZONE_STEP_MINUTES - step) <= 1
    && Math.abs(activity.distanceM / 1000 - km) <= km * 0.01 && Math.abs(activity.durationSec / 60 - log.durationMinutes) <= 1;
}

// `sure`: the start says so, or the id. Otherwise day, sport and length look the same and the user may say it is not.
function existingLog({ activity, known, logs }: ActivityFileInput): { log: SessionLog; sure: boolean } | undefined {
  const moment = momentOfActivity(activity);
  const knownIds = new Set(known.map((a) => a.externalId));
  const twins = new Set(known.filter((a) => isSameMoment(momentOfActivity(a), moment)).map((a) => a.externalId));
  const own = logs.filter((l): l is SessionLog & { externalId: string } => !!l.externalId);
  const typedMoment = (l: SessionLog & { externalId: string }) => isAligned(l) && sourcePrefix(l.externalId) !== FILE_SOURCE;
  const certain = own.find((l) => {
    if (l.externalId === activity.externalId || twins.has(l.externalId)) return true;
    if (typedMoment(l)) return false;
    const m = momentOfLog(l);
    return !!m && isSameMoment(m, moment);
  });
  if (certain) return { log: certain, sure: true };
  const guess = own.find((l) => (typedMoment(l) ? !knownIds.has(l.externalId) && sameAsAligned(activity, l) : sameOnAnotherClock(activity, l)));
  return guess && { log: guess, sure: false };
}

export function planActivityFile(input: ActivityFileInput): ActivityFilePlan {
  const { activity, known, planned, templates, logs, today, places, fit } = input;
  // A day of margin, because the clock of the device can run in another time zone.
  if (activityDate(activity) > addDays(today, 1)) return { kind: 'future' };
  // Without the hand logs in the way: also what "Andere training" starts from.
  const proposal = proposeImport(activity, planned, templates, logs, new Set(), places, fit);
  const existing = existingLog(input);
  if (existing) return { kind: 'already', log: existing.log, ...(existing.sure || !proposal ? {} : { other: proposal }) };

  const moment = momentOfActivity(activity);
  const taken = new Set(logs.map((l) => l.externalId));
  // The other activities take part, so that with two runs on one day each hand log finds its own.
  const others = known.filter((a) => !taken.has(a.externalId) && !isSameMoment(momentOfActivity(a), moment));
  const pair = pairWithManualLogs([activity, ...others], logs).find((p) => p.activity.externalId === activity.externalId);
  // A watch lists the whole day, so there the only run goes with the only typed-in run, whatever its length. One picked
  // file says nothing about the rest of the day: with quite another length it is offered as new, with a line.
  if (pair && !durationIsClose(activity.durationSec / 60, pair.log.durationMinutes) && proposal?.template) {
    return { kind: 'new', proposal: { ...proposal, similarLog: pair.log } };
  }
  if (pair) {
    if (pair.log.type === 'strength') return { kind: 'already', log: pair.log, ...(proposal ? { other: proposal } : {}) };
    const item = alignItemFor(pair.log, activity);
    return item ? { kind: 'align', item, other: proposal } : { kind: 'equal', log: pair.log };
  }
  return proposal?.template ? { kind: 'new', proposal } : { kind: 'no-place' };
}
