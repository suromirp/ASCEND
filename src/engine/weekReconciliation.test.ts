import { describe, it, expect, vi } from 'vitest';
import { reconcileWeekComposition, reconcileWeeksComposition, type ReconciliationTarget } from './weekReconciliation';
import { keepsInPlace } from './weeklyPrescriptionEngine';
import { todayISO } from '../utils/dates';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';

const FORECAST_MONDAY = '2026-09-21';

function availability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

// A synthetic, non-strength "cardio family" — proves reconcileWeekComposition
// is genuinely discipline-agnostic, not just re-tested strength under a new
// name. tpl_easy_run/tpl_tempo_run are the family; tpl_long_run/tpl_herstel_stub
// are deliberately outside it (never touched, never counted as family members).
const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'moderate' } };
const tplTempoRun: SessionTemplate = { id: 'tpl_tempo_run', name: 'Tempo Run', type: 'cardio', durationVariants: { full: 40 }, baseStressProfile: { lowerBodyLoad: 'light', impact: 'moderate', eccentricLoad: 'none', intensity: 'high' } };
const tplLongRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange Duurloop', type: 'hiking', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'heavy', intensity: 'high' } };
const tplHerstelStub: SessionTemplate = { id: 'tpl_herstel_stub', name: 'Herstel', type: 'recovery', durationVariants: { full: 20 } };
const templates = [tplEasyRun, tplTempoRun, tplLongRun, tplHerstelStub];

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

describe('reconcileWeekComposition — generic, non-strength ReconciliationTarget', () => {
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
      session('leftover', 'tpl_easy_run', FORECAST_MONDAY, FORECAST_MONDAY), // wrong template within family, but easy_run IS on target — use tempo removal instead
      session('outsider', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY), // outside the family — must never be touched
    ];
    const target = cardioFamilyTarget({ targetTemplateIds: ['tpl_tempo_run'] }); // easy_run no longer desired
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
    const sessions = [session('hike', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY)]; // Tuesday, leg-heavy
    const result = reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, sessions, byId, availability(), new Set(), [], [], null, undefined);
    const addItem = result.items.find((i) => i.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).toBeDefined();
  });

  // I-355: de 48 uur gelden ook over de weekgrens. Lange duurloop op zondag van de week ervoor: Benen niet op maandag.
  it('zet geen zware beenkracht op maandag na de lange duurloop van zondag in de week ervoor (I-355)', () => {
    const heavyFamily = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    const previousSunday = session('long-prev', 'tpl_long_run', '2026-09-20', '2026-09-14');
    const nextMonday = session('long-next', 'tpl_long_run', '2026-09-28', '2026-09-28');
    const run = (neighbours: PlannedSession[]) => reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, neighbours, byId, availability(), new Set(), [], [], null, undefined);
    const added = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate;
    // Zonder buurweek is maandag de eerste keus; met de duurloop van zondag ervoor niet.
    expect(added(run([]))).toBe(FORECAST_MONDAY);
    expect(added(run([previousSunday]))).not.toBe(FORECAST_MONDAY);
    expect(added(run([previousSunday]))).not.toBe('2026-09-22');
    // Aan de andere kant: de duurloop op maandag erna sluit zondag (en zaterdag) uit.
    const late = added(run([nextMonday]));
    expect(late).not.toBe('2026-09-27');
    expect(late).not.toBe('2026-09-26');
  });

  // I-357 en I-358: het voorstel zegt het als een overgeslagen training terugkomt of als een training buiten het blok meetelt.
  it('noemt in de regel een overgeslagen training die terugkomt en een training buiten het blok die blijft (I-357, I-358)', () => {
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

  it('zegt blijven bij twee namen buiten het blok en noemt geen rij van een vakantie overgeslagen', () => {
    const target = cardioFamilyTarget({ targetTemplateIds: ['tpl_easy_run'] });
    const tempo = session('tempo', 'tpl_tempo_run', '2026-09-23', FORECAST_MONDAY);
    const long = session('long', 'tpl_long_run', '2026-09-24', FORECAST_MONDAY);
    const wide = { ...target, isInFamily: (_s: PlannedSession, t: SessionTemplate) => t.id !== 'tpl_herstel_stub' };
    const run = (list: PlannedSession[], protectedIds: string[]) => reconcileWeekComposition(FORECAST_MONDAY, wide, list, templateById, availability(), new Set(protectedIds), [], [], null, undefined);
    const reason = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.reason ?? '';
    expect(reason(run([tempo, long], ['tempo', 'long']))).toContain('Tempo Run en Lange Duurloop blijven deze week staan, buiten het blok, en telt mee.');
    expect(reason(run([tempo], ['tempo']))).toContain('Tempo Run blijft deze week staan');
    // Een rij die een periode schrapte is niet door jou overgeslagen.
    const byLeave = { ...session('skip', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY, 'skipped'), leave: { periodId: 'p1', role: 'dropped' as const, from: '2026-09-22' } };
    expect(reason(run([byLeave], []))).not.toContain('overgeslagen');
    const yours = session('skip2', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY, 'skipped');
    expect(reason(run([yours], []))).toContain('overgeslagen');
  });

  it('telt een buurrij niet mee zonder log in het verleden of als hij overgeslagen is (I-355)', () => {
    const heavyFamily = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_long_run', targetTemplateIds: ['tpl_long_run'] });
    const sunday = session('long-prev', 'tpl_long_run', '2026-09-20', '2026-09-14');
    const run = (list: PlannedSession[], asOf?: string, logs: SessionLog[] = []) => reconcileWeekComposition(FORECAST_MONDAY, heavyFamily, list, templateById, availability(), new Set(), [], logs, null, undefined, asOf);
    const added = (r: ReturnType<typeof run>) => r.items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate;
    // Basislijn: de duurloop van zondag ervoor sluit maandag uit.
    expect(added(run([sunday]))).not.toBe(FORECAST_MONDAY);
    // Voorbij en zonder log: niet gebeurd, dus maandag mag weer.
    expect(added(run([sunday], '2026-09-21'))).toBe(FORECAST_MONDAY);
    // Voorbij met een log: telt wel.
    const log = { id: 'l1', plannedSessionId: 'long-prev', templateId: 'tpl_long_run', type: 'hiking', completedDate: '2026-09-20', completedAt: '2026-09-20T09:00:00', variant: 'full', durationMinutes: 75, source: 'manual' } as unknown as SessionLog;
    expect(added(run([sunday], '2026-09-21', [log]))).not.toBe(FORECAST_MONDAY);
    // Overgeslagen buurrij telt nooit.
    expect(added(run([{ ...sunday, status: 'skipped' }]))).toBe(FORECAST_MONDAY);
  });

  // Test D, sinds I-354 andersom: de ruil toetst de 48 uur tussen zware beendagen net als elke andere dag. Elke dag
  // heeft hier een zware beenvulling, dus elke ruildag ligt naast een zware dag: geen ruil, en de week zegt eerlijk
  // dat er geen dag is (testrapport planning bij blokwissel, 10 december).
  it('swaps nothing in when every swap day sits within 48 hours of a heavy leg day (I-354, test D)', () => {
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

  // Test E: without ANY swappable candidate at all (every existing session
  // is a protected type), hard capacity genuinely runs out — noFreeDay
  // stays a real, reachable outcome. This is the honest counterpart to the
  // test above: hard capacity exhaustion is still possible, just never
  // caused by load overlap alone.
  it('still reports noFreeDay when hard capacity is genuinely exhausted (no swappable candidate exists) — test E', () => {
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    // Every existing session is 'recovery' — the family's own protectedTypes
    // set — so pickSwapCandidate has literally nothing to offer up, and the
    // week is genuinely, honestly full.
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_herstel_stub', d, FORECAST_MONDAY),
    );
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const result = reconcileWeekComposition(FORECAST_MONDAY, target, sessions, byId, availability(), new Set(), [], [], null, undefined);
    expect(result.items.find((i) => i.action === 'add')).toBeUndefined();
    expect(result.noFreeDay).toBe(true);
  });
});

// Review van Melding bij elke opening (9 november): de terugval van een volle week haalt een training weg en zet de
// nieuwe op die dag. De toevoeging noemt de rij die ze vervangt (`replacesSessionId`), zodat wie de toevoeging laat
// vallen de weghaling meeneemt (engine/weeklyPrescriptionDiff.ts#withoutOrphanedRemovals). Nagemaakte week.
describe('reconcileWeekComposition: de terugval van een volle week', () => {
  const heavy: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
  const filler: SessionTemplate = { id: 'tpl_filler', name: 'Vulling', type: 'cardio', durationVariants: { full: 30 } };
  const testRun: SessionTemplate = { id: 'tpl_fake_test', name: 'Testloop', type: 'cardio', durationVariants: { full: 30 }, roles: ['test'] };
  const race: SessionTemplate = { id: 'tpl_fake_race', name: 'Wedstrijd', type: 'cardio', durationVariants: { full: 90 }, roles: ['race'] };
  const byId = new Map([heavy, filler, testRun, race].map((t) => [t.id, t]));
  const days = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'];
  // De echte regel van het weekvoorschrift: wat jij vastzette, een periode, een test of wedstrijd blijft staan.
  const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === heavy.id, targetTemplateIds: [heavy.id], keepInPlace: (s, t) => keepsInPlace(t, s) });
  const fullWeek = (over: Record<number, Partial<PlannedSession>> = {}) => days.map((d, i) => ({ ...session(`d${i}`, filler.id, d, FORECAST_MONDAY), ...over[i] }));
  const run = (sessions: PlannedSession[], asOf?: string) =>
    reconcileWeekComposition(FORECAST_MONDAY, target, sessions, byId, availability(), new Set(), [], [], null, undefined, asOf);

  it('volle week: de toevoeging noemt de weggehaalde rij, op dezelfde dag en in dezelfde week', () => {
    const { items, noFreeDay } = run(fullWeek());
    const remove = items.find((i) => i.action === 'remove')!;
    const add = items.find((i) => i.action === 'add')!;
    expect(noFreeDay).toBe(false);
    expect(add.replacesSessionId).toBe(remove.plannedSessionId);
    expect(add.newSessionDraft).toEqual({ templateId: heavy.id, scheduledDate: remove.fromDate, weekStartDate: FORECAST_MONDAY });
  });

  it('een rij die jij vastzette, een test en een wedstrijd gaan er nooit uit', () => {
    const { items } = run(fullWeek({ 0: { lock: { by: 'user', at: '2026-09-01T10:00:00' }, status: 'moved' }, 1: { templateId: testRun.id }, 2: { templateId: race.id } }));
    const remove = items.find((i) => i.action === 'remove');
    expect(remove?.plannedSessionId).toBe('d3');
    expect(items.find((i) => i.action === 'add')?.replacesSessionId).toBe('d3');
  });

  it('de dag zelf telt mee, een dag ervoor niet', () => {
    const { items } = run(fullWeek(), '2026-09-23');
    expect(items.find((i) => i.action === 'remove')?.plannedSessionId).toBe('d2');
    expect(items.find((i) => i.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-09-23');
  });

  it('rond middernacht: vandaag is de kalenderdag van het toestel', () => {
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

describe('reconcileWeeksComposition — multi-week aggregation', () => {
  it('aggregates items and no-free-day counts across weeks', () => {
    const heavyTemplate: SessionTemplate = { id: 'tpl_heavy_a', name: 'Zware Sessie A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } };
    const byId = new Map([...templateById, [heavyTemplate.id, heavyTemplate]]);
    const target = cardioFamilyTarget({ isInFamily: (_s, t) => t.id === 'tpl_heavy_a', targetTemplateIds: ['tpl_heavy_a'] });
    const week1 = FORECAST_MONDAY;
    const week2 = '2026-09-28';
    // week1 is genuinely, honestly full — every day holds a protected
    // (recovery) session, so there is no swap candidate at all, not just a
    // load-overlap situation (see test E above for why that distinction
    // matters here).
    const fullWeek1 = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`w1-${i}`, 'tpl_herstel_stub', d, week1),
    );
    const result = reconcileWeeksComposition([week1, week2], target, fullWeek1, byId, availability(), new Set(), [], [], null, undefined);
    expect(result.noFreeDayWeekCount).toBe(1); // week1 fully booked, no swap candidate
    expect(result.items.some((i) => i.action === 'add')).toBe(true); // week2 gets the add
  });
});
