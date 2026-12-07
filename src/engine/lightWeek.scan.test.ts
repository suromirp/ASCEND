import { describe, expect, it } from 'vitest';
import { blockEndModel, lightAccepted, lightDeclined } from './blockEnd';
import type { StrengthSettings } from './strengthSettings';

// Krachtblok-wizard fase 5. De lichte week is een markering op een week die alleen Forge en Week per spier lezen.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const source = (path: string): string => {
  const hit = Object.entries(SOURCES).find(([p]) => p.endsWith(path));
  if (!hit) throw new Error(`niet gevonden: ${path}`);
  return hit[1];
};

// Alleen de tekst tussen aanhalingstekens, zonder commentaar.
const literals = (code: string): string[] =>
  code
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
    .match(/'[^'\n]*'|`[^`]*`/g) ?? [];

describe('de lichte week', () => {
  // E5.4: de planner plaatst in een lichte week dezelfde trainingen op dezelfde dagen, omdat hij de markering niet kent.
  it('E5.4: de planner leest de markering nooit', () => {
    for (const file of ['src/engine/strengthScheduling.ts', 'src/engine/programLayout.ts', 'src/engine/restWeek.ts']) {
      const code = source(file);
      expect(code, file).not.toMatch(/lightWeeks|lightPlanOn|lightWeekOn|from '\.\/lightWeek'/);
    }
  });

  // E5.7: Akkoord op de lichte week raakt alleen forgePlan in het krachtmodel, nooit een geplande sessie.
  it('E5.7: Akkoord en Liever niet veranderen alleen forgePlan', () => {
    const model: StrengthSettings = { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }] };
    const changed = (after: StrengthSettings) => Object.keys({ ...model, ...after }).filter((k) => JSON.stringify((model as Record<string, unknown>)[k]) !== JSON.stringify((after as Record<string, unknown>)[k]));
    expect(changed(lightAccepted(model, 'b', '2026-12-07', '2026-12-07T09:00:00.000Z'))).toEqual(['forgePlan']);
    expect(changed(lightDeclined(model, 'b', '2026-12-07'))).toEqual(['forgePlan']);
    expect(changed(blockEndModel({ model, oldId: 'a', newId: 'b', light: true, today: '2026-12-07', now: '2026-12-07T09:00:00.000Z' }))).toEqual(['forgePlan']);
    // De bestanden die het schrijven doen, raken de geplande sessies niet.
    for (const file of ['src/engine/lightWeek.ts', 'src/engine/blockEnd.ts', 'src/storage/blockEndWrite.ts']) {
      expect(source(file), file).not.toMatch(/PlannedSessionsRepo|plannedSessions/);
    }
  });

  // E5.8: het woord op het scherm is "lichte week", nooit deload of rustweek.
  it('E5.8: de teksten zeggen lichte week', () => {
    for (const file of ['src/engine/lightWeek.ts', 'src/engine/blockEnd.ts', 'src/components/forge/BlockEndProposal.tsx', 'src/components/forge/useBlockEnd.ts']) {
      for (const text of literals(source(file))) expect(text, file).not.toMatch(/deload|rustweek|rust week/i);
    }
    expect(source('src/engine/lightWeek.ts')).toMatch(/Lichte week\./);
  });
});
