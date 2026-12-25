import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WATCH_MODELS } from '../../../data/watchModels';
import { WatchFace } from './WatchFace';

const model = WATCH_MODELS.fr255;

const FILES = {
  ...import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../../pages/WatchFields.tsx', { query: '?raw', import: 'default', eager: true }),
};
// Vitest reads CSS as empty (`?raw` gives nothing), so the styles come from the file system. The name is composed
// because the project has no Node types.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const CSS = nodeFs.readFileSync(new URL('../../../index.css', import.meta.url), 'utf8');

describe('the drawing of the watch', () => {
  const html = (fields: string[], selected?: number) =>
    renderToStaticMarkup(createElement(WatchFace, { model, fields, page: 0, selected, onPick: () => {} }));

  it('every place has a real button with the label from the design', () => {
    const out = html(['heartRate', 'distance', 'timer']);
    expect(out).toContain('aria-label="Pagina 1, veld 1, Hartslag. Tik om te veranderen."');
    expect(out).toContain('aria-label="Pagina 1, veld 2, Afstand. Tik om te veranderen."');
    expect(out.match(/<button/g)).toHaveLength(3);
    expect(out.match(/min-width:44px/g)).toHaveLength(3);
  });

  it('the mint rim is only around the selected field', () => {
    expect(html(['heartRate', 'distance']).includes('var(--color-action)')).toBe(false);
    expect(html(['heartRate', 'distance'], 1).match(/var\(--color-action\)/g)).toHaveLength(1);
  });

  it('a meter draws bars instead of a number', () => {
    const meter = model.fields.find((f) => !f.sample)!;
    expect(html([meter.id])).toContain('<rect');
  });

  it('the drawing has the size and colours of the design', () => {
    const out = html(['heartRate']);
    expect(out).toContain('viewBox="0 0 288 288"');
    expect(out).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});

describe('the files of the data fields', () => {
  it('finds the files', () => {
    expect(Object.keys(FILES).length).toBeGreaterThanOrEqual(5);
  });

  it('no hex or rgba: only tokens', () => {
    for (const [file, src] of Object.entries(FILES)) {
      expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], file).toEqual([]);
    }
  });

  it('no dashes and no PrimaryButton', () => {
    for (const [file, src] of Object.entries(FILES)) {
      expect(/[–—]/.test(src), file).toBe(false);
      expect(src.includes('PrimaryButton'), file).toBe(false);
    }
  });

  it('every animation class exists and has a rule under Rustig and Uit', () => {
    for (const [file, src] of Object.entries(FILES)) {
      for (const m of src.matchAll(/\b(mx-(?!auto\b|\d)[a-z0-9-]+)\b/g)) {
        const name = m[1];
        expect(CSS.includes(`.${name}`), `${file} ${name}`).toBe(true);
        expect(CSS.includes(`html[data-motion='calm'] .${name}`), `${file} ${name} calm`).toBe(true);
      }
      // Components have no motion of their own: everything goes through the classes of index.css.
      expect(/\btransition\s*:|\banimation\s*:/.test(src), file).toBe(false);
    }
  });

  it('the page says what the design says', () => {
    const page = Object.entries(FILES).find(([f]) => f.endsWith('WatchFields.tsx'))![1];
    for (const text of [
      'Datavelden staan uit.',
      'Zet ze aan bij Instellingen.',
      'Naar Instellingen',
      'Voor deze training is er geen advies.',
      'Kies een soort die erop lijkt.',
      'Begin met een kopie van het advies',
      'Teruggezet.',
      'De cijfers zijn voorbeelden.',
      'Anders dan het advies',
    ]) {
      expect(page.includes(text), text).toBe(true);
    }
  });
});
