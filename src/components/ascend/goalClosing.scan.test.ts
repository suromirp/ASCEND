import { describe, expect, it } from 'vitest';

// Bewaakt het afsluitblad (docs/ontwerp/Doel afsluiten 2026-12-03.md): alleen tokens, niets onder 12 px, geen eigen
// Nederlandse tekst in de weergave (alles uit GOAL_CLOSING_TEXT), Akkoord als enig mint accent, en het afsluiten gaat
// als voorstel door planGoalChange met Akkoord; Liever niet wordt bewaard als antwoord op het advies.
const SOURCES = import.meta.glob<string>(['./GoalClosingSheet.tsx', './useGoalClosing.tsx', '../GoalClosingLine.tsx'], { query: '?raw', import: 'default', eager: true });
const read = (f: string): string => SOURCES[f] ?? '';

describe('het afsluitblad van een doel', () => {
  const sheet = read('./GoalClosingSheet.tsx');
  const hook = read('./useGoalClosing.tsx');
  const line = read('../GoalClosingLine.tsx');
  const code = (src: string) => src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

  it('leest de bestanden', () => {
    for (const src of [sheet, hook, line]) expect(src.length).toBeGreaterThan(100);
  });

  it('alleen tokens, niets onder 12 px, geen hoofdletters als stijl, geen gedachtestreepje', () => {
    for (const src of [sheet, hook, line]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
      expect(src).not.toMatch(/\buppercase\b/);
      expect(src).not.toMatch(/[–—]/);
    }
  });

  it('geen eigen tekst in de weergave: geen losse woorden tussen tags of in quotes met een hoofdletter', () => {
    for (const src of [sheet, line]) {
      expect(code(src)).not.toMatch(/>\s*[A-Z][a-z]+[^<{]*</);
      expect(code(src)).not.toMatch(/'[A-Z][a-z]+ [a-z]+[^']*'/);
    }
    expect(code(hook)).not.toMatch(/'[A-Z][a-z]+ [a-z]+[^']*'/);
  });

  it('het blad gaat door Sheet; Akkoord is de enige PrimaryButton, Liever niet een TextButton', () => {
    expect(sheet).toContain('<Sheet ');
    expect(sheet.match(/<PrimaryButton/g)?.length).toBe(1);
    expect(sheet).toContain('T.accept');
    expect(sheet).toContain('T.decline');
    expect(sheet.indexOf('<PrimaryButton')).toBeLessThan(sheet.indexOf('T.decline'));
  });

  it('afsluiten is een voorstel door planGoalChange; Liever niet wordt bewaard; de weergave rekent niets', () => {
    expect(hook).toContain('planGoalChange(g.id, { close:');
    expect(hook).toContain("respondToAdvice(closingAdvice(goal), 'declined')");
    expect(sheet).not.toMatch(/useAppData|planGoalChange|updateGoal|putGoal/);
    expect(line).not.toMatch(/planGoalChange|updateGoal|putGoal/);
  });
});
