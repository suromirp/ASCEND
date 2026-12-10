// ASCEND: het blok van een Krachtblok schrijven, een voor een (I-350). Twee Akkoorden vlak na elkaar lazen allebei de
// opslag voor de ander schreef en maakten zo twee blokken, het eerste meteen 'completed'. Nu loopt elke activatie na de
// vorige en leest hij de opslag pas als hij aan de beurt is. Een nieuw blok vlak na het vorige werkt dat blok bij
// (engine/strengthProgram.ts#strengthBlockWrite); alles wat aan het blok-id hangt verhuist dan mee: de nadruk
// (forgePlan) gaat onder het opgeslagen id (engine/strengthBlockMerge.ts).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { strengthBlockWrite } from '../engine/strengthProgram';
import { moveForgePlanEntry } from '../engine/strengthBlockMerge';
import { StrengthProgramStrategiesRepo } from './databaseRepos';
import { SettingsRepo } from './database';

// Een activatie die hangt houdt de volgende hooguit zo lang tegen; daarna loopt de rij door.
export const ACTIVATION_QUEUE_LIMIT_MS = 15000;

let tail: Promise<unknown> = Promise.resolve();

// Een fout van de ene activatie houdt de volgende niet tegen; de aanroeper krijgt zijn eigen fout.
export function serialActivation<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);
  // De grens loopt vanaf het moment dat deze job aan de beurt is (de vorige is dan klaar of losgelaten).
  const limit = tail.then(() => new Promise<void>((resolve) => setTimeout(resolve, ACTIVATION_QUEUE_LIMIT_MS)));
  tail = Promise.race([run.then(() => undefined, () => undefined), limit]);
  return run;
}

export interface StrengthBlockWritten {
  block: StrengthProgramStrategy;
  // Het voorstel werkte een blok van daarnet bij in plaats van een nieuw blok te maken.
  merged: boolean;
}

export async function writeStrengthBlock(strategy: StrengthProgramStrategy, now: Date = new Date()): Promise<StrengthBlockWritten> {
  const { retire, put } = strengthBlockWrite(await StrengthProgramStrategiesRepo.getAll(), strategy, now.getTime(), now.toISOString());
  if (retire) await StrengthProgramStrategiesRepo.put(retire);
  await StrengthProgramStrategiesRepo.put(put);
  const merged = put.id !== strategy.id;
  if (merged) {
    const moved = moveForgePlanEntry((await SettingsRepo.get()).strengthModel, strategy.id, put.id);
    if (moved) await SettingsRepo.set({ strengthModel: moved });
  }
  return { block: put, merged };
}
