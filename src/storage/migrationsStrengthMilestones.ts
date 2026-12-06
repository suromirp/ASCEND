// Migratiestap voor de gehaalde krachtmijlpalen (Krachtblok-wizard fase 4, ontwerp 6.4, R35).
//
// `strengthMilestones` is nieuw, optioneel en aanvullend: een back-up van daarvoor heeft het niet en leest gelijk
// (dan houdt het toestel zijn eigen lijst, en worden de mijlpalen bij de eerste keer openen uit de logs gevonden).
// Daarom geen hogere schemaversie, net als `skillGoals`. Een kapotte rij valt weg en telt, nooit de hele back-up en
// nooit een fout: geen id, geen mijlpaal, geen echte dag of geen training, of een getal dat geen getal is. Een tweede
// rij met dezelfde id ook (een mijlpaal is één keer gehaald per figuur). Een mijlpaal die deze versie niet kent
// blijft staan: een rij wordt nooit weggegooid omdat de lijst veranderde (append-only).

import type { StrengthMilestoneRow, StrengthMilestoneStore } from '../models/strengthMilestone';
import { isRecord } from '../utils/guards';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const optNum = (v: unknown, max: number): boolean => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max);

function readRow(raw: unknown): StrengthMilestoneRow | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, milestoneId, clearedDate, sourceSessionLogId, weightKg, reps, bodyKg, figure, exerciseKey, exerciseName, startKg } = raw;
  if (!isText(id) || !isText(milestoneId) || !isText(sourceSessionLogId)) return undefined;
  if (typeof clearedDate !== 'string' || !ISO_DATE.test(clearedDate)) return undefined;
  if (!optNum(weightKg, 1000) || !optNum(reps, 1000) || !optNum(bodyKg, 500) || !optNum(startKg, 1000)) return undefined;
  if (figure !== undefined && figure !== 'man' && figure !== 'vrouw') return undefined;
  if ((exerciseKey !== undefined && !isText(exerciseKey)) || (exerciseName !== undefined && !isText(exerciseName))) return undefined;
  return {
    id, milestoneId, clearedDate, sourceSessionLogId,
    ...(weightKg !== undefined ? { weightKg: weightKg as number } : {}),
    ...(reps !== undefined ? { reps: reps as number } : {}),
    ...(bodyKg !== undefined ? { bodyKg: bodyKg as number } : {}),
    ...(figure !== undefined ? { figure } : {}),
    ...(exerciseKey !== undefined ? { exerciseKey: exerciseKey as string } : {}),
    ...(exerciseName !== undefined ? { exerciseName: exerciseName as string } : {}),
    ...(startKg !== undefined ? { startKg: startKg as number } : {}),
  };
}

export interface StrengthMilestonesRead {
  // Undefined: er stond niets (een oudere back-up); het toestel houdt dan het zijne.
  store: StrengthMilestoneStore | undefined;
  skipped: number;
}

export function migrateStrengthMilestones(raw: unknown): StrengthMilestonesRead {
  if (raw === undefined || raw === null) return { store: undefined, skipped: 0 };
  if (!isRecord(raw) || !Array.isArray(raw.rows)) return { store: undefined, skipped: 1 };
  let skipped = 0;
  const rows: StrengthMilestoneRow[] = [];
  const seen = new Set<string>();
  for (const r of raw.rows) {
    const read = readRow(r);
    if (!read || seen.has(read.id)) {
      skipped++;
      continue;
    }
    rows.push(read);
    seen.add(read.id);
  }
  return { store: { rows }, skipped };
}

// Het toestel zelf: altijd een opslag, ook als er nog niets of iets kapots staat.
export function readStrengthMilestoneStore(raw: unknown): StrengthMilestoneStore {
  return migrateStrengthMilestones(raw).store ?? { rows: [] };
}

// Twee lijsten samen: wat het toestel heeft blijft zoals het is, een rij van de back-up met een id die het toestel
// nog niet heeft komt erachter. Nooit vervangen, ook niet bij Vervangen: gehaald blijft gehaald.
export function mergeStrengthMilestoneStores(device: StrengthMilestoneStore, incoming: StrengthMilestoneStore): StrengthMilestoneStore {
  const ids = new Set(device.rows.map((r) => r.id));
  const rows = [...device.rows];
  for (const r of incoming.rows) {
    if (ids.has(r.id)) continue;
    rows.push(r);
    ids.add(r.id);
  }
  return { rows };
}
