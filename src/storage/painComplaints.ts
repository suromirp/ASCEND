// ASCEND: pijn uit een log als open klacht op Lichaam (I-243). Na het opslaan van een log of van het antwoord op
// "Hoe ging het?" (engine/autoTick.ts#applyFeedback): elke plek met pijn van 3 of meer wordt een klacht, een
// ernstigere pijn op een open klacht uit een eerder log maakt die klacht ernstiger. Het log zelf verandert nooit.
// Gaat het log weg, dan gaan de klachten die het maakte mee.

import type { SessionLog } from '../models/training';
import { complaintsFromLog, complaintsMadeBy } from '../engine/painComplaint';
import { InjuryNotesRepo } from './database';

// True als er een klacht bij kwam of ernstiger werd.
export async function recordPainComplaints(log: Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'>): Promise<boolean> {
  if (!log.painReports?.length && !log.painAreas?.length) return false;
  const { add, raise } = complaintsFromLog(log, await InjuryNotesRepo.getAll());
  for (const note of [...add, ...raise]) await InjuryNotesRepo.put(note);
  return add.length + raise.length > 0;
}

// Het log is weg (Verwijderen, of "niet ik" bij het horloge): de klachten die het maakte ook.
export async function removePainComplaintsOf(logId: string): Promise<void> {
  for (const note of complaintsMadeBy(logId, await InjuryNotesRepo.getAll())) await InjuryNotesRepo.delete(note.id);
}
