/**
 * A separator only stands between two parts: when a part wraps, its line must not begin with a loose "·". First all
 * marks (`data-sep`) are shown, then those of a part that wrapped are hidden, so a measurement never depends on the one
 * before. A mark sits in a part with `data-part`, the piece that may wrap; a part inside another one wraps by itself.
 * A wrapped part keeps its own line: without its mark it could fit again, and then two parts would touch.
 */
export function hideLooseSeparators(line: HTMLElement | null): void {
  if (!line) return;
  const parts = Array.from(line.querySelectorAll<HTMLElement>('[data-part]'));
  for (const part of parts) {
    part.style.flexBasis = '';
    const sep = part.querySelector<HTMLElement>('[data-sep]');
    if (sep) sep.style.display = '';
  }
  const wrapped = parts.filter((part) => {
    const first = part.parentElement?.firstElementChild as HTMLElement | null | undefined;
    return !!first && part.offsetTop > first.offsetTop + 1;
  });
  for (const part of wrapped) {
    part.style.flexBasis = '100%';
    const sep = part.querySelector<HTMLElement>('[data-sep]');
    if (sep) sep.style.display = 'none';
  }
}

/** Measures again when the width of the line changes. */
export function watchLooseSeparators(line: HTMLElement | null): () => void {
  if (!line) return () => {};
  hideLooseSeparators(line);
  if (typeof ResizeObserver === 'undefined') return () => {};
  const ro = new ResizeObserver(() => hideLooseSeparators(line));
  ro.observe(line);
  return () => ro.disconnect();
}
