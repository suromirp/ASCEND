import { describe, expect, it } from 'vitest';
import timers from '../forge/session/ForgeTimers.tsx?raw';

// CSS comes in empty as ?raw in vitest, so it is read from disk.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('./settings.css', import.meta.url), 'utf8');

// The CSS rules that keep a row whole on a phone of 360 px. jsdom lays nothing out, so this measures nothing: whether text
// is really cut off, .claude/skills/lookout/kit/narrow.mjs looks at in a browser.
const rule = (selector: string) => new RegExp(`^${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`, 'gm');
const declarations = (selector: string) => [...css.matchAll(rule(selector))].map((m) => m[1]).join(' ');

describe('the rules of a settings row', () => {
  it('puts the value on a second line under the tag before it cuts it off', () => {
    expect(declarations('.st-row .v')).toContain('flex-wrap: wrap');
    expect(declarations('.st-row .v')).toContain('justify-content: flex-end');
  });
  it('never squeezes the title under its longest word, into the info button', () => {
    expect(declarations('.st-row.go')).toContain('grid-template-columns: minmax(min-content, 1fr) fit-content(46%) 16px');
  });
});

describe('the rest bar', () => {
  it('shows the whole name of the exercise', () => {
    const line = /<p className="([^"]*)"[^>]*>Rust · \{rest\.name\}<\/p>/.exec(timers)?.[1];
    expect(line).toBeDefined();
    expect(line).not.toContain('truncate');
  });
});
