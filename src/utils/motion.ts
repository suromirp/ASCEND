/**
 * Read at the moment of use, so a change of the system setting works without a reload. The rule in index.css covers
 * CSS animations; this is for Web Animations.
 */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Does nothing when the device asks for no motion. */
export function animateEl(el: Element | null | undefined, keyframes: Keyframe[], options: KeyframeAnimationOptions): Animation | undefined {
  if (!el || reducedMotion() || typeof el.animate !== 'function') return undefined;
  return el.animate(keyframes, options);
}
