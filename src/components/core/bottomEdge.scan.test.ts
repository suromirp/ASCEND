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

  // A screen of its own has no sheet rule to lean on: without a bar its last line falls behind the buttons of the phone.
  it('every full screen keeps the bottom edge free', () => {
    // Where another part of the same screen does it, or the room below is always larger than the edge.
    const elsewhere = [
      'route/start/RouteStartScreen.tsx', // StartTray
      '/stage/Stage.tsx', // StageBar
      'forge/session/lock/ForgeLockScreen.tsx', // LockTraining
      'running/runDetail/RunDetailScreen.tsx', // 64 px below the last block
    ];
    const files = Object.entries(SOURCES)
      .filter(([path, src]) => path.endsWith('.tsx') && !src.includes('--edge-bottom') && !elsewhere.some((e) => path.endsWith(e)))
      .filter(([, src]) => src.split('\n').some((l) => /fixed inset-0/.test(l) && !/items-end|aria-label="Menu sluiten"|data-closing/.test(l)))
      .map(([path]) => path);
    expect(files).toEqual([]);
  });
});
