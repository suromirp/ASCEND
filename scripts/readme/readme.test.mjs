// The README is the front page of the repository. This test fails when the app changes in a way the README
// has to follow: another tab, folder, command or file. Fix the README, then the list here.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync('README.md', 'utf8');
const commands = JSON.parse(readFileSync('package.json', 'utf8')).scripts;

// The tab in the app and the word the README uses for it.
const TABS = { Vandaag: 'Today', Week: 'Week', Stand: 'Stand', Ascend: 'Ascend', Logboek: 'Logbook' };
// Folders in src/ the README leaves out on purpose.
const NOT_NAMED = ['assets', 'data', 'models', 'test', 'utils'];

describe('README', () => {
  it('names every tab of the app', () => {
    const tabs = [...readFileSync('src/App.tsx', 'utf8').matchAll(/\{ to: '[^']+', icon: '[^']+', label: '([^']+)'/g)].map((m) => m[1]);
    expect(tabs).toEqual(Object.keys(TABS));
    for (const word of Object.values(TABS)) expect(readme).toContain(`**${word}`);
  });

  it('names every folder of the source code that holds a layer', () => {
    const folders = readdirSync('src', { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    expect(folders.filter((f) => !NOT_NAMED.includes(f) && !readme.includes(`src/${f}/`))).toEqual([]);
  });

  it('only shows commands and files that exist', () => {
    const run = [...readme.matchAll(/^npm run (\S+)/gm)].map((m) => m[1]);
    expect(run.filter((name) => !commands[name])).toEqual([]);
    const files = [...readme.matchAll(/(?:\]\(|src=")(?!http)([^)"#]+)/g)].map((m) => m[1]);
    expect(files.length).toBeGreaterThan(5);
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
  });

  it('has a repository description that GitHub accepts', () => {
    const text = readFileSync('.github/description.txt', 'utf8').trim();
    expect(text.length).toBeGreaterThan(40);
    expect(text.length).toBeLessThanOrEqual(350);
    expect(text).not.toContain('\n');
  });
});
