// Kleine hulpjes en typen die het workoutscherm van Forge (ForgeWorkout.tsx) deelt met zijn onderdelen, zonder JSX.

import type { FieldName } from '../../engine/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../engine/forgeWorkout';
import type { GymProfile } from '../../engine/strengthSettings';
import type { Exercise } from '../../models/exercise';
import type { SetBand, SetTarget } from '../../models/training';
import { programLine } from '../../engine/programLine';
import { isOwnRow } from '../../engine/forgeRows';
import { addOnsFor, formatAddOns } from '../../engine/machineWeights';

export interface Rest {
  endsAt: number;
  total: number;
  name: string;
  // Na de rust komt een nieuwe oefening (niet de volgende set): een andere klank (engine/restSounds.ts).
  nextExercise?: boolean;
}

export const clock = () => Date.now();

export const isAssisted = (ex: WorkoutExercise) => exerciseOf(ex)?.resistance === 'assisted_bodyweight';

// "W" voor een opwarmset, anders het nummer van de werkset.
export function dockRowLabel(ex: WorkoutExercise, index: number): string {
  const row = ex.rows[index];
  if (!row) return '';
  if (row.kind === 'warmup') return 'W';
  return String(ex.rows.slice(0, index + 1).filter((r) => r.kind === 'work').length);
}

// De regel onder de naam van een oefening: wat je programma vraagt ("4 sets van 6 tot 8 met 2 over"), uit de
// werksets van het voorschrift. Eigen sets tellen niet mee; een oefening op tijd of een houding heeft geen regel
// (dan staat het aantal sets er). Alleen woorden, geen rekenwerk (engine/programLine.ts).
export function prescriptionLine(ex: WorkoutExercise): string | undefined {
  if (ex.timed || ex.hold) return undefined;
  const sets: SetTarget[] = ex.rows
    .filter((r) => r.kind === 'work' && !isOwnRow(r))
    .map((r) => ({ repsLow: r.target.repsLow, repsHigh: r.target.repsHigh, rir: r.target.rir ?? 0, ...(r.target.failure ? { failure: true } : {}), ...(r.target.open ? { open: true } : {}) }));
  return sets.length > 0 ? programLine(sets) : undefined;
}

// De handelingen van de tabel. Eén vaste set (nooit een nieuwe functie per render),
// zodat een oefening alleen opnieuw tekent als hijzelf verandert.
export interface BlockActions {
  // Wisselt de tweede kolom van de tabel tussen Plan en Vorige keer (alleen binnen deze training).
  column: () => void;
  fold: (slot: string) => void;
  menu: (slot: string) => void;
  tick: (slot: string, rowId: string) => void;
  open: (slot: string, rowId: string, name: FieldName) => void;
  take: (slot: string, rowId: string) => void;
  rowMenu: (slot: string, rowId: string) => void;
  rir: (slot: string, rowId: string) => void;
  // "Hoeveel over?" na het afvinken: je RIR in één tik.
  quickRir: (slot: string, rowId: string, rir: number) => void;
  // Het toestel als ponden opslaan, of het voorstel laten liggen.
  poundSave: (slot: string) => void;
  poundKeep: (slot: string) => void;
  add: (slot: string) => void;
  lighter: (slot: string) => void;
  // "Zwaarder" en "Liever niet" bij het voorstel zwaarder (I-384).
  heavier: (slot: string) => void;
  keepHeavier: (slot: string) => void;
  // Zelf zetten (I-398): Ongedaan maken van wat Forge zelf zwaarder zette, en de reden bij de markering.
  undoHeavier: (slot: string) => void;
  heavierWhy: (slot: string) => void;
  // Terugzetten van de stap omhoog die Forge rekent mee zette.
  unraise: (slot: string) => void;
  keep: (slot: string) => void;
  fill: (slot: string) => void;
  keepFit: (slot: string) => void;
  // Uitleg bij "1 over, zonder spotter".
  spotter: () => void;
  // Terugdraaien van de stand die net onthouden werd (alleen die stand, niet de set).
  standUndo: () => void;
  // Stap lichter of Stap zwaarder: naar die stap van de ladder, via dezelfde weg als Ruilen.
  step: (slot: string, exerciseId: string) => void;
  // Het blad bij het bolletje van eigen gewicht (BodyLoad.tsx).
  bodyLoad: (slot: string) => void;
  // Het blad Ruilen, vanuit de hint bij een klacht (engine/painForge.ts).
  swapSheet: (slot: string) => void;
  // De band voor de open sets (null is geen band), en "Ging het netjes?" (undefined is onbekend).
  band: (slot: string, band: SetBand | null) => void;
  clean: (slot: string, rowId: string, clean: boolean | undefined) => void;
  // Een set weghalen (vegen of het setmenu), terugzetten wat je van het programma weghaalde, de melding terugdraaien.
  remove: (slot: string, rowId: string) => void;
  restore: (slot: string) => void;
  undo: () => void;
}

// De regel onder "Tussengewicht van dit toestel" in het menu van een oefening.
export function addOnMenuSub(profile: GymProfile, exercise: Exercise | undefined): string {
  const list = addOnsFor(profile, exercise);
  return list.length > 0 ? `${formatAddOns(list)} erbij, in ${profile.name}.` : `Geen los gewicht in ${profile.name}.`;
}
