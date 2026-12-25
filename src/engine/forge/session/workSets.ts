/**
 * A warm-up set is stored but never counts as work. A set without `kind` is a work set, so that a log from before the
 * field still counts.
 */

import type { SetLog } from '../../../models/sessionMeasures';

export const isWorkSet = (set: SetLog): boolean => set.kind !== 'warmup';
