// Guards for the Krachtblok page: no technical words of the engine in the texts, and writing
// only through acceptStrengthBlock.
import { describe, expect, it } from 'vitest';

// The page itself has texts too (loading, strength off), so it is read as well.
const RAW = import.meta.glob<string>(['./*.tsx', './useWizard.ts', '../../../pages/StrengthBlockPage.tsx', '../../../text/strengthBlock/nl.ts'], { query: '?raw', import: 'default', eager: true });
const SRC: Record<string, string> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.replace(/^(\.\.\/)*\.?\/?/, ''), v]));
const files = Object.keys(SRC).filter((f) => !f.includes('.test.'));
const text = (f: string): string => SRC[f] ?? '';

describe('Krachtblok page, guards', () => {
  it('user text without jargon', () => {
    const banned = /\b(schema|split|indeling|strategie|prioriteit|programma|punten)\b/i;
    for (const f of files) {
      // Only quoted text or text between tags that a person reads, no code names or comments.
      const strings = text(f)
        .split('\n')
        .filter((l) => !/^\s*(\/\/|import|\*)/.test(l))
        .flatMap((l) => l.match(/'[^']{12,}'|`[^`]{12,}`|>[^<>{}]{12,}</g) ?? [])
        .filter((s) => /\s/.test(s));
      for (const s of strings) expect(s, `${f}: ${s}`).not.toMatch(banned);
    }
  });

  it('nothing writes to the storage except Akkoord through acceptStrengthBlock', () => {
    for (const f of files) {
      // The proposal on Klaar goes through applyStrengthPlacementToCommittedRange.
      if (f === 'DoneStep.tsx') continue;
      expect(text(f), f).not.toMatch(/updateSettings\(|activateStrengthProgram\(|\.put\(/);
    }
    expect(text('useWizard.ts')).toMatch(/acceptStrengthBlock\(/);
  });

  it('the page itself is in the guards', () => {
    expect(files).toContain('pages/StrengthBlockPage.tsx');
    expect(text('pages/StrengthBlockPage.tsx')).toContain('Kracht staat uit in je planning.');
  });
});
