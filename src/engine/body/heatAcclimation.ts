// Getting used to heat takes 1 to 2 weeks with trainings of 60 to 90 minutes in the warmth (Racinais 2015,
// consensus). This is advice in the last three weeks before a summer departure, not a training: the planning does not
// change.

import { daysBetween } from '../../utils/dates';

export const HEAT_ACCLIMATION_DAYS = 21;
const SUMMER_MONTHS = new Set([6, 7, 8, 9]);

export function isSummerDeparture(date: string): boolean {
  return SUMMER_MONTHS.has(Number(date.slice(5, 7)));
}

export function heatAcclimationLine(departure: string | undefined, today: string, on = true): string | undefined {
  if (!on || !departure || !isSummerDeparture(departure)) return undefined;
  const days = daysBetween(today, departure);
  if (days < 1 || days > HEAT_ACCLIMATION_DAYS) return undefined;
  return 'Je vertrekt in de zomer. In de laatste twee weken kunnen een paar trainingen in de warmte, van een uur tot anderhalf, je lichaam helpen wennen. Drink genoeg en houd het rustig.';
}
