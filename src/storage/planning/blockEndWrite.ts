// What the sheet at the end of a strength block writes. `forgePlan` holds history, such as light weeks that were
// undone, so it never goes back as a whole from memory: every change runs on the settings as freshly read, in one
// transaction. A level only ever adds, through `levelOnly`.

import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { SessionLog } from '../../models/training';
import { blockEndDeclined, blockEndModel, lightDeclined, withBlockLevel } from '../../engine/planning/blockEnd';
import { withSwapsSet, type SwapChange } from '../../engine/forge/session/exerciseSwaps';
import { restartDeclined, type RestartDue } from '../../engine/forge/program/restartAfterBreak';
import { acceptLevelProposal, declineLevelProposal, type LevelProposal } from '../../engine/forge/program/strengthLevel';
import { withRampKept } from '../../engine/forge/program/strengthRamp';
import { muscleVolumeByWeek } from '../../engine/forge/muscles/muscleVolume';
import type { StrengthBlockDraft } from '../../engine/forge/program/strengthBlockDraft';
import type { RampEntry } from '../../engine/forge/program/strengthSettings/forgePlan';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { withTimeout } from '../../utils/withTimeout';
import { DEFAULT_SETTINGS, MetaRepo, StrengthProgramStrategiesRepo, type AppSettings } from '../core/database';
import { levelOnly } from '../forge/strengthLevelWrite';

const BLOCK_END_WRITE_MS = 15000;

export type ModelChange = (model: StrengthSettings | undefined) => StrengthSettings;
export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

/** The block was extended but the day of "Liever niet" was not stored, so the caller must say that it is half done. */
export class HalfWrittenError extends Error {
  constructor() {
    super('half geschreven');
    this.name = 'HalfWrittenError';
  }
}

/** Only `forgePlan` goes back; the rest of the stored model stays as it was. */
export function forgePlanOnly(fresh: StrengthSettings | undefined, next: StrengthSettings): StrengthSettings | undefined {
  if (JSON.stringify(fresh?.forgePlan) === JSON.stringify(next.forgePlan)) return fresh;
  const out: StrengthSettings = { ...(fresh ?? {}) };
  if (next.forgePlan === undefined) delete out.forgePlan;
  else out.forgePlan = next.forgePlan;
  return out;
}

export function writeForgePlanChange(change: ModelChange, update: SettingsUpdate = settingsUpdate, at: string = new Date().toISOString()): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    const next = change(base.strengthModel);
    const plan = forgePlanOnly(base.strengthModel, next);
    const model = levelOnly(plan, next, at);
    return model === base.strengthModel ? base : { ...base, strengthModel: model };
  });
}

/**
 * "Akkoord" at the end of a block, as a function on the freshly read settings. `restart` is the switch to begin
 * gently again, `swaps` the other exercises you left switched on, `chosen` another emphasis than you had. The level
 * goes last, so that a higher level from the same Akkoord counts in the new block.
 */
export function blockEndAcceptChange(args: {
  oldId: string; newId: string; light: boolean; lightRefused?: boolean; start: string; today: string; now: string; logs: readonly SessionLog[];
  level?: LevelProposal; restart?: Pick<RestartDue, 'weekStart' | 'weeks' | 'blockId' | 'lastDate'>; swaps?: readonly SwapChange[];
  chosen?: { draft: StrengthBlockDraft; ramp?: RampEntry; heavyRunDays?: number; made: boolean };
}): ModelChange {
  const { oldId, newId, light, lightRefused = false, start, today, now, logs, level, restart, swaps = [], chosen } = args;
  return (fresh) => {
    const next = blockEndModel({ model: fresh, oldId, newId, light, lightRefused, start, today, now, ...(restart ? { restart } : {}), ...(chosen ? { chosen } : {}) });
    const after = withSwapsSet(withRampKept({ model: next, before: fresh, from: oldId, to: newId, same: !chosen?.made, start, weeks: muscleVolumeByWeek([...logs]), today, now }), swaps);
    const leveled = level ? levelOnly(after, acceptLevelProposal(after, level, today), now) ?? after : after;
    return withBlockLevel({ model: leveled, newId, logs, today });
  };
}

/**
 * "Liever niet" at the end of a block. A level proposal in the same sheet is refused too, and so is the gentle
 * restart, or that would come back at once as a sheet of its own.
 */
export function blockEndDeclineChange(args: { blockId: string; today: string; level?: LevelProposal; restart?: Pick<RestartDue, 'blockId' | 'lastDate'> }): ModelChange {
  return (fresh) => {
    const light = lightDeclined(fresh, args.blockId, args.today);
    const after = args.restart ? restartDeclined(light, args.restart) : light;
    return args.level ? declineLevelProposal(after, args.level, args.today) : after;
  };
}

export interface BlockEndWriteDeps {
  updateSettings?: SettingsUpdate;
  readStrategies?: () => Promise<StrengthProgramStrategy[]>;
  putStrategy?: (s: StrengthProgramStrategy) => Promise<unknown>;
  timeoutMs?: number;
  now?: () => string;
}

/**
 * The block goes first: when that fails nothing has changed. When the settings then fail it throws
 * `HalfWrittenError`.
 * `shownEnd` is the end the sheet showed. When the stored end is already later, an earlier tap did arrive, and a
 * second tap must not extend the block again.
 */
export async function writeBlockEndDecline(args: { blockId: string; today: string; shownEnd: string | undefined; change: ModelChange }, deps: BlockEndWriteDeps = {}): Promise<AppSettings> {
  const read = deps.readStrategies ?? (() => StrengthProgramStrategiesRepo.getAll());
  const put = deps.putStrategy ?? ((s: StrengthProgramStrategy) => StrengthProgramStrategiesRepo.put(s));
  const now = (deps.now ?? (() => new Date().toISOString()))();
  const work = (async () => {
    const fresh = (await read()).find((s) => s.id === args.blockId);
    if (!fresh) throw new Error('blok niet gevonden');
    const later = blockEndDeclined(fresh, args.today, now);
    const already = (fresh.plannedEndDate ?? '') > (args.shownEnd ?? '');
    if (!already) await put({ ...fresh, plannedEndDate: later.plannedEndDate, plannedBlockWeeks: later.plannedBlockWeeks, updatedAt: later.updatedAt });
    try {
      return await writeForgePlanChange(args.change, deps.updateSettings ?? settingsUpdate, now);
    } catch {
      throw new HalfWrittenError();
    }
  })();
  return withTimeout(work, deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}

export function writeLightChange(change: ModelChange, deps: BlockEndWriteDeps = {}): Promise<AppSettings> {
  return withTimeout(writeForgePlanChange(change, deps.updateSettings ?? settingsUpdate), deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}
