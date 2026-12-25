// Which watch the user has. It changes only what the app says and offers: the steps to link, the way a workout reaches
// the watch, and what exists for a Garmin alone (rebuilding in Garmin Connect, data fields, its daily suggestion).
// What was measured never depends on it.

// 'android' is a Samsung, a Pixel Watch or another watch whose app shares with Health Connect on the phone.
const WATCH_BRANDS = ['garmin', 'apple', 'android'] as const;
export type WatchBrand = (typeof WATCH_BRANDS)[number];

export const isWatchBrand = (raw: unknown): raw is WatchBrand => WATCH_BRANDS.includes(raw as WatchBrand);

/** Without a choice an iPhone means an Apple Watch, and every other phone a Garmin. */
export function resolveWatchBrand(raw: unknown, appleMobile: boolean): WatchBrand {
  if (isWatchBrand(raw)) return raw;
  return appleMobile ? 'apple' : 'garmin';
}

/** What there is to choose. Health Connect does not exist on an iPhone, so there the choice is only what was chosen before. */
export function watchBrandChoices(current: WatchBrand, appleMobile: boolean): WatchBrand[] {
  return WATCH_BRANDS.filter((brand) => brand !== 'android' || !appleMobile || current === 'android');
}
