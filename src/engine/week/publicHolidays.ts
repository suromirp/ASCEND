// A public holiday inside the horizon of the planning gives a proposal to make it a free day. This file only picks the
// holiday and the words. Akkoord takes the same road as adding a free day yourself, and Liever niet counts for that one
// holiday.

import type { LeavePeriod } from '../../models/leave';
import type { PublicHoliday } from '../../models/publicHoliday';
import { weekdayLongNL, weekdayInTextNL } from '../../utils/dates';
import { coreText } from '../../text/core';

/** The Netherlands is the advice. */
export const HOLIDAY_COUNTRIES = [
  { value: 'NL', label: 'Nederland' },
  { value: 'BE', label: 'België' },
  { value: 'DE', label: 'Duitsland' },
  { value: 'LU', label: 'Luxemburg' },
  { value: 'FR', label: 'Frankrijk' },
  { value: 'GB', label: 'Verenigd Koninkrijk' },
  { value: 'AT', label: 'Oostenrijk' },
  { value: 'CH', label: 'Zwitserland' },
  { value: 'IT', label: 'Italië' },
  { value: 'ES', label: 'Spanje' },
] as const;
export type HolidayCountry = (typeof HOLIDAY_COUNTRIES)[number]['value'];
export const HOLIDAY_COUNTRY_ADVICE: HolidayCountry = 'NL';

/** A backup can come from an older or damaged version, so an unknown value gives the advice. */
export function resolveHolidayCountry(raw: unknown): HolidayCountry {
  return HOLIDAY_COUNTRIES.find((c) => c.value === raw)?.value ?? HOLIDAY_COUNTRY_ADVICE;
}
export const holidayCountryLabel = (code: string): string => HOLIDAY_COUNTRIES.find((c) => c.value === code)?.label ?? code;

/** On by default; only an explicit false turns it off. */
export const resolveHolidayOffers = (raw: unknown): boolean => raw !== false;

/** What the device keeps per country and year. */
export interface HolidayYear {
  country: string;
  year: number;
  fetchedAt: string;
  holidays: PublicHoliday[];
}

/**
 * Once per year per country. From December on also the next year, so the holidays around New Year are there in
 * time.
 */
export function holidayYearsFor(today: string): number[] {
  const year = Number(today.slice(0, 4));
  return today.slice(5, 7) === '12' ? [year, year + 1] : [year];
}

export function holidayYearsDue(cache: readonly HolidayYear[], country: string, today: string): number[] {
  return holidayYearsFor(today).filter((year) => !cache.some((c) => c.country === country && c.year === year));
}

/** The last day on which something is planned. Without a planning there is no proposal. */
export function planHorizonEnd(sessions: readonly { scheduledDate: string }[]): string | undefined {
  let end: string | undefined;
  for (const s of sessions) if (!end || s.scheduledDate > end) end = s.scheduledDate;
  return end;
}

export interface HolidayOffer {
  // One id per holiday (country and date), so Liever niet holds back only that holiday.
  id: string;
  date: string;
  name: string;
  country: string;
}

export const holidayOfferId = (h: Pick<PublicHoliday, 'country' | 'date'>): string => `feestdag:${h.country}:${h.date}`;

const inPeriod = (date: string, periods: readonly LeavePeriod[]) => periods.some((p) => p.startDate <= date && p.endDate >= date);

export interface HolidayOfferInput {
  holidays: readonly PublicHoliday[];
  country: string;
  today: string;
  horizonEnd: string | undefined;
  // A day with a period of any kind gets no proposal.
  periods: readonly LeavePeriod[];
  declined: readonly string[];
  enabled: boolean;
}

/** The next holiday to propose, today included, one at a time. */
export function holidayOffer(input: HolidayOfferInput): HolidayOffer | undefined {
  if (!input.enabled || !input.horizonEnd) return undefined;
  const declined = new Set(input.declined);
  const next = [...input.holidays]
    .filter((h) => h.country === input.country && h.date >= input.today && h.date <= input.horizonEnd!)
    .filter((h) => !inPeriod(h.date, input.periods) && !declined.has(holidayOfferId(h)))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return next ? { id: holidayOfferId(next), date: next.date, name: next.name, country: next.country } : undefined;
}

/** The free day that Akkoord stores: exactly what you would add yourself, with the name as the note. */
export function holidayPeriod(offer: HolidayOffer, id: string): LeavePeriod {
  return { id, kind: 'free_days', startDate: offer.date, endDate: offer.date, note: offer.name };
}

const capital = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const yearOf = (date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`);

/** For example "Maandag 6 april is Tweede Paasdag. Zet hem als vrije dag?" */
export function holidayOfferTitle(offer: Pick<HolidayOffer, 'date' | 'name'>, today: string): string {
  const day = `${capital(weekdayLongNL(offer.date))} ${Number(offer.date.slice(8, 10))} ${coreText.months[Number(offer.date.slice(5, 7)) - 1]}${yearOf(offer.date, today)}`;
  return `${day} is ${offer.name}. Zet hem als vrije dag?`;
}

/** What happens then, in small text below the question. */
export const HOLIDAY_OFFER_LINE = 'Een vrije dag haalt geen training weg. Past het in je week, dan kan er een lange wandeling komen. Hieronder zie je wat er verandert.';
export const HOLIDAY_OFFER_EMPTY = 'Je planning hoeft niet te veranderen. Met Akkoord staat de feestdag als vrije dag bij je periodes en houden voorstellen er rekening mee.';

/** The row in Week below the days, for example "Tweede Paasdag · ma 6 apr". */
export function holidayRow(offer: Pick<HolidayOffer, 'date' | 'name'>, today: string): { title: string; sub: string } {
  const day = `${weekdayInTextNL(offer.date)} ${Number(offer.date.slice(8, 10))} ${coreText.monthsShort[Number(offer.date.slice(5, 7)) - 1]}${yearOf(offer.date, today)}`;
  return { title: `${offer.name} · ${day}`, sub: 'Als vrije dag zetten?' };
}

/** The names of holidays on days without a period. A holiday that became a free day already shows as a period. */
export function quietHolidays(input: { holidays: readonly PublicHoliday[]; country: string; periods: readonly LeavePeriod[]; enabled: boolean }): Map<string, string> {
  const out = new Map<string, string>();
  if (!input.enabled) return out;
  for (const h of input.holidays) if (h.country === input.country && !inPeriod(h.date, input.periods)) out.set(h.date, h.name);
  return out;
}

/** The outcome of fetching. A failed attempt is never silent, and turned off gives no line. */
export interface HolidayOutcome {
  status: 'off' | 'ready' | 'fetched' | 'failed';
  failure?: 'offline' | 'timeout' | 'failed';
  holidays: readonly unknown[];
}

export function holidayStatusLine(r: HolidayOutcome, country: string, busy = false): string | undefined {
  if (r.status === 'off') return undefined;
  const land = holidayCountryLabel(country);
  if (r.status === 'failed') {
    const why = r.failure === 'offline' ? 'lukte niet zonder verbinding' : r.failure === 'timeout' ? 'duurde te lang' : 'lukte niet';
    return `Feestdagen ophalen ${why}. Bij de volgende keer openen probeert ASCEND het opnieuw.`;
  }
  if (busy && r.holidays.length === 0) return `Feestdagen van ${land} ophalen.`;
  return r.holidays.length > 0 ? `De feestdagen van ${land} staan op dit toestel.` : `Nog geen feestdagen van ${land} op dit toestel.`;
}

/** The sheet with your periods only shows a line when fetching failed. */
export const holidayFailureLine = (r: HolidayOutcome, country: string): string | undefined => (r.status === 'failed' ? holidayStatusLine(r, country) : undefined);
