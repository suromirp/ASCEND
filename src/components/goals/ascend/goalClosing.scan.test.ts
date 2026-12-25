import { describe, expect, it } from 'vitest';

// Guards the closing sheet: only tokens, nothing below 12 px, no Dutch text of its own (all from GOAL_CLOSING_TEXT),
// Akkoord as the only mint accent, closing as a proposal through planGoalChange, and "Liever niet" stored as an
// answer to the advice.
const SOURCES = import.meta.glob<string>(['./GoalClosingSheet.tsx', './useGoalClosing.tsx', '../GoalClosingLine.tsx'], { query: '?raw', import: 'default', eager: true });
const read = (f: string): string => SOURCES[f] ?? '';

describe('the closing sheet of a goal', () => {
  const sheet = read('./GoalClosingSheet.tsx');
  const hook = read('./useGoalClosing.tsx');
  const line = read('../GoalClosingLine.tsx');
  const code = (src: string) => src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

  it('reads the files', () => {
    for (const src of [sheet, hook, line]) expect(src.length).toBeGreaterThan(100);
  });

  it('tokens only, nothing under 12 px, no capitals as style, no dash', () => {
    for (const src of [sheet, hook, line]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
      expect(src).not.toMatch(/\buppercase\b/);
      expect(src).not.toMatch(/[–—]/);
    }
  });

  it('no own text in the view: no loose words between tags or in quotes with a capital letter', () => {
    for (const src of [sheet, line]) {
      expect(code(src)).not.toMatch(/>\s*[A-Z][a-z]+[^<{]*</);
      expect(code(src)).not.toMatch(/'[A-Z][a-z]+ [a-z]+[^']*'/);
    }
    expect(code(hook)).not.toMatch(/'[A-Z][a-z]+ [a-z]+[^']*'/);
  });

  it('the sheet goes through Sheet; Akkoord is the only PrimaryButton, Liever niet a TextButton', () => {
    expect(sheet).toContain('<Sheet ');
    expect(sheet.match(/<PrimaryButton/g)?.length).toBe(1);
    expect(sheet).toContain('T.accept');
    expect(sheet).toContain('T.decline');
    expect(sheet.indexOf('<PrimaryButton')).toBeLessThan(sheet.indexOf('T.decline'));
  });

  it('closing is a proposal through planGoalChange; Liever niet is kept; the view calculates nothing', () => {
    expect(hook).toContain('planGoalChange(g.id, { close:');
    expect(hook).toContain("respondToAdvice(closingAdvice(goal), 'declined')");
    expect(sheet).not.toMatch(/useAppData|planGoalChange|updateGoal|putGoal/);
    expect(line).not.toMatch(/planGoalChange|updateGoal|putGoal/);
  });
});
