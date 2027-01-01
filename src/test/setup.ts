// Vitest runs in plain Node without IndexedDB. Storage tests use the real idb repos, so fake-indexeddb/auto
// installs a global before any test file runs.
import 'fake-indexeddb/auto';
import { beforeEach, vi } from 'vitest';

// The made-up data of the tests lives in one year, and the app writes a date of another year with its year. A test
// that reads the real clock therefore breaks when the year turns. So the clock of every test file starts on this day.
// It keeps running: waits, time budgets and the order of two saves are measured as before. A test that sets its own
// clock (vi.useFakeTimers, vi.setSystemTime) still does, and gets this clock back with vi.useRealTimers().
const RealDate = Date;
const shift = new RealDate(2026, 11, 15, 12, 0, 0).getTime() - RealDate.now();
const ShiftedDate = new Proxy(RealDate, {
  construct: (target, args: unknown[]) => (args.length === 0 ? new target(target.now() + shift) : Reflect.construct(target, args)),
  apply: (target) => new target(target.now() + shift).toString(),
  get: (target, key) => (key === 'now' ? () => target.now() + shift : Reflect.get(target, key)),
});
const install = () => {
  // Vitest puts the real Date back after vi.setSystemTime without fake timers; then this clock returns here.
  if (!vi.isFakeTimers() && globalThis.Date === RealDate) globalThis.Date = ShiftedDate;
};
install();
beforeEach(install);
