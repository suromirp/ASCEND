import { describe, expect, it } from 'vitest';

// Guards the card and the sheets of a skill: only tokens, nothing below 12 px, tap targets of 44 px, sentence case
// and no percentage. Vitest reads CSS as empty text, so the rule for `.mx-row-in` in "Rustig" cannot be checked here.
const SOURCES = import.meta.glob<string>(['./SkillGoalCard.tsx', './LadderRow.tsx', './LadderSheet.tsx', './SkillGoalSheet.tsx', './useSkillGoals.ts', '../../../pages/Ascend.tsx'], { query: '?raw', import: 'default', eager: true });
const read = (f: string): string => SOURCES[f] ?? '';

describe('the skill on the Ascend tab', () => {
  const card = read('./SkillGoalCard.tsx');
  const row = read('./LadderRow.tsx');
  const ladderSheet = read('./LadderSheet.tsx');
  const sheet = read('./SkillGoalSheet.tsx');
  const hook = read('./useSkillGoals.ts');
  const page = read('../../../pages/Ascend.tsx');

  it('reads the files', () => {
    for (const src of [card, row, ladderSheet, sheet, hook, page]) expect(src.length).toBeGreaterThan(100);
  });

  it('tokens only, nothing smaller than 12 px, no capitals as style', () => {
    for (const src of [card, row, ladderSheet, sheet]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/rgba?\(/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
      expect(src).not.toMatch(/\buppercase\b/);
    }
  });

  it('the card appears with mx-row-in (Rustig and Uit: the end state right away) and has no own animation', () => {
    expect(card).toContain('mx-row-in');
    expect(card).not.toMatch(/animate-/);
    expect(card).not.toMatch(/transition-/);
  });

  it('no percentage and no Ring or Meter: the staircase, the work and one line', () => {
    for (const src of [card, row, ladderSheet]) expect(src).not.toMatch(/\.percent\b|<Ring\b|<Meter\b|\}%|\d%/);
    expect(card).toContain('<LadderRow');
    // The work and the line are in the sheet of the ladder.
    expect(card).toContain('readiness.work');
    expect(card).toContain('readiness.line');
  });

  it('the choice of the ladder wraps over several lines (nine ladders do not fit in one strip)', () => {
    expect(sheet).toContain('<Chip');
    expect(sheet).toContain('flex-wrap');
    expect(sheet).not.toContain('<Segmented');
  });

  it('tap targets of at least 44 px: the steps in the sheet and the rows of the staircase', () => {
    expect(sheet).toContain('min-h-[52px]');
    expect(row).toContain('min-h-[56px]');
    expect(ladderSheet).toContain('min-h-[44px]');
    expect(ladderSheet).toContain('<TextButton tone="dim"');
  });

  it('adding and removing go through Akkoord, with the fixed words, and every write action has a time limit', () => {
    expect(page).toContain('primaryLabel="Akkoord"');
    expect(page).toContain('secondaryLabel="Liever niet"');
    expect(page).toContain('secondaryLabel="Annuleren"');
    expect(sheet).toContain('>Annuleren</TextButton>');
    expect(hook.match(/withTimeout\(/g)?.length).toBe(2);
    expect(page).toContain("'Dat lukte niet op tijd.'");
    expect(hook).toContain('reload()');
  });

  it('a skill never goes through the proposal of the planning', () => {
    const block = page.slice(page.indexOf('{skillProposal && ('), page.indexOf('{skillRemoving && ('));
    expect(block.length).toBeGreaterThan(100);
    expect(block).not.toContain('planHorizonChange');
    expect(block).not.toContain('horizon.propose');
  });
});
