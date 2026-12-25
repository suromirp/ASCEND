import { describe, it, expect } from 'vitest';
import { shouldRefetchSleep } from './sleepRefetch';

const base = { now: new Date(2026, 9, 22, 8, 30), linked: true, sleepOn: true, hasSleepToday: false, fetchedAt: new Date(2026, 9, 22, 7, 50).toISOString(), busy: false };

describe('shouldRefetchSleep', () => {
  it('fetches again in the morning when sleep is missing and the last round is more than 15 minutes ago', () => {
    expect(shouldRefetchSleep(base)).toBe(true);
    expect(shouldRefetchSleep({ ...base, fetchedAt: undefined })).toBe(true);
  });

  it('also waits 15 minutes after a failed round', () => {
    expect(shouldRefetchSleep({ ...base, lastAttemptAt: new Date(2026, 9, 22, 8, 25).toISOString() })).toBe(false);
    expect(shouldRefetchSleep({ ...base, lastAttemptAt: new Date(2026, 9, 22, 8, 10).toISOString() })).toBe(true);
  });

  it('waits within 15 minutes after the previous round', () => {
    expect(shouldRefetchSleep({ ...base, fetchedAt: new Date(2026, 9, 22, 8, 20).toISOString() })).toBe(false);
  });

  it('does nothing when the sleep is there, there is no watch, sleep is off or something is already running', () => {
    expect(shouldRefetchSleep({ ...base, hasSleepToday: true })).toBe(false);
    expect(shouldRefetchSleep({ ...base, linked: false })).toBe(false);
    expect(shouldRefetchSleep({ ...base, sleepOn: false })).toBe(false);
    expect(shouldRefetchSleep({ ...base, busy: true })).toBe(false);
  });

  it('does nothing from noon', () => {
    expect(shouldRefetchSleep({ ...base, now: new Date(2026, 9, 22, 12, 0) })).toBe(false);
  });
});
