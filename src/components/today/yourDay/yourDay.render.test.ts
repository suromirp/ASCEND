import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { YourDay, type YourDayEntry } from './DayRow';
import type { YourDayItem } from '../../../engine/today/yourDay';

// Rendered without a DOM, so only the first render. The rows are made up.
const entry = (kind: YourDayItem['kind'], word: string, extra: Partial<YourDayItem> = {}): YourDayEntry => ({
  key: `${kind}-${word}`, kind, word, done: false, ...extra,
  node: createElement('li', null, `rij ${word}`),
});
const render = (items: YourDayEntry[]) => renderToStaticMarkup(createElement(YourDay, { items }));
const rows = (html: string) => [...html.matchAll(/<li[ >]/g)].length;

describe('Je dag, rendered', () => {
  it('an empty day: no header and no card', () => {
    expect(render([])).toBe('');
  });

  it('training, stretching and weight: three rows, no Nog', () => {
    const html = render([entry('training', 'Mobiliteit'), entry('stretch', 'rekken'), entry('weight', 'gewicht')]);
    expect(html).toContain('Je dag');
    expect(rows(html)).toBe(3);
    expect(html).not.toContain('Nog ');
  });

  it('six things: three rows and Nog 3 with what is behind it, the pain spot question at the top', () => {
    const html = render([
      entry('training', 'Mobiliteit'), entry('stretch', 'rekken'), entry('weight', 'gewicht'),
      entry('journey', 'reis'), entry('training', 'Duurloop', { done: true }), entry('checkin', 'pijnplek', { pain: true }),
    ]);
    expect(rows(html)).toBe(4);
    expect(html).toContain('Nog 3');
    expect(html).toContain('Gewicht, reis, Duurloop');
    expect(html.indexOf('rij pijnplek')).toBeLessThan(html.indexOf('rij Mobiliteit'));
    expect(html).not.toContain('rij reis');
    // The row "Nog" opens a sheet that grows out of it.
    expect(html).toMatch(/data-sheet-from=""[^>]*>[\s\S]*Nog 3/);
  });

  it('no coloured word and no hex in the rows', () => {
    const html = render([entry('training', 'Mobiliteit'), entry('weight', 'gewicht')]);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  });
});
