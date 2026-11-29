// ASCEND: een opwarmset later in de training, die vaak overbodig is (leg press na squat en deadlift).
// Pure functies; geen React, geen opslag. Besluit: docs/beslissingen/2026-11-14-opwarmset-later.md.
//
// Kort. Forge geeft een oefening op hetzelfde bewegingspatroon als een oefening ervoor, op een lichaamsdeel dat al
// warm is, één aanloopset ('ramp' in engine/warmup.ts). Die set blijft staan, maar gedempt en met één zin waarom:
// afvinken telt als opwarmset, laten liggen telt niet als gemist en nergens mee (opwarmsets tellen nooit als
// werkset, engine/workSets.ts#isWorkSet). Een nieuwe spiergroep of een nieuw patroon krijgt geen zin en geen
// demping. Met Opwarmen per oefening krijgt elke samengestelde oefening de volle opbouw: dan is er niets te dempen.
// De zin en de demping lezen wat er is afgevinkt, niet de geplande volgorde (`warmNow`): de bron moet nog op zijn
// plek staan en minstens één afgevinkte set hebben. Geruild voor een oefening op hetzelfde patroon blijft hij warm,
// en de zin noemt de nieuwe oefening (docs/beslissingen/2026-11-29-opwarmset-na-ruil.md). Anders is het een gewone
// opwarmset.

import { exerciseById } from '../data/exercises';
import type { Exercise } from '../models/exercise';
import type { WarmupScope } from './strengthSettings';
import { isCompound, newWarmState, noteWorked, warmupKind, type WarmKind, type WarmSource, type WarmState } from './warmup';

interface Row {
  kind: string;
  warmAlready?: boolean;
  done: boolean;
}
interface Block {
  slot: string;
  name: string;
  // Voor de ruil op hetzelfde patroon (warmSourceNow); een onbekende oefening (`known: false`) heeft geen patroon.
  exerciseId?: string;
  known?: boolean;
  rows: Row[];
  warmFrom?: string;
  warmFromSlot?: string;
}

// De oefening die deze opwarmset volgens de planning al deed, of undefined als de opwarmset gewoon nodig is.
// `kind` is wat Forge voor deze oefening koos (met de instelling Opwarmen per al meegerekend).
export function warmAlready(exercise: Exercise | undefined, kind: WarmKind, state: WarmState): WarmSource | undefined {
  if (!exercise || kind !== 'ramp') return undefined;
  return state.by.get(exercise.pattern);
}

// Hetzelfde, gegeven de oefeningen ervoor (met de naam zoals op het scherm); de naam van de bron. Een oefening
// ervoor zonder opwarmsets (`warmed: false`) maakt niets warm.
export function warmAlreadyAfter(exercise: Exercise | undefined, before: { exercise: Exercise; name?: string; warmed?: boolean }[], scope: WarmupScope): string | undefined {
  const state = newWarmState();
  for (const b of before) noteWorked(state, b.exercise, b.warmed ?? true, b.name ? { name: b.name } : undefined);
  const kind: WarmKind = scope === 'exercise' && exercise && isCompound(exercise) ? 'full' : warmupKind(exercise, state);
  return warmAlready(exercise, kind, state)?.name;
}

const patternOf = (b: Block) => (b.known !== false && b.exerciseId ? exerciseById(b.exerciseId)?.pattern : undefined);

// De bron zoals hij nu gedaan is, met de naam voor de zin; undefined als het een gewone opwarmset is. Zijn plek staat
// nog in de training en er is minstens één set van afgevinkt. Met dezelfde naam, of geruild voor een oefening op
// hetzelfde patroon als deze (dan de nieuwe naam). Een concept zonder `warmFromSlot` (van voor deze regel) is gewoon.
export function warmSourceNow(workout: readonly Block[], ex: Block): string | undefined {
  if (!ex.warmFrom || !ex.warmFromSlot || ex.warmFromSlot === ex.slot) return undefined;
  const source = workout.find((e) => e.slot === ex.warmFromSlot);
  if (!source || !source.rows.some((r) => r.done)) return undefined;
  if (source.name === ex.warmFrom) return source.name;
  const pattern = patternOf(ex);
  return pattern && patternOf(source) === pattern ? source.name : undefined;
}

// Is de bron nu echt gedaan (warmSourceNow)?
export function warmNow(workout: readonly Block[], ex: Block): boolean {
  return warmSourceNow(workout, ex) !== undefined;
}

// De zin onder de gedempte opwarmset. Het feit eerst, dan wanneer je hem toch doet.
export function warmAlreadyLine(exercise: Pick<Exercise, 'loadsLegs' | 'resistance'> | undefined, from: string): string {
  const part = exercise?.loadsLegs ? 'Je benen zijn' : 'Je bovenlichaam is';
  const machine = exercise?.resistance === 'machine_stack' || exercise?.resistance === 'machine_plates';
  return `${part} warm van de ${from}. Twijfel je over ${machine ? 'de stoel of het gewicht' : 'het gewicht'}, doe hem dan.`;
}

// Staat deze opwarmrij gedempt? Een geplande rij van zo'n oefening (Forge zet `warmAlready` alleen met de instelling
// Opwarmset later dempen aan), nog niet afgevinkt, en de bron is gedaan (`warm`, uit `warmNow`).
export function mutedWarmup(row: Row, warm: boolean): boolean {
  return warm && row.kind === 'warmup' && !!row.warmAlready && !row.done;
}

// Een rij die je mag laten liggen: gedaan, of een gedempte opwarmset.
export function leftAlone(row: Row, warm: boolean): boolean {
  return row.done || mutedWarmup(row, warm);
}

// Alle rijen van de oefening zijn af (een gedempte opwarmset mag blijven liggen) en er is iets afgevinkt.
export function allTicked(workout: readonly Block[], ex: Block): boolean {
  const warm = warmNow(workout, ex);
  return ex.rows.some((r) => r.done) && ex.rows.every((r) => leftAlone(r, warm));
}

// De hele training is af, op dezelfde manier.
export function workoutLeftAlone(workout: readonly Block[]): boolean {
  return workout.every((e) => {
    const warm = warmNow(workout, e);
    return e.rows.every((r) => leftAlone(r, warm));
  });
}
