// How many sheets, dialogs and screens are open; each one registers through `openBackLayer`. The notice at the bottom
// waits with its countdown until there are none, or it would be gone when you close the sheet.

let count = 0;
// How many were opened since the start, so that a notice knows that a newer one came.
let opened = 0;
const listeners = new Set<() => void>();

/** `follows`: this screen takes the place of the one before it, as the page after Akkoord does, and is no newer layer. */
export function layerOpened(follows = false): () => void {
  count += 1;
  if (!follows) opened += 1;
  listeners.forEach((l) => l());
  let done = false;
  return () => {
    if (done) return;
    done = true;
    count -= 1;
    listeners.forEach((l) => l());
  };
}

export function openLayerCount(): number {
  return count;
}

export function openedLayerCount(): number {
  return opened;
}

export function subscribeOpenLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
