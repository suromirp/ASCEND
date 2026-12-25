import { describe, expect, it } from 'vitest';

// Everything fixed at the bottom uses one variable, --edge-bottom (src/index.css), and never
// env(safe-area-inset-bottom) alone: in the webview of the Android app that is sometimes 0, while Capacitor does pass
// the space as --safe-area-inset-bottom. Sheets get the bottom edge from one rule in index.css, which this test
// cannot see (vitest does not load the CSS as text).
const SOURCES = import.meta.glob<string>('../../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

describe('the bottom edge', () => {
  it('no file uses env(safe-area-inset-bottom) on its own', () => {
    const files = Object.entries(SOURCES)
      .filter(([path]) => !path.endsWith('bottomEdge.scan.test.ts'))
      .filter(([, src]) => src.includes('safe-area-inset-bottom'))
      .map(([path]) => path);
    expect(files).toEqual([]);
  });
});
