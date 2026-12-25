import { expect, it } from 'vitest';
import { countOptions } from '../week/yourWeek';
import { knownAtStart } from './startPlanSettings';

// Made-up numbers: the preview of the start counts older runs as the plan does after Akkoord.
it('the start passes on where the heart rate numbers came from', () => {
  const stored = { heartRate: { lthr: 165 }, heartRateHistory: [
    { field: 'lthr' as const, value: 176, source: 'zelf' as const, changedOn: '2026-01-01' },
    { field: 'lthr' as const, value: 165, source: 'testloop' as const, changedOn: '2026-02-01', auto: true as const },
  ] };
  const { budget } = knownAtStart(stored, []);
  expect(countOptions(budget, [], undefined).hrOn?.('2026-01-20')?.lthr).toBe(176);
  expect(countOptions(stored, [], undefined).hrOn?.('2026-01-20')?.lthr).toBe(176);
});
