// ASCEND: wat het blad aan het blokeinde schrijft buiten Akkoord om (Krachtblok-wizard fase 5). Akkoord op het nieuwe
// blok gaat via storage/krachtblokAccept.ts (alles of niets); hier staan Liever niet en de lichte week op een lopend
// blok. Elk met een tijdsgrens; de aanroeper toont de uitkomst.
//
// - Het krachtmodel gaat in één settings-transactie: vers lezen, de functie uit engine/blockEnd.ts toepassen, en alleen
//   `forgePlan` terugschrijven. Een ander veld dat net veranderde blijft staan.
// - Liever niet aan het blokeinde schrijft eerst de dag in `lightAsked` en dan het blok met vier weken erbij. Mislukt
//   het blok, dan blijft alleen die dag staan: die verandert niets aan je planning of je training.

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthSettings } from '../engine/strengthSettings';
import { withTimeout } from '../utils/withTimeout';
import { DEFAULT_SETTINGS, MetaRepo, StrengthProgramStrategiesRepo, type AppSettings } from './database';

export const BLOCK_END_WRITE_MS = 15000;

export type ModelChange = (model: StrengthSettings | undefined) => StrengthSettings;
export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

// Alleen `forgePlan` uit de uitkomst gaat terug; de rest van het opgeslagen model blijft zoals het stond.
export function forgePlanOnly(fresh: StrengthSettings | undefined, next: StrengthSettings): StrengthSettings | undefined {
  if (JSON.stringify(fresh?.forgePlan) === JSON.stringify(next.forgePlan)) return fresh;
  const out: StrengthSettings = { ...(fresh ?? {}) };
  if (next.forgePlan === undefined) delete out.forgePlan;
  else out.forgePlan = next.forgePlan;
  return out;
}

export function writeForgePlanChange(change: ModelChange, update: SettingsUpdate = settingsUpdate): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    const model = forgePlanOnly(base.strengthModel, change(base.strengthModel));
    return model === base.strengthModel ? base : { ...base, strengthModel: model };
  });
}

export interface BlockEndWriteDeps {
  updateSettings?: SettingsUpdate;
  putStrategy?: (s: StrengthProgramStrategy) => Promise<unknown>;
  timeoutMs?: number;
}

// Liever niet aan het blokeinde: de dag (zodat het losse voorstel wegblijft) en het blok vier weken langer.
export async function writeBlockEndDecline(strategy: StrengthProgramStrategy, change: ModelChange, deps: BlockEndWriteDeps = {}): Promise<void> {
  const put = deps.putStrategy ?? ((s: StrengthProgramStrategy) => StrengthProgramStrategiesRepo.put(s));
  const work = (async () => {
    await writeForgePlanChange(change, deps.updateSettings ?? settingsUpdate);
    await put(strategy);
  })();
  await withTimeout(work, deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}

// Akkoord of Liever niet op de losse lichte week.
export async function writeLightChange(change: ModelChange, deps: BlockEndWriteDeps = {}): Promise<void> {
  await withTimeout(writeForgePlanChange(change, deps.updateSettings ?? settingsUpdate), deps.timeoutMs ?? BLOCK_END_WRITE_MS);
}
