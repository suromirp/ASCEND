// The course of a training: which set went from what to what, and why. It is derived from the rows before and after a
// change, kept beside the draft, and stored when the log is made. It is never written into an existing log later.

import type { ForgeEvent, ForgeEventKind, ForgeSetState } from '../../../../models/forgeLog';
import type { WorkoutExercise, WorkoutRow } from '../forgeWorkout/workoutRow';

export const FORGE_LOG_MAX = 200;
/**
 * Milliseconds within which a second change of the same set counts as the same action, because typing a number takes
 * several keys and a step several taps.
 */
export const MERGE_MS = 60_000;
// Added to a weight change when Forge, not you, set the reps of that set, so that the course does not say "zelf
// aangepast" about reps you never typed.
const RECKONED_REPS_FACT = 'Herhalingen door Forge meegerekend.';

function stateOf(row: Pick<WorkoutRow, 'weightKg' | 'reps' | 'rir'>): ForgeSetState {
  return {
    ...(row.weightKg !== undefined ? { kg: row.weightKg } : {}),
    ...(row.reps !== undefined ? { reps: row.reps } : {}),
    ...(row.rir !== undefined ? { rir: row.rir } : {}),
  };
}

const sameState = (a: ForgeSetState | undefined, b: ForgeSetState | undefined) => a?.kg === b?.kg && a?.reps === b?.reps && a?.rir === b?.rir;

/** "1" for the first work set, "W1" for the first warm-up set. */
export function setLabel(ex: Pick<WorkoutExercise, 'rows'>, rowId: string): string {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row) return '';
  const same = ex.rows.filter((r) => r.kind === row.kind);
  const n = same.findIndex((r) => r.id === rowId) + 1;
  return row.kind === 'warmup' ? `W${n}` : String(n);
}

export type ForgeCause =
  // You changed something. `edited` is the set you touched; what changed in other work sets because of it was passed
  // on.
  | { kind: 'eigen'; edited?: { slot: string; rowId: string } }
  | { kind: 'bijgestuurd' }
  // Forge reckoned along after a tick. `via` is the set you ticked or chose the RIR for. Without it (an older draft)
  // the sentence says "je vorige set".
  | { kind: 'meegerekend'; via?: { slot: string; rowId: string } }
  // A change that is no event: a new plan, a swapped exercise, a tick.
  | { kind: 'negeer' };

/** Only sets whose weight, reps or RIR changed without being ticked or unticked in the same step. */
export function deriveChanges(before: WorkoutExercise[], after: WorkoutExercise[], cause: ForgeCause, at: number, newId: () => string): ForgeEvent[] {
  if (cause.kind === 'negeer') return [];
  const out: ForgeEvent[] = [];
  for (const ex of after) {
    const was = before.find((e) => e.slot === ex.slot);
    if (!was || was.exerciseId !== ex.exerciseId) continue;
    const editedRow = cause.kind === 'eigen' && cause.edited?.slot === ex.slot ? cause.edited.rowId : undefined;
    for (const row of ex.rows) {
      const old = was.rows.find((r) => r.id === row.id);
      if (!old || old.done !== row.done) continue;
      // The set that caused the reckoning, because you chose its RIR, gets no line of its own.
      if (cause.kind === 'meegerekend' && cause.via?.slot === ex.slot && cause.via.rowId === row.id) continue;
      const from = stateOf(old);
      const to = stateOf(row);
      if (sameState(from, to)) continue;
      let kind: ForgeEventKind;
      if (cause.kind === 'bijgestuurd') kind = 'bijgestuurd';
      else if (cause.kind === 'meegerekend') kind = 'meegerekend';
      else if (editedRow === undefined || row.id === editedRow) kind = 'eigen';
      else {
        // Only work sets: warm-up sets follow the first weight by themselves.
        if (row.kind !== 'work') continue;
        kind = 'doorgevoerd';
      }
      // When the reps changed too and are Forge's new estimate, the reason says so. Reps you typed or that moved
      // along from another set leave `forgeReps` as it was.
      const reckonedReps = editedRow !== undefined && (kind === 'eigen' || kind === 'doorgevoerd') && from.reps !== to.reps && row.reps !== undefined && row.reps === row.forgeReps && row.forgeReps !== old.forgeReps;
      out.push({
        id: newId(),
        at,
        exerciseId: ex.exerciseId,
        exercise: ex.name,
        rowId: row.id,
        set: setLabel(ex, row.id),
        kind,
        from,
        to,
        ...(kind === 'doorgevoerd' && editedRow ? { via: setLabel(ex, editedRow) } : {}),
        ...(reckonedReps ? { fact: RECKONED_REPS_FACT } : {}),
        ...(cause.kind === 'meegerekend' && cause.via?.slot === ex.slot && ex.rows.some((r) => r.id === cause.via!.rowId) ? { via: setLabel(ex, cause.via.rowId) } : {}),
      });
    }
  }
  return out;
}

export function underRangeEvent(ex: WorkoutExercise, row: WorkoutRow, at: number, id: string): ForgeEvent {
  const t = row.target;
  const range = t.repsLow === t.repsHigh ? `${t.repsLow}` : `${t.repsLow} tot ${t.repsHigh}`;
  return {
    id, at, exerciseId: ex.exerciseId, exercise: ex.name, rowId: row.id, set: setLabel(ex, row.id), kind: 'onder',
    to: stateOf(row),
    fact: `Onder het bereik van ${range} herhalingen${t.rir !== undefined ? ` met ${t.rir} over` : ''}.`,
  };
}

export function noFitEvent(ex: WorkoutExercise, fit: { rowId?: string; setNo?: number; weightKg?: number; repsLow: number; repsHigh: number }, at: number, id: string): ForgeEvent | undefined {
  if (fit.rowId === undefined) return undefined;
  const range = fit.repsLow === fit.repsHigh ? `${fit.repsLow}` : `${fit.repsLow} tot ${fit.repsHigh}`;
  return {
    id, at, exerciseId: ex.exerciseId, exercise: ex.name, rowId: fit.rowId, set: fit.setNo !== undefined ? String(fit.setNo) : setLabel(ex, fit.rowId), kind: 'past-niet',
    ...(fit.weightKg !== undefined ? { to: { kg: fit.weightKg } } : {}),
    fact: `Geen gewicht van dit toestel past bij ${range} herhalingen.`,
  };
}

/** `label` is the number of the set at that moment, because numbers shift when a set comes or goes. */
export function setCountEvent(kind: 'toegevoegd' | 'weggehaald', ex: Pick<WorkoutExercise, 'exerciseId' | 'name'>, row: WorkoutRow, label: string, at: number, id: string): ForgeEvent {
  return {
    id, at, exerciseId: ex.exerciseId, exercise: ex.name, rowId: row.id, set: label, kind,
    ...(kind === 'toegevoegd' ? { to: stateOf(row) } : {}),
    fact: kind === 'toegevoegd' ? 'Je voegde deze set zelf toe.' : 'Je haalde deze set zelf weg.',
  };
}

/**
 * At the start: the sets where Forge asked for at least 1 in reserve, because going to failure without a spotter is
 * dangerous.
 */
export function spotterEvents(workout: WorkoutExercise[], at: number, newId: () => string): ForgeEvent[] {
  const out: ForgeEvent[] = [];
  for (const ex of workout) {
    const rows = ex.rows.filter((r) => r.kind === 'work' && r.target.spotter);
    if (rows.length === 0) continue;
    const labels = rows.map((r) => setLabel(ex, r.id));
    out.push({
      id: newId(), at, exerciseId: ex.exerciseId, exercise: ex.name, rowId: rows[0].id,
      set: labels.length === 1 ? labels[0] : `${labels[0]} tot ${labels[labels.length - 1]}`,
      kind: 'spotter',
      to: { rir: 1 },
      fact: 'Zonder spotter schrijft Forge minstens 1 over voor. 0 invullen kan altijd.',
    });
  }
  return out;
}

/**
 * A second change of the same set, of the same kind and shortly after, is one action: it keeps the first beginning
 * and the last end, and it disappears when nothing changed in the end.
 */
export function appendEvents(log: ForgeEvent[], events: ForgeEvent[]): ForgeEvent[] {
  let out = log;
  for (const ev of events) {
    const i = out.findLastIndex((e) => e.rowId === ev.rowId && e.kind === ev.kind && e.exerciseId === ev.exerciseId);
    const prev = i >= 0 ? out[i] : undefined;
    const mergeable = prev && (ev.kind === 'eigen' || ev.kind === 'doorgevoerd') && ev.at - prev.at <= MERGE_MS;
    if (prev && mergeable) {
      if (sameState(prev.from, ev.to)) out = out.filter((_, k) => k !== i);
      else {
        // The reason about the reps follows the last step. If Forge set them now, it is there; if they stayed equal,
        // what was there stays; if you typed them after that, it goes.
        const fact = ev.fact ?? (ev.to?.reps === prev.to?.reps ? prev.fact : undefined);
        const { fact: _old, ...rest } = prev;
        void _old;
        out = out.map((e, k) => (k === i ? { ...rest, at: ev.at, to: ev.to, ...(fact ? { fact } : {}) } : e));
      }
      continue;
    }
    // The same message twice (a set you tick, untick and tick again) stays one.
    if (prev && (ev.kind === 'onder' || ev.kind === 'past-niet') && ev.at - prev.at <= MERGE_MS) {
      out = out.map((e, k) => (k === i ? { ...ev, id: prev.id } : e));
      continue;
    }
    out = [...out, ev];
  }
  return out.length > FORGE_LOG_MAX ? out.slice(out.length - FORGE_LOG_MAX) : out;
}

/**
 * Only a `past-niet` message can be open, as long as that set still stands as it did. Once you changed, ticked or
 * removed it, it is solved. All other kinds are facts.
 */
export function isOpen(ev: ForgeEvent, workout: WorkoutExercise[]): boolean {
  if (ev.kind !== 'past-niet') return false;
  const row = workout.find((e) => e.exerciseId === ev.exerciseId)?.rows.find((r) => r.id === ev.rowId);
  return !!row && !row.done && !row.edited && (ev.to?.kg === undefined || row.weightKg === ev.to.kg);
}

// The kinds that deserve a dot: what Forge did or saw. What you changed yourself you already know, and the spotter
// mark is already at the set.

const NOTABLE: ForgeEventKind[] = ['bijgestuurd', 'doorgevoerd', 'onder', 'past-niet'];

/** Since you last opened the course. A solved message does not count. */
export function unseenCount(log: ForgeEvent[], seenAt: number, workout: WorkoutExercise[]): number {
  return log.filter((e) => e.at > seenAt && NOTABLE.includes(e.kind) && (e.kind !== 'past-niet' || isOpen(e, workout))).length;
}
