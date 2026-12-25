import { describe, it, expect } from 'vitest';
import type { AdviceInputs } from '../today/adviceEngine';
import { influenceMove, influenceMoveCause, influenceMoveId, influenceMoveLine, influenceMoveSummary, morningNumber, noteWords, type MoveCauseInput } from './influenceProposal';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { InfluenceEntry, InfluenceReasonNote } from '../../models/influence';
import type { RecoveryMetric } from '../../models/metrics';
import type { PlannedSession, SessionLog } from '../../models/training';

// A made-up week with the test on Thursday and leg day A on Wednesday.
const { templates } = buildDefaultProgramData();
const DAYS = ['tpl_herstel', 'tpl_upper_a', 'tpl_lower_a', 'tpl_test_run', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const weekOf = (monday: string, test = 'tpl_easy_run'): PlannedSession[] => DAYS.map((t, d) => ({
  id: `${monday}-${d}`, templateId: t === 'tpl_test_run' ? test : t, scheduledDate: addDays(monday, d), weekStartDate: monday, status: 'planned' as const, order: d,
}));
const planned = [...weekOf('2026-10-26', 'tpl_test_run'), ...weekOf('2026-11-02'), ...weekOf('2026-11-09')];
const THURSDAY = '2026-10-29';
const TEST_ID = '2026-10-26-3';

const entry = (id: string, date: string, reasons: InfluenceReasonNote[], extra: Partial<InfluenceEntry> = {}): InfluenceEntry => ({ id, date, reasons, updatedAt: '2026-10-29T07:00:00.000Z', ...extra });
const glasses = (amount: 'weinig' | 'matig' | 'veel'): InfluenceReasonNote[] => [{ reason: 'alcohol', amount }];

const causeInput = (entries: InfluenceEntry[], over: Partial<MoveCauseInput> = {}): MoveCauseInput => ({ today: THURSDAY, plannedSessions: planned, logs: [], entries, enabled: true, ...over });
const adviceInputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: [], plannedSessions: planned, templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: THURSDAY, ...over,
});

describe('when a proposal comes', () => {
  it('with a test today after 3 to 5 drinks the evening before', () => {
    const cause = influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('matig'))]))!;
    expect(cause.reason).toBe('alcohol');
    expect(cause.amount).toBe('matig');
    expect(cause.session.id).toBe(TEST_ID);
    expect(cause.today).toBe(true);
  });

  it('also if it is with a training of today (alcohol was the evening before)', () => {
    expect(influenceMoveCause(causeInput([entry('a', THURSDAY, glasses('veel'), { logId: 'andere' })]))).toBeDefined();
  });

  it('never with 1 to 2 drinks', () => {
    expect(influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('weinig'))]))).toBeUndefined();
  });

  it('with a test tomorrow only after 6 or more drinks tonight', () => {
    const tomorrowInput = { today: '2026-10-28' };
    expect(influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('matig'))], tomorrowInput))).toBeUndefined();
    const cause = influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('veel'))], tomorrowInput))!;
    expect(cause.today).toBe(false);
    expect(cause.session.id).toBe(TEST_ID);
  });

  it('with weed only if the test is the same day and the note is on that day', () => {
    expect(influenceMoveCause(causeInput([entry('w', THURSDAY, [{ reason: 'wiet' }])]))?.reason).toBe('wiet');
    // One evening of cannabis with a test the next morning gives no proposal.
    expect(influenceMoveCause(causeInput([entry('w', '2026-10-28', [{ reason: 'wiet' }])]))).toBeUndefined();
    // Neither does a test tomorrow after cannabis today.
    expect(influenceMoveCause(causeInput([entry('w', '2026-10-28', [{ reason: 'wiet' }])], { today: '2026-10-28' }))).toBeUndefined();
  });

  it('never for an ordinary training', () => {
    const noTest = planned.map((s) => (s.templateId === 'tpl_test_run' ? { ...s, templateId: 'tpl_easy_run' } : s));
    expect(influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('veel'))], { plannedSessions: noTest }))).toBeUndefined();
  });

  it('not with the setting off', () => {
    expect(influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('veel'))], { enabled: false }))).toBeUndefined();
  });

  it('not for a test that is already logged or past', () => {
    const log = { id: 'l', plannedSessionId: TEST_ID, templateId: 'tpl_test_run', completedDate: THURSDAY } as SessionLog;
    const entries = [entry('a', '2026-10-28', glasses('veel'))];
    expect(influenceMoveCause(causeInput(entries, { logs: [log] }))).toBeUndefined();
    expect(influenceMoveCause(causeInput(entries, { today: '2026-10-30' }))).toBeUndefined();
  });

  it('not for a test you skipped yourself', () => {
    const skipped = planned.map((s) => (s.id === TEST_ID ? { ...s, status: 'skipped' as const } : s));
    expect(influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('veel'))], { plannedSessions: skipped }))).toBeUndefined();
  });
});

describe('the proposal itself', () => {
  const cause = () => influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('matig'))]))!;

  it('moves only the test to a day that respects the leg rules', () => {
    const move = influenceMove(adviceInputs(), cause())!;
    expect(move.advice.id).toBe(influenceMoveId(TEST_ID, THURSDAY));
    expect(move.advice.ruleId).toBe('TEST-INFLUENCE');
    const items = move.advice.proposal!.changes.filter((c) => c.action === 'move');
    const testMove = items.find((c) => c.plannedSessionId === TEST_ID)!;
    expect(testMove.fromDate).toBe(THURSDAY);
    expect(testMove.toDate! > THURSDAY).toBe(true);
    // Leg day A stays on Wednesday, never within 48 hours of the new test.
    expect(items.find((c) => c.plannedSessionId === '2026-10-26-2')).toBeUndefined();
  });

  it('that day does not come back after Liever niet', () => {
    const answered = new Set([influenceMoveId(TEST_ID, THURSDAY)]);
    expect(influenceMove(adviceInputs({ respondedIds: answered }), cause())).toBeUndefined();
    // The next day it is a new id.
    expect(influenceMoveId(TEST_ID, '2026-10-30')).not.toBe(influenceMoveId(TEST_ID, THURSDAY));
  });

  it('is not there without a reason', () => {
    expect(influenceMove(adviceInputs(), undefined)).toBeUndefined();
  });
});

describe('the text', () => {
  const cause = influenceMoveCause(causeInput([entry('a', '2026-10-28', glasses('matig'))]))!;

  it('names what you recorded, the number of this morning and why it matters to ASCEND', () => {
    const text = influenceMoveSummary(cause, { restingHr: 58, diff: 8 }, '2026-10-30');
    expect(text).toContain('Je legde vast: alcohol, 3 tot 5 glazen.');
    expect(text).toContain('Vanochtend is je rusthartslag 58, 8 boven je gemiddelde.');
    expect(text).toContain('Je tempo\'s komen uit de uitkomst van deze test.');
    expect(text).toContain('vr 30');
  });

  it('names the test by its real name, with the day', () => {
    expect(influenceMoveLine({ ...cause, today: false }, 'Testloop 5 km')).toBe('Je testloop van 5 km staat morgen. Er ligt een voorstel om hem te verschuiven.');
    expect(influenceMoveLine({ ...cause, today: true }, 'Testloop 10 km')).toBe('Je testloop van 10 km staat vandaag. Er ligt een voorstel om hem te verschuiven.');
    expect(influenceMoveLine({ ...cause, today: false }, 'Tempotest')).toBe('Je tempotest staat morgen. Er ligt een voorstel om hem te verschuiven.');
  });

  it('never says what you should have done, and has no dashes', () => {
    const text = influenceMoveSummary(cause, { restingHr: 52 });
    expect(text).not.toMatch(/helaas|minder drinken|had moeten|gezondheid|[\u2013\u2014]/i);
    expect(text).toContain('Vanochtend is je rusthartslag 52.');
  });

  it('leaves out the number if there is none, and simply calls weed weed', () => {
    expect(influenceMoveSummary(cause)).not.toContain('Vanochtend');
    expect(noteWords({ reason: 'wiet' })).toBe('wiet');
  });

  it('reads the number of this morning against your own average', () => {
    const metrics: RecoveryMetric[] = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, date: addDays('2026-10-17', i), restingHeartRate: 50, source: 'garmin' as const }));
    expect(morningNumber(THURSDAY, [...metrics, { id: 'x', date: THURSDAY, restingHeartRate: 58, source: 'garmin' }])).toEqual({ restingHr: 58, diff: 8 });
    expect(morningNumber(THURSDAY, [{ id: 'x', date: THURSDAY, restingHeartRate: 58, source: 'garmin' }])).toEqual({ restingHr: 58 });
    expect(morningNumber(THURSDAY, metrics)).toBeUndefined();
    // Mornings with "Deze nacht niet meetellen" stay out of the average, as on the morning card.
    const odd = new Set(metrics.slice(0, 3).map((m) => m.date));
    const high = metrics.map((m) => (odd.has(m.date) ? { ...m, restingHeartRate: 80 } : m));
    const today = { id: 'x', date: THURSDAY, restingHeartRate: 58, source: 'garmin' as const };
    expect(morningNumber(THURSDAY, [...high, today])!.diff).toBeLessThan(8);
    expect(morningNumber(THURSDAY, [...high, today], odd)!.diff).toBe(8);
  });
});
