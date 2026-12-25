// The local state of the MacroFactor import: the workouts of the last file, which template each workout name is, and a
// file handed over by "Delen, ASCEND" (public/share-target-sw.js) that waits in Cache Storage. None of it is in the
// export: the workouts are a copy of what MacroFactor holds and the naming is a few taps. The logs are in the export
// and carry their externalId.

import { MetaRepo, SessionLogsRepo } from '../core/database';
import { readMacroFactorCsv, nameKey, type MacroFactorReadResult, type MacroFactorWorkout } from '../../engine/integrations/macrofactorImport';
import { supplementPatch, type NameMapping } from '../../engine/integrations/macrofactorLink';
import type { SessionTemplate } from '../../models/training';

const STATE_KEY = 'macrofactorWorkouts';
const MAPPING_KEY = 'macrofactorMapping';
// The name keys linked "als losse krachttraining".
const LOOSE_KEY = 'macrofactorLoose';

export interface MacroFactorState {
  readAt?: string;
  fileName?: string;
  workouts: MacroFactorWorkout[];
  // The externalIds of "Niet opslaan" and "Terugzetten": never asked again.
  dismissed: string[];
  // "MacroFactor is leidend voor kracht".
  leads: boolean;
}

export async function getMacroFactorState(): Promise<MacroFactorState> {
  const stored = await MetaRepo.get<Partial<MacroFactorState>>(STATE_KEY);
  return {
    readAt: stored?.readAt,
    fileName: stored?.fileName,
    workouts: Array.isArray(stored?.workouts) ? stored.workouts : [],
    dismissed: Array.isArray(stored?.dismissed) ? stored.dismissed : [],
    leads: stored?.leads !== false,
  };
}

async function putState(state: MacroFactorState): Promise<void> {
  await MetaRepo.set(STATE_KEY, state);
  notify();
}

/**
 * Throws a MacroFactorFormatError with a Dutch message for a file that is not a Workout Log; nothing is changed then.
 */
export async function importMacroFactorText(text: string, fileName?: string, now = new Date()): Promise<{ count: number; skippedRows: number }> {
  return importMacroFactorWorkouts(readMacroFactorCsv(text), fileName, now);
}

async function importMacroFactorWorkouts(
  { workouts, skippedRows }: MacroFactorReadResult,
  fileName?: string,
  now = new Date(),
): Promise<{ count: number; skippedRows: number }> {
  const state = await getMacroFactorState();
  await putState({ ...state, workouts, readAt: now.toISOString(), fileName });
  return { count: workouts.length, skippedRows };
}

export async function dismissWorkout(externalId: string): Promise<void> {
  const state = await getMacroFactorState();
  if (state.dismissed.includes(externalId)) return;
  await putState({ ...state, dismissed: [...state.dismissed, externalId] });
}

export async function dismissWorkouts(externalIds: string[]): Promise<void> {
  const state = await getMacroFactorState();
  const fresh = externalIds.filter((id) => !state.dismissed.includes(id));
  if (fresh.length === 0) return;
  await putState({ ...state, dismissed: [...state.dismissed, ...fresh] });
}

export async function setMacroFactorLeads(on: boolean): Promise<void> {
  const state = await getMacroFactorState();
  if (state.leads === on) return;
  await putState({ ...state, leads: on });
}

export async function clearMacroFactorWorkouts(): Promise<void> {
  const state = await getMacroFactorState();
  await putState({ ...state, workouts: [], readAt: undefined, fileName: undefined });
}

export async function getMapping(): Promise<NameMapping> {
  const stored = await MetaRepo.get<NameMapping>(MAPPING_KEY);
  return stored && typeof stored === 'object' ? stored : {};
}

async function getLoose(): Promise<string[]> {
  const stored = await MetaRepo.get<string[]>(LOOSE_KEY);
  return Array.isArray(stored) ? stored : [];
}

async function putLoose(current: string[], key: string, loose: boolean): Promise<string[]> {
  const without = current.filter((k) => k !== key);
  return loose ? [...without, key] : without;
}

/**
 * A null templateId means "niet inlezen". `loose`: tied to no planned session, so the logs get no plannedSessionId.
 */
export async function setMapping(workoutName: string, templateId: string | null, loose = false): Promise<void> {
  await setMappings([{ name: workoutName, templateId, loose }]);
}

/** One write for all of them, so that the card does not redraw in between. */
export async function setMappings(choices: { name: string; templateId: string | null; loose?: boolean }[]): Promise<void> {
  if (choices.length === 0) return;
  const mapping = { ...(await getMapping()) };
  let loose = await getLoose();
  for (const { name, templateId, loose: isLoose } of choices) {
    mapping[nameKey(name)] = templateId;
    loose = await putLoose(loose, nameKey(name), !!isLoose && templateId !== null);
  }
  await MetaRepo.set(MAPPING_KEY, mapping);
  await MetaRepo.set(LOOSE_KEY, loose);
  notify();
}

export async function forgetMapping(workoutName: string): Promise<void> {
  const mapping = { ...(await getMapping()) };
  delete mapping[nameKey(workoutName)];
  await MetaRepo.set(MAPPING_KEY, mapping);
  await MetaRepo.set(LOOSE_KEY, await putLoose(await getLoose(), nameKey(workoutName), false));
  notify();
}

/**
 * Fills only what the stored log has no value for. The log is read again here, so that a field filled in since the card
 * was drawn is left alone. Returns false when there was nothing to fill.
 */
export async function fillInLog(logId: string, workout: MacroFactorWorkout, template: SessionTemplate): Promise<boolean> {
  const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
  if (!log) return false;
  const patch = supplementPatch(log, workout, template);
  if (Object.keys(patch).length === 0) return false;
  await SessionLogsRepo.put({ ...log, ...patch });
  return true;
}

/**
 * The service worker script (public/share-target-sw.js) uses the same names; share-target-sw.test.ts checks that they
 * stay equal.
 */
export const SHARED_CACHE = 'ascend-gedeeld-v1';
export const SHARED_FILE_PATH = 'gedeeld-bestand';
export const SHARED_NAME_HEADER = 'x-bestandsnaam';

/** As bytes, because an xlsx is binary and must stay as it came. It is removed from the cache as it is taken. */
export async function takeSharedFile(): Promise<{ data: Uint8Array; name?: string } | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(SHARED_CACHE);
    const request = new URL(`${import.meta.env.BASE_URL}${SHARED_FILE_PATH}`, location.origin).toString();
    const response = await cache.match(request);
    if (!response) return null;
    const data = new Uint8Array(await response.arrayBuffer());
    const raw = response.headers.get(SHARED_NAME_HEADER);
    await cache.delete(request);
    let name: string | undefined;
    try {
      name = raw ? decodeURIComponent(raw) : undefined;
    } catch {
      name = raw ?? undefined;
    }
    return { data, name };
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
export function onMacroFactorChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notify(): void {
  listeners.forEach((l) => l());
}
