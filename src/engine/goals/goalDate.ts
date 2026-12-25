// Half-typed years such as "0002" pass through a date field while you type, and a date like that would wipe out the
// planning. So a goal date must be real, not in the past and not implausibly far ahead.

export const GOAL_DATE_PAST_MESSAGE = 'Deze datum is al voorbij. Kies vandaag of een dag later.';
export const GOAL_DATE_INVALID_MESSAGE = 'Dit is geen geldige datum. Kies een dag in de kalender.';
export const GOAL_DATE_FAR_MESSAGE = 'Die datum ligt meer dan vijf jaar vooruit. Kijk het jaartal nog even na.';

const MAX_YEARS_AHEAD = 5;

function isRealDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const d = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

/**
 * The message when the chosen date is not possible. `unchanged` is the date the goal already had: a goal whose day
 * has passed stays editable as long as you do not choose that date yourself.
 */
export function goalDateProblem(date: string | undefined, today: string, unchanged?: string): string | undefined {
  if (!date) return undefined;
  if (unchanged !== undefined && date === unchanged) return undefined;
  if (!isRealDate(date)) return GOAL_DATE_INVALID_MESSAGE;
  if (date < today) return GOAL_DATE_PAST_MESSAGE;
  const limit = `${Number(today.slice(0, 4)) + MAX_YEARS_AHEAD}${today.slice(4)}`;
  if (date > limit) return GOAL_DATE_FAR_MESSAGE;
  return undefined;
}
