import type { RunDetail } from '../../../models/runDetail';
import { sum } from './detailText';

/** Total climb in whole metres from the km you see; nothing without elevation data. */
export function runGainTotal(rd: RunDetail): number | undefined {
  if (!rd.kms.some((k) => k.gainM !== undefined)) return undefined;
  return Math.round(sum(rd.kms.map((k) => k.gainM ?? 0)));
}
