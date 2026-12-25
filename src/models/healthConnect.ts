/** Exactly the read permissions in android/app/src/main/AndroidManifest.xml, in the names of the plugin. */
export type HealthKind = 'workouts' | 'distance' | 'sleep' | 'restingHeartRate' | 'heartRateVariability' | 'weight' | 'bodyFat';

export type HealthConnectErrorKind = 'web' | 'not-installed' | 'needs-update' | 'denied' | 'timeout' | 'failed';

/**
 * What one round found per kind. `weight` is the number of days with a weighing, or why nothing was read: 'off' when
 * the switch is off, 'denied' when Android refused.
 */
export interface HealthRoundFound {
  activities: number;
  mornings: number;
  weight: number | 'off' | 'denied';
}

export type HealthSyncResult =
  | { status: 'off' }
  | { status: 'web' }
  | { status: 'too-soon' }
  // `weights` is the number of days on which a weight was new or different.
  | { status: 'ok'; activities: number; mornings: number; weights: number; found?: HealthRoundFound }
  | { status: 'error'; kind: HealthConnectErrorKind; message: string };

export type HealthEnableResult =
  | { status: 'on'; granted: HealthKind[]; sync: HealthSyncResult }
  | { status: 'web' | 'not-installed' | 'needs-update' | 'denied' }
  | { status: 'error'; message: string };
