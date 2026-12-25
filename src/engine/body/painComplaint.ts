// Pain reported with a training becomes an open complaint on Lichaam. The log stays as it is (history is
// append-only); the complaint is a row of its own that points at the log. By the pain model (pain.ts) 0 to 2 is no
// complaint, 3 to 5 is Matig, and above 5, worse while going on or on the bone is Ernstig.

import type { SessionLog } from '../../models/training';
import type { PainReport } from '../../models/checkIn';
import type { InjuryNote, InjurySeverity } from '../../models/injury';
import { isStopPain, painReports, PAIN_HOLDS_BACK } from './pain';
import { isOpenOn, isSoreness } from './injuryKind';

const RANK: Record<InjurySeverity, number> = { licht: 0, matig: 1, ernstig: 2 };

/** Undefined for 0 to 2: that is no complaint. */
export function painSeverity(p: PainReport): InjurySeverity | undefined {
  if (isStopPain(p)) return 'ernstig';
  if (p.score >= PAIN_HOLDS_BACK) return 'matig';
  return undefined;
}

/** The name of the spot as Lichaam knows it (data/bodyAreas.ts). */
export function complaintPart(area: string): string {
  return area === 'Heup of lies' ? 'Heup' : area;
}

export const sameSpot = (note: Pick<InjuryNote, 'bodyPart' | 'side'>, part: string, side: PainReport['side']) =>
  note.bodyPart.toLowerCase().startsWith(part.toLowerCase())
  && (!note.side || !side || note.side === side || note.side === 'beide' || side === 'beide');

export interface PainComplaints {
  // New complaints, each with a reference to the log.
  add: InjuryNote[];
  // An open complaint from an earlier log on the same spot that is now more severe: the same complaint with the
  // higher severity. A complaint the user made on Lichaam is never raised: a new one comes next to it, so that
  // deleting the log puts everything back (logActions.ts#undoLog).
  raise: InjuryNote[];
}

/** Fixed per log and spot, so that saving again (a later answer to "Hoe ging het?") makes no second complaint. */
export const painComplaintId = (logId: string, part: string) => `injury_pain_${logId}_${part.toLowerCase().replace(/[^a-z]+/g, '-')}`;

/** The complaints this log made: they go when the log goes. */
export const complaintsMadeBy = (logId: string, notes: readonly InjuryNote[]): InjuryNote[] =>
  notes.filter((n) => n.fromLogId === logId);

/** What a log with pain gives in complaints. A spot that already became a complaint from this log gives nothing. */
export function complaintsFromLog(log: Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'>, notes: readonly InjuryNote[]): PainComplaints {
  const out: PainComplaints = { add: [], raise: [] };
  const open = notes.filter((n) => isOpenOn(n, log.completedDate) && !isSoreness(n));
  for (const p of painReports(log)) {
    const severity = painSeverity(p);
    if (!severity) continue;
    const part = complaintPart(p.area);
    const id = painComplaintId(log.id, part);
    if (notes.some((n) => n.id === id)) continue;
    // The most severe open complaint on that spot counts; equal or worse than now adds nothing.
    const known = [...open, ...out.add].filter((n) => sameSpot(n, part, p.side)).sort((a, b) => RANK[b.severity] - RANK[a.severity])[0];
    const ownNote = known && !known.fromLogId;
    if (known && !(ownNote && RANK[severity] > RANK[known.severity])) {
      if (RANK[severity] > RANK[known.severity] && !out.add.includes(known)) {
        const raised = { ...known, severity };
        out.raise = [...out.raise.filter((r) => r.id !== known.id), raised];
        open.splice(open.indexOf(known), 1, raised);
      }
      continue;
    }
    out.add.push({
      id,
      date: log.completedDate,
      bodyPart: part,
      severity,
      kind: 'pijn',
      ...(p.side ? { side: p.side } : {}),
      note: `Gemeld bij een training: ${p.score} van 10${p.worseDuring ? ', erger tijdens het doorgaan' : ''}${p.onBone ? ', op het bot' : ''}.`,
      fromLogId: log.id,
    });
  }
  return out;
}
