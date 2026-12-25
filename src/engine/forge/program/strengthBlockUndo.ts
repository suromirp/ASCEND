// Undoing an accepted Krachtblok: the settings part. Only what is still as Akkoord wrote it goes back, per field, so a
// choice made since then stays.

import type { CommittedWeeks } from '../../planning/planningHorizon';
import type { BlockUndo, PlanChangeProposal, RecentPlanChange } from '../../../models/planChange';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { refreshWritten, type SyncTouch } from '../../history/undoGuard';
import { stableJson } from '../../planning/weeklyPrescriptionDiff';
import { moveSwaps, undoSwaps, type ExerciseSwaps, type SwapMove } from '../session/exerciseSwaps';
import type { PlanStart } from './strengthRamp';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

type Fields = Record<string, unknown>;

// Your level is a history that only grows, so it never goes back here.
const STAYS = new Set(['levelHistory', 'levelAsked', 'levelMode']);

const same = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);

function fieldsBack(now: Fields, before: Fields, after: Fields, skip: ReadonlySet<string> = new Set()): Fields {
  const out: Fields = { ...now };
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (skip.has(k) || same(before[k], after[k]) || !same(now[k], after[k])) continue;
    if (before[k] === undefined) delete out[k];
    else out[k] = before[k];
  }
  return out;
}

/** `goneIds` are the blocks that disappear with the undo; whatever hangs on them goes too. */
export function strengthModelUndone(now: StrengthSettings | undefined, undo: Pick<BlockUndo, 'modelBefore' | 'modelAfter'>, goneIds: readonly string[]): StrengthSettings | undefined {
  const before = (undo.modelBefore ?? {}) as Fields;
  const after = (undo.modelAfter ?? {}) as Fields;
  const next = fieldsBack((now ?? {}) as Fields, before, after, new Set([...STAYS, 'forgePlan', 'exerciseSwaps']));
  // Per place, so that a way back you chose since then does not hold the others.
  const swaps = same(before.exerciseSwaps, after.exerciseSwaps) ? now?.exerciseSwaps : undoSwaps(now?.exerciseSwaps, after.exerciseSwaps, before.exerciseSwaps);
  if (swaps) next.exerciseSwaps = swaps;
  else delete next.exerciseSwaps;
  const planNow = (now?.forgePlan ?? {}) as Record<string, Fields>;
  const planBefore = (before.forgePlan ?? {}) as Record<string, Fields>;
  const planAfter = (after.forgePlan ?? {}) as Record<string, Fields>;
  const plan: Record<string, Fields> = {};
  for (const id of new Set([...Object.keys(planNow), ...Object.keys(planBefore)])) {
    if (goneIds.includes(id)) continue;
    const entry = fieldsBack(planNow[id] ?? {}, planBefore[id] ?? {}, planAfter[id] ?? {});
    if (Object.keys(entry).length > 0 || planBefore[id]) plan[id] = entry;
  }
  if (Object.keys(plan).length > 0) next.forgePlan = plan;
  else delete next.forgePlan;
  // Nothing was stored before and nothing is left: then nothing is stored again.
  return undo.modelBefore === undefined && Object.keys(next).length === 0 ? undefined : (next as StrengthSettings);
}

/** The blocks this Akkoord added: undo removes them. */
export function blocksGone(undo: Pick<BlockUndo, 'strategiesBefore' | 'strategiesAfter'>): string[] {
  const had = new Set(undo.strategiesBefore.map((s) => s.id));
  return undo.strategiesAfter.filter((s) => !had.has(s.id)).map((s) => s.id);
}

/** Only the blocks the write touched, so a block it never looked at cannot stop the undo. */
export function touchedBlocks(before: readonly StrengthProgramStrategy[], after: readonly StrengthProgramStrategy[]): Pick<BlockUndo, 'strategiesBefore' | 'strategiesAfter'> {
  const was = new Map(before.map((s) => [s.id, s]));
  const changed = after.filter((s) => !same(was.get(s.id), s));
  const ids = new Set(changed.map((s) => s.id));
  return { strategiesBefore: before.filter((s) => ids.has(s.id)), strategiesAfter: changed };
}

/** The title and the explanation of the notice after Akkoord. */
export function blockNoticeText(undo: BlockUndo): { title: string; why: string } {
  const isNew = blocksGone(undo).length > 0;
  const levelOf = (model: object | undefined) => (model as StrengthSettings | undefined)?.levelHistory;
  const levelKept = !same(levelOf(undo.modelBefore), levelOf(undo.modelAfter));
  const t = strengthBlockText.notice;
  const back = undo.strategiesBefore.length > 0 ? t.undoPrevious : t.undoFirst;
  return { title: isNew ? t.newBlock : t.changed, why: levelKept ? `${back} ${t.levelStays}` : back };
}

// As long as the notice stays on the screen as a chip (components/core/ChangeNotice.tsx).
const JOIN_MS = 10 * 60_000;

export interface MovedBlock {
  before: StrengthProgramStrategy;
  after: StrengthProgramStrategy;
  /** The exercises that moved along with the start; absent when none did. */
  swaps?: { move: SwapMove; before: ExerciseSwaps | undefined; after: ExerciseSwaps | undefined };
  /** The build-up and the light week that began with it; absent when nothing waited. */
  plan?: { before: PlanStart; after: PlanStart };
}

// The Akkoord of the block wrote the swaps on the old start, so what it wrote moves along or undo would not find it.
const modelMoved = (model: object | undefined, move: SwapMove) => (model && 'exerciseSwaps' in model ? { ...model, exerciseSwaps: moveSwaps(model.exerciseSwaps, move) } : model);

/**
 * The notice after "Nu al laten ingaan". Right after the Akkoord of the same block it joins that notice, so one undo
 * takes back both; otherwise it is a notice of its own.
 */
export function placedNowNotice(
  prev: RecentPlanChange | null,
  placed: { strategyId: string; proposal: Pick<PlanChangeProposal, 'id' | 'trigger'>; lines: string[]; before: PlannedSession[]; addedIds: string[]; touched: ReadonlyMap<string, SyncTouch>; now: string; weeks?: CommittedWeeks; moved?: MovedBlock; plan?: MovedBlock['plan'] },
): RecentPlanChange {
  const { proposal, lines, before, addedIds, touched, now, moved, plan } = placed;
  const t = strengthBlockText.notice;
  const fresh = !!prev && Date.parse(now) - Date.parse(prev.createdAt) < JOIN_MS;
  const undo = prev && fresh && !prev.failed && !prev.blockUndo?.placedNow ? prev.blockUndo : undefined;
  const mine = undo?.strategiesAfter.some((s) => s.id === placed.strategyId && s.status !== 'completed');
  const withPlan = (model: object | undefined, start: PlanStart | undefined) => {
    if (!start) return model;
    const all = (model as StrengthSettings | undefined)?.forgePlan;
    return { ...model, forgePlan: { ...all, [placed.strategyId]: { ...all?.[placed.strategyId], ...start } } };
  };
  const swaps = moved?.swaps;
  const blocks = { strategiesBefore: moved ? [moved.before] : [], strategiesAfter: moved ? [moved.after] : [] };
  const models = swaps || plan ? { modelBefore: withPlan(swaps && { exerciseSwaps: swaps.before }, plan?.before), modelAfter: withPlan(swaps && { exerciseSwaps: swaps.after }, plan?.after) } : {};
  const base: RecentPlanChange = prev && undo && mine
    ? { ...prev, lines: [...lines, ...prev.lines], blockUndo: { ...undo, ...(moved ? { strategiesAfter: undo.strategiesAfter.map((s) => (s.id === moved.after.id ? moved.after : s)) } : {}), ...(swaps || plan ? { modelAfter: withPlan(swaps ? modelMoved(undo.modelAfter, swaps.move) : undo.modelAfter, plan?.after) } : {}), placedNow: { id: proposal.id, lines } }, createdAt: now }
    : { id: proposal.id, trigger: proposal.trigger, title: t.placedNow, lines, why: t.undoPlaced[placed.weeks ?? 'both'], before: [], addedIds: [], written: [], createdAt: now, ...(moved || plan ? { blockUndo: { ...blocks, ...models } } : {}) };
  const known = new Set([...base.before.map((s) => s.id), ...base.addedIds]);
  const newRows = new Map([...touched].filter(([id]) => !known.has(id)).map(([id, t]) => [id, t.after]));
  const joined = { ...base, before: [...base.before, ...before.filter((s) => !known.has(s.id))], addedIds: [...base.addedIds, ...addedIds] };
  const ids = [...joined.before.map((s) => s.id), ...joined.addedIds];
  return { ...joined, written: refreshWritten(base.written, touched, ids, newRows), summary: t.planChanged(ids.length) };
}
