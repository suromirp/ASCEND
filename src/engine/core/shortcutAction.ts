// The shortcut on the app icon opens `#/?actie=afvinken`. The parameter is read once and then removed from the
// address, so that a reload or the back button does not do it again.

const SHORTCUT_PARAM = 'actie';
const SHORTCUT_LOG = 'afvinken';

const SHORTCUT_MORNING = 'ochtend';

// The shortcuts of the Android app (android/app/src/main/res/xml/shortcuts.xml) send an address such as
// `app.ascend.training://open/week`. They map to the same addresses as the shortcuts of the PWA; anything not in the
// list gives null.
const NATIVE_SHORTCUTS: Record<string, string> = {
  vandaag: '/',
  week: '/week',
  logboek: '/history',
  afvinken: `/?${SHORTCUT_PARAM}=${SHORTCUT_LOG}`,
};

export function routeFromNativeShortcut(url: string): string | null {
  const m = /^app\.ascend\.training:\/\/open\/([a-z]+)\/?$/.exec(url.trim());
  return (m && (Object.hasOwn(NATIVE_SHORTCUTS, m[1]) ? NATIVE_SHORTCUTS[m[1]] : null)) || null;
}

export function wantsMorningLink(search: string): boolean {
  return new URLSearchParams(search).get(SHORTCUT_PARAM) === SHORTCUT_MORNING;
}

export function wantsLogShortcut(search: string): boolean {
  return new URLSearchParams(search).get(SHORTCUT_PARAM) === SHORTCUT_LOG;
}

/** The same parameters without the action; the rest stays. */
export function withoutShortcut(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(SHORTCUT_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
