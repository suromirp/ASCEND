// Escape closes "Run in detail": useOverlayA11y clicks the top `.fixed.inset-0`, so the screen closes on a click
// on its own backdrop.
import { describe, expect, it } from 'vitest';
import screen from './RunDetailScreen.tsx?raw';
import a11y from '../../core/useOverlayA11y.ts?raw';

describe('Escape closes Run in detail', () => {
  it('useOverlayA11y clicks the top layer on Escape', () => {
    expect(a11y).toMatch(/e\.key !== 'Escape'/);
    expect(a11y).toMatch(/top\.click\(\)/);
  });
  it('the background of the screen is a layer and closes on a click on itself', () => {
    expect(screen).toMatch(/className=\{`fixed inset-0 /);
    expect(screen).toMatch(/onClick=\{\(e\) => \{ if \(e\.target === e\.currentTarget\) requestClose\(\); \}\}/);
  });
});
