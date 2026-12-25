// The planned workouts ASCEND puts in the intervals.icu agenda. It writes only those, once
// "Trainingen naar je horloge sturen" is on.

import { WATCH_EXTERNAL_PREFIX, type TrackedWorkout, type WatchWorkout } from '../../engine/integrations/watchWorkout';
import { INTERVALS_BASE_URL, IntervalsError, MESSAGES, type IntervalsConnection, normalizeConnection } from './connection';
import { type FetchOptions, writeRequest, getJson } from './request';

// Everything below touches only events ASCEND made: it sends external_ids of the form "ascend:<plannedSessionId>" and
// updates and deletes only the ones the caller hands over from its own list. An event the user made is never in that
// list.

export function eventsBulkUrl(athleteId: string): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/events/bulk?upsert=true`;
}

export function eventUrl(athleteId: string, eventId: number): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/events/${encodeURIComponent(String(eventId))}`;
}

export function eventsBulkDeleteUrl(athleteId: string): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/events/bulk-delete`;
}

/**
 * intervals.icu reads the steps from the text in the description and builds the file for the watch. `target` says which
 * kind of goal the steps use (heart rate or pace).
 */
export function workoutEventBody(w: WatchWorkout) {
  return {
    category: 'WORKOUT',
    start_date_local: `${w.date}T00:00:00`,
    type: w.type,
    name: w.name,
    description: w.description,
    moving_time: w.movingTimeSec,
    external_id: w.externalId,
    target: w.target,
    indoor: false,
  };
}

const eventIdOf = (e: unknown): number | undefined => {
  const id = (e as { id?: unknown } | null)?.id;
  return typeof id === 'number' && Number.isFinite(id) ? id : undefined;
};

// The answer names the kind of the event it now holds. Another kind than the one sent means that the write did not do
// what was asked, so it counts as not taken: the books keep what was there and the status says that sending failed. An
// answer without a kind is believed.
function checkAnsweredType(answer: unknown, workout: WatchWorkout): void {
  const type = (answer as { type?: unknown } | null)?.type;
  if (typeof type === 'string' && type !== workout.type) throw new IntervalsError('rejected', MESSAGES.rejected);
}

/** In one request; an event with the same external_id is updated (upsert). Returns the event id of each. */
export async function createWorkoutEvents(
  connection: IntervalsConnection,
  workouts: WatchWorkout[],
  options: FetchOptions = {},
): Promise<Map<string, number | undefined>> {
  const ids = new Map<string, number | undefined>();
  if (workouts.length === 0) return ids;
  if (workouts.some((w) => !w.externalId.startsWith(WATCH_EXTERNAL_PREFIX))) throw new IntervalsError('input', 'Interne fout: een training zonder ASCEND-id wordt niet verstuurd.');
  const { body } = await writeRequest(connection, eventsBulkUrl(normalizeConnection(connection).athleteId), 'POST', workouts.map(workoutEventBody), options);
  if (!Array.isArray(body)) throw new IntervalsError('response', MESSAGES.response);
  const byExternal = new Map<string, number | undefined>();
  for (const e of body) {
    const ext = (e as { external_id?: unknown } | null)?.external_id;
    if (typeof ext === 'string') byExternal.set(ext, eventIdOf(e));
  }
  for (const w of workouts) checkAnsweredType(body.find((e) => (e as { external_id?: unknown } | null)?.external_id === w.externalId), w);
  for (const w of workouts) ids.set(w.externalId, byExternal.get(w.externalId));
  return ids;
}

/** When the event is gone from the agenda, because the user deleted it, it is created again. */
export async function updateWorkoutEvent(
  connection: IntervalsConnection,
  workout: WatchWorkout,
  eventId: number | undefined,
  options: FetchOptions = {},
): Promise<number | undefined> {
  if (eventId !== undefined) {
    const { status, body } = await writeRequest(connection, eventUrl(normalizeConnection(connection).athleteId, eventId), 'PUT', workoutEventBody(workout), options, true);
    if (status !== 404) {
      checkAnsweredType(body, workout);
      return eventIdOf(body) ?? eventId;
    }
  }
  return (await createWorkoutEvents(connection, [workout], options)).get(workout.externalId);
}

/** By id when known and else by its own external_id. Events that are already gone are fine. */
export async function deleteWorkoutEvents(connection: IntervalsConnection, tracked: TrackedWorkout[], options: FetchOptions = {}): Promise<void> {
  // Whatever the caller hands over, only ASCEND's own ids.
  const own = tracked.filter((t) => t.externalId.startsWith(WATCH_EXTERNAL_PREFIX));
  if (own.length === 0) return;
  const { athleteId } = normalizeConnection(connection);
  await writeRequest(
    connection,
    eventsBulkDeleteUrl(athleteId),
    'PUT',
    own.map((t) => (t.eventId !== undefined ? { id: t.eventId } : { external_id: t.externalId })),
    options,
    true,
  );
}

interface AgendaEvent {
  id: number;
  externalId: string;
  date: string;
}

function eventsListUrl(athleteId: string, range: { from: string; to: string }): string {
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/events?oldest=${range.from}&newest=${range.to}&category=WORKOUT`;
}

/**
 * Only workouts whose external_id starts with "ascend:". Everything else in the answer is dropped at once, so that no
 * caller can ever delete it.
 */
export async function fetchAscendEvents(
  connection: IntervalsConnection,
  range: { from: string; to: string },
  options: FetchOptions = {},
): Promise<AgendaEvent[]> {
  const raw = await getJson(connection, (id) => eventsListUrl(id, range), options);
  if (!Array.isArray(raw)) throw new IntervalsError('response', MESSAGES.response);
  const out: AgendaEvent[] = [];
  for (const e of raw as Record<string, unknown>[]) {
    const id = eventIdOf(e);
    const ext = e?.external_id;
    if (id === undefined || typeof ext !== 'string' || !ext.startsWith(WATCH_EXTERNAL_PREFIX)) continue;
    if (e.category !== undefined && e.category !== 'WORKOUT') continue;
    const start = typeof e.start_date_local === 'string' ? e.start_date_local.slice(0, 10) : '';
    out.push({ id, externalId: ext, date: start });
  }
  return out;
}
