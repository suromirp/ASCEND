// Finds rest days in a row and proposes a fix, never applied by itself. It covers this week and the next only,
// because later weeks still get adjusted by the regular passes.
// The fix is a swap and not a move, because a default week fills all seven days and has no empty day to move to.

import { isPlainWalk, isRestTemplate } from '../history/sports';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { committedWeekStartDates } from './planningHorizon';
import { isDateAvailable } from '../week/openDays';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { daysBetween, weekDates, formatDateNL as fmtDateNL, weekdayInTextNL } from '../../utils/dates';
import { makeId } from '../../utils/id';

const dayNL = (iso: string) => `${weekdayInTextNL(iso)} ${fmtDateNL(iso)}`;

const MIN_CONSECUTIVE_REST_DAYS_TO_FLAG = 2;
// Wide enough to find a candidate, and still within the same stretch of training.
const SWAP_SEARCH_WINDOW_DAYS = 10;

function isLegHeavyTemplate(template: SessionTemplate): boolean {
  return resolveEffectiveStressProfile(template).lowerBodyLoad === 'heavy';
}

// No two leg-heavy sessions on the same day or on consecutive days, apart from the sessions this swap moves.
function wouldCreateLegHeavyConflict(
  candidateDate: string,
  candidateTemplate: SessionTemplate,
  sessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  excludeSessionIds: Set<string>,
): boolean {
  if (!isLegHeavyTemplate(candidateTemplate)) return false;
  return sessions.some((s) => {
    if (excludeSessionIds.has(s.id) || s.status === 'skipped') return false;
    const other = templateById.get(s.templateId);
    if (!other || !isLegHeavyTemplate(other)) return false;
    return Math.abs(daysBetween(s.scheduledDate, candidateDate)) <= 1;
  });
}

export interface ConsecutiveRestRun {
  // In date order.
  sessions: PlannedSession[];
}

/** A run that is already fully logged is left out, because the past cannot move. */
export function detectConsecutiveRestDays(
  plannedSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  sessionLogs: SessionLog[],
  asOf: string,
): ConsecutiveRestRun[] {
  const loggedPlannedIds = new Set(sessionLogs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const scanDates = committedWeekStartDates(asOf).flatMap((w) => weekDates(w));

  const byDate = new Map<string, PlannedSession>();
  for (const s of plannedSessions) {
    if (s.status === 'skipped') continue;
    const t = templateById.get(s.templateId);
    // A walk beside another row of the day does not decide what the day is.
    if (scanDates.includes(s.scheduledDate) && !(byDate.has(s.scheduledDate) && t && isPlainWalk(t))) byDate.set(s.scheduledDate, s);
  }

  const runs: ConsecutiveRestRun[] = [];
  let current: PlannedSession[] = [];
  for (const date of scanDates) {
    const s = byDate.get(date);
    if (s && isRestTemplate(templateById.get(s.templateId))) {
      current.push(s);
    } else {
      if (current.length >= MIN_CONSECUTIVE_REST_DAYS_TO_FLAG) runs.push({ sessions: current });
      current = [];
    }
  }
  if (current.length >= MIN_CONSECUTIVE_REST_DAYS_TO_FLAG) runs.push({ sessions: current });

  return runs.filter((run) => run.sessions.some((s) => !loggedPlannedIds.has(s.id)));
}

/**
 * Swaps the last open rest day of each run with the nearest other training. A run without a good partner is
 * skipped, because a fix may not trade one conflict for another.
 */
export function buildConsecutiveRestFixProposal(
  runs: ConsecutiveRestRun[],
  plannedSessions: PlannedSession[],
  templateById: Map<string, SessionTemplate>,
  availability: TrainingAvailability,
  sessionLogs: SessionLog[],
): PlanChangeProposal | null {
  const loggedPlannedIds = new Set(sessionLogs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const byDate = new Map(plannedSessions.filter((s) => s.status !== 'skipped').map((s) => [s.scheduledDate, s]));
  const items: PlanChangeItem[] = [];

  for (const run of runs) {
    const moveable = [...run.sessions].reverse().find((s) => !loggedPlannedIds.has(s.id));
    if (!moveable) continue;

    const runSessionIds = new Set(run.sessions.map((s) => s.id));

    let partner: PlannedSession | undefined;
    for (let offset = 1; offset <= SWAP_SEARCH_WINDOW_DAYS && !partner; offset++) {
      for (const direction of [1, -1] as const) {
        const candidateDate = shiftDate(moveable.scheduledDate, offset * direction);
        const candidate = byDate.get(candidateDate);
        if (!candidate || runSessionIds.has(candidate.id) || loggedPlannedIds.has(candidate.id)) continue;
        const candidateTemplate = templateById.get(candidate.templateId);
        // Swapping two rest days fixes nothing.
        if (!candidateTemplate || candidateTemplate.type === 'recovery') continue;
        if (!isDateAvailable(moveable.scheduledDate, availability) || !isDateAvailable(candidate.scheduledDate, availability)) continue;
        if (wouldCreateLegHeavyConflict(moveable.scheduledDate, candidateTemplate, plannedSessions, templateById, new Set([moveable.id, candidate.id]))) continue;
        partner = candidate;
        break;
      }
    }
    if (!partner) continue;

    items.push(
      {
        plannedSessionId: moveable.id,
        action: 'swap',
        fromDate: moveable.scheduledDate,
        toDate: partner.scheduledDate,
        pairedWithSessionId: partner.id,
        reason: `${run.sessions.length} rustdagen op rij (${dayNL(run.sessions[0].scheduledDate)} tot en met ${dayNL(run.sessions[run.sessions.length - 1].scheduledDate)}), daarom gewisseld met ${dayNL(partner.scheduledDate)}.`,
        generatedBy: ['engine/scheduleAnomalies.ts#buildConsecutiveRestFixProposal'],
      },
      {
        plannedSessionId: partner.id,
        action: 'swap',
        fromDate: partner.scheduledDate,
        toDate: moveable.scheduledDate,
        pairedWithSessionId: moveable.id,
        reason: `Maakt plek voor Herstel op ${dayNL(partner.scheduledDate)}, zodat de rustdagen rond ${dayNL(moveable.scheduledDate)} niet meer op rij vallen.`,
        generatedBy: ['engine/scheduleAnomalies.ts#buildConsecutiveRestFixProposal'],
      },
    );
  }

  if (items.length === 0) return null;

  return {
    id: makeId('planchange'),
    trigger: 'schedule_anomaly_detected',
    issue: 'Meerdere rustdagen op rij gevonden',
    changes: items,
    alternatives: [],
    consequences: 'Verwisselt één van de rustdagen met de dichtstbijzijnde andere sessie, verder verandert er niets.',
    explanation: 'Patronen in je planning die er waarschijnlijk niet bewust zo in staan.',
    createdAt: new Date().toISOString(),
  };
}

function shiftDate(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
