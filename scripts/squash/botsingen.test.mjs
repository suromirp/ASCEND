// Speelt een gebotste `git merge` na in een tijdelijke map en kijkt of scripts/squash/botsingen.mjs de vaste
// botsingen oplost en de rest ongemoeid laat. De twee commando's die de gegenereerde bestanden maken zijn hier
// kleine stand-ins, zodat de test niet de hele app draait.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRONNEN, FOTO, losBotsingenOp, voegBronnenSamen } from './botsingen.mjs';

const INDEX = 'docs/kennisindex/README.md';
const doc = (kern) => ({ onderwerpen: ['planning'], kern, stand: 'geldt' });
const bronnen = (docs) => `${JSON.stringify({ uitleg: 'u', onderwerpen: ['planning'], documenten: docs }, null, 1)}\n`;

let dir;
const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const schrijf = (pad, tekst) => {
  mkdirSync(join(dir, pad, '..'), { recursive: true });
  writeFileSync(join(dir, pad), tekst);
};
const lees = (pad) => readFileSync(join(dir, pad), 'utf8');
const commit = (tekst) => {
  g('add', '-A');
  g('commit', '-q', '-m', tekst);
};
const stubs = () => ({
  // De kennisindex telt de documenten in bronnen.json, zoals de echte die er een bestand van maakt.
  kennisindexCmd: ['node', '-e', `const fs=require('fs');const b=JSON.parse(fs.readFileSync('${BRONNEN}','utf8'));fs.writeFileSync('${INDEX}','documenten: '+Object.keys(b.documenten).join(',')+'\\n')`],
  fotoCmd: ['node', '-e', `require('fs').writeFileSync('${FOTO}','{"opnieuw":true}\\n')`],
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'botsingen-'));
  Object.assign(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' });
  g('init', '-q', '-b', 'main');
  schrijf(BRONNEN, bronnen({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b') }));
  schrijf(INDEX, 'documenten: docs/a.md,docs/b.md\n');
  schrijf(FOTO, '{"basis":1}\n');
  schrijf('src/andere.txt', 'basis\n');
  commit('basis');
  g('checkout', '-q', '-b', 'tak');
  schrijf(BRONNEN, bronnen({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b'), 'docs/c.md': doc('c van de tak') }));
  schrijf(INDEX, 'documenten: tak\n');
  schrijf(FOTO, '{"tak":1}\n');
  commit('tak');
  g('checkout', '-q', 'main');
  schrijf(BRONNEN, bronnen({ 'docs/a.md': doc('a'), 'docs/b.md': doc('b'), 'docs/d.md': doc('d van main') }));
  schrijf(INDEX, 'documenten: main\n');
  schrijf(FOTO, '{"main":1}\n');
  commit('main');
  g('checkout', '-q', 'tak');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

const merge = () => {
  try {
    g('merge', '--no-commit', '--no-ff', 'main');
  } catch {
    /* de botsing is de bedoeling */
  }
};

describe('botsingen oplossen', () => {
  it('botst echt als tekst, anders test dit niets', () => {
    merge();
    expect(lees(BRONNEN)).toContain('<<<<<<<');
  });

  it('houdt beide kanten van bronnen.json en maakt index en foto opnieuw', () => {
    merge();
    const r = losBotsingenOp({ root: dir, ...stubs() });
    expect(r.open).toEqual([]);
    expect(r.meldingen).toEqual([]);
    expect(r.opgelost.sort()).toEqual([BRONNEN, INDEX, FOTO].sort());
    const docs = JSON.parse(lees(BRONNEN)).documenten;
    expect(Object.keys(docs)).toEqual(['docs/a.md', 'docs/b.md', 'docs/d.md', 'docs/c.md']);
    expect(docs['docs/c.md'].kern).toBe('c van de tak');
    expect(lees(BRONNEN)).not.toContain('<<<<<<<');
    expect(lees(INDEX)).toBe('documenten: docs/a.md,docs/b.md,docs/d.md,docs/c.md\n');
    expect(lees(FOTO)).toBe('{"opnieuw":true}\n');
    expect(g('diff', '--name-only', '--diff-filter=U')).toBe('');
    g('commit', '-q', '-m', 'merge');
  });

  it('laat andere botsingen ongemoeid en meldt ze', () => {
    schrijf('src/andere.txt', 'tak\n');
    commit('tak raakt andere');
    g('checkout', '-q', 'main');
    schrijf('src/andere.txt', 'main\n');
    commit('main raakt andere');
    g('checkout', '-q', 'tak');
    merge();
    const r = losBotsingenOp({ root: dir, ...stubs() });
    expect(r.open).toEqual(['src/andere.txt']);
    expect(r.meldingen.join('\n')).toContain('src/andere.txt');
    expect(lees('src/andere.txt')).toContain('<<<<<<<');
    expect(r.opgelost).toContain(BRONNEN);
  });

  it('meldt een echte botsing in bronnen.json (zelfde regel verschillend) en laat het bestand staan', () => {
    g('checkout', '-q', 'main');
    schrijf(BRONNEN, bronnen({ 'docs/a.md': doc('a van main'), 'docs/b.md': doc('b'), 'docs/d.md': doc('d van main') }));
    commit('main past a aan');
    g('checkout', '-q', 'tak');
    schrijf(BRONNEN, bronnen({ 'docs/a.md': doc('a van tak'), 'docs/b.md': doc('b'), 'docs/c.md': doc('c van de tak') }));
    commit('tak past a aan');
    merge();
    const r = losBotsingenOp({ root: dir, ...stubs() });
    expect(r.opgelost).not.toContain(BRONNEN);
    expect(r.open).toContain(BRONNEN);
    expect(r.meldingen.join('\n')).toContain('docs/a.md');
    expect(lees(BRONNEN)).toContain('<<<<<<<');
  });

  it('meldt dat er geen merge loopt', () => {
    const r = losBotsingenOp({ root: dir, ...stubs() });
    expect(r.meldingen[0]).toMatch(/geen merge/);
    expect(existsSync(join(dir, '.git', 'MERGE_HEAD'))).toBe(false);
  });
});

describe('voegBronnenSamen', () => {
  it('neemt een regel die alleen de tak kent over en een regel die alleen main kent ook', () => {
    const b = { documenten: { x: 1 } };
    const r = voegBronnenSamen(b, { documenten: { x: 1, t: 2 } }, { documenten: { x: 1, m: 3 } });
    expect(r.botsingen).toEqual([]);
    expect(Object.keys(JSON.parse(r.tekst).documenten)).toEqual(['x', 'm', 't']);
  });

  it('neemt de kant die iets veranderde als de ander gelijk bleef', () => {
    const r = voegBronnenSamen({ documenten: { x: 1 } }, { documenten: { x: 2 } }, { documenten: { x: 1 } });
    expect(JSON.parse(r.tekst).documenten.x).toBe(2);
  });
});
