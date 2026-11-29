// ASCEND: de seconden per hartslag op het log zetten (`SessionLog.hrTime`, engine/hrTime.ts,
// docs/beslissingen/2026-11-29-tijd-per-zone.md).
//
// Afgeleid en append-only, zoals `runDetail`: één keer toegevoegd, in één transactie op het log zoals het
// nu bewaard is, alleen als het er nog niet is of bij andere totalen hoort. Een gemeten getal verandert
// nooit; dit is geen uitzondering op de regel over historie. Twee routes: tijdens het ophalen van de reeks
// (storage/activityDetail.ts) en voor oudere trainingen uit de bewaarde reeks, op de achtergrond bij het openen.

import type { SessionLog } from '../models/training';
import type { StreamSet } from '../models/activityDetail';
import type { HrTime } from '../models/hrTime';
import { buildHrTime, isStaleHrTime, readHrTime, resolveHrGapSec } from '../engine/hrTime';
import { unpackStreams } from '../engine/streamPack';
import { isStaleRunDetail, runDetailFingerprint } from '../engine/runDetail';
import { addDays, mondayOfWeek, todayISO } from '../utils/dates';
import { testTotals } from '../engine/racePrediction';
import { ActivityStreamsRepo, getDB, SessionLogsRepo, SettingsRepo } from './database';

// De instelling Gat in je hartslag; bij een leesfout het advies.
async function gapNow(): Promise<number> {
  try {
    return resolveHrGapSec(await SettingsRepo.get());
  } catch {
    return resolveHrGapSec(undefined);
  }
}

// Of een log (nog) tijd per hartslag wil: niet ingekort, met een duur, zonder bruikbaar veld voor zijn huidige totalen
// en het huidige gat (instelling Gat in je hartslag; een ander gat leest het veld opnieuw uit de bewaarde reeks).
export function wantsHrTime(log: SessionLog, maxStepSec?: number): boolean {
  if (log.trim) return false;
  const { km, minutes } = testTotals(log);
  if (!(minutes > 0)) return false;
  // Een reeks zonder hartslag voor deze totalen wordt niet bij elke opening opnieuw gelezen.
  if (log.hrTimeTried === runDetailFingerprint(km, minutes)) return false;
  const cur = readHrTime(log.hrTime);
  return !cur || isStaleHrTime(cur, km, minutes, maxStepSec);
}

// Schrijft het veld, of de vingerafdruk als de reeks niets gaf, alleen op een log dat het nog wil.
async function writeOnLog(logId: string, hrTime: HrTime | undefined, maxStepSec: number): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (!current || !wantsHrTime(current, maxStepSec)) {
    await tx.done;
    return false;
  }
  const { km, minutes } = testTotals(current);
  if (hrTime && isStaleHrTime(hrTime, km, minutes, maxStepSec)) {
    await tx.done;
    return false;
  }
  await tx.store.put(hrTime ? { ...current, hrTime } : { ...current, hrTimeTried: runDetailFingerprint(km, minutes) });
  await tx.done;
  return !!hrTime;
}

// Uit een reeks die er nu is (tijdens het ophalen, of uitgepakt). Gooit nooit; zegt of er een veld bijkwam.
export async function attachHrTimeFromStreams(log: SessionLog, streams: Pick<StreamSet, 'timeSec' | 'heartRate'>): Promise<boolean> {
  try {
    const gap = await gapNow();
    if (!wantsHrTime(log, gap)) return false;
    const { km, minutes } = testTotals(log);
    return await writeOnLog(log.id, buildHrTime(streams, km, minutes, new Date(), gap), gap);
  } catch {
    return false;
  }
}

// De grenzen van de achtergrondstap bij het openen, zoals bij de stabiele stukken.
export const HR_TIME_BACKFILL = { weeks: 12, maxLogs: 20, budgetMs: 3000 } as const;

export interface EnsureHrTimeOptions {
  today?: string;
  maxLogs?: number;
  budgetMs?: number;
  // De klok, voor tests.
  now?: () => number;
}

const yieldToApp = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// Oudere trainingen met een bewaarde reeks, nieuwste eerst, één voor één met een pauze voor de app ertussen.
// Gooit nooit; zegt of er iets bijkwam.
export async function ensureHrTime(options: EnsureHrTimeOptions = {}): Promise<boolean> {
  let added = false;
  const now = options.now ?? (() => Date.now());
  const start = now();
  const maxLogs = options.maxLogs ?? HR_TIME_BACKFILL.maxLogs;
  const budgetMs = options.budgetMs ?? HR_TIME_BACKFILL.budgetMs;
  try {
    const today = options.today ?? todayISO();
    const gap = await gapNow();
    const since = addDays(mondayOfWeek(today), -7 * (HR_TIME_BACKFILL.weeks - 1));
    const keys = new Set(await ActivityStreamsRepo.keys());
    const logs = (await SessionLogsRepo.getAll())
      .filter((l) => keys.has(l.id) && l.completedDate >= since && l.completedDate <= today && wantsHrTime(l, gap))
      .sort((a, b) => b.completedDate.localeCompare(a.completedDate) || b.id.localeCompare(a.id));
    let done = 0;
    for (const log of logs) {
      if (done >= maxLogs || now() - start > budgetMs) break;
      if (done > 0) await yieldToApp();
      done++;
      try {
        const stored = await ActivityStreamsRepo.get(log.id);
        const { km, minutes } = testTotals(log);
        if (!stored || isStaleRunDetail(stored, km, minutes)) continue;
        const set = unpackStreams(stored);
        if (await writeOnLog(log.id, set ? buildHrTime(set, km, minutes, new Date(), gap) : undefined, gap)) added = true;
      } catch {
        // De volgende.
      }
    }
  } catch {
    // Nooit een fout naar buiten.
  }
  return added;
}
