// Following your location: the decision is in engine/weather/weatherLocation.ts, this file reads
// the permission and asks for the position. The time of the last attempt belongs to this device
// and is not in a backup.

import { MetaRepo } from '../core/database';
import { followSkipReason, movedTo, myLocation, type FollowSkip, type LocationPermission } from '../../engine/weather/weatherLocation';
import type { WeatherPlace } from '../../models/weather';
import { locateMe, type Position2 } from '../../utils/geolocation';
import { withTimeout } from '../../utils/withTimeout';
import { appLocationPermission } from '../../integrations/geolocation';

const CHECKED_KEY = 'weatherLocationCheckedAt';
const PERMISSION_TIMEOUT_MS = 2_000;
const LOCATE_LIMIT_MS = 15_000;

// Never asks for permission itself: permissions.query shows no dialog. A browser without it
// counts as 'unknown' and the place stays.
export async function readLocationPermission(): Promise<LocationPermission> {
  try {
    // In the Android app the plugin knows the permission; in the browser permissions.query does.
    const app = await withTimeout(appLocationPermission(), PERMISSION_TIMEOUT_MS);
    if (app) return app;
    const permissions = typeof navigator !== 'undefined' ? navigator.permissions : undefined;
    if (!permissions?.query) return 'unknown';
    const status = await withTimeout(permissions.query({ name: 'geolocation' }), PERMISSION_TIMEOUT_MS);
    return status.state;
  } catch {
    return 'unknown';
  }
}

export type FollowResult =
  | { status: 'updated'; place: WeatherPlace }
  | { status: 'unchanged' }
  | { status: 'skipped'; reason: FollowSkip }
  | { status: 'failed' };

export interface FollowOptions {
  enabled: boolean;
  place: WeatherPlace | undefined;
  now?: Date;
  getPermission?: () => Promise<LocationPermission>;
  locate?: () => Promise<Position2>;
}

// Never throws. The time is saved per attempt, so a device without reception does not search
// again on every open.
export async function followLocation(options: FollowOptions): Promise<FollowResult> {
  const now = options.now ?? new Date();
  try {
    const lastCheckedAt = await MetaRepo.get<string>(CHECKED_KEY);
    const permission = await (options.getPermission ?? readLocationPermission)();
    const reason = followSkipReason({ enabled: options.enabled, place: options.place, permission, lastCheckedAt, now });
    if (reason) return { status: 'skipped', reason };
    await MetaRepo.set(CHECKED_KEY, now.toISOString());
    const found = await withTimeout((options.locate ?? locateMe)(), LOCATE_LIMIT_MS);
    if (!movedTo(options.place, found)) return { status: 'unchanged' };
    return { status: 'updated', place: myLocation(found.lat, found.lon) };
  } catch {
    return { status: 'failed' };
  }
}
