/**
 * A public holiday from an adapter. A fact about the calendar that can always be fetched again, so it stays on this
 * device and out of the backup.
 */
export interface PublicHoliday {
  /** ISO date. */
  date: string;
  /** In the language of the country, such as "Tweede Paasdag". */
  name: string;
  /** ISO 3166-1 alpha-2, such as "NL". */
  country: string;
  /** The adapter that delivered it, such as "nager-date". */
  source: string;
}
