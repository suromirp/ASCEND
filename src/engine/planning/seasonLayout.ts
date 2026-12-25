// Two names on one row never overlap, and the pole of a higher flag never runs through the name on a lower row. A
// name that does not fit goes to a higher row or gets shorter, and the view cuts it off.

const NAME_WIDTHS = [96, 72, 52] as const;
const NAME_ROWS = 3;
const GAP = 4;
// In px: a pole may not even graze the edge of a name.
const POLE_LEFT = 3;
// The flag hangs to the right of the pole, 12 px wide.
const POLE_RIGHT = 14;

export interface NamePlacement {
  // 0 is the lowest row, with the shortest pole.
  row: number;
  // In px.
  width: number;
  // Pushed inward at the edges.
  left: number;
  // The name does not fit in full and is cut off.
  shortened: boolean;
}

export function placeSeasonNames(xs: readonly number[], totalWidth: number): NamePlacement[] {
  const out: NamePlacement[] = [];
  // The distance from the pole to the left side of the name, in order of preference: centred, with the pole near an
  // edge, and last beside the pole.
  const ANCHORS: readonly ((w: number) => number)[] = [(w) => -w / 2, (w) => -w * 0.06, (w) => -w * 0.94, () => POLE_RIGHT, (w) => -w - POLE_LEFT];
  const boxOf = (x: number, width: number, anchor: (w: number) => number = ANCHORS[0]) => {
    const w = Math.min(width, totalWidth);
    const left = Math.max(0, Math.min(totalWidth - w, x + anchor(w)));
    return { left, right: left + w, width: w };
  };
  const fits = (i: number, row: number, width: number, anchor: (w: number) => number): boolean => {
    const mine = boxOf(xs[i], width, anchor);
    for (let j = 0; j < out.length; j++) {
      const other = out[j];
      const theirs = { left: other.left, right: other.left + other.width };
      if (other.row === row && mine.left < theirs.right + GAP && theirs.left < mine.right + GAP) return false;
      // Their pole through my name, or mine through theirs.
      if (other.row > row && xs[j] + POLE_RIGHT > mine.left && xs[j] - POLE_LEFT < mine.right) return false;
      if (row > other.row && xs[i] + POLE_RIGHT > theirs.left && xs[i] - POLE_LEFT < theirs.right) return false;
    }
    return true;
  };
  // Searches with backtracking, so an earlier name can make room for a later one. With too many flags it stops and
  // takes the greedy layout, which cuts a name off if it must.
  let nodes = 0;
  const options = (i: number): NamePlacement[] => {
    const list: NamePlacement[] = [];
    for (const width of NAME_WIDTHS) {
      for (let row = 0; row < NAME_ROWS; row++) {
        for (const anchor of ANCHORS) {
          if (fits(i, row, width, anchor)) {
            const b = boxOf(xs[i], width, anchor);
            list.push({ row, width: b.width, left: b.left, shortened: width !== NAME_WIDTHS[0] });
          }
        }
      }
    }
    return list;
  };
  const search = (i: number): boolean => {
    if (i === xs.length) return true;
    if (++nodes > 2000) return false;
    for (const option of options(i)) {
      out.push(option);
      if (search(i + 1)) return true;
      out.pop();
    }
    return false;
  };
  if (search(0)) return out;
  out.length = 0;
  for (let i = 0; i < xs.length; i++) {
    const b = boxOf(xs[i], NAME_WIDTHS[NAME_WIDTHS.length - 1]);
    out.push(options(i)[0] ?? { row: NAME_ROWS - 1, width: b.width, left: b.left, shortened: true });
  }
  return out;
}
