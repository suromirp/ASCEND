// The size of the map you chose during a guided run, kept for the next one. Without a choice the map finds its own
// size, with the next turn in sight.

const KEY = 'ascend.guideZoom';

export function guideZoom(): number | undefined {
  try {
    const kept = localStorage.getItem(KEY);
    const zoom = Number(kept);
    return kept && Number.isFinite(zoom) ? zoom : undefined;
  } catch {
    return undefined;
  }
}

export function keepGuideZoom(zoom: number): void {
  try {
    localStorage.setItem(KEY, zoom.toFixed(2));
  } catch {
    // It holds for this run only.
  }
}
