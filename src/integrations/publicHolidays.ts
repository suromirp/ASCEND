// Official public holidays from Nager.Date, without a key and observed to allow any origin (CORS). Only a year and a
// country code go out. Only this file knows the shape of the answer; the rest of the app reads `PublicHoliday` with
// `source`.

import type { PublicHoliday } from '../models/publicHoliday';
import type { DataSourceAdapter } from './types';

const PUBLIC_HOLIDAYS_URL = 'https://date.nager.at/api/v3/PublicHolidays';
const PUBLIC_HOLIDAYS_SOURCE = 'nager-date';
const PUBLIC_HOLIDAYS_TIMEOUT_MS = 10_000;

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export const publicHolidaysUrl = (year: number, country: string) => `${PUBLIC_HOLIDAYS_URL}/${year}/${encodeURIComponent(country.toUpperCase())}`;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Only what holds in the whole country and is a real day off (kind Public): no day of one province or state, no bank or
 * school day.
 */
export function mapPublicHolidays(raw: unknown, country: string): PublicHoliday[] {
  if (!Array.isArray(raw)) throw new Error('Feestdagen: geen lijst');
  const code = country.toUpperCase();
  const out: PublicHoliday[] = [];
  for (const h of raw as Record<string, unknown>[]) {
    if (!h || typeof h !== 'object') continue;
    const date = typeof h.date === 'string' ? h.date.slice(0, 10) : '';
    const name = typeof h.localName === 'string' && h.localName.trim() ? h.localName.trim() : typeof h.name === 'string' ? h.name.trim() : '';
    if (!DATE.test(date) || !name) continue;
    if (h.global !== true) continue;
    const types = Array.isArray(h.types) ? h.types : typeof h.type === 'string' ? [h.type] : [];
    if (!types.includes('Public')) continue;
    if (out.some((o) => o.date === date)) continue;
    out.push({ date, name: name.slice(0, 60), country: code, source: PUBLIC_HOLIDAYS_SOURCE });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

// Throws on an error, a time-out or a broken answer; storage turns that into a visible outcome.
async function fetchPublicHolidays(year: number, country: string, options: FetchOptions = {}): Promise<PublicHoliday[]> {
  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? PUBLIC_HOLIDAYS_TIMEOUT_MS);
  try {
    const response = await doFetch(publicHolidaysUrl(year, country), { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`Feestdagen ${response.status}`);
    return mapPublicHolidays(await response.json(), country);
  } finally {
    clearTimeout(timer);
  }
}

/** There is nothing to link: this source is always there. `options` is for a test with a made-up fetch. */
export function makePublicHolidaysAdapter(options: FetchOptions = {}): DataSourceAdapter {
  return {
    id: PUBLIC_HOLIDAYS_SOURCE,
    label: 'Nager.Date',
    isConnected: () => true,
    fetchPublicHolidays: (year, country) => fetchPublicHolidays(year, country, options),
  };
}
export const publicHolidaysAdapter: DataSourceAdapter = makePublicHolidaysAdapter();
