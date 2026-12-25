// Cuts a watch activity in storage, or puts it back. The series are only held in memory while the sheet is open. The
// write reads the log fresh in one transaction, so a feeling you filled in meanwhile is never overwritten, and it
// waits its turn among the other steps that replace numbers of a log.

import { getDB } from '../core/database';
import { getConnection, getWatchState } from '../integrations/externalActivities';
import { inTurn } from '../integrations/watchAlign';
import type { StreamSet } from '../../models/activityDetail';
import type { SessionLog } from '../../models/training';
import { zeroBased } from '../../engine/history/activityTrim';
import { trimLog, undoTrim } from '../../engine/history/trimLog';
import { logSport } from '../../engine/history/sports';
import type { ExternalActivityKind } from '../../engine/integrations/activityImport/externalActivity';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import { intervalsErrorMessage } from '../../integrations/intervals/connection';
import { WANTED_STREAMS } from '../../integrations/intervals/streams';
import type { FetchOptions } from '../../integrations/intervals/request';

// The message is a sentence for the sheet.
export class TrimUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrimUnavailableError';
  }
}

const MIN_TRIM_SAMPLES = 30;
const MIN_TRIM_SEC = 120;

function kindOfLog(log: SessionLog): ExternalActivityKind {
  const sport = logSport(log);
  if (sport === 'cycling') return 'ride';
  if (sport === 'hiking' || log.type === 'recovery') return 'hike';
  return 'run';
}

// With the clock starting at 0. Throws a TrimUnavailableError without a connection, an answer or usable series.
export async function fetchTrimStreams(log: SessionLog, options: FetchOptions = {}): Promise<StreamSet> {
  const externalId = log.externalId;
  if (!externalId) throw new TrimUnavailableError('Deze training komt niet van je horloge. Er zijn geen reeksen om in te korten.');
  const connection = await getConnection();
  if (!connection) {
    throw new TrimUnavailableError('Er is geen koppeling met intervals.icu. Koppel je horloge bij Instellingen, Lijf en horloge. Dan kun je inkorten.');
  }
  // Without the activity from the last fetches: everything ASCEND uses.
  const state = await getWatchState();
  const known = [...state.activities, ...state.history].find((a) => a.externalId === externalId);
  let streams: StreamSet | undefined;
  try {
    const adapter = createIntervalsIcuAdapter(connection, options);
    streams = await adapter.fetchActivityStreams!({
      externalId,
      kind: known?.kind ?? kindOfLog(log),
      streamsAvailable: known?.streamsAvailable ?? WANTED_STREAMS,
    });
  } catch (err) {
    throw new TrimUnavailableError(intervalsErrorMessage(err));
  }
  if (!streams || streams.timeSec.length < MIN_TRIM_SAMPLES || (!streams.speedMs && !streams.distanceM)) {
    throw new TrimUnavailableError('Van deze training heeft intervals.icu geen tijd en snelheid of afstand per moment. Inkorten kan niet.');
  }
  const zeroed = zeroBased(streams);
  if (zeroed.timeSec[zeroed.timeSec.length - 1] < MIN_TRIM_SEC) {
    throw new TrimUnavailableError('Deze training is te kort om in te korten.');
  }
  return zeroed;
}

// Returns whether anything was written: false when the log is gone, cannot be trimmed, already is, or the stretch has
// no movement.
export function trimStoredLog(logId: string, streams: StreamSet, startSec: number, endSec: number, now: Date = new Date()): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const current = await tx.store.get(logId);
    const next = current ? trimLog(current, streams, startSec, endSec, now) : undefined;
    if (next) await tx.store.put(next);
    await tx.done;
    return !!next;
  });
}

// The numbers and the profile from before the cut. Returns whether anything was put back. Needs no connection.
export function undoTrimStoredLog(logId: string): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const current = await tx.store.get(logId);
    const restored = current?.trim ? undoTrim(current) : undefined;
    if (restored) await tx.store.put(restored);
    await tx.done;
    return !!restored;
  });
}
