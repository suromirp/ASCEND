// A recent run fetches its kilometres and series when its sheet opens. An older run without kilometres never does so by
// itself: it gets a button, one run per tap, never everything at once. An older run that has its kilometres keeps its
// upkeep on opening (the series, a correction at the source).

import type { SessionLog } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { isUsableRunDetail } from '../running/detail/buildRunDetail';
import { isWalkOrTripLog, logSport } from '../history/sports';

export const AUTO_DETAIL_DAYS = 14;

export type DetailFetchMode = 'none' | 'auto' | 'button';

export function detailFetchMode(log: Pick<SessionLog, 'externalId' | 'trim' | 'runDetail' | 'completedDate' | 'type' | 'sport' | 'cardioData' | 'outdoorData'>, today: string): DetailFetchMode {
  if (!log.externalId || log.trim) return 'none';
  if (logSport(log) !== 'running' && !isWalkOrTripLog(log)) return 'none';
  if (daysBetween(log.completedDate, today) <= AUTO_DETAIL_DAYS) return 'auto';
  if (isUsableRunDetail(log.runDetail)) return 'auto';
  return 'button';
}
