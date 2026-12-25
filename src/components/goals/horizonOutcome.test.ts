import { describe, expect, it } from 'vitest';
import type { HorizonPlan } from '../../storage/planning/horizonPlan';
import { outcomeNote } from './horizonOutcome';

const plan = (over: Partial<HorizonPlan>) => ({ input: {}, lengths: [], ...over }) as unknown as HorizonPlan;

describe('what is said after Akkoord', () => {
  it('never says that everything stayed when only the hikes got another length', () => {
    expect(outcomeNote(plan({}), 'unchanged')).toContain('blijven zoals ze was');
    expect(outcomeNote(plan({ hikes: 'Je bergtochten worden korter.' }), 'unchanged')).toContain('krijgen de lengte uit het voorstel');
  });
});
