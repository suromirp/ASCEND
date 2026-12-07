// Opslag van de gehaalde krachtmijlpalen (Krachtblok-wizard fase 4, ontwerp 6.4), naar het voorbeeld van
// storage/skillGoals.ts: één sleutel in de meta-opslag. Elke schrijfactie leest, voegt toe en schrijft in één
// readwrite-transactie (MetaRepo.update), zodat een import die tegelijk schrijft geen rijen kwijtraakt; daarbovenop
// lopen de schrijfacties van deze module achter elkaar (een keten op moduleniveau).
//
// Append-only: een rij wordt alleen toegevoegd, nooit herschreven of weggehaald (E4.9). Niets hier raakt de
// planning, een log of het niveau.

import { MetaRepo } from './database';
import { readStrengthMilestoneStore } from './migrationsStrengthMilestones';
import { reachedMilestones, type MilestoneInput } from '../engine/strengthMilestones';
import type { StrengthMilestoneRow, StrengthMilestoneStore } from '../models/strengthMilestone';

export const STRENGTH_MILESTONES_KEY = 'strengthMilestones';

// Wat de opslag nodig heeft; de tests geven er een eigen in om een fout halverwege na te spelen.
export interface StrengthMilestonesMeta {
  get: (key: string) => Promise<unknown>;
  // Lezen en schrijven in één transactie; `change` is synchroon (databaseRepos.ts#MetaRepo.update).
  update: (key: string, change: (stored: unknown) => unknown) => Promise<unknown>;
}

const metaRepo: StrengthMilestonesMeta = { get: (key) => MetaRepo.get<unknown>(key), update: (key, change) => MetaRepo.update<unknown>(key, change) };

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
// De rijen worden één keer berekend, buiten de transactie (reachedMilestones is deterministisch: dezelfde invoer geeft
// dezelfde ids). Binnen de transactie wordt alleen gefilterd op ids die er dan al staan, ook na een import tussendoor.
// Een nieuwe rij krijgt `recordedAt`: wanneer hij in de lijst kwam (R31, een keuze op dezelfde dag).
export async function recordStrengthMilestones(input: MilestoneInput, meta: StrengthMilestonesMeta = metaRepo, now: () => string = () => new Date().toISOString()): Promise<RecordedMilestones> {
  const reached = reachedMilestones(input);
  return serial(async () => {
    // Eerst kijken of er iets bij komt; zo schrijft een gewone afronding zonder mijlpaal niets.
    const before = await loadStrengthMilestones(meta);
    if (notIn(before.rows, reached).length === 0) return { store: before, added: [] };
    let result: RecordedMilestones = { store: before, added: [] };
    await meta.update(STRENGTH_MILESTONES_KEY, (stored) => {
      // Wat er nu echt staat, ook als een import er net rijen bij zette; alleen erbij.
      const store = readStrengthMilestoneStore(stored);
      const at = now();
      const added = notIn(store.rows, reached).map((r) => ({ ...r, recordedAt: at }));
      result = { store: { rows: [...store.rows, ...added] }, added };
      return added.length > 0 ? result.store : stored;
    });
    return result;
  });
}

function notIn(stored: readonly StrengthMilestoneRow[], reached: readonly StrengthMilestoneRow[]): StrengthMilestoneRow[] {
  const have = new Set(stored.map((r) => r.id));
  return reached.filter((r) => !have.has(r.id));
}
