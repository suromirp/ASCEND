// The sheet "Waarom" opens above the log sheet and the moment, and Escape or back closes one layer at a time.
// The project tests without a DOM, so this checks the four things it rests on in the source.
import { describe, expect, it } from 'vitest';
import escapeSrc from '../core/useOverlayA11y.ts?raw';
import whySrc from './RunInsightSheet.tsx?raw';
import logSrc from '../history/LogDetailSheet.tsx?raw';
import momentSrc from '../history/CompletionMoment.tsx?raw';
import doneSrc from '../history/done/DoneMoment.tsx?raw';
import cardSrc from './MeaningCard.tsx?raw';

const z = (src: string, from = 0) => Number(/fixed inset-0 z-\[?(\d+)\]?/.exec(src.slice(from))?.[1]);

describe('the sheet Waarom above the log sheet and the moment', () => {
  it('is higher than the log sheet (z-50) and the moment (z-60)', () => {
    expect(z(whySrc)).toBe(70);
    expect(z(logSrc, logSrc.indexOf('<Portal>'))).toBe(50);
    expect(z(momentSrc, momentSrc.indexOf('<Portal>'))).toBe(60);
    expect(z(doneSrc, doneSrc.indexOf('<Portal>'))).toBe(60);
  });

  it('is a layer of its own: Portal, useSheetClose, sheetRef and SheetGrip', () => {
    expect(whySrc).toContain('<Portal>');
    expect(whySrc).toContain('useSheetClose(');
    expect(whySrc).toContain('ref={sheetRef}');
    expect(whySrc).toContain('<SheetGrip />');
    expect(whySrc).toMatch(/onClick=\{requestClose\}/);
  });

  it('is in the log sheet inside the panel that stops clicks, so a tap in Waarom does not close the log sheet', () => {
    const panel = logSrc.indexOf('ref={sheetRef}');
    const stop = logSrc.indexOf('onClick={(e) => e.stopPropagation()}', panel);
    const card = logSrc.indexOf('<MeaningCardView');
    expect(panel).toBeGreaterThan(-1);
    expect(stop).toBeGreaterThan(panel);
    expect(card).toBeGreaterThan(stop);
    expect(cardSrc).toContain('<RunInsightSheet');
  });

  it('Escape clicks only the top layer, the last in the DOM', () => {
    expect(escapeSrc).toContain('overlays().at(-1)');
    expect(escapeSrc).toContain('top.click()');
    // One layer per key: no loop over all layers.
    expect(escapeSrc.match(/\.click\(\)/g)).toHaveLength(1);
  });
});
