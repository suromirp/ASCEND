// One morning per day. A morning without an id gets `import:<date>` when it is read from a backup; nobody knows where
// it was measured. It belongs to the user and only goes when every number it has is also on a morning with a source
// of the same day. Otherwise it stays as an addition, and the app reads it last (sourcePrecedence.ts).

import type { RecoveryMetric } from '../../models/metrics';
import { isSourcelessMorning } from '../integrations/sourcePrecedence';

const NUMBERS = ['restingHeartRate', 'hrv', 'sleepMinutes', 'sleepScore'] as const;

/** `others` are mornings that help to cover but are not judged themselves. */
export function doubleMornings(records: readonly RecoveryMetric[], others: readonly RecoveryMetric[] = []): RecoveryMetric[] {
  const sourced = new Map<string, RecoveryMetric[]>();
  for (const r of [...records, ...others]) {
    if (isSourcelessMorning(r.id)) continue;
    const list = sourced.get(r.date);
    if (list) list.push(r);
    else sourced.set(r.date, [r]);
  }
  return records.filter((r) => {
    if (!isSourcelessMorning(r.id)) return false;
    const same = sourced.get(r.date);
    return !!same && NUMBERS.every((key) => r[key] === undefined || same.some((s) => s[key] !== undefined));
  });
}

/**
 * What an import writes: nothing the device already has (same id), and no morning without a source that adds nothing.
 */
export function morningsToImport(device: readonly RecoveryMetric[], incoming: readonly RecoveryMetric[]): RecoveryMetric[] {
  const have = new Set(device.map((m) => m.id));
  const fresh = incoming.filter((m) => !have.has(m.id));
  const drop = new Set(doubleMornings(fresh, device).map((m) => m.id));
  return fresh.filter((m) => !drop.has(m.id));
}
