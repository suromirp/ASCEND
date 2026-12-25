import { describe, expect, it } from 'vitest';
import modalitiesRaw from '../../../../data/modalities.ts?raw';
import blockWriteRaw from '../../../../storage/forge/strengthBlockWrite.ts?raw';
import replanRaw from '../../../../state/strengthAndReplan.ts?raw';
import coachRaw from '../../../../components/today/CoachCard.tsx?raw';
import adviceRaw from '../../../../components/today/FirstAdviceHost.tsx?raw';
import focusRaw from '../../../../components/forge/strengthBlock/BlockScreen.tsx?raw';
import goalCardRaw from '../../../../components/goals/ascend/GoalCard.tsx?raw';
import { draftPreview, draftTemplates } from '../strengthBlockDraft';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('small fixes', () => {
  it('modalities.ts has no dash in the text', () => {
    expect(code(modalitiesRaw)).not.toMatch(/[–—]/);
  });

  it('the button Bekijk names its subject', () => {
    expect(code(coachRaw)).not.toMatch(/'Bekijk'/);
    expect(code(adviceRaw)).not.toMatch(/>Bekijk</);
  });

  it('a group that says "meer past niet" never shows more sets than asked (no "11 van 10")', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          const { lines } = draftPreview({ aim: aim as never, days, layout: 'auto', minutes, weeks: 8, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } });
          for (const l of lines) if (l.short) expect(l.sets).toBeLessThanOrEqual(l.asked);
        }
      }
    }
  });

  it('a leaked ticket writes nothing: check() comes before every write action', () => {
    // Without these calls a released ticket still writes to StrengthProgramStrategiesRepo or SettingsRepo.
    expect((code(blockWriteRaw).match(/ticket\?\.check\(\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(code(replanRaw)).toMatch(/ticket\.check\(\);\n\s*await writeStrengthBlock\(.*ticket\)/);
    // The rows are written in one place, in one transaction, with the ticket of whoever calls it.
    expect(code(blockWriteRaw)).toMatch(/ticket\.check\(\);\n\s*const tx = db\.transaction\(/);
    expect(code(replanRaw)).not.toMatch(/PlannedSessionsRepo\.put\(|PlanChangeProposalsRepo\.put\(\{ \.\.\.proposal/);
    expect(code(replanRaw).match(/await writePlacement\([^)]*ticket(, now, move, \{[^)]*\})?\)/g)).toHaveLength(2);
    expect(code(replanRaw).match(/await writePlacement\([^)]*ticket, now, move, \{[^)]*\}\)/g)).toHaveLength(1);
  });

  // The owner asked for plain names: the ids differ (nextRevision), the names do not.
  it('an adjusted block gets new ids and keeps the plain names', () => {
    const draft = { aim: 'hypertrofie' as const, days: 3, layout: 'auto' as const, minutes: 60, weeks: 8, levels: {} };
    const week = draftPreview(draft).week;
    const first = draftTemplates({ draft, week, blockId: 'strength_a', existingIds: [] });
    const second = draftTemplates({ draft, week, blockId: 'strength_a', existingIds: first.map((t) => t.id) });
    const both = [...first, ...second];
    expect(new Set(both.map((t) => t.id)).size).toBe(both.length);
    expect(second.map((t) => t.name)).toEqual(first.map((t) => t.name));
    expect(first[0].name).toMatch(/ A$/);
  });

  it('the help of Nadruk is above the buttons, the name of a goal is not silently cut off', () => {
    const body = code(focusRaw);
    expect(body.indexOf('{FOCUS_EXPLAIN}')).toBeGreaterThan(-1);
    expect(body.indexOf('{FOCUS_EXPLAIN}')).toBeLessThan(body.indexOf("setLevel(g, 'meer')} />"));
    expect(code(goalCardRaw)).not.toMatch(/block truncate text-base/);
  });
});
