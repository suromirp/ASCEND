// There is one definition of a wish. No file of the engine or the screens tests for the status 'paused' of a goal
// itself to steer the planning; the planning reads wishGoal.ts#steeringGoals. The files that still test it are below,
// each with its reason, and that list only gets shorter.
import { describe, expect, it } from 'vitest';

const RAW = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });

const LEFT: Record<string, { calls: number; why: string }> = {
  'engine/goals/wishGoal.ts': { calls: 1, why: 'de definitie zelf' },
  'engine/goals/blockGoalClosed.ts': { calls: 1, why: 'leest eerst steeringGoals; "actief of gepauzeerd" is daarna de rest van de regel' },
  'engine/planning/programLayout.ts': { calls: 1, why: 'closingEndDay leest eerst steeringGoals' },
  'engine/forge/muscles/mountainMuscles.ts': { calls: 1, why: 'plansHikes leest eerst steeringGoals' },
  'engine/goals/journeyAccess.ts': { calls: 1, why: 'sloot een gepauzeerd doel al uit, voor de rugzakreis' },
};

describe('a wish has one definition', () => {
  it('nobody checks for a paused goal themselves outside the list below', () => {
    const found: Record<string, number> = {};
    for (const [path, src] of Object.entries(RAW)) {
      const n = (src.match(/status\s*(===|!==)\s*'paused'/g) ?? []).length;
      if (n > 0) found[path.replace(/^\/src\//, '')] = n;
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(LEFT).map(([k, v]) => [k, v.calls])));
  });
});
