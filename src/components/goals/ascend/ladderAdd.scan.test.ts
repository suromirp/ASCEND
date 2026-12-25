import { describe, expect, it } from 'vitest';

// Guards the proposal on the card "Calisthenics algemeen": only tokens, nothing below 12 px, the fixed words, "Liever
// niet" on the left and Akkoord on the right, one proposal at a time, and a time limit on every write. Vitest reads
// CSS as empty text, so the rule for `.mx-row-in` cannot be checked here.
const SOURCES = import.meta.glob<string>(['./LadderAddNotice.tsx', './useLadderAddProposal.ts', './GeneralStrengthCard.tsx', '../../../pages/Ascend.tsx'], { query: '?raw', import: 'default', eager: true });
const read = (f: string): string => SOURCES[f] ?? '';

describe('the proposal for a ladder on the card Calisthenics algemeen', () => {
  const notice = read('./LadderAddNotice.tsx');
  const hook = read('./useLadderAddProposal.ts');
  const card = read('./GeneralStrengthCard.tsx');
  const page = read('../../../pages/Ascend.tsx');

  it('reads the files', () => {
    for (const src of [notice, hook, card, page]) expect(src.length).toBeGreaterThan(100);
  });

  it('tokens only, nothing under 12 px, no capitals as style, no dash, no own animation', () => {
    for (const src of [notice, card]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
      expect(src).not.toMatch(/\buppercase\b/);
      expect(src).not.toMatch(/[–—]/);
      expect(src).not.toMatch(/animate-|transition-/);
    }
    expect(notice).toContain('mx-row-in');
  });

  it('Liever niet left, Akkoord right, with the primitives; Ongedaan maken after Akkoord', () => {
    expect(notice.indexOf('>Liever niet<')).toBeGreaterThan(-1);
    expect(notice.indexOf('>Liever niet<')).toBeLessThan(notice.indexOf('>Akkoord<'));
    expect(notice).toContain('<SecondaryButton');
    expect(notice).toContain('<TextButton tone="dim"');
    expect(notice).toContain('>Ongedaan maken<');
  });

  it('the view calculates nothing: the words and the decision come from the engine', () => {
    expect(notice).not.toMatch(/ladderAddProposals|updateSettings|useAppData/);
    expect(card).not.toMatch(/ladderAddProposals|updateSettings|useAppData/);
    expect(hook).toContain('ladderAddProposals(');
  });

  it('one proposal at a time (one mint accent), every save with a time limit, Liever niet per ladder', () => {
    expect(hook).toContain('[0] ?? null');
    expect(hook.match(/saveWithLimit\(/g)?.length).toBe(2);
    expect(hook).toContain('rememberLadderAddDecline(proposal.ladderId)');
    expect(hook).toContain('.stepProposal');
  });
});
