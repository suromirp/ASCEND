// Reads `heartRateHistory`, the course of the heart rate numbers. An older backup does not have it and
// imports as before. A bad line is dropped and counted, the rest stays, and it never throws.

import type { AnchorEntry } from '../../models/heartAnchor';
import { readAnchorEntry, trimAnchors } from '../../engine/body/heartAnchors';
import { heartRateProblem, type HeartRateField } from '../../engine/forge/session/inputLimits';

export function migrateHeartRateHistory(raw: unknown): { list: AnchorEntry[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const list: AnchorEntry[] = [];
  let skipped = 0;
  for (const item of raw) {
    const entry = readAnchorEntry(item);
    if (entry) list.push(entry);
    else skipped++;
  }
  return { list: trimAnchors(list), skipped };
}

const FIELDS: HeartRateField[] = ['lthr', 'lt1Hr', 'maxHr', 'restingHr'];

// Reads the numbers in `settings.heartRate` with the test of the input field. What does not fit is dropped and
// counted, and the zones then fall back on what is left; unknown fields stay. Two numbers that contradict each other
// both stay: only you know which one is wrong.
export function migrateHeartRateValues(raw: unknown): { value: Record<string, unknown> | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { value: undefined, skipped: 0 };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const out: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  let skipped = 0;
  for (const f of FIELDS) {
    const v = out[f];
    if (v === undefined) continue;
    if (typeof v !== 'number' || heartRateProblem(f, v, {})) {
      delete out[f];
      skipped++;
    }
  }
  return { value: Object.keys(out).length ? out : undefined, skipped };
}
