// The steps shown while searching for routes: text and a share for the progress bar only.

export type SearchStep = 'locate' | 'terrain' | 'routes';

const TEXT: Record<SearchStep, string> = {
  locate: 'Je plek bepalen',
  terrain: 'Heuvels en paden zoeken',
  routes: 'Lussen berekenen',
};

export const searchStepText = (step: SearchStep): string => TEXT[step];

// With "Waar je nu bent" the location comes first; else it starts with the hills.
export const searchSteps = (locate: boolean): SearchStep[] => (locate ? ['locate', 'terrain', 'routes'] : ['terrain', 'routes']);

// The running step counts half, so the bar is never full while searching.
export function searchStepShare(steps: SearchStep[], current: SearchStep): number {
  const i = Math.max(0, steps.indexOf(current));
  return (i + 0.5) / steps.length;
}

// The time bar is one decelerating move to about 90 percent within the search limit, never full
// before done. A new step raises the floor. This is an exception to the 150 to 400 ms motion
// rule.
export const SEARCH_BAR_CAP = 0.9;
// After the whole limit the bar is at 1 - e^-3 of the cap, about 86 percent.
const BAR_EASE = 3;
export function searchBarTimeShare(elapsedMs: number, limitMs: number): number {
  if (!(elapsedMs > 0) || !(limitMs > 0)) return 0;
  return SEARCH_BAR_CAP * (1 - Math.exp((-BAR_EASE * elapsedMs) / limitMs));
}
// The start of the running step, as a floor under time; the first step starts at 0.
export function searchStepFloor(steps: SearchStep[], current: SearchStep): number {
  const i = Math.max(0, steps.indexOf(current));
  return (SEARCH_BAR_CAP * i) / steps.length;
}
export const STEP_SLIDE_MS = 300;
// After twice the limit the bar is at 1 - e^-6 of the cap and stops drawing.
export const BAR_STOP_FACTOR = 2;
// Position in full motion: the step's floor (eased 300 ms from the previous floor, `sinceStepMs`
// after the step) plus time over the rest up to the cap.
export function searchBarShare(elapsedMs: number, limitMs: number, floor: { from: number; to: number; sinceStepMs: number }): number {
  const t = Math.min(1, Math.max(0, floor.sinceStepMs / STEP_SLIDE_MS));
  const eased = 1 - (1 - t) ** 3;
  const base = Math.min(SEARCH_BAR_CAP, Math.max(0, floor.from + (floor.to - floor.from) * eased));
  const time = searchBarTimeShare(elapsedMs, limitMs) / SEARCH_BAR_CAP;
  return Math.min(SEARCH_BAR_CAP, base + (SEARCH_BAR_CAP - base) * time);
}

// The time limit in one sentence; the numbers come from the caller's constants.
export function searchLimitLine(locateMs: number | undefined, searchMs: number): string {
  const s = (ms: number) => Math.round(ms / 1000);
  return locateMs === undefined
    ? `Dat duurt hoogstens ${s(searchMs)} seconden.`
    : `Je plek duurt hoogstens ${s(locateMs)} seconden, het zoeken daarna hoogstens ${s(searchMs)}.`;
}
