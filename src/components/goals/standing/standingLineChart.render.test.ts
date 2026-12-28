import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StandingLineChart, type ChartPoint } from './StandingLineChart';

// Rendered without a DOM, so only the first render, without a finger. The sliding itself is tested with
// standingChart.ts.

const points: ChartPoint[] = [
  { x: 0, value: 6 }, { x: 0.25, value: 3 }, { x: 0.5, value: 2 }, { x: 0.75, value: 4, dashed: true }, { x: 1, value: 5, dashed: true },
];
const under = (shown: number) => createElement('p', { 'data-under': shown }, `onder ${shown}`);
const render = (over: Partial<Parameters<typeof StandingLineChart>[0]> = {}) => renderToStaticMarkup(createElement(StandingLineChart, {
  points, min: 0, max: 20, top: 'low', rest: 2, axis: [{ at: 0, label: '29 okt' }, { at: 0.5, label: 'vandaag', strong: true }],
  label: (i: number) => `L${points[i].value}`, ariaLabel: 'Frisheid', valueText: (i: number) => `dag ${i}`,
  ...over,
}, under as never));

describe('StandingLineChart', () => {
  it('the label is at the fixed dot (today) and the line below belongs to that dot', () => {
    const html = render();
    expect(html).toMatch(/data-end-label="true"[^>]*>L2</);
    expect(html).toContain('aria-valuetext="dag 2"');
    expect(html).toContain('data-under="2"');
  });

  it('one line: solid up to today, dashed after, never a second line', () => {
    const html = render();
    const paths = html.match(/<path [^>]*>/g) ?? [];
    expect(paths).toHaveLength(2);
    expect(paths.filter((p) => p.includes('stroke-dasharray'))).toHaveLength(1);
    expect(paths.every((p) => p.includes('var(--color-progress)'))).toBe(true);
  });

  it('a long line label gets more room, and steps aside for the label of the last dot beside it', () => {
    const lastLeft = (html: string) => Math.max(...[...html.matchAll(/left:([\d.]+)%/g)].map((m) => Number(m[1])));
    const line = { value: 5, label: 'gewoonlijk' };
    expect(lastLeft(render({ lines: [{ ...line, wide: true }] }))).toBeLessThan(lastLeft(render({ lines: [line] })));
    const labelClass = (html: string) => /class="([^"]*)"[^>]*>gewoonlijk</.exec(html)?.[1] ?? '';
    expect(labelClass(render({ lines: [line] }))).toContain('-translate-y-1/2');
    expect(labelClass(render({ lines: [line], rest: 4 }))).toContain('translate-y-1.5');
    expect(labelClass(render({ lines: [{ ...line, value: 15 }], rest: 4 }))).toContain('-translate-y-1/2');
  });

  it('without dots only the chosen dot, with a rim in plain ink and no mint button', () => {
    const html = render({ dots: false });
    expect(html.match(/outline:2px solid var\(--color-ink\)/g)).toHaveLength(1);
    expect(html).not.toContain('--color-action');
  });

  it('the chart is one tap target of well over 44 px and lets you scroll up and down', () => {
    const html = render();
    expect(html).toMatch(/role="slider"[^>]*tabindex="0"|tabindex="0"[^>]*role="slider"/i);
    expect(html).toContain('height:120px');
    expect(html).toContain('touch-action:pan-y');
  });

  it('an open dot above this week for what is still planned', () => {
    const html = render({ points: [{ x: 0, value: 100 }, { x: 1, value: 224, ahead: 424 }], rest: 1, top: 'high', max: 500 });
    expect(html.match(/background:var\(--color-card\);border-color:var\(--color-ink-dim\)/g)).toHaveLength(1);
  });

  it('nothing to draw: no chart', () => {
    expect(render({ points: [] })).toBe('');
  });
});
