// No imports here: engine/planning/substitutions.ts reads these factors, and anything more would close a cycle.

export type Ambition = 'rustig' | 'standaard' | 'stevig';

const AMBITION_FACTOR: Record<Ambition, { build: number; rest: number }> = {
  rustig: { build: 0.9, rest: 0.9 },
  standaard: { build: 1, rest: 1 },
  stevig: { build: 1.1, rest: 1.15 },
};

export function ambitionFactor(ambition: Ambition, restWeek: boolean): number {
  const f = AMBITION_FACTOR[ambition];
  return restWeek ? f.rest : f.build;
}
