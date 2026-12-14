// Het slot op de ene definitie van een wens (I-427, docs/beslissingen/2026-12-14-wens-zonder-datum-stuurt-niets.md):
// geen engine- of schermbestand toetst zelf op status 'paused' van een doel om de planning te sturen. De planning leest
// engine/wishGoal.ts#steeringGoals. Wat nog zelf toetst staat hieronder met de reden; die lijst wordt alleen korter.
import { describe, expect, it } from 'vitest';

const RAW = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });

const LEFT: Record<string, { calls: number; why: string }> = {
  'engine/wishGoal.ts': { calls: 1, why: 'de definitie zelf' },
  'engine/blockGoalClosed.ts': { calls: 1, why: 'leest eerst steeringGoals; "actief of gepauzeerd" is daarna de rest van de regel' },
  'engine/programLayout.ts': { calls: 1, why: 'closingEndDay leest eerst steeringGoals' },
  'engine/mountainMuscles.ts': { calls: 1, why: 'plansHikes leest eerst steeringGoals' },
  'engine/journeyAccess.ts': { calls: 1, why: 'sloot een gepauzeerd doel al uit, voor de rugzakreis' },
};

describe('een wens heeft één definitie', () => {
  it('niemand toetst zelf op een gepauzeerd doel buiten de lijst hieronder', () => {
    const found: Record<string, number> = {};
    for (const [path, src] of Object.entries(RAW)) {
      const n = (src.match(/status\s*(===|!==)\s*'paused'/g) ?? []).length;
      if (n > 0) found[path.startsWith('./') ? `engine/${path.slice(2)}` : path.replace(/^\.\.\//, '')] = n;
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(LEFT).map(([k, v]) => [k, v.calls])));
  });
});
