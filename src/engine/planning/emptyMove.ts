import type { PlannedSession } from '../../models/training';

/** The row without a mark that it moved from the day it stands on. An older start step moved a training and the planning
 * run moved it back, which left that mark. */
export function withoutEmptyMove(s: PlannedSession): PlannedSession {
  if (s.status !== 'planned' || s.lock || s.movedFromDate !== s.scheduledDate) return s;
  const { movedFromDate: _mark, ...rest } = s;
  void _mark;
  return rest;
}
