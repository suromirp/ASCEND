// Heavy leg strength in the first part of the taper of a Top (raceBuildUp.ts). Pure.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { cappedMinutes } from '../planning/sessionCap';
import { free } from './ladderRaceDays';
import type { RaceBlock } from './raceBlock';

// The first part of the taper of a Top: heavy leg strength in its short version. The row remembers its own length, so it
// comes back when the race moves or goes. What the preparation of the race already decided stays.
export function easeLegsBeforeTop(open: readonly PlannedSession[], blocks: readonly RaceBlock[], update: Map<string, PlannedSession>, remove: readonly PlannedSession[], byId: Map<string, SessionTemplate>): void {
  const tapers = blocks.flatMap((b) => (b.easeFrom && b.taperStart && b.easeFrom < b.taperStart ? [{ from: b.easeFrom, until: b.taperStart }] : []));
  if (tapers.length === 0) return;
  const gone = new Set(remove.map((r) => r.id));
  for (const s of open) {
    const row = update.get(s.id) ?? s;
    const t = byId.get(row.templateId);
    const short = t?.durationVariants.short && cappedMinutes(t.durationVariants.short, t);
    if (!t || !short || gone.has(s.id) || !free(row) || row.raceEase || t.type !== 'strength' || !isLegHeavyTemplate(t)) continue;
    if (row.plannedMinutes !== undefined && row.plannedMinutes <= short) continue;
    if (!tapers.some((b) => row.scheduledDate >= b.from && row.scheduledDate < b.until)) continue;
    update.set(s.id, { ...row, plannedMinutes: short, raceEase: { templateId: row.templateId, ...(row.plannedMinutes !== undefined ? { plannedMinutes: row.plannedMinutes } : {}) } });
  }
}
