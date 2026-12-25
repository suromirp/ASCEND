// Where the parts of a LineChart go, in percent of the plot: x from left to right, y from top to bottom. A week without
// a value stays a hole: the line stops and starts again, it never bridges it. A week in `light` has a value but lies beside
// the line, and the line goes on past it.

export interface Spot { index: number; value: number; x: number; y: number }

// `below` its dot instead of above, and running to the `right` of it instead of the left. `y` is
// that of the dot, or higher when the line runs both above and below the dot beside it.
interface LabelPlace { below: boolean; right: boolean; y: number }

export interface LineShape {
  // Each run of weeks in a row; a single measured week is a run of one.
  runs: Spot[][];
  light: Spot[];
  start: Spot;
  // The last measured week.
  last: Spot;
  goal?: Spot;
  // The last piece to the goal; not there when the week before the goal has no value.
  goalLine?: [Spot, Spot];
  startLabel: LabelPlace;
  endLabel: LabelPlace;
  // Left out when there is no such week or its label would meet another one.
  peak?: { spot: Spot; place: LabelPlace };
}

// The smallest plot, at a screen of 360 px, and the width of one character of 12 and of 14 px.
const PLOT_WIDTH = 280;
const PLOT_HEIGHT = 88;
const SMALL_CHAR = 6.5;
const LARGE_CHAR = 8;
// A label is 8 px from its dot, and its letters reach a little below it: the line touches it when it rises more than this
// part of the plot.
const TOUCH = 4;
// A change of less than this part of the value is not stretched over the whole height.
const LEAST_SPAN = 0.05;

const widthOf = (label: string, char: number) => Math.min(100, (label.length * char * 100) / PLOT_WIDTH);
const down = (px: number) => (px * 100) / PLOT_HEIGHT;

// How far the line goes above and below `at` between two places, also halfway a piece.
function reach(runs: readonly Spot[][], at: Spot, from: number, to: number): { up: number; down: number } {
  const out = { up: 0, down: 0 };
  const see = (y: number) => { out.up = Math.max(out.up, at.y - y); out.down = Math.max(out.down, y - at.y); };
  for (const run of runs) {
    run.forEach((a, i) => {
      if (a.x >= from && a.x <= to) see(a.y);
      const b = run[i + 1];
      if (!b) return;
      for (const x of [from, to]) if (x > a.x && x < b.x) see(a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x));
    });
  }
  return out;
}

interface Box { left: number; right: number; top: number; bottom: number }
const across = (spot: Spot, width: number, right: boolean) => (right ? { left: spot.x, right: spot.x + width } : { left: spot.x - width, right: spot.x });
const boxOf = (spot: Spot, width: number, place: LabelPlace, height: number): Box => ({
  ...across(spot, width, place.right),
  ...(place.below ? { top: spot.y + down(6), bottom: spot.y + down(8 + height) } : { top: place.y - down(8 + height), bottom: place.y - down(8) }),
});
const meet = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function lineShape(values: readonly (number | null)[], labels: { start: string; end: string }, goalValue?: number, top?: { index: number; label: string }, floor?: number, light: readonly number[] = []): LineShape | undefined {
  const measured = values.flatMap((value, index) => (value !== null && Number.isFinite(value) ? [{ index, value }] : []));
  if (measured.length === 0) return undefined;
  const target = goalValue !== undefined && Number.isFinite(goalValue) ? goalValue : undefined;
  const slots = values.length + (target === undefined ? 0 : 1);
  const all = [...measured.map((m) => m.value), ...(target === undefined ? [] : [target])];
  const high = Math.max(...all);
  const low = Math.min(...all, floor ?? Infinity);
  const span = Math.max(high - low, Math.abs(high) * LEAST_SPAN) || 1;
  const middle = (high + low) / 2;
  const spot = (index: number, value: number): Spot => ({ index, value, x: slots === 1 ? 50 : (index / (slots - 1)) * 100, y: 50 - ((value - middle) / span) * 100 });

  const runs: Spot[][] = [];
  const beside = measured.filter((m) => light.includes(m.index));
  const line = beside.length < measured.length ? measured.filter((m) => !beside.includes(m)) : measured;
  // Whether the line goes on from one week to the other: nothing but light weeks in between.
  const joined = (from: number, to: number) => beside.filter((m) => m.index > from && m.index < to).length === to - from - 1;
  for (const m of line) {
    const run = runs.at(-1);
    if (run && joined(run[run.length - 1].index, m.index)) run.push(spot(m.index, m.value));
    else runs.push([spot(m.index, m.value)]);
  }
  const start = runs[0][0];
  const last = runs[runs.length - 1].slice(-1)[0];
  const goal = target === undefined ? undefined : spot(values.length, target);
  const goalLine: [Spot, Spot] | undefined = goal && joined(last.index, values.length) ? [last, goal] : undefined;
  const end = goal ?? last;
  const drawn = goalLine ? [...runs, goalLine] : runs;

  const lightSpots = line === measured ? [] : beside.map((m) => spot(m.index, m.value));
  const place = (at: Spot, width: number, right: boolean): LabelPlace => {
    const side = across(at, width, right);
    const near = reach(drawn, at, side.left, side.right);
    const touches = near.up > TOUCH;
    const under = boxOf(at, width, { below: true, right, y: at.y }, 20);
    const below = touches && near.down <= TOUCH && !lightSpots.some((s) => s.x > under.left && s.x < under.right && s.y > under.top && s.y < under.bottom);
    return { below, right, y: touches && !below ? at.y - near.up : at.y };
  };
  const startWidth = widthOf(labels.start, SMALL_CHAR);
  const endWidth = widthOf(labels.end, LARGE_CHAR);
  const endLabel = place(end, endWidth, end.x < endWidth);
  let startLabel = place(start, startWidth, start.x + startWidth <= 100 || start.x < 50);
  const endBox = boxOf(end, endWidth, endLabel, 20);
  if (meet(boxOf(start, startWidth, startLabel, 16), endBox)) startLabel = { ...startLabel, below: !endLabel.below, y: start.y };

  const topSpot = top && runs.flat().find((s) => s.index === top.index && s.index !== start.index && s.index !== end.index);
  const topWidth = widthOf(top?.label ?? '', SMALL_CHAR);
  const topRight = topSpot !== undefined && topSpot.x < topWidth;
  const topBox = topSpot && boxOf(topSpot, topWidth, { below: false, right: topRight, y: topSpot.y }, 16);
  const free = topBox && !meet(topBox, endBox) && !meet(topBox, boxOf(start, startWidth, startLabel, 16));
  return {
    runs,
    light: lightSpots,
    start,
    last,
    ...(goal && { goal }),
    ...(goalLine && { goalLine }),
    startLabel,
    endLabel,
    ...(topSpot && free && { peak: { spot: topSpot, place: { below: false, right: topRight, y: topSpot.y } } }),
  };
}
