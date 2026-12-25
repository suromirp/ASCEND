import { describe, expect, it } from 'vitest';
import { blockEndModel, lightAccepted, lightDeclined } from '../../planning/blockEnd';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

// The light week is a mark on a week that only Forge and "Week per spier" read.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const source = (path: string): string => {
  const hit = Object.entries(SOURCES).find(([p]) => p.endsWith(path));
  if (!hit) throw new Error(`niet gevonden: ${path}`);
  return hit[1];
};

// Only the text between quotes, without comments.
const literals = (code: string): string[] =>
  code
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
    .match(/'[^'\n]*'|`[^`]*`/g) ?? [];

describe('the light week', () => {
  // In a light week the planner puts the same trainings on the same days, because it does not know the mark.
  it('the planner never reads the mark', () => {
    for (const file of ['src/engine/forge/program/strengthScheduling.ts', 'src/engine/planning/programLayout.ts', 'src/engine/planning/programProgression.ts', 'src/engine/week/restWeek.ts']) {
      const code = source(file);
      expect(code, file).not.toMatch(/lightWeeks|lightPlanOn|lightWeekOn|from '[^']*\/lightWeek'/);
    }
  });

  // Akkoord on the light week touches only forgePlan in the strength settings, never a planned session.
  it('Akkoord and Liever niet change only forgePlan', () => {
    const model: StrengthSettings = { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }] };
    const changed = (after: StrengthSettings) => Object.keys({ ...model, ...after }).filter((k) => JSON.stringify((model as Record<string, unknown>)[k]) !== JSON.stringify((after as Record<string, unknown>)[k]));
    expect(changed(lightAccepted(model, 'b', '2026-12-07', '2026-12-07T09:00:00.000Z'))).toEqual(['forgePlan']);
    expect(changed(lightDeclined(model, 'b', '2026-12-07'))).toEqual(['forgePlan']);
    expect(changed(blockEndModel({ model, oldId: 'a', newId: 'b', light: true, start: '2026-12-07', today: '2026-12-07', now: '2026-12-07T09:00:00.000Z' }))).toEqual(['forgePlan']);
    // The files that do the writing do not touch the planned sessions.
    for (const file of ['src/engine/forge/program/lightWeek.ts', 'src/engine/planning/blockEnd.ts', 'src/storage/planning/blockEndWrite.ts']) {
      expect(source(file), file).not.toMatch(/PlannedSessionsRepo|plannedSessions/);
    }
  });

  // The word on the screen is "lichte week", never deload or "rustweek".
  it('the texts say lichte week', () => {
    for (const file of ['src/engine/forge/program/lightWeek.ts', 'src/engine/planning/blockEnd.ts', 'src/components/forge/program/BlockEndProposal.tsx', 'src/components/forge/program/useBlockEnd.ts']) {
      for (const text of literals(source(file))) expect(text, file).not.toMatch(/deload|rustweek|rust week/i);
    }
    expect(source('src/engine/forge/program/lightWeek.ts')).toMatch(/Lichte week\./);
  });
});
