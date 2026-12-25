// @vitest-environment happy-dom
import { createElement as h, type ComponentProps } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LineChart } from './LineChart';
import { lineShape } from './lineShape';

afterEach(cleanup);

const labels = { start: '50 kg', end: '60 kg' };
const shape = (values: (number | null)[], goal?: number) => lineShape(values, labels, goal)!;

describe('where the line goes', () => {
  it('a week without a value stays a hole', () => {
    const { runs, start, last } = shape([50, 52, null, 54, null, 56, 60]);
    expect(runs.map((r) => r.map((s) => s.index))).toEqual([[0, 1], [3], [5, 6]]);
    expect([start.index, last.index]).toEqual([0, 6]);
  });

  it('keeps a measured week at its own place when the first and last weeks are missing', () => {
    const { start, last } = shape([null, 50, 60, null, null]);
    expect([start.x, last.x]).toEqual([25, 50]);
  });

  it('has nothing to draw without one real number', () => {
    expect(lineShape([], labels)).toBeUndefined();
    expect(lineShape([null, Number.NaN, Infinity], labels)).toBeUndefined();
  });

  it('goes on past a light week, which lies beside it, but not past a hole', () => {
    const s = lineShape([50, 30, 60, null, 70, 40], labels, 80, undefined, 0, [1, 5])!;
    expect(s.runs.map((r) => r.map((x) => x.index))).toEqual([[0, 2], [4]]);
    expect(s.light.map((x) => x.index)).toEqual([1, 5]);
    expect(s.goalLine?.map((x) => x.index)).toEqual([4, 6]);
    expect(s.light[0].y).toBeCloseTo(100 - (30 / 80) * 100);
  });

  it('puts a label above the line when a light week lies where it would go below', () => {
    const values = [50, 66, 40, 75, 77, 57, 76, 45];
    const at = (light: number[]) => lineShape(values, { start: '50 min', end: 'wedstrijd' }, 55, undefined, 0, light)!.endLabel;
    expect(at([2, 5, 7]).below).toBe(false);
  });

  it('a level line and a single week lie at half height', () => {
    expect(shape([50, 50, 50]).runs[0].map((s) => s.y)).toEqual([50, 50, 50]);
    expect(shape([50]).start).toMatchObject({ x: 50, y: 50 });
  });

  it('puts the goal one step after the last week, also when that week was not measured', () => {
    const { goal, last } = shape([10, 12, null], 21);
    expect(goal).toMatchObject({ index: 3, x: 100, y: 0 });
    expect(last.index).toBe(1);
  });

  it('keeps the labels off the line', () => {
    // Level at first, then up: there is room above the start.
    const up = shape([50, 50, 55, 55, 60, 60, 60, 60]);
    expect([up.startLabel, up.endLabel]).toEqual([{ below: false, right: true, y: 100 }, { below: false, right: false, y: 0 }]);
    // Steep at once.
    expect(shape([50, 60, 60, 60]).startLabel.below).toBe(true);
    // Down to the end: above the last dot is where the line comes from.
    const fall = shape([60, 60, 60, 50]);
    expect([fall.startLabel.below, fall.endLabel.below]).toEqual([false, true]);
    // Both above and below, before a race shorter than the longest training: above the line.
    const race = lineShape([6, 8, 10, 12, 12, 10, 6], { start: '6 km', end: 'wedstrijd 10 km' }, 10)!;
    expect(race.endLabel.below).toBe(false);
    expect(race.endLabel.y).toBeCloseTo(0);
    // Two dots side by side: one label above and one below.
    const near = shape([null, 50, 50, null, null, null, null, null]);
    expect(near.startLabel.below).not.toBe(near.endLabel.below);
  });

  it('a label near an edge runs the other way, so it is never cut off', () => {
    expect(shape([50, null, null, null, null, null, null, null]).endLabel.right).toBe(true);
    expect(shape([50, 60]).endLabel.right).toBe(false);
    const late = lineShape([null, null, null, null, null, 20, 22, 25], { start: '22,5 kg per hand', end: '25 kg' })!;
    expect(late.startLabel.right).toBe(false);
  });

  it('a goal that is no number is no goal', () => {
    const { goal, start } = shape([10, 12], Number.NaN);
    expect(goal).toBeUndefined();
    expect(start.y).toBe(100);
  });

  it('a small change does not fill the whole height', () => {
    const { start, last } = shape([60, 60.5]);
    expect(start.y - last.y).toBeCloseTo(16.5, 1);
    expect(shape([0, 0]).start.y).toBe(50);
  });

  it('shows the peak also above the goal and early on, but never through another label', () => {
    const peakOf = (values: number[], goal: number, index: number) => lineShape(values, { start: '3 km', end: 'wedstrijd 10 km' }, goal, { index, label: '9 km' })!.peak?.spot.index;
    expect(peakOf([3, 5, 7, 9, 8, 7, 6], 6, 3)).toBe(3);
    expect(peakOf([3, 6, 9, 9, 9, 9, 9], 10, 2)).toBe(2);
    expect(peakOf([3, 5, 7, 9], 9, 3)).toBeUndefined();
    expect(peakOf([3, 5], 9, 7)).toBeUndefined();
    // The first measured week has its own label.
    expect(lineShape([null, 35, 30, 28], labels, undefined, { index: 1, label: '35 kg' })!.peak).toBeUndefined();
  });
});

describe('the line chart', () => {
  const base: ComponentProps<typeof LineChart> = { label: 'Van 50 naar 60 kg in 4 weken.', sport: 'strength', values: [50, 52, 55, 60], startLabel: '50 kg', endLabel: '60 kg', axis: { start: 'week 1', end: 'week 4' } };
  const draw = (props: Partial<ComponentProps<typeof LineChart>> = {}) => render(h(LineChart, { ...base, ...props }));
  const lines = (c: HTMLElement) => [...c.querySelectorAll('[data-line]')].map((l) => l.getAttribute('data-line'));

  it('says in words what it shows, once', () => {
    const { getByRole, container } = draw();
    const img = getByRole('img', { name: 'Van 50 naar 60 kg in 4 weken.' });
    expect(img.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('[role="img"]')).toHaveLength(1);
  });

  it('has its labels as HTML, never as text in the drawing', () => {
    const { container, getByText } = draw();
    expect(container.querySelector('svg text')).toBeNull();
    for (const t of ['50 kg', '60 kg', 'week 1', 'week 4']) expect(getByText(t)).toBeTruthy();
  });

  it('draws one line per run and nothing across a hole', () => {
    expect(lines(draw({ values: [50, 52, null, 55, 60] }).container)).toEqual(['weeks', 'weeks']);
  });

  it('dots the first weeks and the day itself, and the lines meet', () => {
    const beside = draw({ values: [3, 1, 4, 5], lead: 2, light: [1] });
    expect(lines(beside.container)).toEqual(['lead', 'weeks']);
    cleanup();
    const { container } = draw({ values: [1, 2, 3, 4, 5], lead: 3, goal: 6 });
    expect(lines(container)).toEqual(['lead', 'weeks', 'goal']);
    const d = (kind: string) => container.querySelector(`[data-line="${kind}"]`)!.getAttribute('d')!;
    expect(d('weeks').startsWith(`M${d('lead').split('L').at(-1)}`)).toBe(true);
    expect(d('goal').startsWith(`M${d('weeks').split('L').at(-1)}`)).toBe(true);
  });

  it('missing weeks before the goal are not bridged, and the last measured week has its dot', () => {
    const full = draw({ values: [10, 12, 14], goal: 21 });
    const dots = (c: HTMLElement) => c.querySelectorAll('.rounded-full').length;
    expect([lines(full.container), dots(full.container)]).toEqual([['weeks', 'goal'], 2]);
    cleanup();
    const { container } = draw({ values: [10, 12, null, null], goal: 21 });
    expect([lines(container), dots(container)]).toEqual([['weeks'], 3]);
  });

  it('a mark on the first or the last week lies on top of its dot', () => {
    const { container } = draw({ marks: [0, 3] });
    const dots = [...container.querySelectorAll<HTMLElement>('.rounded-full')];
    expect(dots.slice(-2).map((d) => [d.style.left, d.style.background])).toEqual([['0%', 'var(--color-ink)'], ['100%', 'var(--color-ink)']]);
  });

  it('one measured week is a dot with one label', () => {
    const { container, queryByText } = draw({ values: [null, 60, null, null], startLabel: '60 kg begin' });
    expect(lines(container)).toEqual([]);
    expect(queryByText('60 kg begin')).toBeNull();
    expect(queryByText('60 kg')).toBeTruthy();
  });

  it('leaves the label of the peak out when it would run into the end label', () => {
    const peak = { index: 3, label: 'hoogste' };
    expect(draw({ values: [2, 4, 6, 8], goal: 12, peak }).queryByText('hoogste')).toBeTruthy();
    cleanup();
    expect(draw({ values: [2, 4, 8, 10], goal: 10, peak, endLabel: 'wedstrijd 10 km' }).queryByText('hoogste')).toBeNull();
  });

  it('draws nothing without a value', () => {
    expect(draw({ values: [null, null] }).container.innerHTML).toBe('');
  });
});

describe('weeks that are only an expectation', () => {
  const draw = (planned?: number) => {
    const { container } = render(h(LineChart, { label: 'x', sport: 'run', values: [10, 20, 30, 40], startLabel: '10', endLabel: '40', axis: { start: 'nu', end: 'dan' }, planned } as ComponentProps<typeof LineChart>));
    return container;
  };
  it('are dashed from the last planned week on, and never filled', () => {
    const c = draw(2);
    expect(c.querySelector('[data-line="later"]')!.getAttribute('d')!.match(/[ML]/g)).toHaveLength(3);
    expect(c.querySelector('[data-line="weeks"]')!.getAttribute('d')!.match(/[ML]/g)).toHaveLength(2);
    const fill = [...c.querySelectorAll('path')].find((p) => p.getAttribute('d')!.endsWith('Z'))!;
    expect(fill.getAttribute('d')!.match(/L/g)).toHaveLength(3);
  });
  it('without them the whole line is solid', () => {
    expect(draw().querySelector('[data-line="later"]')).toBeNull();
  });
});
