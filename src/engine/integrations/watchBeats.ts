// Did intervals.icu turn the percentages of a sent workout into the beats ASCEND meant?

/** From and to, in beats per minute. */
export type Beats = [number, number];

export type BeatCheck =
  | { status: 'ok' }
  | { status: 'off'; want: Beats; got: Beats }
  /** The file holds no beats, or it could not be read. */
  | { status: 'unknown' };

// A whole percent can be one beat off, and rounding on the other side one more.
const TOLERANCE = 2;

const gap = (a: Beats, b: Beats) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const nearest = (to: Beats, list: readonly Beats[]) => list.reduce((best, b) => (gap(b, to) < gap(best, to) ? b : best));

/** `got` has null for a step with a zone or a percentage. Repeated steps may stand there once or written out. */
export function checkBeats(want: readonly Beats[], got: readonly (Beats | null)[]): BeatCheck {
  const beats = got.filter((b): b is Beats => b !== null);
  if (want.length === 0 || beats.length === 0 || beats.length < got.length) return { status: 'unknown' };
  for (const w of want) {
    const g = nearest(w, beats);
    if (gap(w, g) > TOLERANCE) return { status: 'off', want: w, got: g };
  }
  for (const g of beats) {
    const w = nearest(g, want);
    if (gap(w, g) > TOLERANCE) return { status: 'off', want: w, got: g };
  }
  return { status: 'ok' };
}

/** One wrong workout is enough for 'off'; 'ok' only when everything with beats was looked at and is right. */
export function beatsSummary(sent: readonly { beats?: Beats[]; check?: BeatCheck }[]): 'ok' | 'off' | undefined {
  const withBeats = sent.filter((t) => t.beats);
  if (withBeats.some((t) => t.check?.status === 'off')) return 'off';
  return withBeats.length > 0 && withBeats.every((t) => t.check?.status === 'ok') ? 'ok' : undefined;
}
