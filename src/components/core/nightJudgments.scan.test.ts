import { describe, expect, it } from 'vitest';

// A judgment that a night was not measured well is never read straight from the settings to calculate with, but
// always through `judgmentsInUse`, so that it counts nowhere when that question is switched off. A new file may join
// the list only when it follows this rule.
const sources = import.meta.glob(
  ['/src/{components,pages,state,engine,integrations}/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const ALLOWED = [
  // Writes the judgment.
  '/src/components/body/ShortNightAsk.tsx',
  // Passes the list of `judgmentsInUse` to the engine, under the name of the input field.
  '/src/components/planning/influence/useInfluenceEffects.ts',
  // The rule itself.
  '/src/engine/body/shortNight.ts',
  // The input field of the calculator; it gets the list from its caller.
  '/src/engine/planning/influenceEffects.ts',
];

describe('reading judgments about a night', () => {
  it('finds the files', () => {
    for (const file of [...ALLOWED, '/src/components/body/useIllnessSign.ts', '/src/engine/planning/influence.ts']) expect(Object.keys(sources), file).toContain(file);
    expect(Object.keys(sources).some((f) => f.startsWith('/src/integrations/'))).toBe(true);
  });

  it('nightJudgments is only in the allowed files', () => {
    const found = Object.entries(sources).filter(([, text]) => /\bnightJudgments\b/.test(text)).map(([file]) => file).sort();
    expect(found).toEqual([...ALLOWED].sort());
  });

  it('no file outside the writing sheet and the rule itself reads settings.nightJudgments itself', () => {
    const direct = Object.entries(sources).filter(([file, text]) => file !== '/src/components/body/ShortNightAsk.tsx' && file !== '/src/engine/body/shortNight.ts' && /settings\.nightJudgments/.test(text)).map(([file]) => file);
    expect(direct).toEqual([]);
  });

  it('whoever needs a judgment asks judgmentsInUse for it', () => {
    for (const file of ['/src/components/integrations/useWellness.ts', '/src/components/body/useIllnessSign.ts', '/src/components/planning/influence/useInfluence.ts', '/src/components/planning/influence/useInfluenceEffects.ts']) {
      expect(sources[file], file).toContain('judgmentsInUse(settings)');
    }
  });
});
