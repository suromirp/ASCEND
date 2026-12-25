// The back button of Android follows the browser: an open layer is a step in the history, so a layer and another page
// both go back one step. Only on the first tab without a layer does the app close, and then at the second press
// within `EXIT_WINDOW_MS`.

export const EXIT_WINDOW_MS = 2000;

export type BackPress = 'back' | 'home' | 'warn' | 'exit';

export function backPressDecision(p: {
  // A sheet or overlay is open.
  layerOpen: boolean;
  // The first tab is on screen.
  atHome: boolean;
  // There is a step back in the history.
  canGoBack: boolean;
  // When the previous press on the first tab gave a notice.
  lastPressAt: number | undefined;
  now: number;
}): BackPress {
  if (p.layerOpen) return 'back';
  if (!p.atHome) return p.canGoBack ? 'back' : 'home';
  return p.lastPressAt !== undefined && p.now - p.lastPressAt <= EXIT_WINDOW_MS ? 'exit' : 'warn';
}
