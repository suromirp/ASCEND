// Lines and scales for the small charts of "Run in detail", in real pixels, so text never scales.

import { isNum } from '../../../utils/guards';

export type Values = readonly (number | null | undefined)[];

export function pathOf(xs: readonly number[], values: Values, y: (v: number) => number): string {
  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (!isNum(v)) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${xs[i].toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  return d;
}

/** The same line filled down to `floor`. */
export function areaOf(xs: readonly number[], values: Values, y: (v: number) => number, floor: number): string {
  const at = values.flatMap((v, i) => (isNum(v) ? [i] : []));
  if (at.length < 2) return '';
  const line = at.map((i, n) => `${n ? 'L' : 'M'}${xs[i].toFixed(1)} ${y(values[i] as number).toFixed(1)}`).join('');
  return `${line}L${xs[at[at.length - 1]].toFixed(1)} ${floor}L${xs[at[0]].toFixed(1)} ${floor}Z`;
}

/** Lowest and highest, with `cut` as the share left out on each side. Undefined under two readings. */
export function rangeOf(values: Values, cut = 0): { lo: number; hi: number } | undefined {
  const v = values.filter(isNum).sort((a, b) => a - b);
  if (v.length < 2) return undefined;
  const at = (f: number) => v[Math.min(v.length - 1, Math.max(0, Math.round(f * (v.length - 1))))];
  return { lo: at(cut), hi: at(1 - cut) };
}
