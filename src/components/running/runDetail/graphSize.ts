// The heights of the graph of "Run in detail", in pixels, and the lines you can add below it.

export type ExtraLine = 'cadence' | 'powerW';
export const EXTRA_COLOR: Record<ExtraLine, string> = { cadence: 'var(--color-status)', powerW: 'var(--color-effort-1)' };

export const TALL = 214;
export const SMALL = 96;
export const LANE = 56;
export const STRIP = 44;
export const STRIP_GAP = 6;
export const STRIP_FOOT = 24;

/** Unfolded, and how much lower it gets when it is folded. */
export const graphSize = (lanes: number) => ({ full: TALL + lanes * LANE + STRIP_GAP + STRIP + STRIP_FOOT, fold: TALL - SMALL + lanes * LANE });
