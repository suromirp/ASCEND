// I-34 stap 3 (Warden, Mag-punt): het blad Waarom opent boven het logblad en boven het moment, en Escape of de
// terugknop sluit één laag tegelijk: eerst Waarom, dan pas het logblad. Het project test zonder DOM; deze test
// bewaakt de vier dingen waar dat aan hangt, in de bronnen.
import { describe, expect, it } from 'vitest';
import escapeSrc from './useOverlayA11y.ts?raw';
import whySrc from './RunInsightSheet.tsx?raw';
import logSrc from './LogDetailSheet.tsx?raw';
import momentSrc from './CompletionMoment.tsx?raw';
import cardSrc from './MeaningCard.tsx?raw';

const z = (src: string, from = 0) => Number(/fixed inset-0 z-\[?(\d+)\]?/.exec(src.slice(from))?.[1]);

describe('het blad Waarom boven het logblad en het moment', () => {
  it('ligt hoger dan het logblad (z-50) en het moment (z-60)', () => {
    expect(z(whySrc)).toBe(70);
    expect(z(logSrc, logSrc.indexOf('<Portal>'))).toBe(50);
    expect(z(momentSrc, momentSrc.indexOf('<Portal>'))).toBe(60);
  });

  it('is een eigen laag: Portal, useSheetClose, sheetRef en SheetGrip', () => {
    expect(whySrc).toContain('<Portal>');
    expect(whySrc).toContain('useSheetClose(');
    expect(whySrc).toContain('ref={sheetRef}');
    expect(whySrc).toContain('<SheetGrip />');
    expect(whySrc).toMatch(/onClick=\{requestClose\}/);
  });

  it('staat in het logblad binnen het paneel dat klikken tegenhoudt, dus een tik in Waarom sluit het logblad niet', () => {
    const panel = logSrc.indexOf('ref={sheetRef}');
    const stop = logSrc.indexOf('onClick={(e) => e.stopPropagation()}', panel);
    const card = logSrc.indexOf('<MeaningCardView');
    expect(panel).toBeGreaterThan(-1);
    expect(stop).toBeGreaterThan(panel);
    expect(card).toBeGreaterThan(stop);
    expect(cardSrc).toContain('<RunInsightSheet');
  });

  it('Escape klikt alleen de bovenste laag, de laatste in de DOM', () => {
    expect(escapeSrc).toContain('overlays().at(-1)');
    expect(escapeSrc).toContain('top.click()');
    // Eén laag per toets: er staat geen lus die alle lagen langsgaat.
    expect(escapeSrc.match(/\.click\(\)/g)).toHaveLength(1);
  });
});
