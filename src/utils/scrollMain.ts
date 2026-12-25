/** The page scrolls inside <main id="app-scroll"> and not in the window, so window.scrollTo does nothing here. */
export const SCROLLER_ID = 'app-scroll';

export function scrollMainToTop(): void {
  try {
    document.getElementById(SCROLLER_ID)?.scrollTo({ top: 0 });
  } catch {
    // No DOM, as in tests.
  }
}
