// Finds repeated automatic lines in planChangeProposals, written by the weekly prescription when nothing had changed.
// Of a run with the same content only the first line stays, the moment it first happened. Never touched: lines you
// made or declined, lines of other steps, and an undo or the line it points at. Logs and milestone progress are not
// involved.

import type { PlanChangeProposal } from '../../models/planChange';
import { stableJson } from '../planning/weeklyPrescriptionDiff';

function isAutomaticWeeklyLine(p: PlanChangeProposal, referenced: Set<string>): boolean {
  // A summarised line lacks its details, so it looks like the others; it always stays.
  return p.trigger === 'weekly_prescription_computed' && p.resolution === 'accepted' && !p.revertsProposalId && !p.summarizedAt && !referenced.has(p.id);
}

// The content of a line without what is new at every start.
function contentOf(p: PlanChangeProposal): string {
  const changes = p.changes.map((c) => stableJson({ ...c, newPrescriptionId: undefined })).sort();
  return stableJson({ trigger: p.trigger, issue: p.issue, consequences: p.consequences, explanation: p.explanation, resolution: p.resolution, changes });
}

// The ids that may go, and how many runs there were.
export function findDuplicateWeeklyLines(proposals: PlanChangeProposal[]): { removeIds: string[]; runs: number } {
  const referenced = new Set(proposals.map((p) => p.revertsProposalId).filter((id): id is string => Boolean(id)));
  const sorted = [...proposals].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const removeIds: string[] = [];
  let runs = 0;
  // The key of the previous line when that was automatic, otherwise null.
  let previousKey: string | null = null;
  let runHasDuplicates = false;
  for (const p of sorted) {
    if (!isAutomaticWeeklyLine(p, referenced)) {
      previousKey = null;
      continue;
    }
    const key = contentOf(p);
    if (previousKey === key) {
      removeIds.push(p.id);
      if (!runHasDuplicates) runs++;
      runHasDuplicates = true;
    } else {
      runHasDuplicates = false;
    }
    previousKey = key;
  }
  return { removeIds, runs };
}
