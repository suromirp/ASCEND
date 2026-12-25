import { describe, it, expect } from 'vitest';
import { detectConsecutiveRestDays, buildConsecutiveRestFixProposal } from './scheduleAnomalies';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';

// A Wednesday, so the committed range is this week and the next, from the two Mondays below.
const ASOF = '2026-09-09';
const MONDAY_1 = '2026-09-07';

function availability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

const tplRecovery: SessionTemplate = { id: 'tpl_herstel', name: 'Herstel', type: 'recovery', durationVariants: { full: 45 } };
const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'moderate' } };
const tplLowerA: SessionTemplate = { id: 'tpl_lower_a', name: 'Lower A', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high' } };
const templateById = new Map([tplRecovery, tplEasyRun, tplLowerA].map((t) => [t.id, t]));

describe('detectConsecutiveRestDays', () => {
  it('does not flag a single isolated rest day', () => {
    const sessions = [
      // The Sunday of the week before, which is not scanned.
      session('s1', 'tpl_herstel', '2026-09-06', '2026-08-31'),
      session('s2', 'tpl_herstel', MONDAY_1, MONDAY_1),
      session('s3', 'tpl_easy_run', '2026-09-08', MONDAY_1),
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, [], ASOF);
    // Only Monday is rest here, so there is no run of two or more.
    expect(runs).toHaveLength(0);
  });

  it('flags a real 2-day rest run within the committed range', () => {
    const sessions = [
      // A Sunday.
      session('s1', 'tpl_herstel', '2026-09-13', '2026-09-07'),
      // The Monday of the next week.
      session('s2', 'tpl_herstel', '2026-09-14', '2026-09-14'),
      session('s3', 'tpl_easy_run', '2026-09-15', '2026-09-14'),
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, [], ASOF);
    expect(runs).toHaveLength(1);
    expect(runs[0].sessions.map((s) => s.scheduledDate)).toEqual(['2026-09-13', '2026-09-14']);
  });

  it('does not count a planned walk as a rest day', () => {
    const walk: SessionTemplate = { id: 'tpl_walk', name: 'Wandeling', type: 'recovery', durationVariants: { full: 45 } };
    const sessions = [session('s1', 'tpl_walk', '2026-09-13', '2026-09-07'), session('s2', 'tpl_herstel', '2026-09-14', '2026-09-14')];
    expect(detectConsecutiveRestDays(sessions, new Map([...templateById, [walk.id, walk]]), [], ASOF)).toHaveLength(0);
  });

  it('never flags a run where every session is already logged', () => {
    const sessions = [
      session('s1', 'tpl_herstel', '2026-09-13', '2026-09-07'),
      session('s2', 'tpl_herstel', '2026-09-14', '2026-09-14'),
    ];
    const logs: SessionLog[] = [
      { id: 'l1', plannedSessionId: 's1', templateId: 'tpl_herstel', type: 'recovery', completedDate: '2026-09-13', completedAt: '2026-09-13T10:00:00.000Z', variant: 'full', durationMinutes: 45, source: 'manual' },
      { id: 'l2', plannedSessionId: 's2', templateId: 'tpl_herstel', type: 'recovery', completedDate: '2026-09-14', completedAt: '2026-09-14T10:00:00.000Z', variant: 'full', durationMinutes: 45, source: 'manual' },
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, logs, ASOF);
    expect(runs).toHaveLength(0);
  });
});

describe('buildConsecutiveRestFixProposal', () => {
  // A full week has no empty day at all, so the fix must swap with a neighbour and may never need an empty slot.
  it('swaps the later rest day with the nearest non-rest day when the week has no empty slot', () => {
    const sessions = [
      session('s1', 'tpl_herstel', '2026-09-07', '2026-09-07'),
      session('s2', 'tpl_herstel', '2026-09-08', '2026-09-07'),
      session('s3', 'tpl_lower_a', '2026-09-09', '2026-09-07'),
      session('s4', 'tpl_easy_run', '2026-09-10', '2026-09-07'),
      session('s5', 'tpl_easy_run', '2026-09-11', '2026-09-07'),
      session('s6', 'tpl_easy_run', '2026-09-12', '2026-09-07'),
      session('s7', 'tpl_easy_run', '2026-09-13', '2026-09-07'),
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, [], ASOF);
    expect(runs).toHaveLength(1);

    const proposal = buildConsecutiveRestFixProposal(runs, sessions, templateById, availability(), []);
    expect(proposal).not.toBeNull();
    expect(proposal!.changes).toHaveLength(2);

    const restMove = proposal!.changes.find((c) => c.plannedSessionId === 's2');
    const partnerMove = proposal!.changes.find((c) => c.plannedSessionId !== 's2');
    expect(restMove?.action).toBe('swap');
    expect(restMove?.pairedWithSessionId).toBe(partnerMove?.plannedSessionId);
    expect(partnerMove?.pairedWithSessionId).toBe('s2');
    // The rest day moves away and its partner takes that day.
    expect(restMove?.toDate).not.toBe('2026-09-08');
    expect(partnerMove?.toDate).toBe('2026-09-08');
  });

  it('never swaps in a session that would create a new leg-heavy 48h conflict', () => {
    // The later rest day has no partner: its neighbours are the other rest day and a logged leg day, and the next
    // candidate would put a leg day one day from the logged one. So there is no proposal at all.
    const sessions = [
      session('s1', 'tpl_herstel', '2026-09-08', '2026-09-07'),
      session('s2', 'tpl_herstel', '2026-09-09', '2026-09-07'),
      session('s3', 'tpl_lower_a', '2026-09-10', '2026-09-07'),
      session('s4', 'tpl_lower_a', '2026-09-11', '2026-09-07'),
    ];
    const logs: SessionLog[] = [
      { id: 'l3', plannedSessionId: 's3', templateId: 'tpl_lower_a', type: 'strength', completedDate: '2026-09-10', completedAt: '2026-09-10T10:00:00.000Z', variant: 'full', durationMinutes: 75, source: 'manual' },
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, logs, ASOF);
    const proposal = buildConsecutiveRestFixProposal(runs, sessions, templateById, availability(), logs);
    expect(proposal).toBeNull();
  });

  it('never moves an already-logged session, even if it is the later one in the run', () => {
    const sessions = [
      session('s1', 'tpl_herstel', '2026-09-13', '2026-09-07'),
      session('s2', 'tpl_herstel', '2026-09-14', '2026-09-14'),
      session('s3', 'tpl_easy_run', '2026-09-12', '2026-09-07'),
    ];
    const logs: SessionLog[] = [
      { id: 'l2', plannedSessionId: 's2', templateId: 'tpl_herstel', type: 'recovery', completedDate: '2026-09-14', completedAt: '2026-09-14T10:00:00.000Z', variant: 'full', durationMinutes: 45, source: 'manual' },
    ];
    const runs = detectConsecutiveRestDays(sessions, templateById, logs, ASOF);
    const proposal = buildConsecutiveRestFixProposal(runs, sessions, templateById, availability(), logs);
    expect(proposal).not.toBeNull();
    const restMove = proposal!.changes.find((c) => c.action === 'swap' && c.fromDate === '2026-09-13');
    // The earlier one, which is not logged.
    expect(restMove?.plannedSessionId).toBe('s1');
  });

  it('returns null when there is nothing to fix', () => {
    const proposal = buildConsecutiveRestFixProposal([], [], templateById, availability(), []);
    expect(proposal).toBeNull();
  });
});
