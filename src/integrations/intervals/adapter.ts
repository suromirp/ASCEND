import type { DataSourceAdapter } from '../types';
import { type IntervalsConnection, INTERVALS_ADAPTER_ID } from './connection';
import type { FetchOptions } from './request';
import { fetchIntervalsActivities, fetchIntervalsActivitiesCounted } from './activities';
import { fetchIntervalsWellness, fetchIntervalsWellnessSeen } from './wellness';
import { fetchRunSetting } from './sportSettings';
import { fetchOriginalHeartSensor } from './originalFile';
import { fetchIntervalsStreams, fetchIntervalsLaps } from './streams';

/**
 * Gives ExternalActivity, never a SessionLog: turning one into a log is the user's tap on the card on Vandaag, or
 * "Vanzelf afvinken".
 */
export function createIntervalsIcuAdapter(connection: IntervalsConnection | null, options: FetchOptions = {}): DataSourceAdapter {
  return {
    id: INTERVALS_ADAPTER_ID,
    label: 'intervals.icu',
    isConnected: () => !!connection,
    fetchExternalActivities: async (range) => {
      if (!connection) return [];
      return fetchIntervalsActivities(connection, range, options);
    },
    fetchExternalActivitiesCounted: async (range) => {
      if (!connection) return { activities: [], dropped: { noStart: 0, unusable: 0, duplicate: 0, gave: 0 } };
      return fetchIntervalsActivitiesCounted(connection, range, options);
    },
    fetchRecoveryMetrics: async (range) => {
      if (!connection) return [];
      return fetchIntervalsWellness(connection, range, options);
    },
    fetchWellnessSeen: async (range) => {
      if (!connection) return undefined;
      return fetchIntervalsWellnessSeen(connection, range, options);
    },
    fetchActivityStreams: async (activity) => {
      if (!connection) return undefined;
      return fetchIntervalsStreams(connection, activity, options);
    },
    fetchActivityLaps: async (activity, timeSec) => {
      if (!connection) return [];
      return fetchIntervalsLaps(connection, activity, timeSec, options);
    },
    fetchHeartSensor: async (activity, signal) => (connection ? fetchOriginalHeartSensor(connection, activity, { ...options, signal }) : undefined),
    fetchHeartAnchors: async () => {
      if (!connection) return undefined;
      const basis = await fetchRunSetting(connection, options);
      return { source: INTERVALS_ADAPTER_ID, lthr: basis?.lthr, maxHr: basis?.maxHr };
    },
  };
}
