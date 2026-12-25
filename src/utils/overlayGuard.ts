// A double tap on the bottom button of a sheet must not fall through to the tab bar: the first tap closes the sheet,
// the second lands on what lay below it. So the tab bar ignores taps shortly after a sheet closed.

export const OVERLAY_TAP_GUARD_MS = 400;
// performance.now only runs forward. With Date.now a clock that stands still or is changed would keep every tap
// inside the limit.

let lastOverlayClosedAt = Number.NEGATIVE_INFINITY;

export function noteOverlayClosed(at: number = performance.now()): void {
  lastOverlayClosedAt = at;
}

/** An open sheet lies over the tab bar and catches the tap itself, so only the time after closing counts. */
export function tapFollowsOverlayClose(now: number = performance.now()): boolean {
  const since = now - lastOverlayClosedAt;
  return since >= 0 && since < OVERLAY_TAP_GUARD_MS;
}

export function resetOverlayGuard(): void {
  lastOverlayClosedAt = Number.NEGATIVE_INFINITY;
}
