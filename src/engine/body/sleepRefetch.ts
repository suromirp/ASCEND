// Garmin Connect sometimes passes the night to intervals.icu later than the resting heart rate. When the app comes
// back into view in the morning and today still has no sleep, it fetches again, with the same minimum gap as the
// normal round (isFetchDue).

import { isFetchDue } from '../../storage/integrations/externalActivities';
import { MORNING_CARD_UNTIL_HOUR } from './morningCard';

export function shouldRefetchSleep(p: {
  now: Date;
  linked: boolean;
  sleepOn: boolean;
  hasSleepToday: boolean;
  fetchedAt: string | undefined;
  // When the last round started, also a failed one (that leaves fetchedAt as it was).
  lastAttemptAt?: string;
  busy: boolean;
}): boolean {
  if (!p.linked || !p.sleepOn || p.hasSleepToday || p.busy) return false;
  if (p.now.getHours() >= MORNING_CARD_UNTIL_HOUR) return false;
  return isFetchDue(p.fetchedAt, p.now) && isFetchDue(p.lastAttemptAt, p.now);
}
