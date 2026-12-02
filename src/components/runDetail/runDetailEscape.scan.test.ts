// I-231: Escape sluit het scherm Run in detail. useOverlayA11y klikt de bovenste `.fixed.inset-0`; dit scherm
// moest daarom op een klik op zijn eigen achtergrond sluiten, anders deed Escape niets.
import { describe, expect, it } from 'vitest';
import screen from './RunDetailScreen.tsx?raw';
import a11y from '../useOverlayA11y.ts?raw';

describe('Escape sluit Run in detail', () => {
  it('useOverlayA11y klikt de bovenste laag bij Escape', () => {
    expect(a11y).toMatch(/e\.key !== 'Escape'/);
    expect(a11y).toMatch(/top\.click\(\)/);
  });
  it('de achtergrond van het scherm is een laag en sluit op een klik op zichzelf', () => {
    expect(screen).toMatch(/className=\{`fixed inset-0 /);
    expect(screen).toMatch(/onClick=\{\(e\) => \{ if \(e\.target === e\.currentTarget\) requestClose\(\); \}\}/);
  });
});
