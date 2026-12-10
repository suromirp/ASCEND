// ASCEND: het blok van een Krachtblok schrijven, een voor een (I-350). Twee Akkoorden vlak na elkaar lazen allebei de
// opslag voor de ander schreef en maakten zo twee blokken, het eerste meteen 'completed'. Nu loopt elke activatie na de
// vorige en leest hij de opslag pas als hij aan de beurt is. Een nieuw blok vlak na het vorige werkt dat blok bij
// (engine/strengthProgram.ts#strengthBlockWrite); alles wat aan het blok-id hangt verhuist dan mee: de nadruk
// (forgePlan) gaat onder het opgeslagen id (engine/strengthBlockMerge.ts).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { strengthBlockWrite } from '../engine/strengthProgram';
import { moveForgePlanEntry } from '../engine/strengthBlockMerge';
import { SessionLogsRepo, StrengthProgramStrategiesRepo } from './databaseRepos';
import { SettingsRepo } from './database';

// Een activatie die hangt houdt de volgende hooguit zo lang tegen; daarna loopt de rij door.
export const ACTIVATION_QUEUE_LIMIT_MS = 15000;

let tail: Promise<unknown> = Promise.resolve();

// Een job die over de grens ging is losgelaten: hij mag niets meer schrijven (een latere job kan al andere keuzes
// hebben gezet). `check()` gooit dan; roep het aan vóór elke schrijfactie.
export interface ActivationTicket {
  released: () => boolean;
  check: () => void;
}
export class ActivationReleased extends Error {
  constructor() {
    super('Deze activatie is losgelaten en schrijft niets meer.');
  }
}

// Een fout van de ene activatie houdt de volgende niet tegen; de aanroeper krijgt zijn eigen fout.
export function serialActivation<T>(job: (ticket: ActivationTicket) => Promise<T>): Promise<T> {
  let released = false;
  const ticket: ActivationTicket = {
    released: () => released,
    check: () => {
      if (released) throw new ActivationReleased();
    },
  };
  const run = tail.then(() => job(ticket), () => job(ticket));
  // De grens loopt vanaf het moment dat deze job aan de beurt is (de vorige is dan klaar of losgelaten).
  const limit = tail.then(() => new Promise<void>((resolve) => setTimeout(() => { released = true; resolve(); }, ACTIVATION_QUEUE_LIMIT_MS)));
  tail = Promise.race([run.then(() => undefined, () => undefined), limit]);
  return run;
}

export interface StrengthBlockWritten {
  block: StrengthProgramStrategy;
  // Het voorstel werkte een blok van daarnet bij in plaats van een nieuw blok te maken.
  merged: boolean;
}

// Volgorde bij samenvoegen: eerst de nadruk onder het opgeslagen id, dan het blok. Faalt de verhuizing, dan is er
// niets aan het blok geschreven; faalt het blok daarna, dan staat de nadruk al onder het blok dat blijft (de
// instellingen zijn niet van een ander blok; Akkoord meldt het dan als half).
export async function writeStrengthBlock(strategy: StrengthProgramStrategy, now: Date = new Date(), ticket?: ActivationTicket): Promise<StrengthBlockWritten> {
  const [strategies, logs] = await Promise.all([StrengthProgramStrategiesRepo.getAll(), SessionLogsRepo.getAll()]);
  const { retire, put } = strengthBlockWrite(strategies, strategy, now.getTime(), now.toISOString(), logs);
  const merged = put.id !== strategy.id;
  if (merged) {
    ticket?.check();
    const moved = moveForgePlanEntry((await SettingsRepo.get()).strengthModel, strategy.id, put.id);
    if (moved) await SettingsRepo.set({ strengthModel: moved });
  }
  if (retire) {
    ticket?.check();
    await StrengthProgramStrategiesRepo.put(retire);
  }
  ticket?.check();
  await StrengthProgramStrategiesRepo.put(put);
  return { block: put, merged };
}
