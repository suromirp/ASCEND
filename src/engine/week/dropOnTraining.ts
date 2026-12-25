// What dropping on a training in Week does. A swap is the advice, and it needs exactly one training on that day that
// may move. `together` puts the training next to it. The action sheet always offers Ruilen, whatever is chosen here.

import type { AppSettings } from '../../storage/core/database';

// A missing or unknown value means the advice.
export type DropOnTraining = NonNullable<AppSettings['dropOnTraining']>;
const DROP_ON_TRAINING_ADVICE: DropOnTraining = 'swap';

export function resolveDropOnTraining(s: Pick<AppSettings, 'dropOnTraining'> | undefined): DropOnTraining {
  return s?.dropOnTraining === 'together' ? 'together' : DROP_ON_TRAINING_ADVICE;
}
