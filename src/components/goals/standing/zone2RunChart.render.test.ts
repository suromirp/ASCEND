import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Zone2RunChart } from './Zone2RunChart';
import { TrendLineChart } from '../../core/TrendLineChart';
import type { Zone2Chart, Zone2ChartDot } from '../../../engine/running/zone2Chart';

// Rendered without a DOM, with made-up runs.
const dot = (logId: string, x: number, paceSec: number, over: Partial<Zone2ChartDot> = {}): Zone2ChartDot => ({ logId, date: '2026-11-01', x, paceSec, ground: 'road', counts: true, warm: false, pieces: 1, from: 'stream', ...over });
const hill: Partial<Zone2ChartDot> = { ground: 'hills', counts: false, climbM: 125 };
const mixed: Zone2Chart = {
  state: 'eerste-schatting', fromDate: '2026-11-01', toDate: '2026-12-26', fastSec: 420, slowSec: 540, ticks: [450, 480, 510],
  dots: [dot('a', 0.1, 447), dot('b', 0.12, 441, { ...hill, climbM: 133 }), dot('c', 0.5, 468), dot('u', 0.62, 453, { ground: 'unknown', counts: false }), dot('h', 0.75, 516, hill)],
  runs: 2, pieces: 2, wholeRuns: 0, restRuns: 0, warmRuns: 0,
};
const withLine: Zone2Chart = { ...mixed, state: 'uitspraak', line: { x1: 0.1, x2: 1, sec1: 470, sec2: 455 }, fan: { x1: 0.1, x2: 1, fast1: 460, fast2: 445, slow1: 480, slow2: 465 } };
const render = (chart: Zone2Chart, band = false) => renderToStaticMarkup(createElement(Zone2RunChart, { chart, band }));
const count = (html: string, part: RegExp) => html.match(part)?.length ?? 0;

describe('Zone2RunChart', () => {
  it('a mark per run, with a shape of its own for road, hills and unknown', () => {
    const html = render(mixed);
    expect(count(html, /data-mark="road"/g)).toBe(2);
    expect(count(html, /data-mark="hills"/g)).toBe(2);
    expect(count(html, /data-mark="unknown"/g)).toBe(1);
    for (const word of ['>weg<', '>heuvels of trail<', '>onbekend<']) expect(html).toContain(word);
    expect(html).not.toContain('te warm');
  });

  it('the legend names only what is in the chart', () => {
    const html = render({ ...mixed, dots: [dot('a', 0.1, 447), dot('w', 0.3, 450, { warm: true, counts: false })] });
    expect(html).toContain('>te warm<');
    expect(html).not.toContain('heuvels of trail');
    expect(html).not.toContain('onbekend');
  });

  it('paces on the axis, faster on top, and the climb at the slowest hill run', () => {
    const html = render(mixed);
    expect(html.indexOf('>7:30<')).toBeGreaterThan(0);
    expect(html.indexOf('>7:30<')).toBeLessThan(html.indexOf('>8:30<'));
    expect(html).toContain('>125 m omhoog<');
    expect(html).not.toContain('133 m');
    expect(html).toContain('>1 nov<');
    expect(html).toContain('>vandaag<');
  });

  it('a line only with a statement, the fan only behind the i', () => {
    expect(render(mixed)).not.toContain('data-line');
    expect(render(mixed)).not.toContain('De lijn');
    expect(render(withLine)).toContain('data-line');
    expect(render(withLine)).not.toContain('data-fan');
    expect(render(withLine, true)).toContain('data-fan');
    expect(render(withLine)).toContain('gaat van 7:50 naar 7:35 per km');
  });

  it('never moves, and shows nothing without a run', () => {
    expect(render(withLine)).not.toMatch(/animate|transition/);
    expect(render({ ...mixed, dots: [] })).toBe('');
  });
});

describe('TrendLineChart: the end label at its dot (shared bug, also Forge and strength)', () => {
  const points = [{ label: 'a', value: 10 }, { label: 'b', value: 30 }, { label: 'c', value: 20 }];
  it('is left of and at the end dot, not top right in the corner', () => {
    const html = renderToStaticMarkup(createElement(TrendLineChart, { points }));
    const label = html.match(/<div[^>]*data-end-label[^>]*>20<\/div>/)?.[0];
    expect(label).toBeDefined();
    expect(label).not.toMatch(/right-0|top-0/);
    // The x of the last dot is 320 - 6 = 314 of 320. A value of 20 between 10 and 30 is in the middle.
    expect(label).toContain(`left:${(314 / 320) * 100}%`);
    expect(label).toContain(`top:${(55 / 110) * 100}%`);
  });
  it('an end dot just below the top edge: the label goes below it', () => {
    const html = renderToStaticMarkup(createElement(TrendLineChart, { points: [{ label: 'a', value: 1 }, { label: 'b', value: 9 }] }));
    expect(html).toMatch(/translate-y-1[^"]*"[^>]*data-end-label/);
  });
});
