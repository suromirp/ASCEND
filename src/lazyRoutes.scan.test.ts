import { describe, expect, it } from 'vitest';

// A lazy page shows the loading state (components/core/PageLoading.tsx), never `fallback={null}`: the app is never
// on an empty screen. This scan fails when a Suspense around routes gets `fallback={null}`, or a lazy chunk sits
// outside the routes without a reason below. Decision: 2026-10-22-quality-gate.md.
const NOT_A_ROUTE: Record<string, string> = {
  ForgeSessionHost: 'Een overlay boven de pagina, geen pagina: tijdens het laden blijft de pagina eronder staan.',
  ForgeSettingsSheet: 'Een blad boven de training (I-34): tijdens het laden blijft de training eronder staan.',
  GuideScreen: 'Een overlay boven de pagina, geen pagina: tijdens het laden blijft de routeplanner eronder staan.',
};

const SOURCES = import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true });

describe('lazily loaded pages show a loading state', () => {
  const files = Object.entries(SOURCES).filter(([, src]) => /\blazy\(/.test(src));

  it('finds the lazily loaded pages in App.tsx', () => {
    expect(files.map(([f]) => f)).toContain('./App.tsx');
  });

  it('no Suspense with routes in it has fallback={null}', () => {
    const bad: string[] = [];
    for (const [file, src] of files) {
      for (const m of src.matchAll(/<Suspense\s+fallback=\{null\}\s*>([\s\S]*?)<\/Suspense>/g)) {
        if (/<Routes?\b/.test(m[1])) bad.push(file);
      }
    }
    expect(bad).toEqual([]);
  });

  it('every lazy chunk is a route, or is in the exceptions with a reason', () => {
    const outside: string[] = [];
    for (const [file, src] of files) {
      for (const m of src.matchAll(/const\s+(\w+)\s*=\s*lazy\(/g)) {
        const name = m[1];
        if (name in NOT_A_ROUTE) continue;
        if (!new RegExp(`<Route\\b[^>]*element=\\{<${name}\\b`).test(src)) outside.push(`${file} ${name}`);
      }
    }
    expect(outside).toEqual([]);
  });

  it('the routes are in a Suspense with the loading state', () => {
    const app = SOURCES['./App.tsx'];
    expect(app).toMatch(/<Suspense fallback=\{<PageLoading \/>\}>\s*<Routes>/);
  });
});
