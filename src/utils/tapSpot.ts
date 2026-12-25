const HOLD_MS = 400;

/**
 * For a notice that leaves at a tap: the second tap of a quick double tap would land on what lies under it. Taps on
 * the place where it stood do nothing from this call until a moment after the function it returns is called, once the
 * notice is gone. The rest of the screen answers as always.
 */
export function holdTapSpot(spot: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>, notice?: Element, ms: number = HOLD_MS): () => void {
  const swallow = (e: MouseEvent) => {
    // The buttons of the notice itself answer as long as it stands there.
    if (notice?.isConnected && e.target instanceof Node && notice.contains(e.target)) return;
    // A click from the keyboard has no place on the screen.
    if (e.detail === 0 || e.clientX < spot.left || e.clientX > spot.right || e.clientY < spot.top || e.clientY > spot.bottom) return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('click', swallow, true);
  return () => window.setTimeout(() => window.removeEventListener('click', swallow, true), ms);
}
