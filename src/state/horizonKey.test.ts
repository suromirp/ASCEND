import { it, expect, beforeEach, afterEach, vi } from 'vitest';
import { horizonKey } from './planningSync';
import { SettingsRepo, wipeAllData, type AppSettings } from '../storage/core/database';

// The key decides whether the planning run happens. A setting that the run reads and the key misses leaves the change
// undone until the next day.

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T08:00:00'));
  await wipeAllData();
});
afterEach(() => vi.useRealTimers());

const CHANGES: Partial<AppSettings>[] = [
  { direction: 'maintain' }, { directionStart: '2026-12-21' }, { waves: { length: 3 } }, { weekBudget: { strength: 3 } },
  { weekShape: { days: { tpl_easy_run: 2 } } }, { strengthTraining: false }, { kindAmount: { easy: 'less' } },
  { sportHandling: { padel: { role: 'hard' } } }, { weekendBlock: false }, { hardSameDay: true }, { longRunThenLegs: true }, { testRest: 48 }, { beginnerStart: 'ja' },
] as unknown as Partial<AppSettings>[];

it.each(CHANGES.map((c) => [Object.keys(c)[0], c] as const))('a change of %s runs the planning again', async (_name, change) => {
  const before = await horizonKey();
  expect(await horizonKey()).toBe(before);
  await SettingsRepo.set(change);
  expect(await horizonKey()).not.toBe(before);
});
