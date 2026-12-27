import type { DateRange, SourceDropped } from '../types';
import type { ExternalActivity, ExternalActivityKind } from '../../engine/integrations/activityImport/externalActivity';
import { countedSportOfExternalType, sportOfExternalType, type SportId } from '../../data/sports';
import type { SubjectiveFeel } from '../../models/training';
import type { RunDynamics } from '../../models/activityDetail';
import { INTERVALS_BASE_URL, INTERVALS_ADAPTER_ID, IntervalsError, MESSAGES, type IntervalsConnection } from './connection';
import { stepLengthMetres, streamKindsOf, otherStreamNames } from './streams';
import { type FetchOptions, getJson } from './request';

/**
 * Only the fields ASCEND reads, so that the answer stays small on a weak connection: without `fields` (in the OpenAPI
 * description) each activity comes with more than 180 fields. `deleted` is not in that description but is read, so it
 * is asked for too. When the server refuses the list, fetchIntervalsActivities asks once more without it. A field read
 * in mapIntervalsActivity belongs here.
 */
export const ACTIVITY_FIELDS = [
  'id', 'start_date_local', 'type', 'name', 'source', 'device_name', 'moving_time', 'elapsed_time', 'distance',
  'total_elevation_gain', 'total_elevation_loss', 'average_heartrate', 'max_heartrate', 'average_cadence', 'icu_rpe', 'feel',
  'trainer', 'deleted', 'average_stance_time', 'average_stance_time_percent', 'average_stance_time_balance',
  'average_vertical_oscillation', 'average_vertical_ratio', 'average_step_length', 'average_vertical_speed',
  'average_leg_spring_stiffness', 'average_impact_loading_rate', 'stream_types',
] as const satisfies readonly (keyof IntervalsActivity)[];

export function activitiesUrl(athleteId: string, range: DateRange, options: { fields?: boolean } = {}): string {
  const query = new URLSearchParams({ oldest: range.from, newest: range.to });
  if (options.fields !== false) query.set('fields', ACTIVITY_FIELDS.join(','));
  return `${INTERVALS_BASE_URL}/api/v1/athlete/${encodeURIComponent(athleteId)}/activities?${query.toString()}`;
}

// An activity that comes from Strava is an empty stub without a start date, which the mapping drops.
interface IntervalsActivity {
  id?: string | number;
  start_date_local?: string;
  type?: string;
  name?: string;
  source?: string;
  device_name?: string;
  moving_time?: number;
  elapsed_time?: number;
  distance?: number;
  total_elevation_gain?: number;
  total_elevation_loss?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  icu_rpe?: number;
  feel?: number;
  trainer?: boolean;
  deleted?: boolean;
  // Averages of the running dynamics, and the series the activity has. The units come from the provider's forum; the
  // OpenAPI description has none.
  average_stance_time?: number;
  average_stance_time_percent?: number;
  average_stance_time_balance?: number;
  average_vertical_oscillation?: number;
  average_vertical_ratio?: number;
  average_step_length?: number;
  average_vertical_speed?: number;
  average_leg_spring_stiffness?: number;
  average_impact_loading_rate?: number;
  stream_types?: string[];
}

// Which types belong to which sport is in data/sports.ts (externalKinds).
const SPORT_KIND: Record<SportId, ExternalActivityKind> = { running: 'run', hiking: 'hike', cycling: 'ride' };

export function kindOf(type: string | undefined): ExternalActivityKind {
  if (!type) return 'other';
  const sport = sportOfExternalType(type);
  if (sport) return SPORT_KIND[sport];
  if (type === 'WeightTraining') return 'strength';
  return 'other';
}

/**
 * The feel of intervals.icu runs from 1 (strong) to 5 (weak). The forum once reported it reversed, so the card shows
 * the value it read; this is the one place to flip it.
 */
export function feelOf(feel: number | undefined): SubjectiveFeel | undefined {
  if (feel === undefined || !Number.isFinite(feel)) return undefined;
  if (feel >= 1 && feel <= 2) return 'better';
  if (feel === 3) return 'normal';
  if (feel >= 4 && feel <= 5) return 'worse';
  return undefined;
}

/**
 * Some sources give the cadence of a run per foot (about 85) and others as steps per minute (about 170). A runner is
 * never below 120 steps per minute, so a smaller number is doubled. Walking and cycling stay as they are.
 */
export function cadenceOf(kind: ExternalActivityKind, cadence: unknown): number | undefined {
  if (typeof cadence !== 'number' || !Number.isFinite(cadence) || cadence <= 0 || cadence > 300) return undefined;
  const perMinute = kind === 'run' && cadence < 120 ? cadence * 2 : cadence;
  return Math.round(perMinute);
}

const positive = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined);

const inRange = (n: unknown, min: number, max: number): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : undefined);

// A value outside what a body can do is a glitch of the source and is dropped on its own. Undefined when nothing is
// left.
function dynamicsOf(raw: IntervalsActivity): RunDynamics | undefined {
  const out: RunDynamics = {};
  const put = <K extends keyof RunDynamics>(key: K, value: number | undefined, decimals = 0) => {
    if (value !== undefined) out[key] = (Math.round(value * 10 ** decimals) / 10 ** decimals) as RunDynamics[K];
  };
  put('stanceTimeMs', inRange(raw.average_stance_time, 80, 600));
  put('stanceTimePercent', inRange(raw.average_stance_time_percent, 5, 80), 1);
  put('stanceBalanceLeftPct', inRange(raw.average_stance_time_balance, 30, 70), 1);
  put('verticalOscillationMm', inRange(raw.average_vertical_oscillation, 20, 200));
  put('verticalRatioPct', inRange(raw.average_vertical_ratio, 2, 20), 1);
  put('stepLengthM', stepLengthMetres(raw.average_step_length), 2);
  put('verticalSpeedMs', inRange(raw.average_vertical_speed, -5, 5), 2);
  put('legSpringStiffness', positive(raw.average_leg_spring_stiffness), 1);
  put('impactLoadingRate', positive(raw.average_impact_loading_rate), 1);
  return Object.keys(out).length > 0 ? out : undefined;
}

export function mapIntervalsActivity(raw: IntervalsActivity): ExternalActivity | undefined {
  if (!raw || raw.deleted) return undefined;
  if (raw.id === undefined || raw.id === null || raw.id === '') return undefined;
  if (typeof raw.start_date_local !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw.start_date_local)) return undefined;
  const durationSec = positive(raw.moving_time) ?? positive(raw.elapsed_time);
  if (durationSec === undefined) return undefined;

  const kind = kindOf(raw.type);
  const countedSport = typeof raw.type === 'string' ? countedSportOfExternalType(raw.type) : undefined;
  const fromGarmin = raw.source === 'GARMIN_CONNECT' || /garmin|forerunner|fenix|enduro|venu|vivoactive/i.test(raw.device_name ?? '');
  const rpe = positive(raw.icu_rpe);
  // Strength has no running form. A treadmill does have contact times, so only the kind decides.
  const dynamics = kind === 'strength' ? undefined : dynamicsOf(raw);
  const streams = kind === 'strength' ? undefined : streamKindsOf(raw.stream_types);
  const others = kind === 'strength' ? undefined : otherStreamNames(raw.stream_types);
  return {
    externalId: `${INTERVALS_ADAPTER_ID}:${raw.id}`,
    source: fromGarmin ? 'garmin' : 'import',
    start: raw.start_date_local.slice(0, 19),
    kind,
    name: typeof raw.name === 'string' && raw.name ? raw.name : undefined,
    durationSec,
    ...(positive(raw.elapsed_time) !== undefined && raw.elapsed_time! > durationSec ? { elapsedSec: raw.elapsed_time } : {}),
    distanceM: positive(raw.distance),
    elevationGainM: typeof raw.total_elevation_gain === 'number' && raw.total_elevation_gain >= 0 ? raw.total_elevation_gain : undefined,
    // Some sources write the descent as a negative number.
    elevationLossM: typeof raw.total_elevation_loss === 'number' && Number.isFinite(raw.total_elevation_loss) ? Math.abs(raw.total_elevation_loss) : undefined,
    avgHeartRate: positive(raw.average_heartrate),
    maxHeartRate: positive(raw.max_heartrate),
    avgCadence: kind === 'strength' ? undefined : cadenceOf(kind, raw.average_cadence),
    rpe: rpe !== undefined && rpe <= 10 ? rpe : undefined,
    feel: feelOf(raw.feel),
    treadmill: kind !== 'strength' && (raw.trainer === true || raw.type === 'VirtualRun' || raw.type === 'VirtualRide'),
    ...(raw.type === 'TrailRun' ? { trail: true as const } : {}),
    // ASCEND's own sport id, never the provider's type name.
    ...(kind === 'other' && countedSport ? { countedSport } : {}),
    // A kind ASCEND does not know: its type, so that the user can say how it counts (engine/history/customSport.ts).
    ...(kind === 'other' && !countedSport && typeof raw.type === 'string' && raw.type ? { otherType: raw.type.slice(0, 60) } : {}),
    ...(dynamics ? { dynamics } : {}),
    ...(streams ? { streamsAvailable: streams } : {}),
    ...(others ? { otherStreams: others } : {}),
  };
}

// The same checks as mapIntervalsActivity, in the same order.
function dropReason(raw: IntervalsActivity): 'noStart' | 'unusable' | undefined {
  if (!raw || raw.deleted) return 'unusable';
  if (raw.id === undefined || raw.id === null || raw.id === '') return 'unusable';
  if (typeof raw.start_date_local !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw.start_date_local)) return 'noStart';
  return mapIntervalsActivity(raw) ? undefined : 'unusable';
}

function mapIntervalsActivitiesCounted(raw: unknown): { activities: ExternalActivity[]; dropped: SourceDropped } {
  if (!Array.isArray(raw)) throw new IntervalsError('response', MESSAGES.response);
  const seen = new Set<string>();
  const out: ExternalActivity[] = [];
  const dropped: SourceDropped = { noStart: 0, unusable: 0, duplicate: 0, gave: raw.length };
  for (const item of raw) {
    const mapped = mapIntervalsActivity(item as IntervalsActivity);
    if (!mapped) {
      dropped[dropReason(item as IntervalsActivity) ?? 'unusable']++;
      continue;
    }
    if (seen.has(mapped.externalId)) {
      dropped.duplicate++;
      continue;
    }
    seen.add(mapped.externalId);
    out.push(mapped);
  }
  return { activities: out, dropped };
}

export async function fetchIntervalsActivitiesCounted(
  connection: IntervalsConnection,
  range: DateRange,
  options: FetchOptions = {},
): Promise<{ activities: ExternalActivity[]; dropped: SourceDropped }> {
  try {
    return mapIntervalsActivitiesCounted(await getJson(connection, (id) => activitiesUrl(id, range), options));
  } catch (err) {
    // An answer the app does not understand (a refused field list, a reply that is no list): once more, with every
    // field. Other errors stay what they are.
    if (!(err instanceof IntervalsError) || err.kind !== 'response') throw err;
    return mapIntervalsActivitiesCounted(await getJson(connection, (id) => activitiesUrl(id, range, { fields: false }), options));
  }
}

export async function fetchIntervalsActivities(
  connection: IntervalsConnection,
  range: DateRange,
  options: FetchOptions = {},
): Promise<ExternalActivity[]> {
  return (await fetchIntervalsActivitiesCounted(connection, range, options)).activities;
}
