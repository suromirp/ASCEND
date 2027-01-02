// Akkoord on a Krachtblok: first the generated trainings, then your goal and levels in the settings, then the block.
// IndexedDB has no transaction over these stores together with activateStrengthProgram, so the writes come in through
// `deps`. When a step before the block fails, or the block is refused, what was written is put back by hand. When the
// block throws or is late, the planning may already be stored: then nothing is put back, and the result says so.

import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { SessionTemplate } from '../../models/training';
import { isGeneratedTemplateId } from '../../engine/forge/program/generatedTemplate';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { carrySwaps, normalizeExerciseSwaps } from '../../engine/forge/session/exerciseSwaps';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { SessionTemplatesRepo, SettingsRepo, type AppSettings, type SettingsWrite } from '../core/database';

export interface StrengthBlockAcceptDeps {
  putTemplate: (t: SessionTemplate) => Promise<unknown>;
  deleteTemplate: (id: string) => Promise<unknown>;
  /** `settings.strengthModel` as it is stored now. */
  readStrengthModel: () => Promise<StrengthSettings | undefined>;
  /**
   * Writes the whole `settings.strengthModel`, in the app through updateSettings, or the state of the app falls
   * behind. `base` is what was read before it: only the difference is written.
   */
  writeStrengthModel: (model: StrengthSettings | undefined, base?: StrengthSettings) => Promise<unknown>;
  /** False means refused before anything was written. An error means that the block may already be stored. */
  activate: ActivateBlock;
}

/**
 * `accepted` holds the settings from before this Akkoord, so that the notice can undo the whole of it. `joins` is the
 * change of a goal stored a moment ago in the same Akkoord: the two become one notice (engine/goals/goalBlockNotice.ts).
 */
export type ActivateBlock = (strategy: StrengthProgramStrategy, accepted?: { modelBefore: StrengthSettings | undefined; joins?: string }) => Promise<boolean>;

export interface StrengthBlockAcceptInput {
  /** The generated trainings; empty when you keep your own. */
  templates: readonly SessionTemplate[];
  strategy: StrengthProgramStrategy;
  /**
   * The settings after Akkoord and as they were when the draft was calculated. Only the fields that differ are
   * written, and in `forgePlan` only the blocks that differ.
   */
  strengthModel?: StrengthSettings;
  previousModel?: StrengthSettings | undefined;
  /** Or a function that runs on the freshly read settings; it goes before `strengthModel`. */
  change?: (fresh: StrengthSettings | undefined) => StrengthSettings;
}

export type StrengthBlockAcceptResult = { saved: true } | { saved: false; undone: boolean; note: string };

export const ACCEPT_FAILED = 'Je blok is niet opgeslagen. Er is niets veranderd.';
export const ACCEPT_FAILED_HALF = 'Je blok is niet opgeslagen, en terugzetten lukte niet helemaal. Open het Krachtblok opnieuw.';
/**
 * A step went past the limit and still runs, and is put back when it ends. The sheet cannot say yet that nothing
 * changed.
 */
export const ACCEPT_FAILED_PENDING = 'Je blok is niet opgeslagen. Controleer straks of je blok klopt.';
const ACCEPT_TIMEOUT_MS = 15000;

type Model = Record<string, unknown>;
// Without key order, because storing merges into what is there and can put a new key last.
const same = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);

function changedKeys(before: StrengthSettings | undefined, after: StrengthSettings): string[] {
  const b = (before ?? {}) as Model;
  const a = after as Model;
  return [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !same(b[k], a[k]));
}

function withFields(base: StrengthSettings | undefined, from: StrengthSettings | undefined, keys: readonly string[]): StrengthSettings {
  const next: Model = { ...(base ?? {}) };
  const src = (from ?? {}) as Model;
  for (const k of keys) {
    if (src[k] === undefined) delete next[k];
    else next[k] = src[k];
  }
  return next as StrengthSettings;
}

type Plan = Record<string, unknown>;
// The history inside a block always comes from the storage, never from the draft.
const PLAN_HISTORY = new Set(['lightWeeks', 'lightAsked', 'restartAsked', 'rampFull', 'rampRows', 'rampAsked']);

/**
 * `forgePlan` carries history, so it never goes back as a whole field or a whole block from memory. Per block only
 * the fields this Akkoord changed go over what is stored; the history and every other block stay.
 */
export function mergeForgePlan(fresh: unknown, before: unknown, after: unknown): Plan | undefined {
  const f = { ...((fresh ?? {}) as Plan) };
  const b = (before ?? {}) as Plan;
  const a = (after ?? {}) as Plan;
  for (const id of new Set([...Object.keys(b), ...Object.keys(a)])) {
    if (same(b[id], a[id])) continue;
    const was = (b[id] ?? {}) as Plan;
    const now = (a[id] ?? {}) as Plan;
    const entry: Plan = { ...((f[id] ?? {}) as Plan) };
    for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) {
      if (PLAN_HISTORY.has(k) || same(was[k], now[k])) continue;
      if (now[k] === undefined) delete entry[k];
      else entry[k] = now[k];
    }
    if (Object.keys(entry).length > 0) f[id] = entry;
    else delete f[id];
  }
  return Object.keys(f).length > 0 ? f : undefined;
}

// The form with strengthModel and previousModel as a function on the freshly read settings.
function legacyChange(input: StrengthBlockAcceptInput): (fresh: StrengthSettings | undefined) => StrengthSettings {
  const after = input.strengthModel ?? {};
  const keys = changedKeys(input.previousModel, after);
  return (fresh) => {
    const next = withFields(fresh, after, keys.filter((k) => k !== 'forgePlan')) as Model;
    if (keys.includes('forgePlan')) {
      const plan = mergeForgePlan(fresh?.forgePlan, input.previousModel?.forgePlan, after.forgePlan);
      if (plan === undefined) delete next.forgePlan;
      else next.forgePlan = plan;
    }
    return next as StrengthSettings;
  };
}

// A step that is late keeps running; the caller has to put it back when it ends.
type Step<T> = { late: false; value: T } | { late: true };
function against<T>(promise: Promise<T>, deadline: number): Promise<Step<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve({ late: true }), Math.max(0, deadline - Date.now()));
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve({ late: false, value });
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

// Every Akkoord that writes settings gets a number. Putting back does nothing once a newer Akkoord wrote, so a step
// that was let go never overwrites a later choice.
let settingsEpoch = 0;

export async function acceptStrengthBlock(
  input: StrengthBlockAcceptInput,
  deps: StrengthBlockAcceptDeps,
  options: { timeoutMs?: number } = {},
): Promise<StrengthBlockAcceptResult> {
  // Another id is never written or deleted here.
  if (input.templates.some((t) => !isGeneratedTemplateId(t.id))) return { saved: false, undone: true, note: ACCEPT_FAILED };
  const deadline = Date.now() + (options.timeoutMs ?? ACCEPT_TIMEOUT_MS);
  const change = input.change ?? legacyChange(input);
  // `fresh` is what was stored and `target` what this Akkoord wrote.
  let fresh: StrengthSettings | undefined;
  let target: StrengthSettings = {};
  let keys: string[] = [];
  const written: string[] = [];
  let settingsTouched = false;
  // The block may only follow when trainings and settings are stored in time.
  let ready = false;
  // A step past the limit that still runs; it is put back as soon as it ends.
  let late: { kind: 'template'; id: string; pending: Promise<unknown> } | { kind: 'settings'; pending: Promise<unknown> } | undefined;

  let myEpoch = -1;
  const restoreSettings = async (): Promise<void> => {
    if (settingsEpoch !== myEpoch) return;
    const now = await deps.readStrengthModel();
    // Only what is still as this Akkoord wrote it; a change made in between stays.
    const ours = keys.filter((k) => same((now as Model | undefined)?.[k], (target as Model)[k]));
    // Exercise swaps go back per place, also when another tab changed one of them in between.
    const carried = carrySwaps(now?.exerciseSwaps, target.exerciseSwaps, fresh?.exerciseSwaps);
    const swaps = keys.includes('exerciseSwaps') && !ours.includes('exerciseSwaps') && !same(carried, normalizeExerciseSwaps(now?.exerciseSwaps));
    if (ours.length === 0 && !swaps) return;
    if (settingsEpoch !== myEpoch) return;
    const back = withFields(now, fresh, ours);
    await deps.writeStrengthModel(swaps ? { ...back, exerciseSwaps: carried } : back, now);
  };

  try {
    for (const t of input.templates) {
      const pending = deps.putTemplate(t);
      const step = await against(pending, deadline);
      if (step.late) {
        late = { kind: 'template', id: t.id, pending };
        break;
      }
      written.push(t.id);
    }
    // Reading falls under the same limit, or a read that hangs leaves Akkoord on Bezig for ever. After a late read
    // nothing was written.
    if (!late) {
      const read = await against(deps.readStrengthModel(), deadline);
      if (!read.late) {
        fresh = read.value;
        target = change(fresh);
        keys = changedKeys(fresh, target);
        settingsTouched = true;
        myEpoch = ++settingsEpoch;
        const pending = deps.writeStrengthModel(withFields(fresh, target, keys), fresh);
        const step = await against(pending, deadline);
        if (step.late) late = { kind: 'settings', pending };
        else ready = true;
      }
    }
  } catch {
    // Falls through to putting back: nothing points at the trainings yet.
  }

  if (ready && Date.now() <= deadline) {
    let refused = false;
    try {
      const step = await against(deps.activate(input.strategy, { modelBefore: fresh }), deadline);
      if (!step.late && step.value) return { saved: true };
      refused = !step.late;
    } catch {
      // It may have been written in part.
    }
    // The planning may already be stored, so nothing is deleted and nothing put back.
    if (!refused) return { saved: false, undone: false, note: ACCEPT_FAILED_HALF };
  }

  let undone = true;
  if (settingsTouched && late?.kind !== 'settings') {
    try {
      await restoreSettings();
    } catch {
      undone = false;
    }
  }
  for (const id of [...written].reverse()) {
    try {
      await deps.deleteTemplate(id);
    } catch {
      undone = false;
    }
  }
  // Late but done after all: put back then. Nothing points at it, because the block was not written.
  if (late?.kind === 'template') {
    const id = late.id;
    late.pending.then(() => deps.deleteTemplate(id)).catch(() => undefined);
  } else if (late?.kind === 'settings') {
    late.pending.then(restoreSettings, restoreSettings).catch(() => undefined);
  }
  if (late) return { saved: false, undone: false, note: undone ? ACCEPT_FAILED_PENDING : ACCEPT_FAILED_HALF };
  return { saved: false, undone, note: undone ? ACCEPT_FAILED : ACCEPT_FAILED_HALF };
}

/** The only place that deletes a training: only a generated one, and only when an Akkoord failed. */
export async function deleteGeneratedTemplate(id: string): Promise<void> {
  if (!isGeneratedTemplateId(id)) throw new Error(`Alleen een gemaakte training mag weg: ${id}`);
  await SessionTemplatesRepo.delete(id);
}

export function strengthBlockStorageDeps(app: {
  updateSettings: (patch: Partial<AppSettings>, write?: SettingsWrite) => Promise<unknown>;
  activate: ActivateBlock;
  /** The change of a goal stored a moment ago in the same Akkoord: the two notices become one. */
  joins?: string;
}): StrengthBlockAcceptDeps {
  const { joins } = app;
  return {
    putTemplate: (t) => SessionTemplatesRepo.put(t),
    deleteTemplate: deleteGeneratedTemplate,
    readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
    writeStrengthModel: (model, base) => app.updateSettings({ strengthModel: model }, { strengthBase: base }),
    activate: joins ? (strategy, accepted) => app.activate(strategy, accepted && { ...accepted, joins }) : app.activate,
  };
}
