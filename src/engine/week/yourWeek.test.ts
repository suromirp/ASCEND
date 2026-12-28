import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { yourWeek, type YourWeekInputs } from './yourWeek';
import { plannedRestOfWeek } from './weekBudget';

const TODAY = '2026-10-28';

function log(id: string, date: string, over: Partial<SessionLog> = {}): SessionLog {
  return { id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...over } as SessionLog;
}

const base = (over: Partial<YourWeekInputs> = {}): YourWeekInputs => ({
  settings: {}, goals: [], milestones: new Set<string>(), logs: [], templates: [], today: TODAY, ...over,
});

describe('yourWeek', () => {
  it('gives nothing once you have a goal', () => {
    expect(yourWeek(base({ goals: [{ id: 'g', status: 'active', targetDate: '2027-07-25' }] }))).toBeUndefined();
  });

  it('shows the advice of Fit blijven without a choice', () => {
    const w = yourWeek(base({ logs: [log('a', '2026-10-27'), log('s', '2026-10-27', { type: 'strength' })] }))!;
    expect(w.chosen).toBe(false);
    expect(w.directionId).toBe('maintain');
    expect(w.minutesLine).toBe('40 van 150 minuten');
    expect(w.strengthLine).toBe('Kracht: 1 van 2 keer');
    expect(w.remainingLine).toBe('Nog 110 minuten te gaan.');
    expect(w.adviceLine).toBeTruthy();
    expect(w.waveLine).toBeUndefined();
    expect(w.belowLine).toBeUndefined();
  });

  it('leaves out strength from the strength counter and the strength part of the guideline', () => {
    const logs = [log('a', '2026-10-27'), log('s', '2026-10-27', { type: 'strength', templateId: 'tpl_kracht' })];
    const w = yourWeek(base({ settings: { direction: 'easy', strengthTraining: false }, logs }))!;
    expect(w.strengthLine).toBeUndefined();
    expect(w.strengthExplain).toBeUndefined();
    expect(w.belowLine).toBe('Dat is onder de richtlijn van 150 minuten. Dat mag een keuze zijn.');
    expect(w.progress.items.map((i) => i.log.id)).toEqual(['a']);
    const all = [w.minutesLine, w.strengthLine, w.remainingLine, w.explain, w.belowLine, w.adviceLine, w.waveLine].join(' ');
    expect(all).not.toMatch(/kracht/i);
    // With 150 minutes or more and strength training off, you are not below the guideline, also with one strength
    // session in the budget.
    const enough = yourWeek(base({ settings: { direction: 'easy', strengthTraining: false, weekBudget: { minutes: 150 } } }))!;
    expect(enough.belowLine).toBeUndefined();
  });

  it('names with strength how strength counts', () => {
    expect(yourWeek(base())!.strengthExplain).toContain('Kracht telt apart');
  });

  it('says honestly that Rustig aan is below the guideline', () => {
    const w = yourWeek(base({ settings: { direction: 'easy' } }))!;
    expect(w.minutesLine).toBe('0 van 90 minuten');
    expect(w.remainingLine).toBe('Deze week nog niets. Elke training telt.');
    expect(w.belowLine).toContain('onder de richtlijn');
    expect(w.adviceLine).toBeUndefined();
  });

  it('no encouragement during recovery after a closed goal, but there is when your minutes are reached', () => {
    const recoveries = [{ from: '2026-10-25', until: '2026-10-31' }];
    expect(yourWeek(base({ recoveries, settings: { direction: 'easy' } }))!.remainingLine).toBeUndefined();
    expect(yourWeek(base({ recoveries, settings: { direction: 'easy' }, today: '2026-11-01' }))!.remainingLine).toBe('Deze week nog niets. Elke training telt.');
    expect(yourWeek(base({ recoveries, settings: { direction: 'easy' }, logs: [log('a', '2026-10-27', { durationMinutes: 95 })] }))!.remainingLine).toBe('Je minuten voor deze week zijn gehaald.');
  });

  it('says your minutes are reached', () => {
    const w = yourWeek(base({ settings: { direction: 'easy' }, logs: [log('a', '2026-10-27', { durationMinutes: 95 })] }))!;
    expect(w.remainingLine).toBe('Je minuten voor deze week zijn gehaald.');
  });

  it('lets Fitter worden start at your last four weeks and follows the wave', () => {
    const logs = [log('a', '2026-10-20', { durationMinutes: 100 }), log('b', '2026-10-13', { durationMinutes: 100 }), log('c', '2026-10-06', { durationMinutes: 100 }), log('d', '2026-09-29', { durationMinutes: 100 })];
    const w = yourWeek(base({ settings: { direction: 'improve', directionStart: '2026-10-26' }, logs }))!;
    expect(w.wave).toMatchObject({ week: 1, length: 4, wave: 1 });
    expect(w.budget.minutes).toBe(100);
    expect(w.waveLine).toBe('Week 1 van 4. Deze week bouw je op.');
    expect(w.bars.map((b) => b.budget)).toEqual([100, 110, 120, 80]);
    expect(w.bars.map((b) => b.current)).toEqual([true, false, false, false]);
  });

  it('keeps the start of the wave while the wave runs', () => {
    const logs = [log('a', '2026-10-27', { durationMinutes: 500 })];
    const w = yourWeek(base({ settings: { direction: 'improve', directionStart: '2026-10-19' }, logs }))!;
    // Week 2 of the wave, with a base of 120 without history.
    expect(w.wave?.week).toBe(2);
    expect(w.budget.minutes).toBe(130);
  });

  it('calls a light week light', () => {
    const w = yourWeek(base({ settings: { direction: 'stronger', directionStart: '2026-10-05' } }))!;
    expect(w.wave).toMatchObject({ week: 4, light: true });
    expect(w.budget).toMatchObject({ minutes: 80, strength: 3, light: true });
    expect(w.waveLine).toBe('Week 4 van 4. Deze week is lichter.');
  });

  it('uses your own week budget and counts hard minutes singly if you want that', () => {
    const logs = [log('hill', '2026-10-27', { rpe: 8, durationMinutes: 30 })];
    const double = yourWeek(base({ settings: { weekBudget: { minutes: 135, strength: 3 } }, logs }))!;
    expect(double.minutesLine).toBe('60 van 135 minuten');
    expect(double.strengthLine).toBe('Kracht: 0 van 3 keer');
    const single = yourWeek(base({ settings: { weekBudget: { doubleHard: false } }, logs }))!;
    expect(single.minutesLine).toBe('30 van 150 minuten');
    expect(single.explain).toContain('Elke minuut telt 1');
  });

  it('asks nothing of the week before a plan that begins next Monday', () => {
    const w = yourWeek(base({ settings: { direction: 'maintain', directionStart: '2026-11-02' }, program: { startDate: '2026-11-02' }, plannedRest: 0 }))!;
    expect(w.minutesLine).toBe('Je bent nog niet begonnen');
    expect(w.strengthLine).toBeUndefined();
    expect(w.remainingLine).toBe('Je eerste week begint op maandag 2 november.');
    // Another direction that starts next Monday in a plan that runs already is no first week.
    expect(yourWeek(base({ settings: { direction: 'maintain', directionStart: '2026-11-02' }, program: { startDate: '2026-09-07' }, plannedRest: 0 }))!.remainingLine).toContain('Met wat er nog staat');
  });

  it('keeps your week when a running plan starts again next Monday', () => {
    const w = yourWeek(base({ program: { startDate: '2026-11-02' }, plannedSessions: [{ id: 'a', scheduledDate: '2026-10-30' }], plannedRest: 0 }))!;
    expect(w.minutesLine).toMatch(/ van \d+ minuten$/);
  });

  it('uses no thought dashes or exclamation marks in its sentences', () => {
    const w = yourWeek(base({ settings: { direction: 'easy', directionStart: '2026-10-26' } }))!;
    const all = [w.minutesLine, w.strengthLine, w.remainingLine, w.explain, w.belowLine, w.adviceLine, w.waveLine].join(' ');
    expect(all).not.toMatch(/[\u2013\u2014!]/);
  });
});

describe('yourWeek: what is still planned', () => {
  it('says honestly that it no longer works with the planning, with what it does reach', () => {
    const w = yourWeek(base({ logs: [log('a', '2026-10-27')], plannedRest: 90 }))!;
    expect(w.remainingLine).toBe('Met wat er nog staat kom je op 130 minuten. Een extra wandeling van 20 minuten brengt je op 150.');
  });

  it('if it does fit, then what is still to go', () => {
    expect(yourWeek(base({ logs: [log('a', '2026-10-27')], plannedRest: 120 }))!.remainingLine).toBe('Nog 110 minuten te gaan.');
  });
});

describe('plannedRestOfWeek', () => {
  it('only counts duration still to come, hard counts double', () => {
    const templates = new Map([
      ['run', { type: 'cardio', intendedRpe: 4 }],
      ['hill', { type: 'cardio', intendedRpe: 8 }],
      ['gym', { type: 'strength', intendedRpe: 7 }],
    ]);
    const s = (id: string, templateId: string, scheduledDate: string, status = 'planned') => ({ id, templateId, scheduledDate, status });
    const sessions = [s('a', 'run', '2026-10-27'), s('b', 'run', '2026-10-29'), s('c', 'hill', '2026-10-31'), s('d', 'gym', '2026-10-30'), s('e', 'run', '2026-11-01', 'skipped'), s('f', 'run', '2026-11-02')];
    expect(plannedRestOfWeek(sessions, templates, () => 30, TODAY, '2026-10-26', new Set(), true)).toBe(90);
    expect(plannedRestOfWeek(sessions, templates, () => 30, TODAY, '2026-10-26', new Set(['b']), false)).toBe(30);
  });
});
