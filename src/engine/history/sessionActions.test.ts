import { describe, it, expect, vi } from 'vitest';
import { macroFactorLine, pendingMacroFactorWorkout, previewDayLine, quietLapsed, sessionSheetActions, strengthDoneDuration, QUICK_RPE_SCALE } from './sessionActions';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { resolveProgramWeek } from '../../utils/dates';
import type { SessionLog } from '../../models/training';
import type { MacroFactorWorkout } from '../integrations/macrofactorImport';

const TODAY = '2026-10-22';

describe('sessionSheetActions', () => {
  it('never offers ticking off as the main choice for a day still to come', () => {
    for (const kind of ['quick', 'inApp', 'log'] as const) {
      const a = sessionSheetActions({ date: '2026-10-23', today: TODAY, skipped: false, canComeBack: false, kind });
      expect(a.main).toBe('move');
      expect(a.rows).toEqual(['preview', 'doToday', 'skip']);
    }
  });

  it('"Hoe je het doet" opens ahead only for a training of a day still to come that is not skipped', () => {
    const rowsOf = (over: Partial<Parameters<typeof sessionSheetActions>[0]>) => sessionSheetActions({ date: '2026-10-23', today: TODAY, skipped: false, canComeBack: false, kind: 'log', ...over }).rows;
    expect(rowsOf({})).toContain('preview');
    expect(rowsOf({ kind: 'inApp' })).toContain('preview');
    expect(rowsOf({ date: TODAY })).not.toContain('preview');
    expect(rowsOf({ date: '2026-10-20' })).not.toContain('preview');
    expect(rowsOf({ skipped: true, canComeBack: true })).not.toContain('preview');
  });

  it('today: strength in MacroFactor and a run are ticked off, strength in ASCEND is started', () => {
    expect(sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'quick' })).toEqual({ main: 'done', rows: ['move', 'skip'] });
    expect(sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'inApp' })).toEqual({ main: 'start', rows: ['move', 'skip'] });
    expect(sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'log' })).toEqual({ main: 'done', rows: ['start', 'move', 'skip'] });
  });

  it('a day that is over is still ticked off afterwards', () => {
    expect(sessionSheetActions({ date: '2026-10-21', today: TODAY, skipped: false, canComeBack: false, kind: 'quick' }).main).toBe('done');
  });

  it('a skipped training: back on its day when it can, else moved; never skipped twice', () => {
    expect(sessionSheetActions({ date: '2026-10-24', today: TODAY, skipped: true, canComeBack: true, kind: 'log' })).toEqual({ main: 'backOnPlan', rows: ['move'] });
    expect(sessionSheetActions({ date: '2026-10-20', today: TODAY, skipped: true, canComeBack: false, kind: 'log' })).toEqual({ main: 'move', rows: ['done'] });
    expect(sessionSheetActions({ date: '2026-10-20', today: TODAY, skipped: true, canComeBack: false, kind: 'inApp' })).toEqual({ main: 'move', rows: ['start'] });
  });

  it('Ruilen comes right after Verplaatsen, only if Week has a training to swap with', () => {
    expect(sessionSheetActions({ date: '2026-10-23', today: TODAY, skipped: false, canComeBack: false, kind: 'log', canSwap: true })).toEqual({ main: 'move', rows: ['swap', 'preview', 'doToday', 'skip'] });
    expect(sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'log', canSwap: true })).toEqual({ main: 'done', rows: ['start', 'move', 'swap', 'skip'] });
    expect(sessionSheetActions({ date: '2026-10-24', today: TODAY, skipped: true, canComeBack: true, kind: 'log', canSwap: true }).rows).not.toContain('swap');
  });
});

describe('previewDayLine: the day and week of the training itself', () => {
  // The demo program starts today, so a fixed clock pins the weeks of this test.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-31T08:00:00Z') });
  const { program } = buildDefaultProgramData();
  vi.useRealTimers();

  it('names the weekday, the date and the week of the programme on that day, not of today', () => {
    const date = '2026-10-29';
    const position = resolveProgramWeek(program, date)!;
    expect(position).toBeTruthy();
    const line = previewDayLine(date, program);
    // formatDateNL adds the year when it is not this year, hence toContain.
    expect(line).toContain('Donderdag 29 oktober');
    expect(line).toContain(`, week ${position.weekInPhase} van ${position.phase.weekCount}`);
    // A week later has another line.
    expect(previewDayLine('2026-11-05', program)).not.toBe(line);
  });

  it('without a programme, or outside the programme, only the day', () => {
    expect(previewDayLine('2026-10-29', null)).toContain('Donderdag 29 oktober');
    expect(previewDayLine('2026-10-29', null)).not.toContain('Week');
    expect(previewDayLine('2020-01-06', program)).toBe('Maandag 6 januari 2020');
  });
});

describe('strengthDoneDuration', () => {
  const workout = (over: Partial<MacroFactorWorkout> = {}): MacroFactorWorkout => ({ externalId: 'macrofactor:2026-10-22:upper b', date: TODAY, start: `${TODAY}T18:00:00`, name: 'Upper B', durationSec: 52 * 60 + 20, exercises: [], setCount: 12, ...over });
  const mf = (w: MacroFactorWorkout[], dismissed: string[] = []) => ({ workouts: w, mapping: { 'upper b': 'tpl_upper_b' }, dismissed });
  const session = { scheduledDate: TODAY };
  const template = { id: 'tpl_upper_b' };

  it('without a MacroFactor workout, the planned minutes as a proposal', () => {
    expect(strengthDoneDuration(session, template, 75)).toEqual({ minutes: 75, source: 'plan' });
    expect(strengthDoneDuration(session, template, 75, mf([]))).toEqual({ minutes: 75, source: 'plan' });
  });

  it('with the workout of that day and that training, its own minutes', () => {
    expect(strengthDoneDuration(session, template, 75, mf([workout()]))).toEqual({ minutes: 52, source: 'macrofactor' });
  });

  it('not another day, another training, one already saved or turned down, or one without a length', () => {
    expect(strengthDoneDuration(session, template, 75, mf([workout({ date: '2026-10-21' })])).source).toBe('plan');
    expect(strengthDoneDuration(session, { id: 'tpl_upper_a' }, 75, mf([workout()])).source).toBe('plan');
    expect(strengthDoneDuration(session, template, 75, mf([workout()]), [{ externalId: 'macrofactor:2026-10-22:upper b' }]).source).toBe('plan');
    expect(strengthDoneDuration(session, template, 75, mf([workout()], ['macrofactor:2026-10-22:upper b'])).source).toBe('plan');
    expect(strengthDoneDuration(session, template, 75, mf([workout({ durationSec: undefined })])).source).toBe('plan');
  });

  it('the effort scale fits one row of 44 px cells at 360 px', () => {
    expect(QUICK_RPE_SCALE.length * 44).toBeLessThanOrEqual(360 - 32);
    expect(QUICK_RPE_SCALE[QUICK_RPE_SCALE.length - 1]).toBe(10);
  });
});

describe('a MacroFactor workout that is already there', () => {
  const workout: MacroFactorWorkout = { externalId: 'macrofactor:2026-10-22:upper b', date: TODAY, start: `${TODAY}T18:00:00`, name: 'Upper B', durationSec: 50 * 60, exercises: [], setCount: 18 };
  const mf = { workouts: [workout], mapping: { 'upper b': 'tpl_upper_b' }, dismissed: [] };

  it('replaces "Gedaan" with saving it, today or after; not for a day still to come', () => {
    expect(sessionSheetActions({ date: TODAY, today: TODAY, skipped: false, canComeBack: false, kind: 'quick', workoutWaiting: true })).toEqual({ main: 'saveWorkout', rows: ['done', 'move'] });
    expect(sessionSheetActions({ date: '2026-10-23', today: TODAY, skipped: false, canComeBack: false, kind: 'quick', workoutWaiting: true }).main).toBe('move');
  });

  it('is found for its training and day only, and not once saved', () => {
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', mf)?.externalId).toBe(workout.externalId);
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_a', mf)).toBeUndefined();
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', mf, [{ externalId: workout.externalId }])).toBeUndefined();
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', undefined)).toBeUndefined();
  });

  it('is not offered again when a log took over its numbers, or the same training is already logged that week', () => {
    const took = { externalId: 'garmin:1', manualMeasured: { strength: { workoutId: workout.externalId } } } as unknown as NonNullable<Parameters<typeof pendingMacroFactorWorkout>[3]>[number];
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', mf, [took])).toBeUndefined();
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', mf, [{ externalId: undefined, templateId: 'tpl_upper_b', completedDate: '2026-10-19' }])).toBeUndefined();
    expect(pendingMacroFactorWorkout(TODAY, 'tpl_upper_b', mf, [{ externalId: undefined, templateId: 'tpl_upper_b', completedDate: '2026-10-12' }])?.externalId).toBe(workout.externalId);
  });

  it('reads as "Uit MacroFactor: 50 min, 18 sets", from the file or from the log', () => {
    expect(macroFactorLine(workout)).toBe('Uit MacroFactor: 50 min, 18 sets');
    const log = { id: 'l', templateId: 'tpl_upper_b', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T19:00:00Z`, variant: 'custom', durationMinutes: 50, externalId: workout.externalId, strengthData: [{ exerciseId: 'a', exerciseName: 'Row', sets: [{ reps: 8, weightKg: 20, kind: 'warmup' }, { reps: 8, weightKg: 40 }, { reps: 8, weightKg: 40 }] }] } as unknown as SessionLog;
    expect(macroFactorLine(log)).toBe('Uit MacroFactor: 50 min, 2 sets');
    expect(macroFactorLine({ ...log, externalId: undefined, source: 'manual' } as SessionLog)).toBeUndefined();
  });
});

describe('the Briefing row for a training outdoors on foot', () => {
  const base = { today: '2026-11-11', skipped: false, canComeBack: false, kind: 'log' as const };
  it('on the day itself: Briefing in the place of Hoe je het doet, Gedaan stays the main button', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-11', briefing: true })).toEqual({ main: 'done', rows: ['briefing', 'move', 'skip'] });
  });
  it('beforehand: Briefing in the place of Hoe je het doet, Verplaatsen stays the main button', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-13', briefing: true })).toEqual({ main: 'move', rows: ['briefing', 'doToday', 'skip'] });
  });
  it('everything else keeps the old screen', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-11' }).rows).toContain('start');
    expect(sessionSheetActions({ ...base, date: '2026-11-13' }).rows).toContain('preview');
  });
});

describe('Week with a watch that ticks off', () => {
  const base = { today: '2026-11-11', skipped: false, canComeBack: false, kind: 'log' as const, briefing: true };
  it('on the day itself: Briefing is the main button, as on Vandaag, and Gedaan a row', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-11', watchTicks: true })).toEqual({ main: 'briefing', rows: ['done', 'move', 'skip'] });
  });
  it('without a connection Gedaan stays the main button', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-11' }).main).toBe('done');
  });
  it('beforehand Verplaatsen stays the main button: in Week you plan', () => {
    expect(sessionSheetActions({ ...base, date: '2026-11-13', watchTicks: true }).main).toBe('move');
  });
  it('a day that is over: no Briefing, the old screen', () => {
    const past = sessionSheetActions({ ...base, date: '2026-11-09', watchTicks: true });
    expect(past.main).toBe('done');
    expect(past.rows).toContain('start');
    expect(past.rows).not.toContain('briefing');
  });
});

describe('quietLapsed', () => {
  it('a past lapsed training without a log is quiet', () => {
    expect(quietLapsed({ reasonWord: 'Vervallen', scheduledDate: '2026-03-02', today: '2026-03-04', logged: false })).toBe(true);
  });
  it('today, logged or skipped stays ordinary', () => {
    expect(quietLapsed({ reasonWord: 'Vervallen', scheduledDate: '2026-03-04', today: '2026-03-04', logged: false })).toBe(false);
    expect(quietLapsed({ reasonWord: 'Vervallen', scheduledDate: '2026-03-02', today: '2026-03-04', logged: true })).toBe(false);
    expect(quietLapsed({ reasonWord: 'Overgeslagen', scheduledDate: '2026-03-02', today: '2026-03-04', logged: false })).toBe(false);
    expect(quietLapsed({ scheduledDate: '2026-03-02', today: '2026-03-04', logged: false })).toBe(false);
  });
});
