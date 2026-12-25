// "Je deed vandaag padel, 1 uur."

import { formatDateNL, weekdayLongNL } from '../../utils/dates';

// `sport` is the name of the sport or "iets nieuws"; `length` is the duration as text, or empty.
export function sportDidLine(sport: string, iso: string, today: string, length: string): string {
  const tail = length ? `, ${length}` : '';
  const when = iso === today ? `vandaag ${sport}` : `${sport} op ${weekdayLongNL(iso)} ${formatDateNL(iso)}`;
  return `Je deed ${when}${tail}.`;
}
