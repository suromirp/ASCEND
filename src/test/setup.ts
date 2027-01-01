// Vitest runs in plain Node without IndexedDB. Storage tests use the real idb repos, so fake-indexeddb/auto
// installs a global before any test file runs.
import 'fake-indexeddb/auto';
import { beforeEach, vi } from 'vitest';

// The made-up data of the tests lives in one year, and the app writes a date of another year with its year. A test
// that reads the real clock therefore breaks when the year turns. Every test starts on this day unless it sets its
// own clock; only Date is replaced, timers stay real. A test that needs the real date calls vi.useRealTimers().
const TEST_DAY = new Date(2026, 11, 15, 12, 0, 0);
const pin = () => {
  // A clock a test set for itself (for example in beforeAll) stays. A test that moves the clock gives it back with
  // vi.useRealTimers(), also when it fails; the next test then starts on the fixed day again.
  if (vi.isFakeTimers()) return;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TEST_DAY);
};
// Also while a file is collected: a describe may work out a date before its first test runs.
pin();
beforeEach(pin);
