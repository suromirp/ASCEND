/**
 * Makes every span at least `min` wide for tapping, by moving the border with a neighbour as long as that one keeps
 * `min`. The spans stay joined and within lo..hi. When it cannot fit they all get the same width.
 */
export function widenSpans(spans: [number, number][], min: number, lo: number, hi: number): [number, number][] {
  if (spans.length === 0) return [];
  // The borders: b[0] is the left edge, b[n] the right one.
  const b = [lo, ...spans.slice(1).map((s) => s[0]), hi];
  const width = (i: number) => b[i + 1] - b[i];
  for (let i = 0; i < spans.length; i++) {
    let need = min - width(i);
    if (need <= 0) continue;
    const roomL = i > 0 ? Math.max(0, width(i - 1) - min) : 0;
    const roomR = i < spans.length - 1 ? Math.max(0, width(i + 1) - min) : 0;
    let takeL = Math.min(roomL, need / 2);
    const takeR = Math.min(roomR, need - takeL);
    takeL = Math.min(roomL, need - takeR);
    b[i] -= takeL;
    b[i + 1] += takeR;
    need -= takeL + takeR;
  }
  // Two narrow spans next to each other cannot lend to one another, so push the borders apart from the left and then
  // from the right.
  const n = spans.length;
  if (n * min > hi - lo) return spans.map((_, i) => [lo + ((hi - lo) * i) / n, lo + ((hi - lo) * (i + 1)) / n]);
  for (let i = 1; i < n; i++) b[i] = Math.max(b[i], b[i - 1] + min);
  for (let i = n - 1; i >= 1; i--) b[i] = Math.min(b[i], b[i + 1] - min);
  return spans.map((_, i) => [b[i], b[i + 1]]);
}
