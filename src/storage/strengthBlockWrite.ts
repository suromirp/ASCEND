// ASCEND: het blok van een Krachtblok schrijven, een voor een (I-350). Twee Akkoorden vlak na elkaar (een dubbele tik,
// of restartProgram naast activateStrengthProgram) lazen allebei de opslag voor de ander schreef en maakten zo twee
// blokken, het eerste meteen 'completed'. Nu loopt elke activatie na de vorige en leest hij de opslag pas als hij
// aan de beurt is; een tweede blok vlak na het eerste werkt dat bij (engine/strengthProgram.ts#strengthBlockWrite).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { strengthBlockWrite } from '../engine/strengthProgram';
import { StrengthProgramStrategiesRepo } from './databaseRepos';

let tail: Promise<unknown> = Promise.resolve();

// Een fout van de ene activatie houdt de volgende niet tegen; de aanroeper krijgt zijn eigen fout.
export function serialActivation<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);
  tail = run.catch(() => undefined);
  return run;
}

export async function writeStrengthBlock(strategy: StrengthProgramStrategy, now: Date = new Date()): Promise<StrengthProgramStrategy> {
  const { retire, put } = strengthBlockWrite(await StrengthProgramStrategiesRepo.getAll(), strategy, now.getTime(), now.toISOString());
  if (retire) await StrengthProgramStrategiesRepo.put(retire);
  await StrengthProgramStrategiesRepo.put(put);
  return put;
}
