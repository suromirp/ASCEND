// ASCEND: het voorstel Minder hoogtemeters per geplande training, op dit toestel (engine/ascentAsk.ts,
// besluit docs/beslissingen/2026-12-13-hoogte-voorstel.md).
//
// Eén meta-sleutel, net als de plek van Start bij (storage/startPlaceChoice.ts): bewust niet in de export en
// niet in een back-up. Het geldt voor één training die binnen dagen voorbij is; wat er echt gebeurde staat in
// het log, en het sjabloon en het doel blijven zoals ze zijn. Daarom ook geen migratie. Lezen en schrijven
// gooien nooit: zonder opslag vraagt de training wat hij vraagt. Schrijven gebeurt een voor een (`chain`).

import { MetaRepo } from './database';
import { cleanAsks, withAsk, type AscentAsk, type AscentAsks } from '../engine/ascentAsk';
import { afterWipe } from './databaseBackupWrites';
import { todayISO } from '../utils/dates';

export const ASCENT_ASK_KEY = 'ascentAsks';

let cache: AscentAsks | undefined;
const listeners = new Set<() => void>();
let chain: Promise<unknown> = Promise.resolve();

function notify(): void {
  for (const l of listeners) l();
}

afterWipe(() => {
  cache = undefined;
  notify();
});

export async function readAscentAsks(): Promise<AscentAsks> {
  try {
    cache = cleanAsks(await MetaRepo.get<unknown>(ASCENT_ASK_KEY));
    return cache;
  } catch {
    return {};
  }
}

export function peekAscentAsks(): AscentAsks | undefined {
  return cache;
}

export function subscribeAscentAsks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Zet (of met `undefined` wist) de keuze van één geplande training. Geeft terug of het lukte.
export function saveAscentAsk(sessionId: string, ask: AscentAsk | undefined, today: string = todayISO()): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      const stored = cleanAsks(await MetaRepo.get<unknown>(ASCENT_ASK_KEY));
      if (!ask && !stored[sessionId]) {
        cache = stored;
        return true;
      }
      const next = withAsk(stored, sessionId, ask, today);
      await MetaRepo.set(ASCENT_ASK_KEY, next);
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

// De instelling gaat uit: alle keuzes weg, de trainingen vragen weer wat ze vroegen.
export function clearAscentAsks(): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      await MetaRepo.set(ASCENT_ASK_KEY, {});
      cache = {};
      notify();
      return true;
    } catch {
      return false;
    }
  });
  chain = run;
  return run;
}

export function resetAscentAskCache(): void {
  cache = undefined;
}
