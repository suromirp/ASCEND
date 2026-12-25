// The count lives in `meta` on this device only and never goes into a backup.

import { MetaRepo } from './database';
import { BOOT_FAILURES_KEY, bootFailureDetails, bootFailureLine, type BootFailureRecord } from '../../engine/core/bootFailures';
import { BOOT_STEP_LIMIT_MS } from '../../engine/core/bootWatch';
import { withTimeout } from '../../utils/withTimeout';

export interface BootFailureNote {
  line: string;
  details: string[];
}

// Undefined when every step worked, and also when the storage does not answer in time: the diagnosis must not hang on
// it.
export async function bootFailureNote(): Promise<BootFailureNote | undefined> {
  try {
    const rec = await withTimeout(MetaRepo.get<BootFailureRecord>(BOOT_FAILURES_KEY), BOOT_STEP_LIMIT_MS);
    const line = bootFailureLine(rec);
    return line ? { line, details: bootFailureDetails(rec) } : undefined;
  } catch {
    return undefined;
  }
}
