// Whether the plan fits your week: on which weekday does your training drop out clearly more often than on the other
// days, over the last eight weeks. The thresholds are an assumption of our own and not sport science. Dropped out means
// skipped, missed, or moved to another day by you. It gives only a sentence: changing the shape of the week goes
// through a proposal with Akkoord.

import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, isoWeekday } from '../../utils/dates';

export const PATTERN_WEEKS = 8;
const MIN_OCCASIONS = 6;
const MIN_MISSED = 4;
const MIN_SHARE = 0.5;
const MIN_GAP = 0.3;

const DAY_NAME = ['', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
const COUNT_WORD = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf'];
const word = (n: number) => COUNT_WORD[n] ?? String(n);

export interface WeekdayPattern {
  // 1 (Monday) to 7 (Sunday).
  weekday: number;
  occasions: number;
  missed: number;
  text: string;
}

export interface WeekdayPatternInput {
  today: string;
  planned: readonly PlannedSession[];
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  // Days that do not count: free days, holidays, treks and illness.
  excludedDays?: ReadonlySet<string>;
  // Trainings that merged into another one (`mergedGuestIds`), so they did not drop out.
  merged?: ReadonlySet<string>;
  // A rest day in the planning is no training.
  isRest?: (s: PlannedSession) => boolean;
}

export function weekdayPattern(input: WeekdayPatternInput): WeekdayPattern | undefined {
  const from = addDays(input.today, -PATTERN_WEEKS * 7);
  const done = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const occasions = new Array(8).fill(0);
  const missed = new Array(8).fill(0);
  for (const s of input.planned) {
    // The day it stood on, which is the old day for a training you moved.
    const movedAway = !!s.movedFromDate && s.movedFromDate !== s.scheduledDate && s.status === 'moved';
    const day = movedAway ? s.movedFromDate! : s.scheduledDate;
    if (s.status === 'optional' || day < from || day >= input.today || input.excludedDays?.has(day) || input.isRest?.(s) || input.merged?.has(s.id)) continue;
    const wd = isoWeekday(day);
    occasions[wd]++;
    const gone = !done.has(s.id) && (s.status === 'skipped' || s.scheduledDate < input.today);
    if (movedAway || gone) missed[wd]++;
  }
  const totalOcc = occasions.reduce((a, b) => a + b, 0);
  const totalMissed = missed.reduce((a, b) => a + b, 0);
  let best: WeekdayPattern | undefined;
  for (let wd = 1; wd <= 7; wd++) {
    if (occasions[wd] < MIN_OCCASIONS || missed[wd] < MIN_MISSED) continue;
    const share = missed[wd] / occasions[wd];
    const otherOcc = totalOcc - occasions[wd];
    const otherShare = otherOcc > 0 ? (totalMissed - missed[wd]) / otherOcc : 0;
    if (share < MIN_SHARE || share - otherShare < MIN_GAP) continue;
    if (best && missed[wd] / occasions[wd] <= best.missed / best.occasions) continue;
    best = {
      weekday: wd,
      occasions: occasions[wd],
      missed: missed[wd],
      text: `Op ${DAY_NAME[wd]} viel je training de laatste ${word(PATTERN_WEEKS)} weken ${word(missed[wd])} van de ${word(occasions[wd])} keer weg. Misschien past een andere dag beter in je week.`,
    };
  }
  return best;
}
