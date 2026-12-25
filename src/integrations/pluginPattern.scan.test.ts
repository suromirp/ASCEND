import { describe, expect, it } from 'vitest';

// A Capacitor plugin is a Proxy with a method `then`. A promise fulfilled with it (a `then` that returns the plugin, or
// an async function that does) hangs on a device. Keep the module in the promise and take the plugin after the await.
const SOURCES = import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true });
const files = Object.keys(SOURCES).filter((f) => !/\.test\.ts$/.test(f));

describe('plugins in src/integrations', () => {
  it('reads the folders too', () => {
    expect(files.some((f) => f.startsWith('./intervals/'))).toBe(true);
  });

  it('are never returned as the value of a promise', () => {
    const bad: string[] = [];
    for (const f of files) {
      const text = SOURCES[f];
      // A `then` that returns a member without calling it: the plugin itself becomes the value.
      if (/\.then\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\1\.\w+\s*\)/.test(text)) bad.push(`${f}: .then((m) => m.Plugin)`);
      if (/Promise<Plugin>/.test(text)) bad.push(`${f}: Promise<Plugin>`);
    }
    expect(bad).toEqual([]);
  });
});
