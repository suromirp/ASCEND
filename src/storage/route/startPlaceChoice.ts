// The chosen start place per planned training, on this device only. Deliberately not exported or
// backed up: it is a choice for one training that is over in days, so no migration either.
// Reading and writing never throw. Writes run one at a time (`chain`).

import { MetaRepo } from '../core/database';
import { cleanChoices, withChoice, withoutPlace, type StartPlaceChoice, type StartPlaceChoices } from '../../engine/route/startPlaceChoice';
import { afterWipe } from '../core/databaseBackupWrites';
import { todayISO } from '../../utils/dates';

export const START_PLACE_CHOICE_KEY = 'startPlaceChoices';

let cache: StartPlaceChoices | undefined;
const listeners = new Set<() => void>();
let chain: Promise<unknown> = Promise.resolve();

function notify(): void {
  for (const l of listeners) l();
}

// Wiping everything also forgets these from memory.
afterWipe(() => {
  cache = undefined;
  notify();
});

export async function readStartPlaceChoices(): Promise<StartPlaceChoices> {
  try {
    cache = cleanChoices(await MetaRepo.get<unknown>(START_PLACE_CHOICE_KEY));
    return cache;
  } catch {
    // A failed read means no remembered place.
    return {};
  }
}

// The last read or saved value, without waiting.
export function peekStartPlaceChoices(): StartPlaceChoices | undefined {
  return cache;
}

export function subscribeStartPlaceChoices(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Sets (or with `undefined` clears) the place of one planned training. Returns whether it
// worked.
export function saveStartPlaceChoice(sessionId: string, choice: StartPlaceChoice | undefined, today: string = todayISO()): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      const stored = cleanChoices(await MetaRepo.get<unknown>(START_PLACE_CHOICE_KEY));
      if (!choice && !stored[sessionId]) {
        cache = stored;
        return true;
      }
      const next = withChoice(stored, sessionId, choice, today);
      await MetaRepo.set(START_PLACE_CHOICE_KEY, next);
      cache = next;
      notify();
      return true;
    } catch {
      return false;
    }
  });
  chain = run;
  return run;
}

// Writes a new map in the queue; `change` gets what is stored.
function rewrite(change: (stored: StartPlaceChoices) => StartPlaceChoices | undefined): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      const next = change(cleanChoices(await MetaRepo.get<unknown>(START_PLACE_CHOICE_KEY)));
      if (next) {
        await MetaRepo.set(START_PLACE_CHOICE_KEY, next);
        cache = next;
        notify();
      }
      return true;
    } catch {
      return false;
    }
  });
  chain = run;
  return run;
}

// A saved place was removed: choices pointing at it go too.
export function forgetPlaceChoices(placeId: string): Promise<boolean> {
  return rewrite((stored) => {
    const next = withoutPlace(stored, placeId);
    return Object.keys(next).length === Object.keys(stored).length ? undefined : next;
  });
}

// The remember setting is switched off: forget all.
export function clearStartPlaceChoices(): Promise<boolean> {
  return rewrite((stored) => (Object.keys(stored).length === 0 ? undefined : {}));
}

// For tests.
export function resetStartPlaceChoiceCache(): void {
  cache = undefined;
}
