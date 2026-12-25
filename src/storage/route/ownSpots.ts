// Training places of your own, with your tips: under one key in the meta store and in every backup. They come from a
// file and only ever grow: neither a file nor an import removes one. Nothing here touches the planning or a log.

import type { TrainingSpot } from '../../data/trainingSpots';
import { MetaRepo } from '../core/database';
import { afterWipe } from '../core/databaseBackupWrites';
import { isObj } from '../core/migrationsShared';
import { mergeOwnSpotRows, readOwnSpotFile, readOwnSpotRows, spotsOfRows, updateOwnSpots, type OwnSpotRow } from '../core/migrationsOwnSpots';

export const OWN_SPOTS_KEY = 'ownSpots';
// Far above any list of places, far below what a phone cannot hold.
const MAX_FILE_CHARS = 5_000_000;

const listeners = new Set<() => void>();
export function subscribeOwnSpots(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** Also after an import, which writes past this file. */
export function ownSpotsChanged(): void {
  for (const l of [...listeners]) l();
}
afterWipe(() => ownSpotsChanged());

/** As stored, for a backup. Throws when the storage does not answer, which is never the same as "none". */
export async function loadOwnSpotRows(): Promise<OwnSpotRow[]> {
  return readOwnSpotRows(await MetaRepo.get<unknown>(OWN_SPOTS_KEY));
}

export interface OwnSpots {
  spots: TrainingSpot[];
  /** Stored rows that this version cannot show. They stay stored. */
  unreadable: number;
}
export async function loadOwnSpots(): Promise<OwnSpots> {
  const rows = await loadOwnSpotRows();
  const spots = spotsOfRows(rows);
  return { spots, unreadable: rows.length - spots.length };
}

export type OwnSpotsRead =
  | { ok: true; read: number; damaged: number; double: number; skipped: number }
  | { ok: false; reason: 'file' | 'size' | 'storage' };

/** Adds the places of a file. On the same id the file corrects what is stored. */
export async function addOwnSpots(fileText: string): Promise<OwnSpotsRead> {
  if (fileText.length > MAX_FILE_CHARS) return { ok: false, reason: 'size' };
  let raw: unknown;
  try {
    raw = JSON.parse(fileText);
  } catch {
    return { ok: false, reason: 'file' };
  }
  // A whole back-up holds them one level deeper.
  const top = isObj(raw) ? raw : {};
  const file = readOwnSpotFile(top.ownSpots ?? (isObj(top.payload) ? top.payload.ownSpots : undefined));
  if (file.rows.length === 0) return { ok: false, reason: 'file' };
  try {
    const after = await MetaRepo.update<unknown>(OWN_SPOTS_KEY, (stored) => updateOwnSpots(stored, (rows) => mergeOwnSpotRows(file.rows, rows)));
    if (!Array.isArray(after)) return { ok: false, reason: 'storage' };
  } catch {
    return { ok: false, reason: 'storage' };
  }
  ownSpotsChanged();
  return { ok: true, read: file.rows.length, damaged: file.damaged, double: file.double, skipped: file.skipped };
}
