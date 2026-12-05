// ASCEND: wachters voor de Krachtblok-pagina (fase 3). De teksten van de stappen noemen geen vakwoorden uit de motor,
// elke stap heeft een eigen adres en het schrijven gebeurt alleen via acceptKrachtblok.
import { describe, expect, it } from 'vitest';
import { WIZARD_STEPS, stepPath } from '../../engine/krachtblokWizard';

// De pagina zelf hoort erbij (Warden fase 3, punt 6): ook haar teksten (laden, kracht uit) worden gelezen.
const RAW = import.meta.glob<string>(['./*.tsx', './useWizard.ts', '../../pages/KrachtblokPage.tsx'], { query: '?raw', import: 'default', eager: true });
const SRC: Record<string, string> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.replace(/^(\.\.\/)*\.?\/?/, ''), v]));
const files = Object.keys(SRC).filter((f) => !f.includes('.test.'));
const text = (f: string): string => SRC[f] ?? '';

describe('Krachtblok-pagina, wachters', () => {
  it('gebruikerstekst zonder vakwoorden', () => {
    const banned = /\b(schema|split|indeling|strategie|prioriteit|programma|punten)\b/i;
    for (const f of files) {
      // Alleen tekst tussen aanhalingstekens of tags die een mens leest, geen codenamen of opmerkingen.
      const strings = text(f)
        .split('\n')
        .filter((l) => !/^\s*(\/\/|import|\*)/.test(l))
        .flatMap((l) => l.match(/'[^']{12,}'|`[^`]{12,}`|>[^<>{}]{12,}</g) ?? [])
        .filter((s) => /\s/.test(s));
      for (const s of strings) expect(s, `${f}: ${s}`).not.toMatch(banned);
    }
  });

  it('elke stap heeft een eigen adres onder /forge/krachtblok', () => {
    const paths = WIZARD_STEPS.map((s) => stepPath(s));
    expect(new Set(paths).size).toBe(WIZARD_STEPS.length);
    for (const p of paths) expect(p.startsWith('/forge/krachtblok/')).toBe(true);
  });

  it('niets schrijft naar de opslag behalve Akkoord via acceptKrachtblok', () => {
    for (const f of files) {
      if (f === 'DoneStep.tsx') continue; // het voorstel van Klaar loopt via applyStrengthPlacementToCommittedRange
      expect(text(f), f).not.toMatch(/updateSettings\(|activateStrengthProgram\(|\.put\(/);
    }
    expect(text('useWizard.ts')).toMatch(/acceptKrachtblok\(/);
  });

  it('de pagina zelf zit in de wachters', () => {
    expect(files).toContain('pages/KrachtblokPage.tsx');
    expect(text('pages/KrachtblokPage.tsx')).toContain('Kracht staat uit in je planning.');
  });
});
