// Runs the cases of `everyGoalCases.ts`: replays each one and compares what the checks find with the faults that have a code.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GoalCase } from './everyGoalCases';
import { judge } from './goalReplayChecks';
import { replay, type Replay } from './goalReplayKit';

/** Replays every case; `also` is for what only this kind of goal has to show. */
export function everyGoal(title: string, cases: readonly GoalCase[], also?: (r: Replay & { name: string }) => void): void {
  describe(title, () => {
    beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); });
    afterAll(() => { vi.useRealTimers(); });
    it.each(cases.map((c) => [c.name, c] as const))('%s', async (_, c) => {
      const r = await replay(c);
      const found = judge(r, r.templates, c.level);
      const counts = Object.fromEntries(Object.entries(found).map(([check, lines]) => [check, lines.length]));
      const known: Record<string, number> = {};
      for (const [entry, count] of Object.entries(c.known)) {
        const [, check] = /^I-\d+ (.+)$/.exec(entry)!;
        known[check] = (known[check] ?? 0) + count;
      }
      expect(counts, `More than known: this plan got worse. Fewer: a fault is repaired, so take its line out of everyGoalCases.ts.\n${JSON.stringify(found, null, 2)}`).toEqual(known);
      also?.({ ...r, name: c.name });
    }, 180_000);
  });
}
