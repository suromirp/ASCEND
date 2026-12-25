// Another exercise in a place of a strength training, after an Akkoord at the end of the block before
// (program/blockVariety.ts). It lies over the template, because a template has no date. Every place has a list by date,
// so a later swap leaves the days before it as they were. Logs never change.

import { exerciseById } from '../../../data/exercises';
import type { ExercisePrescription } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { isRecord } from '../../../utils/guards';
import { canHoldStep, slotExerciseId } from '../../goals/stepSwaps';
import { isRealDay } from '../program/strengthSettings/storedValues';

interface ExerciseSwap {
  /** The exercise of the template. The swap only applies while the place still holds it. */
  from: string;
  /** The same as `from` means the exercise of the template again. */
  to: string;
  /** The first day it applies, until the `since` of the next one. */
  since: string;
}

/** Per template id, per place, oldest first. */
export type ExerciseSwaps = Record<string, Record<string, ExerciseSwap[]>>;

/** More than this is left out when reading. */
const MAX_SWAP_TEMPLATES = 20;
const MAX_SWAP_SLOTS = 12;
const MAX_SWAPS_PER_SLOT = 12;

type SwapModel = { exerciseSwaps?: ExerciseSwaps } | undefined;

function swapValue(raw: unknown): ExerciseSwap | undefined {
  if (!isRecord(raw) || typeof raw.from !== 'string' || typeof raw.to !== 'string' || !isRealDay(raw.since)) return undefined;
  if (!exerciseById(raw.from) || !exerciseById(raw.to)) return undefined;
  return { from: raw.from, to: raw.to, since: raw.since };
}

const usableId = (id: string) => id.length > 0 && id.length <= 60;

function swapList(raw: unknown): ExerciseSwap[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => swapValue(r) ?? []).sort((a, b) => a.since.localeCompare(b.since)).slice(-MAX_SWAPS_PER_SLOT);
}

export function normalizeExerciseSwaps(raw: unknown): ExerciseSwaps | undefined {
  if (!isRecord(raw)) return undefined;
  const out: ExerciseSwaps = {};
  for (const [templateId, slots] of Object.entries(raw)) {
    if (!usableId(templateId) || !isRecord(slots)) continue;
    const kept: Record<string, ExerciseSwap[]> = {};
    for (const [slot, value] of Object.entries(slots)) {
      if (Object.keys(kept).length >= MAX_SWAP_SLOTS || !usableId(slot)) continue;
      const swaps = swapList(value);
      if (swaps.length > 0) kept[slot] = swaps;
    }
    if (Object.keys(kept).length > 0) out[templateId] = kept;
  }
  return Object.keys(out).length > 0 ? withoutOldest(out) : undefined;
}

// Above the limit the trainings go whose last swap is longest ago.
function withoutOldest(swaps: ExerciseSwaps): ExerciseSwaps {
  const ids = Object.keys(swaps);
  if (ids.length <= MAX_SWAP_TEMPLATES) return swaps;
  const last = (id: string) => Object.values(swaps[id]).reduce((max, list) => { const day = list.at(-1)?.since ?? ''; return day > max ? day : max; }, '');
  const stays = new Set(ids.sort((a, b) => last(b).localeCompare(last(a))).slice(0, MAX_SWAP_TEMPLATES));
  return Object.fromEntries(Object.entries(swaps).filter(([id]) => stays.has(id)));
}

// What holds in a place on a day; nothing when that is the exercise of the template.
function swapOn(swaps: readonly ExerciseSwap[] | undefined, date: string): ExerciseSwap | undefined {
  const last = swaps?.findLast((s) => date >= s.since);
  return last && last.to !== last.from ? last : undefined;
}

/** `slots` are those after the ladder steps, so a step you chose wins. Sets, reps and targets stay. */
export function withExerciseSwaps(slots: readonly ExercisePrescription[], model: SwapModel, templateId: string, date: string): ExercisePrescription[] {
  const swaps = normalizeExerciseSwaps(model?.exerciseSwaps)?.[templateId];
  if (!swaps) return [...slots];
  return slots.map((slot) => {
    const swap = swapOn(swaps[slot.id], date);
    const to = swap && canHoldStep(slot) && slotExerciseId(slot) === swap.from ? exerciseById(swap.to) : undefined;
    if (!to) return slot;
    // A note is about the exercise that went away.
    return { id: slot.id, exerciseName: to.name, sets: slot.sets, reps: slot.reps, priority: slot.priority, ...(slot.setTargets ? { setTargets: slot.setTargets } : {}) };
  });
}

/** The name of the exercise that `exerciseId` stands in for, when it is there through a swap. */
export function swappedForName(model: SwapModel, templateId: string, slot: string, exerciseId: string, date: string): string | undefined {
  const swap = swapOn(normalizeExerciseSwaps(model?.exerciseSwaps)?.[templateId]?.[slot], date);
  return swap?.to === exerciseId ? exerciseById(swap.from)?.name : undefined;
}

export interface SwapChange extends ExerciseSwap {
  templateId: string;
  slot: string;
}

/** A change takes the place of what stood there from the same day or later. */
export function withSwapsSet<M extends { exerciseSwaps?: ExerciseSwaps }>(model: M, changes: readonly SwapChange[]): M {
  if (changes.length === 0) return model;
  const all: ExerciseSwaps = { ...normalizeExerciseSwaps(model.exerciseSwaps) };
  for (const { templateId, slot, from, to, since } of changes) {
    const slots = all[templateId];
    all[templateId] = { ...slots, [slot]: [...(slots?.[slot] ?? []).filter((s) => s.since < since), { from, to, since }] };
  }
  return { ...model, exerciseSwaps: normalizeExerciseSwaps(all) };
}

/**
 * Makes the step from `was` to `next` on what is stored now, per place and per day, so that a choice made elsewhere or
 * later stays. For two tabs, and with the two turned around for Ongedaan maken.
 */
export function carrySwaps(stored: unknown, was: unknown, next: unknown): ExerciseSwaps | undefined {
  const [now, from, to] = [stored, was, next].map((raw) => normalizeExerciseSwaps(raw) ?? {});
  const same = (a: ExerciseSwap) => (b: ExerciseSwap) => a.from === b.from && a.to === b.to && a.since === b.since;
  const out: ExerciseSwaps = {};
  for (const id of new Set([now, from, to].flatMap((s) => Object.keys(s)))) {
    const slots: Record<string, ExerciseSwap[]> = {};
    for (const slot of new Set([now, from, to].flatMap((s) => Object.keys(s[id] ?? {})))) {
      const [current, before, after] = [now, from, to].map((s) => s[id]?.[slot] ?? []);
      const stays = current.filter((s) => !before.some(same(s)) || after.some(same(s)));
      slots[slot] = [...stays, ...after.filter((s) => !before.some(same(s)) && !stays.some(same(s)))];
    }
    out[id] = slots;
  }
  return normalizeExerciseSwaps(out);
}

/** For Ongedaan maken: as `carrySwaps`, but a place you chose for again after the change does not get its older swap back. */
export function undoSwaps(stored: unknown, wrote: unknown, before: unknown): ExerciseSwaps | undefined {
  const [now, after, was] = [stored, wrote, before].map((raw) => normalizeExerciseSwaps(raw) ?? {});
  const has = (list: readonly ExerciseSwap[] | undefined, a: ExerciseSwap) => !!list?.some((b) => a.from === b.from && a.to === b.to && a.since === b.since);
  const back = Object.fromEntries(Object.entries(was).map(([id, slots]) => [id, Object.fromEntries(Object.entries(slots).map(([slot, list]) => {
    const written = after[id]?.[slot];
    // What stands there now and the change did not write, you chose later.
    const choseAgain = now[id]?.[slot]?.some((s) => !has(written, s));
    return [slot, choseAgain ? list.filter((s) => has(written, s)) : list];
  }))]));
  return carrySwaps(now, after, back);
}

export interface SwapMove {
  templateIds: readonly string[];
  /** The start the block had. */
  from: string;
  to: string;
  /** Trained on `to` already: these change a day later. */
  doneIds: readonly string[];
}

/** "Nu al laten ingaan": what waited for the start of the block starts with it. What stood in between lapses. */
export function moveSwaps(raw: unknown, { templateIds, from, to, doneIds }: SwapMove): ExerciseSwaps | undefined {
  const swaps = normalizeExerciseSwaps(raw);
  if (!swaps) return undefined;
  return normalizeExerciseSwaps(Object.fromEntries(Object.entries(swaps).map(([id, slots]) => {
    if (!templateIds.includes(id)) return [id, slots];
    const since = doneIds.includes(id) ? addDays(to, 1) : to;
    return [id, Object.fromEntries(Object.entries(slots).map(([slot, list]) => [slot, since < from && list.some((s) => s.since === from)
      ? list.filter((s) => s.since < since || s.since >= from).map((s) => (s.since === from ? { ...s, since } : s))
      : list]))];
  })));
}

/** The place gets the exercise of the template again from `since`. */
export function withoutSwap<M extends { exerciseSwaps?: ExerciseSwaps }>(model: M | undefined, templateId: string, slot: string, since: string): M {
  const base = (model ?? {}) as M;
  const last = swapOn(normalizeExerciseSwaps(base.exerciseSwaps)?.[templateId]?.[slot], since);
  return last ? withSwapsSet(base, [{ templateId, slot, from: last.from, to: last.from, since }]) : base;
}
