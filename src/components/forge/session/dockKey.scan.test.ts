import { describe, expect, it } from 'vitest';

// The number pad must not mount again per field, or it closes and opens each time (the entrance animation, a step of
// the back button, and height 0). The key only follows the epoch.
const read = (name: string): string => Object.entries(SOURCES).find(([p]) => p.endsWith(`/${name}`))?.[1] ?? '';
const SOURCES = import.meta.glob<string>('../{session,program,muscles,exercises}/**/*.tsx', { query: '?raw', import: 'default', eager: true });

describe('InputDock in ForgeDock', () => {
  const src = read('ForgeDock.tsx');
  const at = src.indexOf('<InputDock');
  const tag = src.slice(at, src.indexOf('/>', at));

  it('has no key that contains the slot, the set or the field', () => {
    const key = /key=\{([^}]*)\}/.exec(tag)?.[1] ?? '';
    expect(key).not.toMatch(/dock\.(slot|rowId|field)/);
    expect(key).toBe('dockEpoch');
  });

  it('fields and block carry data-dock-keep', () => {
    const parts = read('parts.tsx');
    const dock = read('InputDock.tsx');
    expect(parts).toContain('data-dock-keep');
    expect(dock).toContain('data-dock-keep');
  });

  it('the strip with exercises is navigation and leaves the block open', () => {
    expect(read('ForgeStrip.tsx')).toContain('data-dock-keep');
  });
});
