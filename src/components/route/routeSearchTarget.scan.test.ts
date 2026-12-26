import { describe, expect, it } from 'vitest';
import search from './search/useRouteSearch.ts?raw';
import run from './search/useSearchRun.ts?raw';
import mapPlace from '../today/briefing/MapPlace.tsx?raw';

// The whole folder, for what may be nowhere.
const searchParts = Object.entries(import.meta.glob<string>('./search/*.ts', { query: '?raw', import: 'default', eager: true }));

// A field a sentence needs must travel from the goal to the planner: useRouteSearch passes the
// target of searchTarget, never its own object with a few fields.
describe('useRouteSearch passes the whole goal to findRoutes', () => {
  it('the goal comes from searchTarget and goes unchanged to findRoutes', () => {
    expect(search).toMatch(/const target: RouteTarget = useMemo\(\(\) => searchTarget\(/);
    expect(search).toMatch(/useSearchRun\(\{[\s\S]*?lat, lon, [^\n]*, target, /);
    expect(run).toMatch(/findRoutes\(\{ lat, lon \}, target, \{/);
  });
  it('nowhere a stripped goal', () => {
    expect(searchParts.length).toBeGreaterThanOrEqual(5);
    for (const [file, text] of searchParts) {
      expect(text, file).not.toMatch(/findRoutes\([^,]+,\s*\{\s*distanceKm/);
      expect(text, file).not.toMatch(/\{\s*distanceKm,\s*ascentM\s*\}/);
    }
  });
});

describe('the Briefing judges the loop by what was searched', () => {
  it('takes the target of the model, with Langer and Korter, never the one of the training', () => {
    expect(mapPlace).toMatch(/pickedOutcome, target \} = model;/);
    expect(mapPlace).not.toContain('map.target');
  });
});
