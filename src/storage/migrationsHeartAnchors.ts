// ASCEND: het verloop van drempel en maximum bij het lezen van een back-up (I-423). Optioneel en additief: een
// oudere back-up heeft `heartRateHistory` niet en importeert zoals eerst. Een regel die niet deugt valt weg en
// wordt geteld, de rest blijft; nooit een fout. Ook de getallen zelf (`heartRate`) worden getoetst op de grenzen
// van engine/inputLimits.ts: een getal buiten de grenzen of tegen de andere in valt weg en wordt geteld.

import { MAX_ANCHOR_ENTRIES, type AnchorEntry } from '../models/heartAnchor';
import { readAnchorEntry } from '../engine/heartAnchors';
import { heartRateProblem, type HeartRateField } from '../engine/inputLimits';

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
  return { list: list.slice(-MAX_ANCHOR_ENTRIES), skipped };
}

const FIELDS: HeartRateField[] = ['lthr', 'maxHr', 'restingHr'];

// De getallen in `settings.heartRate`: elk veld door dezelfde toets als het invoerveld. Wat niet past valt weg
// (de zones vallen dan terug op wat er wel is); onbekende velden blijven staan. Twee getallen die elkaar
// tegenspreken blijven allebei staan: welke fout is, weet alleen jij.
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
