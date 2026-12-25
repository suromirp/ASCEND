// The disciplines that evidence from a log can match. `GoalRequirement.discipline` and `CapabilityKey.discipline`
// stay a plain string: a goal can carry another sport, which then does not count towards capability.

import type { SportId } from '../data/sports';

export type Discipline = SportId;
