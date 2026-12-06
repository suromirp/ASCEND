// Opslag van de gehaalde krachtmijlpalen (Krachtblok-wizard fase 4, ontwerp 6.4), naar het voorbeeld van
// storage/skillGoals.ts: één sleutel in de meta-opslag. Elke schrijfactie leest wat er nu staat en schrijft de hele
// lijst in één put; de schrijfacties lopen achter elkaar (een keten op moduleniveau), zodat een tweede schrijfactie
// nooit een oudere stand terugschrijft over een nieuwere heen.
//
// Append-only: een rij wordt alleen toegevoegd, nooit herschreven of weggehaald (E4.9). Niets hier raakt de
// planning, een log of het niveau.

import { MetaRepo } from './database';
import { readStrengthMilestoneStore } from './migrationsStrengthMilestones';
import { newMilestoneRows, type MilestoneInput } from '../engine/strengthMilestones';
import type { StrengthMilestoneRow, StrengthMilestoneStore } from '../models/strengthMilestone';

export const STRENGTH_MILESTONES_KEY = 'strengthMilestones';

// Wat de opslag nodig heeft; de tests geven er een eigen in om een fout halverwege na te spelen.
export interface StrengthMilestonesMeta {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown) => Promise<unknown>;
}

const metaRepo: StrengthMilestonesMeta = { get: (key) => MetaRepo.get<unknown>(key), set: (key, value) => MetaRepo.set(key, value) };

// De keten: elke schrijfactie wacht tot de vorige klaar is, ook als die mislukte.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

export async function loadStrengthMilestones(meta: StrengthMilestonesMeta = metaRepo): Promise<StrengthMilestoneStore> {
  return readStrengthMilestoneStore(await meta.get(STRENGTH_MILESTONES_KEY));
}

export interface RecordedMilestones {
  store: StrengthMilestoneStore;
  // De rijen die er nu bij kwamen. Een melding hoort alleen bij die van de net afgeronde training
  // (engine/strengthMilestones.ts#milestonesOfLog, R36).
  added: StrengthMilestoneRow[];
}

// Wat de logs nu halen en nog niet in de lijst staat, als rij erbij. Schrijft alleen als er iets bij komt.
export async function recordStrengthMilestones(input: MilestoneInput, meta: StrengthMilestonesMeta = metaRepo): Promise<RecordedMilestones> {
  return serial(async () => {
    const store = await loadStrengthMilestones(meta);
    const added = newMilestoneRows(store.rows, input);
    if (added.length === 0) return { store, added };
    const next: StrengthMilestoneStore = { rows: [...store.rows, ...added] };
    await meta.set(STRENGTH_MILESTONES_KEY, next);
    return { store: next, added };
  });
}
