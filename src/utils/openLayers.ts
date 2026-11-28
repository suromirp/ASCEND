// Hoeveel lagen (bladen, dialogen, schermen) er nu open staan. Elke laag meldt zich aan via openBackLayer
// (utils/backLayers.ts), dus ook elk blad dat door useSheetClose gaat. De melding onderin (ChangeNotice) wacht hiermee
// met tellen tot er geen blad meer open is, anders is hij al een chip als je het blad sluit (I-166).

let count = 0;
const listeners = new Set<() => void>();

export function layerOpened(): () => void {
  count += 1;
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

export function subscribeOpenLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
