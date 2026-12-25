import { describe, expect, it } from 'vitest';

// Only the planner writes TrainingPrescriptionsRepo (storage/planning/weeklyPrescriptionStep.ts): a prescription
// is derived from the planning and changes only with a proposal. This scan fails when another file writes the store
// `trainingPrescriptions` or the Repo.
const WRITERS = new Set([
  'src/storage/planning/weeklyPrescriptionStep.ts', // The planner.
  'src/storage/core/databaseRepos.ts', // The definition of the Repo.
  'src/storage/core/databaseSchema.ts', // Creates the store.
]);

const SOURCES = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const WRITE = /TrainingPrescriptionsRepo\s*\.\s*(?:put|delete|clear|add)\b|\.(?:put|add|delete|clear)\(\s*['"]trainingPrescriptions['"]|transaction\([^)]*['"]trainingPrescriptions['"]/;

describe('only the planner writes TrainingPrescriptionsRepo', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\.\//, 'src/'), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p));

  it('the planner really writes it (the scan sees it)', () => {
    const src = files.find(([p]) => p === 'src/storage/planning/weeklyPrescriptionStep.ts')?.[1] ?? '';
    expect(WRITE.test(src)).toBe(true);
  });

  it('no other file writes it', () => {
    const others = files.filter(([p, s]) => !WRITERS.has(p) && WRITE.test(s)).map(([p]) => p);
    expect(others).toEqual([]);
  });
});
