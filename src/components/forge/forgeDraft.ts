// Het concept van de lopende Forge-sessie en de regel van het voorstel "toestel in ponden", uit ForgeWorkout.tsx.
// Puur: geen React.

import type { WorkoutExercise } from '../../engine/forgeWorkout';
import { cleanForgeLog, spotterEvents, type ForgeEvent } from '../../engine/forgeLog';
import { hasCalibrationRow } from '../../engine/calibration';
import { makeId } from '../../utils/id';
import type { Pause } from '../../engine/forgeSession';
import { poundStackProposal, poundStackText } from '../../engine/poundStack';
import { normalizeStepSwaps, type StepSwaps } from '../../engine/stepSwaps';
import { normalizeAddedExercises, type AddedExercises } from '../../engine/addedExercises';
import { normalizeSessionExtras } from '../../engine/sessionExtras';
import type { Rest } from './forgeWorkoutHelpers';

export const DRAFT_VERSION = 1;

export interface WorkoutDraft {
  v: number;
  savedAt: number;
  startedAt: number;
  exercises: WorkoutExercise[];
  rest?: Rest;
  // De tweede kolom van de tabel: het plan of vorige keer. Optioneel: een concept zonder veld opent op het plan.
  column?: 'target' | 'previous';
  // Of de rijen met Lichter gepland zijn; een concept van voor deze keuze heeft het niet.
  eased?: boolean;
  // Het verloop van de training (engine/forgeLog.ts) en het moment dat je het voor het laatst opende.
  // Optioneel: een concept van voor het verloop heeft ze niet.
  log?: ForgeEvent[];
  seen?: number;
  // De sessie (engine/forgeSession.ts): de klok is nu min startedAt min de pauzes. Optioneel: een concept van
  // voor de sessie heeft ze niet en werkt gewoon.
  pauses?: Pause[];
  lastActionAt?: number;
  // De ladderstappen waarmee deze sessie opende (engine/stepSwaps.ts); `null` is: geen. Een Akkoord tijdens de sessie
  // geldt vanaf de volgende sessie, ook na herladen. Optioneel: een concept van voor dit veld neemt de stappen van nu.
  stepSwaps?: StepSwaps | null;
  // De toevoegingen van Spieren voor de berg waarmee deze sessie opende (engine/addedExercises.ts); `null` is: geen.
  // Zoals de stappen: een Akkoord tijdens de sessie geldt vanaf de volgende keer, ook na herladen. Uit deze training
  // halen haalt hem ook hier weg. Optioneel: een concept van voor dit veld neemt de toevoegingen van nu.
  added?: AddedExercises | null;
  // Je Akkoord op de kaart IJkset in deze training. Met Lichter aan staat de set niet in de rijen, dus de rijen alleen
  // onthouden het niet. Optioneel: een concept van voor dit veld leest het uit de rijen.
  calAccepted?: boolean;
  // De oefeningen die je in deze sessie zelf erbij zette, alleen voor vandaag (engine/sessionExtras.ts, I-237). Optioneel:
  // een concept zonder veld heeft er geen.
  extra?: string[];
}

// Een bewaard concept zoals het uit de opslag komt: bruikbaar als het van deze versie is, oefeningen heeft en een
// starttijd. Een veld dat een ouder concept niet heeft (zoals `column`) is optioneel.
export function draftFromStore(d: Partial<WorkoutDraft> | undefined): WorkoutDraft | undefined {
  if (!d || d.v !== DRAFT_VERSION || !Array.isArray(d.exercises) || typeof d.startedAt !== 'number') return undefined;
  return d as WorkoutDraft;
}

// Of de ijkset in deze training aangenomen is: het bewaarde Akkoord, anders of de rij erin staat.
export function calAcceptedOf(restored: Pick<WorkoutDraft, 'calAccepted' | 'exercises'> | undefined): boolean {
  if (restored && typeof restored.calAccepted === 'boolean') return restored.calAccepted || hasCalibrationRow(restored.exercises);
  return hasCalibrationRow(restored?.exercises);
}

// De ladderstappen van een sessie: die van het concept als het ze heeft, anders die van nu.
export function sessionStepSwaps(restored: Pick<WorkoutDraft, 'stepSwaps'> | undefined, current: StepSwaps | undefined): StepSwaps | undefined {
  if (restored && restored.stepSwaps !== undefined) return normalizeStepSwaps(restored.stepSwaps);
  return current;
}

// De toevoegingen van een sessie: die van het concept als het ze heeft, anders die van nu.
export function sessionAddedExercises(restored: Pick<WorkoutDraft, 'added'> | undefined, current: AddedExercises | undefined): AddedExercises | undefined {
  if (restored && restored.added !== undefined) return normalizeAddedExercises(restored.added);
  return normalizeAddedExercises(current);
}

// De oefeningen erbij van een sessie: alleen uit het concept, want ze staan nergens anders.
export function sessionExtrasOf(restored: Pick<WorkoutDraft, 'extra'> | undefined): string[] {
  return normalizeSessionExtras(restored?.extra);
}

// Het veld in het concept: alleen als je er een erbij zette, zodat een concept zonder ze eruitziet als voorheen.
export function draftExtraField(extra: readonly string[]): Pick<WorkoutDraft, 'extra'> {
  return extra.length > 0 ? { extra: [...extra] } : {};
}

// Het laatste moment van handelen in een concept: het bewaarde moment, of de laatst afgevinkte set, of het wegschrijven.
export function lastActionOfDraft(d: Partial<WorkoutDraft>, startedAt: number): number {
  const ticks = (d.exercises ?? []).flatMap((e) => e.rows.map((r) => r.doneAt)).filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  const saved = typeof d.lastActionAt === 'number' ? d.lastActionAt : typeof d.savedAt === 'number' ? d.savedAt : startedAt;
  return Math.max(saved, ...ticks);
}

// De regel van het voorstel "toestel in ponden", of undefined.
export function poundLine(ex: WorkoutExercise, profile: Parameters<typeof poundStackProposal>[1]): string | undefined {
  const p = poundStackProposal(ex, profile);
  return p ? poundStackText(p) : undefined;
}

// Het verloop bij het openen: leeg, of het bewaarde verloop, met het teken "Zonder spotter" van het plan van nu.
export function initialForgeLog(workout: WorkoutExercise[], restored: WorkoutDraft | undefined, readOnly: boolean): ForgeEvent[] {
  if (readOnly) return restored ? (cleanForgeLog(restored.log) ?? []) : [];
  const fresh = spotterEvents(workout, Date.now(), () => makeId('fe'));
  if (!restored) return fresh;
  // Een concept van voor Zonder spotter krijgt het plan van nu (mergeDraft); het teken komt dan ook in het verloop.
  const kept = cleanForgeLog(restored.log) ?? [];
  return [...kept, ...fresh.filter((f) => !kept.some((k) => k.kind === 'spotter' && k.exerciseId === f.exerciseId))];
}

// De tweede kolom van de tabel bij het openen: wat het concept bewaarde, anders het plan. Elke nieuwe training begint op het plan.
export function columnOfDraft(restored: Pick<WorkoutDraft, 'column'> | undefined): 'target' | 'previous' {
  return restored?.column === 'previous' ? 'previous' : 'target';
}
