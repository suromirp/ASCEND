import { describe, expect, it } from 'vitest';

// Alleen de planner schrijft TrainingPrescriptionsRepo (storage/weeklyPrescriptionStep.ts): een voorschrift is
// afgeleid van de planning en verandert alleen met een voorstel. Deze scan faalt als een ander bestand de
// opslag `trainingPrescriptions` of de Repo schrijft (I-289).
const WRITERS = new Set([
  'src/storage/weeklyPrescriptionStep.ts', // de planner
  'src/storage/databaseRepos.ts', // de definitie van de Repo
  'src/storage/databaseSchema.ts', // het aanmaken van de opslag
]);

const SOURCES = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const WRITE = /TrainingPrescriptionsRepo\s*\.\s*(?:put|delete|clear|add)\b|\.(?:put|add|delete|clear)\(\s*['"]trainingPrescriptions['"]|transaction\([^)]*['"]trainingPrescriptions['"]/;

describe('alleen de planner schrijft TrainingPrescriptionsRepo', () => {
  const files = Object.entries(SOURCES)
    .map(([p, s]) => [p.replace(/^\.\//, 'src/'), s] as const)
    .filter(([p]) => !/\.test\.tsx?$/.test(p));

  it('de planner schrijft hem echt (de scan ziet hem)', () => {
    const src = files.find(([p]) => p === 'src/storage/weeklyPrescriptionStep.ts')?.[1] ?? '';
    expect(WRITE.test(src)).toBe(true);
  });

  it('geen ander bestand schrijft hem', () => {
    const others = files.filter(([p, s]) => !WRITERS.has(p) && WRITE.test(s)).map(([p]) => p);
    expect(others).toEqual([]);
  });
});
