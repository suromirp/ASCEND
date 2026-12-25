import { describe, it, expect } from 'vitest';
import { computeForecastReplan } from './adaptiveReplanner';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';

// A Wednesday, so the forecast begins at `FORECAST_MONDAY`.
const ASOF = '2026-09-09';
const FORECAST_MONDAY = '2026-09-21';

function fullAvailability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0 };
}

const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 35 } };

describe('computeForecastReplan — availability pass', () => {
  it('moves a forecast session off a now-unavailable weekday to the next free day in the same week', () => {
    const s = session('ps1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({
      plannedSessions: [s],
      templates: [tplEasyRun],
      // Without Monday.
      availability: fullAvailability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      asOf: ASOF,
    });
    const item = result.proposal.changes.find((c) => c.plannedSessionId === 'ps1');
    expect(item?.action).toBe('move');
    expect(item?.toDate).not.toBe(FORECAST_MONDAY);
  });

  it('stamps a specific, durable reason/generatedBy on an availability-driven item too', () => {
    const s = session('ps1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({
      plannedSessions: [s],
      templates: [tplEasyRun],
      availability: fullAvailability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      asOf: ASOF,
    });
    const item = result.proposal.changes.find((c) => c.plannedSessionId === 'ps1');
    expect(item?.reason).toMatch(/Beschikbaarheid/);
    expect(item?.generatedBy).toEqual(['engine/adaptiveReplanner.ts#availability-pass', 'engine/scheduler.ts#proposeNoTimeToday']);
  });

  it('removes (skips) a session when no free day exists at all that week', () => {
    // Every day of the week is filled, and Monday itself is not available.
    const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((_, i) => {
      const date = i === 0 ? FORECAST_MONDAY : `2026-09-${21 + i}`;
      return session(`ps${i}`, 'tpl_easy_run', date, FORECAST_MONDAY);
    });
    const result = computeForecastReplan({
      plannedSessions: week,
      templates: [tplEasyRun],
      availability: fullAvailability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      asOf: ASOF,
    });
    const item = result.proposal.changes.find((c) => c.plannedSessionId === 'ps0');
    expect(item?.action).toBe('remove');
  });

  it('never proposes a change for a session inside the committed range, even with the same unavailable weekday', () => {
    // The Monday of this week.
    const committedSession = session('ps_committed', 'tpl_easy_run', '2026-09-07', '2026-09-07');
    const result = computeForecastReplan({
      plannedSessions: [committedSession],
      templates: [tplEasyRun],
      availability: fullAvailability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      asOf: ASOF,
    });
    expect(result.proposal.changes).toEqual([]);
  });

  it('produces no changes at all and a calm summary when nothing needs adapting', () => {
    const s = session('ps1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({ plannedSessions: [s], templates: [tplEasyRun], availability: fullAvailability(), asOf: ASOF });
    expect(result.proposal.changes).toEqual([]);
    expect(result.passiveSummary).toMatch(/Geen aanpassingen/);
  });

  it('summarizes multiple changes in one passive, one-line string — never a per-session popup', () => {
    // Every other day is filled and Monday is not available, so the session has nowhere to go and is let go.
    const filledWeek = ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((_, i) => session(`filler${i}`, 'tpl_easy_run', `2026-09-${22 + i}`, FORECAST_MONDAY));
    const s1 = session('ps1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({
      plannedSessions: [s1, ...filledWeek],
      templates: [tplEasyRun],
      availability: fullAvailability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      asOf: ASOF,
    });
    expect(result.passiveSummary).toContain('1 training');
    expect(result.passiveSummary).toMatch(/overgeslagen/);
  });

  // The replanner only looks at availability; content and prescriptions belong to the weekly prescription.
  it('never touches a session for content/role reasons — only availability ever produces an item here', () => {
    const s = session('ps1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({ plannedSessions: [s], templates: [tplEasyRun], availability: fullAvailability(), asOf: ASOF });
    expect(result.proposal.changes).toEqual([]);
    expect('prescriptions' in result).toBe(false);
  });
});

// A test, a race or a row with a lock is never moved by the automatic planning, also on a day you do not train.
describe('computeForecastReplan: what is fixed stays', () => {
  const SUNDAY = '2026-09-27';
  const tplRace: SessionTemplate = { id: 'tpl_race', name: 'Wedstrijd', type: 'cardio', durationVariants: { full: 120 } };
  const weekdaysOnly = fullAvailability({ allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri'] });

  it('a race on a day that is not available stays on its day', () => {
    const race = session('race', 'tpl_race', SUNDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({ plannedSessions: [race], templates: [tplRace, tplEasyRun], availability: weekdaysOnly, asOf: ASOF });
    expect(result.proposal.changes).toEqual([]);
  });

  it('a row with your slot stays, a row of the system on the same day does move', () => {
    const mine = { ...session('mine', 'tpl_easy_run', '2026-09-26', FORECAST_MONDAY), lock: { by: 'user' as const, at: '2026-09-01T10:00:00.000Z' } };
    const system = session('system', 'tpl_easy_run', '2026-09-26', FORECAST_MONDAY);
    const race = session('race', 'tpl_race', SUNDAY, FORECAST_MONDAY);
    const result = computeForecastReplan({ plannedSessions: [mine, system, race], templates: [tplRace, tplEasyRun], availability: weekdaysOnly, asOf: ASOF });
    const ids = result.proposal.changes.map((c) => c.plannedSessionId);
    expect(ids).not.toContain('mine');
    expect(ids).not.toContain('race');
    expect(ids).toContain('system');
  });
});
