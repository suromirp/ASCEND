// What lies behind the clock and icons of the phone. The app draws under the status bar, so the page that scrolls or a
// dimmed sheet decides whether they have to be dark or white (components/core/useStatusBarTone.ts, deviceShell.ts#start).

export type BarTone = 'sky' | 'page';

// The ridge at the foot of a band runs into the page, so from there on it no longer counts as sky.
const RIDGE_PX = { tall: 64, low: 48 };

/** Whether the light sky still fills the whole bar at this element. */
function onSky(el: Element | undefined, barHeight: number): boolean {
  const band = el?.closest<HTMLElement>('.sky-band');
  if (!band) return false;
  return band.getBoundingClientRect().bottom - RIDGE_PX[band.dataset.variant === 'low' ? 'low' : 'tall'] >= barHeight;
}

/** The tone of the topmost thing behind the bar: a dimmed sheet lies over the sky and counts as page. */
export function toneOf(stack: readonly Element[], barHeight: number): BarTone {
  return onSky(stack[0], barHeight) ? 'sky' : 'page';
}

/** What the phone's bar gets: the token behind it where Android still colours it, and white icons on anything dark. */
export function barLook({ bar, sky }: { bar?: string; sky?: string }): { token: string; whiteIcons: boolean } {
  const page = bar === 'page';
  return { token: page ? '--color-bg' : '--color-sky-top', whiteIcons: page || sky === 'night' };
}

export type StripState = 'open' | BarTone;

/**
 * What the strip of one scrolling layer does. `open` at the top of the page, where nothing slides under the bar; after
 * that it covers what does, in the colour of the sky or of the page. A sheet over the layer changes nothing here.
 */
export function stripOf(layer: Element, stack: readonly Element[], barHeight: number): StripState {
  const el = stack.find((e) => layer.contains(e));
  const band = el?.closest('.sky-band');
  if (band && band.getBoundingClientRect().top >= 0) return 'open';
  return onSky(el, barHeight) ? 'sky' : 'page';
}
