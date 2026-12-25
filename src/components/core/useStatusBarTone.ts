import { useEffect } from 'react';
import { stripOf, toneOf } from '../../utils/statusBarTone';

const SAMPLE_MS = 100;

/** Colours every strip and `data-bar`, and gives a strip to watch for its height. */
function sample(): Element | undefined {
  const root = document.documentElement;
  const strips = [...document.querySelectorAll<HTMLElement>('.status-strip')];
  const height = strips[0]?.offsetHeight ?? 0;
  if (height === 0) {
    delete root.dataset.bar;
    return strips[0];
  }
  const stack = document.elementsFromPoint(window.innerWidth / 2, height / 2);
  const tone = toneOf(stack, height);
  if (root.dataset.bar !== tone) root.dataset.bar = tone;
  for (const strip of strips) {
    const layer = strip.closest('[data-bar-layer]');
    const state = layer ? stripOf(layer, stack, height) : 'open';
    if (strip.dataset.state !== state) strip.dataset.state = state;
  }
  return strips[0];
}

/**
 * Keeps `data-bar` on <html> equal to what lies behind the status bar, for the colour of the clock and icons. Looks
 * again after scrolling, after a screen or sheet comes or goes, when the screen turns, and when the phone says only later
 * how high its bar is.
 */
export function useStatusBarTone(): void {
  useEffect(() => {
    let timer: number | undefined;
    let watched: Element | undefined;
    const soon = () => {
      timer ??= window.setTimeout(() => {
        timer = undefined;
        look();
      }, SAMPLE_MS);
    };
    const height = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(soon);
    const look = () => {
      const strip = sample();
      if (strip === watched) return;
      height?.disconnect();
      if (strip) height?.observe(strip);
      watched = strip;
    };
    look();
    const seen = new MutationObserver(soon);
    seen.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('scroll', soon, { capture: true, passive: true });
    window.addEventListener('resize', soon);
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
      height?.disconnect();
      window.removeEventListener('scroll', soon, { capture: true });
      window.removeEventListener('resize', soon);
    };
  }, []);
}
