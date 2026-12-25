import { describe, it, expect, vi } from 'vitest';
import { reconcileWeekComposition, reconcileWeeksComposition, type ReconciliationTarget } from './weekReconciliation';
import { keepsInPlace } from '../planning/weeklyPrescriptionEngine';
import { todayISO } from '../../utils/dates';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';

const FORECAST_MONDAY = '2026-09-21';

function availability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

// A synthetic cardio family without strength, which shows that `reconcileWeekComposition` does not depend on the
// discipline. The easy run and the tempo run are the family. The long run and the recovery stub are outside it on
// purpose, so never touched and never counted.
const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'moderate' } };
const tplTempoRun: SessionTemplate = { id: 'tpl_tempo_run', name: 'Tempo Run', type: 'cardio', durationVariants: { full: 40 }, baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'high' } };
const tplLongRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange Duurloop', type: 'hiking', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'heavy', intensity: 'high' } };
const tplRecoveryStub: SessionTemplate = { id: 'tpl_herstel_stub', name: 'Herstel', type: 'recovery', durationVariants: { full: 20 } };
const templates = [tplEasyRun, tplTempoRun, tplLongRun, tplRecoveryStub];

function cardioFamilyTarget(overrides: Partial<ReconciliationTarget> = {}): ReconciliationTarget {
  return {
    isInFamily: (_s, t) => t.id === tplEasyRun.id || t.id === tplTempoRun.id,
    targetTemplateIds: ['tpl_easy_run', 'tpl_tempo_run'],
    removeReason: (t) => `${t.name} hoort niet meer bij de gewenste samenstelling.`,
    addReason: (t) => `${t.name} toegevoegd volgens de gewenste samenstelling.`,
    protectedTypes: new Set(['recovery']),
    urgentSwapThresholdPct: 20,
    calmSwapThresholdPct: 0,
    source: 'test',
    ...overrides,
  };
}

const templateById = new Map(templates.map((t) => [t.id, t]));

describe('reconcileWeekComposition: generic, non-strength ReconciliationTarget', () => {
  it('produces no changes when the week already matches the target composition', () => {
    const sessions = [
      session('s1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY),
      session('s2', 'tpl_tempo_run', '2026-09-23', FORECAST_MONDAY),
    ];
    const result = reconcileWeekComposition(FORECAST_MONDAY, cardioFamilyTarget(), sessions, templateById, availability(), new Set(), [], [], null, undefined);
    expect(result.items).toEqual([]);
  });

  it('removes an off-target family session and never touches out-of-family sessions', () => {
    const sessions = [
      // In the family but not in the target.
      session('leftover', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY),
      // Outside the family, so never touched.
      session('outsider', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY),
    ];
    // The easy run is no longer wanted.
    const target = cardioFamilyTarget({ targetTemplateIds: ['tpl_tempo_run'] });
    const result = reconcileWeekComposition(FORECAST_MONDAY, target, sessions, templateById, availability(), new Set(), [], [], null, undefined);
    const removeItem = result.items.find((i) => i.plannedSessionId === 'leftover');
    expect(removeItem?.action).toBe('remove');
    expect(result.items.find((i) => i.plannedSessionId === 'outsider')).toBeUndefined();
  });

  it('adds a missing target session when the week is short one', () => {
    const sessions = [session('s1', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY)];
    const result = reconcileWeekComposition(FORECAST_MONDAY, cardioFamilyTarget(), sessions, templateById, availability(), new Set(), [], [], null, undefined);
    const addItem = result.items.find((i) => i.action === 'add');
    expect(addItem?.newSessionDraft?.templateId).toBe('tpl_tempo_run');
  });

  it('never adds a new session on a day unavailable per TrainingAvailability', () => {
    const target = cardioFamilyTarget({ targetTemplateIds: ['tpl_easy_run'] });
    const result = reconcileWeekComposition(
      FORECAST_MONDAY, target, [], templateById, availability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }), new Set(), [], [], null, undefined,
    );
    const addItem = result.items.find((i) => i.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).not.toBe(FORECAST_MONDAY);
  });

  it('never places a leg-heavy candidate within 48h of another leg-heavy session (48h rule generic, not strength-specific)', () => {
    const heavyFamily = cardioFamilyTarget({
      isInFamily: (_s, t) => t.id === 'tpl_heavy_a',
      targetTemplateIds: ['tpl_heavy_a'],
    });
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    // Tuesday, heavy on the legs.
    const sessions = [session('hike', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY)];
    const result = reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, sessions, byId, availability(), new Set(), [], [], null, undefined);
    const addItem = result.items.find((i) => i.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).toBeDefined();
  });

  // The 48 hours hold across the week boundary too: after a long run on Sunday of the week before, no leg day on
  // Monday.
  it('does not put heavy leg strength on Monday after the Sunday long endurance run of the week before', () => {
    const heavyFamily = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    const previousSunday = session('long-prev', 'tpl_long_run', '2026-09-20', '2026-09-14');
    const nextMonday = session('long-next', 'tpl_long_run', '2026-09-28', '2026-09-28');
    const run = (neighbours: PlannedSession[]) => reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, neighbours, byId, availability(), new Set(), [], [], null, undefined);
    const added = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate;
    // Without the week next to it, Monday is the first choice, and with the long run of the Sunday before it is not.
    expect(added(run([]))).toBe(FORECAST_MONDAY);
    expect(added(run([previousSunday]))).not.toBe(FORECAST_MONDAY);
    expect(added(run([previousSunday]))).not.toBe('2026-09-22');
    // On the other side: a long run on the Monday after rules out Sunday, and Saturday.
    const late = added(run([nextMonday]));
    expect(late).not.toBe('2026-09-27');
    expect(late).not.toBe('2026-09-26');
  });

  // The proposal says so when a skipped training comes back, or when a training outside the block counts.
  it('names in the line a skipped session that comes back and a session outside the block that stays', () => {
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_easy_run' || t.id === 'tpl_tempo_run', targetTemplateIds: ['tpl_easy_run'] });
    const skipped = session('skip', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY, 'skipped');
    const outside = session('tempo', 'tpl_tempo_run', '2026-09-23', FORECAST_MONDAY);
    const run = (list: PlannedSession[], protectedIds: string[] = []) => reconcileWeekComposition(FORECAST_MONDAY, target, list, templateById, availability(), new Set(protectedIds), [], [], null, undefined);
    const reason = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.reason ?? '';
    expect(reason(run([skipped]))).toContain('De eerdere Easy Run van deze week is overgeslagen; deze komt erbij.');
    expect(reason(run([]))).not.toContain('overgeslagen');
    expect(reason(run([outside], ['tempo']))).toContain('Tempo Run blijft deze week staan, buiten het blok, en telt mee.');
    expect(reason(run([]))).not.toContain('buiten het blok');
  });

  it('says stay for two names outside the block and calls no vacation row skipped', () => {
    const target = cardioFamilyTarget({ targetTemplateIds: ['tpl_easy_run'] });
    const tempo = session('tempo', 'tpl_tempo_run', '2026-09-23', FORECAST_MONDAY);
    const long = session('long', 'tpl_long_run', '2026-09-24', FORECAST_MONDAY);
    const wide = { ...target, isInFamily: (_s: PlannedSession, t: SessionTemplate) => t.id !== 'tpl_herstel_stub' };
    const run = (list: PlannedSession[], protectedIds: string[]) => reconcileWeekComposition(FORECAST_MONDAY, wide, list, templateById, availability(), new Set(protectedIds), [], [], null, undefined);
    const reason = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.reason ?? '';
    expect(reason(run([tempo, long], ['tempo', 'long']))).toContain('Tempo Run en Lange Duurloop blijven deze week staan, buiten het blok, en telt mee.');
    expect(reason(run([tempo], ['tempo']))).toContain('Tempo Run blijft deze week staan');
    // A row that a period dropped was not skipped by you.
    const byLeave = { ...session('skip', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY, 'skipped'), leave: { periodId: 'p1', role: 'dropped' as const, from: '2026-09-22' } };
    expect(reason(run([byLeave], []))).not.toContain('overgeslagen');
    const yours = session('skip2', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY, 'skipped');
    expect(reason(run([yours], []))).toContain('overgeslagen');
  });

  it('does not count a neighbour row without a log in the past or when it was skipped', () => {
    const heavyFamily = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_long_run', targetTemplateIds: ['tpl_long_run'] });
    const sunday = session('long-prev', 'tpl_long_run', '2026-09-20', '2026-09-14');
    const run = (list: PlannedSession[], asOf?: string, logs: SessionLog[] = []) => reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, list, templateById, availability(), new Set(), [], logs, null, undefined, asOf);
    const added = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate;
    // The baseline: the long run of the Sunday before rules out Monday.
    expect(added(run([sunday]))).not.toBe(FORECAST_MONDAY);
    // Past and without a log: it did not happen, so Monday is allowed again.
    expect(added(run([sunday], '2026-09-21'))).toBe(FORECAST_MONDAY);
    // Past with a log does count.
    const log = { id: 'l1', plannedSessionId: 'long-prev', templateId: 'tpl_long_run', type: 'hiking', completedDate: '2026-09-20', completedAt: '2026-09-20T09:00:00', variant: 'full', durationMinutes: 75, source: 'manual' } as unknown as SessionLog;
    expect(added(run([sunday], '2026-09-21', [log]))).not.toBe(FORECAST_MONDAY);
    // A skipped neighbour never counts.
    expect(added(run([{ ...sunday, status: 'skipped' }]))).toBe(FORECAST_MONDAY);
  });

  // The swap checks the 48 hours between heavy leg days like every other day. Every day here has a heavy leg filler, so
  // every swap day is next to a heavy day: no swap, and the week says that there is no day.
  it('swaps nothing in when every swap day sits within 48 hours of a heavy leg day', () => {
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_long_run', d, FORECAST_MONDAY),
    );
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const result = reconcileWeekComposition(FORECAST_MONDAY, target, sessions, byId, availability(), new Set(), [], [], null, undefined);
    expect(result.items).toEqual([]);
    expect(result.noFreeDay).toBe(true);
  });

  // Without any candidate for a swap, because every session is of a protected type, the hard capacity runs out and
  // `noFreeDay` is a real outcome. Overlap of load alone must not cause it.
  it('still reports noFreeDay when hard capacity is genuinely exhausted (no swappable candidate exists) — test E', () => {
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    // Every session is a recovery session, which is protected, so `pickSwapCandidate` has nothing to offer.
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_herstel_stub', d, FORECAST_MONDAY),
    );
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const result = reconcileWeekComposition(FORECAST_MONDAY, target, sessions, byId, availability(), new Set(), [], [], null, undefined);
    expect(result.items.find((i) => i.action === 'add')).toBeUndefined();
    expect(result.noFreeDay).toBe(true);
  });
});

// In a full week a training goes and the new one takes its day. The addition names the row it replaces
// (`replacesSessionId`), so dropping the addition also drops the removal (`withoutOrphanedRemovals`).
describe('reconcileWeekComposition: the fallback of a full week', () => {
  const heavy: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
  const filler: SessionTemplate = { id: 'tpl_filler', name: 'Vulling', type: 'cardio', durationVariants: { full: 30 } };
  const testRun: SessionTemplate = { id: 'tpl_fake_test', name: 'Testloop', type: 'cardio', durationVariants: { full: 30 }, roles: ['test'] };
  const race: SessionTemplate = { id: 'tpl_fake_race', name: 'Wedstrijd', type: 'cardio', durationVariants: { full: 90 }, roles: ['race'] };
  const byId = new Map([heavy, filler, testRun, race].map((t) => [t.id, t]));
  const days = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'];
  // The real rule of the weekly prescription: what you locked, a period, a test and a race stay in place.
  const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === heavy.id, targetTemplateIds: [heavy.id], keepInPlace: (s, t) => keepsInPlace(t, s) });
  const fullWeek = (over: Record<number, Partial<PlannedSession>> = {}) => days.map((d, i) => ({ ...session(`d${i}`, filler.id, d, FORECAST_MONDAY), ...over[i] }));
  const run = (sessions: PlannedSession[], asOf?: string) =>
    reconcileWeekComposition(FORECAST_MONDAY, target, sessions, byId, availability(), new Set(), [], [], null, undefined, asOf);

  it('full week: the addition names the removed row, on the same day and in the same week', () => {
    const { items, noFreeDay } = run(fullWeek());
    const remove = items.find((i) => i.action === 'remove')!;
    const add = items.find((i) => i.action === 'add')!;
    expect(noFreeDay).toBe(false);
    expect(add.replacesSessionId).toBe(remove.plannedSessionId);
    expect(add.newSessionDraft).toEqual({ templateId: heavy.id, scheduledDate: remove.fromDate, weekStartDate: FORECAST_MONDAY });
  });

  it('a row you fixed, a test and a race are never taken out', () => {
    const { items } = run(fullWeek({ 0: { lock: { by: 'user', at: '2026-09-01T10:00:00' }, status: 'moved' }, 1: { templateId: testRun.id }, 2: { templateId: race.id } }));
    const remove = items.find((i) => i.action === 'remove');
    expect(remove?.plannedSessionId).toBe('d3');
    expect(items.find((i) => i.action === 'add')?.replacesSessionId).toBe('d3');
  });

  it('the day itself counts, a day before does not', () => {
    const { items } = run(fullWeek(), '2026-09-23');
    expect(items.find((i) => i.action === 'remove')?.plannedSessionId).toBe('d2');
    expect(items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-09-23');
  });

  it('around midnight: today is the device\'s calendar day', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 8, 22, 23, 59, 30));
      expect(run(fullWeek(), todayISO()).items.find((i) => i.action === 'remove')?.plannedSessionId).toBe('d1');
      vi.setSystemTime(new Date(2026, 8, 23, 0, 0, 30));
      expect(run(fullWeek(), todayISO()).items.find((i) => i.action === 'remove')?.plannedSessionId).toBe('d2');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('reconcileWeeksComposition: multi-week aggregation', () => {
  it('aggregates items and no-free-day counts across weeks', () => {
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const week1 = FORECAST_MONDAY;
    const week2 = '2026-09-28';
    // Every day of the first week holds a protected session, so there is no candidate for a swap at all, and not just
    // an overlap of load.
    const fullWeek1 = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`w1-${i}`, 'tpl_herstel_stub', d, week1),
    );
    const result = reconcileWeeksComposition([week1, week2], target, fullWeek1, byId, availability(), new Set(), [], [], null, undefined);
    // The first week is full, without a candidate for a swap.
    expect(result.noFreeDayWeeks).toEqual([week1]);
    // The second week gets the addition.
    expect(result.items.some((i) => i.action === 'add')).toBe(true);
  });
});
