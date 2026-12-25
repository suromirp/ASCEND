// The counted or custom sport of a log. An older loose training names its sport only in the templateId of the derived
// template (`sport_<id>`, `sport_custom_<type>`), with type cardio, and would otherwise count as running. This only
// reads: the log is never rewritten.

import { COUNTED_SPORTS, type CountedSportId } from '../../data/sports';
import type { SessionLog } from '../../models/training';

export interface LogCountedSport {
  countedSport?: CountedSportId;
  customSport?: string;
}

type SportFields = Pick<SessionLog, 'type'> & {
  templateId?: string;
  sport?: SessionLog['sport'];
  countedSport?: SessionLog['countedSport'];
  customSport?: string;
};

const PREFIX = 'sport_';
const CUSTOM = /^custom_[a-z0-9]+(?:_[a-z0-9]+)*$/;
const COUNTED_IDS = new Set<string>(COUNTED_SPORTS.map((s) => s.id));

// The field of the log itself goes first. Otherwise only a cardio log without a sport of its own, whose templateId
// names a known or custom sport.
export function sportOfLog(log: SportFields): LogCountedSport {
  if (log.countedSport) return { countedSport: log.countedSport };
  if (log.customSport) return { customSport: log.customSport };
  if (log.type !== 'cardio' || log.sport || !log.templateId?.startsWith(PREFIX)) return {};
  const rest = log.templateId.slice(PREFIX.length);
  if (COUNTED_IDS.has(rest)) return { countedSport: rest as CountedSportId };
  if (CUSTOM.test(rest)) return { customSport: rest };
  return {};
}
