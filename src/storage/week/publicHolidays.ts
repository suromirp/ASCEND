// The public holidays on this device, under one key in the meta store and never in the backup, because they can always
// be fetched again. Fetched once per country and year, and from December also for the next year. A failed attempt is
// never stored as "no holidays": its outcome says so, and the next start tries again. Everything together has a limit
// of fifteen seconds and each request ten. It never throws.

import { MetaRepo } from '../core/database';
import { makePublicHolidaysAdapter, publicHolidaysAdapter, type FetchOptions } from '../../integrations/publicHolidays';
import type { DataSourceAdapter } from '../../integrations/types';
import { holidayYearsDue, type HolidayYear } from '../../engine/week/publicHolidays';
import type { PublicHoliday } from '../../models/publicHoliday';
import { todayISO } from '../../utils/dates';

export const HOLIDAYS_KEY = 'publicHolidays';
const HOLIDAYS_LIMIT_MS = 15_000;
const MAX_YEARS = 12;

type HolidayFailure = 'offline' | 'timeout' | 'failed';

interface HolidayStore {
  years: HolidayYear[];
}

export interface HolidayRefresh {
  // 'off': the setting is off and nothing was asked. 'ready': everything was already there. 'fetched': newly fetched.
  // 'failed': fetching failed, and `holidays` is what was already there.
  status: 'off' | 'ready' | 'fetched' | 'failed';
  failure?: HolidayFailure;
  holidays: PublicHoliday[];
}

const isHoliday = (h: unknown): h is PublicHoliday => {
  const x = h as PublicHoliday | null;
  return !!x && typeof x.date === 'string' && typeof x.name === 'string' && typeof x.country === 'string' && typeof x.source === 'string';
};

export async function readHolidayStore(): Promise<HolidayStore> {
  try {
    const raw = await MetaRepo.get<unknown>(HOLIDAYS_KEY);
    const r = raw as Partial<HolidayStore> | undefined;
    const years = Array.isArray(r?.years)
      ? r!.years.filter((y): y is HolidayYear => !!y && typeof y.country === 'string' && typeof y.year === 'number' && typeof y.fetchedAt === 'string' && Array.isArray(y.holidays))
        .map((y) => ({ ...y, holidays: y.holidays.filter(isHoliday) }))
      : [];
    return { years };
  } catch {
    return { years: [] };
  }
}

async function write(store: HolidayStore): Promise<void> {
  try {
    await MetaRepo.set(HOLIDAYS_KEY, store);
  } catch {
    // Not stored, so the next time asks again.
  }
}

const holidaysOf = (store: HolidayStore, country: string) => store.years.filter((y) => y.country === country).flatMap((y) => y.holidays).sort((a, b) => a.date.localeCompare(b.date));

function failureOf(err: unknown): HolidayFailure {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  if ((err as { name?: string } | null)?.name === 'AbortError' || (err as Error | null)?.message === 'timeout') return 'timeout';
  if (err instanceof TypeError) return 'offline';
  return 'failed';
}

/** What is already there, without asking. */
export async function readPublicHolidays(country: string): Promise<PublicHoliday[]> {
  return holidaysOf(await readHolidayStore(), country);
}

// One attempt at a time per country, so Week and Instellingen never ask the same thing twice.
const running = new Map<string, Promise<HolidayRefresh>>();

export interface RefreshOptions extends FetchOptions {
  enabled: boolean;
  // The source. Without it the default adapter, or one built with `fetchImpl` or `timeoutMs`.
  adapter?: DataSourceAdapter;
  country: string;
  today?: string;
  now?: Date;
  limitMs?: number;
}

export function refreshPublicHolidays(options: RefreshOptions): Promise<HolidayRefresh> {
  if (!options.enabled) return Promise.resolve({ status: 'off', holidays: [] });
  const key = options.country;
  const busy = running.get(key);
  if (busy) return busy;
  const work = refresh(options).finally(() => running.delete(key));
  running.set(key, work);
  return work;
}

async function refresh(options: RefreshOptions): Promise<HolidayRefresh> {
  const { country } = options;
  const today = options.today ?? todayISO();
  const now = options.now ?? new Date();
  const store = await readHolidayStore();
  const due = holidayYearsDue(store.years, country, today);
  if (due.length === 0) return { status: 'ready', holidays: holidaysOf(store, country) };
  const failed = async (kind: HolidayFailure): Promise<HolidayRefresh> => ({ status: 'failed', failure: kind, holidays: holidaysOf(await readHolidayStore(), country) });
  const adapter = options.adapter ?? (options.fetchImpl || options.timeoutMs !== undefined ? makePublicHolidaysAdapter({ fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs }) : publicHolidaysAdapter);
  const fetchYear = adapter.fetchPublicHolidays;
  if (!fetchYear) return failed('failed');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return failed('offline');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), options.limitMs ?? HOLIDAYS_LIMIT_MS); });
  try {
    const fetched = await Promise.race([
      Promise.all(due.map(async (year) => ({ country, year, fetchedAt: now.toISOString(), holidays: await fetchYear(year, country) }))),
      limit,
    ]);
    const latest = await readHolidayStore();
    const keepFrom = Number(today.slice(0, 4)) - 1;
    const years = [...fetched, ...latest.years.filter((y) => !fetched.some((f) => f.country === y.country && f.year === y.year))]
      .filter((y) => y.year >= keepFrom)
      .slice(0, MAX_YEARS);
    const next: HolidayStore = { years };
    await write(next);
    return { status: 'fetched', holidays: holidaysOf(next, country) };
  } catch (err) {
    return failed(failureOf(err));
  } finally {
    clearTimeout(timer);
  }
}
