// The days you train on, as you chose them. Every step that looks for a day reads them here, so no training is put on a
// day you switched off. What stands on such a day already stays: only you, or a proposal, moves it.

import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { SessionTemplate } from '../../models/training';
import { weekdayOf } from '../../utils/dates';
import type { IllnessEpisode } from '../../models/illness';
import { calmDays, isHeavySession, type CalmDays } from '../body/illness';

export type OpenDays = Pick<TrainingAvailability, 'allowedDays' | 'temporaryExceptions'> & { calm?: CalmDays };

/** The days you chose, and those that are too early for something heavy because you are or were ill. */
export const openDaysWith = (days: OpenDays | undefined, illness: IllnessEpisode[] | undefined, today: string): OpenDays =>
  ({ ...(days ?? { allowedDays: [], temporaryExceptions: [] }), calm: calmDays(illness, today) });

let current: OpenDays | undefined;

/** An allowed weekday, minus the exceptions. */
export function isDateAvailable(dateIso: string, availability: OpenDays): boolean {
  const exception = availability.temporaryExceptions.find((e) => e.date === dateIso);
  if (exception) return exception.available;
  return availability.allowedDays.includes(weekdayOf(dateIso));
}

/** As stored. Without a choice, or with no day left at all, every day is open. */
export function setOpenDays(availability: OpenDays | undefined): void {
  current = availability;
}

export const dayIsOpen = (dateIso: string): boolean => !current || current.allowedDays.length === 0 || isDateAvailable(dateIso, current);

/** While you are ill and just after it nothing heavy comes to a day (illness.ts#calmDays). */
export const tooEarlyFor = (dateIso: string, template: SessionTemplate | undefined): boolean =>
  !!current?.calm && dateIso >= current.calm.from && dateIso < current.calm.heavyFrom && !!template && isHeavySession(template);

/** Whether a step may put this training on this day. Every step that places one asks this, not `dayIsOpen`. */
export const dayTakes = (dateIso: string, template: SessionTemplate | undefined): boolean => dayIsOpen(dateIso) && !tooEarlyFor(dateIso, template);

/** For one synchronous call only, so no other reader sees the value. */
export function withOpenDays<T>(availability: OpenDays | undefined, fn: () => T): T {
  const saved = current;
  setOpenDays(availability);
  try {
    return fn();
  } finally {
    current = saved;
  }
}
