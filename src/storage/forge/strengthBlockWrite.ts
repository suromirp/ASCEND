// Writes the block of a Krachtblok, one activation at a time. Two Akkoorden right after each other would both read
// the storage before the other wrote and make two blocks. A new block right after the previous one updates that block
// (strengthBlockWrite), and whatever hangs on the block id then moves along (strengthBlockMerge.ts).

import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { strengthBlockWrite } from '../../engine/forge/program/strengthProgram';
import type { MovedBlock } from '../../engine/forge/program/strengthBlockUndo';
import { planStartedNow } from '../../engine/forge/program/strengthRamp';
import { moveSwaps, normalizeExerciseSwaps, type SwapMove } from '../../engine/forge/session/exerciseSwaps';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import type { AppSettings } from '../settings/databaseSettings';
import { moveForgePlanEntry } from '../../engine/forge/program/strengthBlockMerge';
import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { getDB } from '../core/databaseSchema';
import { SessionLogsRepo, StrengthProgramStrategiesRepo, withDerivedWeek } from '../core/databaseRepos';
import { SettingsRepo } from '../core/database';

/** The longest an activation that hangs may hold up the next one. */
export const ACTIVATION_QUEUE_LIMIT_MS = 15000;

let tail: Promise<unknown> = Promise.resolve();

/**
 * A job past the limit is let go and may write nothing more, because a later job may have stored other choices.
 * `check()` then throws; call it before every write.
 */
export interface ActivationTicket {
  released: () => boolean;
  check: () => void;
}
export class ActivationReleased extends Error {
  constructor() {
    super('Deze activatie is losgelaten en schrijft niets meer.');
  }
}

/** An error of one activation does not stop the next; the caller gets its own error. */
export function serialActivation<T>(job: (ticket: ActivationTicket) => Promise<T>): Promise<T> {
  let released = false;
  const ticket: ActivationTicket = {
    released: () => released,
    check: () => {
      if (released) throw new ActivationReleased();
    },
  };
  const run = tail.then(() => job(ticket), () => job(ticket));
  // The limit starts when this job's turn comes: the previous one is then done or let go.
  const limit = tail.then(() => new Promise<void>((resolve) => setTimeout(() => { released = true; resolve(); }, ACTIVATION_QUEUE_LIMIT_MS)));
  tail = Promise.race([run.then(() => undefined, () => undefined), limit]);
  return run;
}

export interface StrengthBlockWritten {
  block: StrengthProgramStrategy;
  /** The proposal updated the block of a moment ago instead of making a new one. */
  merged: boolean;
}

/**
 * When merging, the emphasis moves to the stored id first and the block follows. If the move fails, nothing of the
 * block is written. If the block fails after it, the emphasis already sits under the block that stays, and Akkoord
 * reports it as half done.
 */
export async function writeStrengthBlock(strategy: StrengthProgramStrategy, now: Date = new Date(), ticket?: ActivationTicket): Promise<StrengthBlockWritten> {
  const [strategies, logs] = await Promise.all([StrengthProgramStrategiesRepo.getAll(), SessionLogsRepo.getAll()]);
  const { retire, put } = strengthBlockWrite(strategies, strategy, now.getTime(), now.toISOString(), logs);
  const merged = put.id !== strategy.id;
  if (merged) {
    ticket?.check();
    const { strengthModel } = await SettingsRepo.get();
    const moved = moveForgePlanEntry(strengthModel, strategy.id, put.id);
    if (moved) await SettingsRepo.set({ strengthModel: moved }, { strengthBase: strengthModel });
  }
  if (retire) {
    ticket?.check();
    await StrengthProgramStrategiesRepo.put(retire);
  }
  ticket?.check();
  await StrengthProgramStrategiesRepo.put(put);
  return { block: put, merged };
}

/**
 * The rows of a placement, its record in the change log, the block that starts with them and the exercises, the
 * build-up and the light week that waited for its start, all or nothing: a block whose trainings stand now but that starts
 * later would run too long. Gives back what moved. `plan` is the block whose trainings stand now, with the start it had.
 */
export async function writePlacementRows(args: { rows: readonly PlannedSession[]; proposal: PlanChangeProposal; block?: StrengthProgramStrategy; move?: SwapMove; plan?: { blockId: string; from?: string; today: string }; ticket: ActivationTicket }): Promise<Pick<MovedBlock, 'swaps' | 'plan'>> {
  const { rows, proposal, block, move, plan, ticket } = args;
  const db = await getDB();
  ticket.check();
  const tx = db.transaction(['plannedSessions', 'planChangeProposals', 'strengthProgramStrategies', 'meta'], 'readwrite');
  // An error in the transaction also comes through `done`; without this catch it would count as unhandled.
  tx.done.catch(() => undefined);
  try {
    for (const row of rows) await tx.objectStore('plannedSessions').put(withDerivedWeek(row));
    if (block) await tx.objectStore('strengthProgramStrategies').put(block);
    const moved: Pick<MovedBlock, 'swaps' | 'plan'> = {};
    if (move || plan) {
      const stored = (await tx.objectStore('meta').get('settings')) as Partial<AppSettings> | undefined;
      let model = stored?.strengthModel;
      const before = normalizeExerciseSwaps(model?.exerciseSwaps);
      const after = move ? moveSwaps(before, move) : before;
      if (move && stableJson(before) !== stableJson(after)) {
        model = { ...model, exerciseSwaps: after };
        moved.swaps = { move, before, after };
      }
      const entry = plan && model?.forgePlan?.[plan.blockId];
      const started = plan && planStartedNow(entry, plan.from, plan.today);
      if (plan && started) {
        model = { ...model, forgePlan: { ...model?.forgePlan, [plan.blockId]: { ...entry, ...started.after } } };
        moved.plan = started;
      }
      if (moved.swaps || moved.plan) await tx.objectStore('meta').put({ ...stored, strengthModel: model }, 'settings');
    }
    await tx.objectStore('planChangeProposals').put(proposal);
    await tx.done;
    return moved;
  } catch (err) {
    try { tx.abort(); } catch { /* Already aborted. */ }
    await tx.done.catch(() => undefined);
    throw err;
  }
}
