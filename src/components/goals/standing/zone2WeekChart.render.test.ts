import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Zone2WeekChart } from './Zone2WeekChart';
import { TrendLineChart } from '../../core/TrendLineChart';
import { tooltipBelow, tooltipLeftPx, type Zone2WeekChart as Chart } from '../../../engine/running/zone2Chart';

// Rendered without a DOM, with made-up weeks.
const dot = (week: string, x: number, paceSec: number, runs = 1) => ({ week, label: `week van ${week}`, x, paceSec, runs });
const threeWeeks: Chart = {
  state: 'eerste-schatting', fromWeek: '2026-08-24', fastSec: 420, slowSec: 460, ticks: [430, 440, 450],
  dots: [dot('2026-10-26', 0.75, 430), dot('2026-11-02', 0.83, 439), dot('2026-11-09', 0.91, 448)],
  end: { x: 0.91, paceSec: 448 },
};
const withLine: Chart = { ...threeWeeks, state: 'uitspraak', line: { x1: 0.6, x2: 0.95, sec1: 450, sec2: 430 }, end: { x: 0.95, paceSec: 430 } };

const render = (chart: Chart) => renderToStaticMarkup(createElement(Zone2WeekChart, { chart }));

describe('Zone2WeekChart', () => {
  it('below the threshold: dots without a line, faster above and slower below in the card itself', () => {
    const html = render(threeWeeks);
    expect(html.match(/rounded-full border-2/g)).toHaveLength(3);
    expect(html).not.toMatch(/stroke="var\(--color-progress\)"/);
    expect(html).toContain('>sneller<');
    expect(html).toContain('>trager<');
    expect(html.indexOf('>sneller<')).toBeLessThan(html.indexOf('>trager<'));
    expect(html).toContain('nog zonder lijn');
  });

  it('the end label is to the right of the last dot, at its height, not in a corner', () => {
    const html = render(threeWeeks);
    const label = html.match(/<span[^>]*data-end-label[^>]*>7:28<\/span>/)?.[0];
    expect(label).toBeDefined();
    const lastDotLeft = [...html.matchAll(/rounded-full border-2[^>]*left:([\d.]+)%/g)].at(-1)![1];
    expect(label).toContain(`left:${lastDotLeft}%`);
    const lastDotTop = [...html.matchAll(/rounded-full border-2[^>]*top:([\d.]+)%/g)].at(-1)![1];
    expect(label).toContain(`top:${lastDotTop}%`);
    expect(label).toContain('-translate-y-1/2');
    expect(label).not.toMatch(/right-0|top-0/);
  });

  it('with a statement: the line, and the end label at the end of the line', () => {
    const html = render(withLine);
    expect(html).toMatch(/<line[^>]*stroke="var\(--color-progress\)"/);
    expect(html).toMatch(/data-end-label[^>]*>7:10</);
    expect(html).toContain('De lijn gaat van 7:30 naar 7:10 per km');
  });

  it('never moves: in Vol, Rustig and Uit the same end state (no animation or transition)', () => {
    for (const chart of [threeWeeks, withLine]) {
      const html = render(chart);
      expect(html).not.toMatch(/animate|transition|<animate/);
    }
  });

  it('the axis names the date as elsewhere in the app ("24 aug"), not "week van 24-8"', () => {
    const html = render(threeWeeks);
    expect(html).toContain('>24 aug<');
    expect(html).not.toContain('24-8');
  });

  it('the tooltip stays inside the chart, also around the middle with a long text at 360 px', () => {
    // A chart of about 240 px and a tooltip of 190 px: every dot from left to right.
    for (let dot = 0; dot <= 240; dot += 5) {
      const left = tooltipLeftPx(dot, 190, 240);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 190).toBeLessThanOrEqual(240);
    }
    // In the middle it is centred on its dot.
    expect(tooltipLeftPx(120, 190, 240)).toBe(25);
    // Wider than the chart: it starts at the left.
    expect(tooltipLeftPx(100, 300, 240)).toBe(0);
  });

  it('a dot near the top gets the tooltip below it, so that the header stays clear', () => {
    expect(tooltipBelow(0.1)).toBe(true);
    expect(tooltipBelow(0.8)).toBe(false);
  });

  it('no weeks: nothing', () => {
    expect(render({ ...threeWeeks, dots: [], end: undefined })).toBe('');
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
