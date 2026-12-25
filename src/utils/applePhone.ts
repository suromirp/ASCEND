// What an iPhone or iPad does differently in the browser: no vibration, storage apart for Safari and the home screen
// icon, and an Apple Watch as the likely watch. Asked only for texts and choices, never for data.

interface NavigatorLike {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
}

const theNavigator = (): NavigatorLike | undefined => (typeof navigator === 'undefined' ? undefined : (navigator as NavigatorLike));

/** An iPad says it is a Mac; only the touch screen gives it away. */
export function isAppleMobile(nav: NavigatorLike | undefined = theNavigator()): boolean {
  if (!nav) return false;
  if (/iPhone|iPad|iPod/i.test(nav.userAgent)) return true;
  return /Mac/i.test(nav.platform ?? '') && (nav.maxTouchPoints ?? 0) > 1;
}

/** Opened from the icon on the home screen, not as a tab. */
export function isHomeScreenApp(nav: NavigatorLike | undefined = theNavigator()): boolean {
  if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) return true;
  return nav?.standalone === true;
}
