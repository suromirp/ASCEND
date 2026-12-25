// A new Krachtblok right after the previous one updates that block (strengthBlockWrite in strengthProgram.ts).
// Everything that hangs on the block id moves to the id under which the block is really stored. History in that block
// (light weeks, answers) stays as it was and is never rewritten.

import type { ForgePlanEntry } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const HISTORY = ['lightWeeks', 'lightAsked', 'restartAsked', 'rampFull', 'rampRows', 'rampAsked'] as const;

/** The settings with forgePlan[from] under `to`; undefined when there is nothing to move. */
export function moveForgePlanEntry(model: StrengthSettings | undefined, from: string, to: string): StrengthSettings | undefined {
  const plan = model?.forgePlan;
  if (!model || !plan || from === to || !plan[from]) return undefined;
  const moved = plan[from] as ForgePlanEntry;
  const kept = (plan[to] ?? {}) as ForgePlanEntry;
  const entry: Record<string, unknown> = { ...kept };
  // The choice of the proposal (the emphasis) comes from the new block; the history of the block that stays goes
  // first.
  for (const k of Object.keys(moved) as (keyof ForgePlanEntry)[]) {
    if ((HISTORY as readonly string[]).includes(k) && kept[k] !== undefined) continue;
    entry[k] = moved[k];
  }
  if (!('focus' in moved)) delete entry.focus;
  // The build-up belongs to the Akkoord: without one in the proposal the block starts at the full volume.
  if (!('ramp' in moved)) delete entry.ramp;
  if (!('rampKept' in moved)) delete entry.rampKept;
  // The level at the start belongs to the Akkoord too.
  if (!('level' in moved)) delete entry.level;
  const next: Record<string, ForgePlanEntry> = { ...plan, [to]: entry as ForgePlanEntry };
  delete next[from];
  return { ...model, forgePlan: next };
}
