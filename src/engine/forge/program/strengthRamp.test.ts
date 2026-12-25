import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription, SessionLog } from '../../../models/training';
import type { WeekVolume } from '../muscles/muscleVolume';
import { weekValue, type Budget, currentTrainingSets } from '../muscles/muscleBudget';
import { muscleWeekTargets } from '../muscles/muscleWeekTargets';
import {
  rampEntryFor, planStartedNow, withRampKept, rampGrow, rampOn, rampOverviewLine, rampPreview, rampFullLabel, rampSets, rampSlot, rampSlotFactor, rampSlots, rampTrainingCap, rampWeek, rampWorkoutLine,
  trainingGrow, withRampFull,
} from './strengthRamp';
import { rampStatus } from './rampProposal';
import { setsOf } from './prescribedSets';
import { addDays } from '../../../utils/dates';
import { overviewView } from './strengthBlockWizard/wizardOverview';
import { cleanForgePlan, type RampEntry } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const only = (sets: Partial<Record<MuscleGroup, number>>): Budget => budget((m) => sets[m] ?? 0);
const week = (weekStart: string, sets: Partial<Record<MuscleGroup, number>>): WeekVolume => ({ weekStart, sets: only(sets), unknownSets: 0 });

// The block starts on this Monday; the weeks before it are made up.
const FROM = '2026-12-07';
const entry = (start: Partial<Record<MuscleGroup, number>>, full: Partial<Record<MuscleGroup, number>>): RampEntry => ({ from: FROM, start, full, at: '2026-12-07T10:00:00.000Z' });

describe('rampGrow: at most the percentage or 1 set per week', () => {
  it('rises 1 set as long as 20 percent is less than one set', () => {
    expect(rampGrow(0, 0.2)).toBe(1);
    expect(rampGrow(3, 0.2)).toBe(4);
    expect(rampGrow(5, 0.2)).toBe(6);
  });
  it('never rises more than the percentage above 5 sets, rounded down', () => {
    expect(rampGrow(10, 0.2)).toBe(12);
    expect(rampGrow(5.4, 0.2)).toBe(6);
    expect(rampGrow(10, 0.1)).toBe(11);
    expect(rampGrow(15, 0.15)).toBe(17);
  });
});

describe('rampEntryFor: start at the real volume', () => {
  it('takes the median of the last four weeks with logs and the full volume of the block', () => {
    const weeks = [week('2026-11-09', { chest: 2 }), week('2026-11-16', { chest: 4 }), week('2026-11-23', { chest: 6 }), week('2026-11-30', { chest: 4 })];
    const made = rampEntryFor({ weeks, today: '2026-12-08', full: only({ chest: 10, quadriceps: 8 }), at: '2026-12-08T09:00:00.000Z' });
    expect(made).toEqual({ from: FROM, start: { chest: 4, quadriceps: 0 }, full: { chest: 10, quadriceps: 8 }, at: '2026-12-08T09:00:00.000Z', perTraining: {} });
  });
  it('waits for the week the new trainings start, so the trainings before it keep their sets', () => {
    const made = rampEntryFor({ weeks: [week('2026-11-30', { chest: 4 })], today: '2026-12-08', start: '2026-12-23', full: only({ chest: 10 }), at: '2026-12-08T09:00:00.000Z' })!;
    expect(made.from).toBe('2026-12-21');
    expect(made.start).toEqual({ chest: 4 });
    expect(rampWeek({ entry: made, weeks: [], date: '2026-12-18', step: 0.2 })).toBeUndefined();
    expect(rampWeek({ entry: made, weeks: [], date: '2026-12-21', step: 0.2 })?.week).toBe(1);
    expect(planStartedNow({ ramp: made }, undefined, '2026-12-09')).toEqual({ before: { ramp: made }, after: { ramp: { ...made, from: '2026-12-07' } } });
    expect(planStartedNow({ ramp: made }, undefined, '2026-12-23')).toBeUndefined();
  });
  it('the light week of the start moves along, another light week does not', () => {
    const row = (weekStart: string) => ({ weekStart, setsFactor: 0.5, from: 'blokeinde' as const, at: '2026-12-08T09:00:00.000Z' });
    const lightWeeks = [row('2026-12-21'), row('2027-01-18')];
    expect(planStartedNow({ lightWeeks }, '2026-12-21', '2026-12-09')?.after).toEqual({ lightWeeks: [row('2026-12-07'), row('2027-01-18')] });
    expect(planStartedNow({ lightWeeks }, undefined, '2026-12-09')).toBeUndefined();
  });
  it('a week of the return after a pause does not move, also on the Monday of the start', () => {
    const lightWeeks = [{ weekStart: '2026-12-21', setsFactor: 0.75, from: 'pauze' as const, at: '2026-12-08T09:00:00.000Z' }];
    expect(planStartedNow({ lightWeeks }, '2026-12-21', '2026-12-09')).toBeUndefined();
  });

  describe('withRampKept: a running build-up does not stop at the next Akkoord', () => {
    const running = entry({ chest: 4 }, { chest: 10 });
    const NOW = '2026-12-09T09:00:00.000Z';
    const before = { forgePlan: { oud: { ramp: { ...running, perTraining: { start: 8 } } } } };
    const on = (model: StrengthSettings, date: string) => rampOn({ model, strategyId: 'nieuw', logs: [], date, program: null });
    const args = { before, from: 'oud', to: 'nieuw', start: '2026-12-21', weeks: [], today: '2026-12-09', now: NOW };

    it('new trainings, also with fewer sets: the old one holds until they start', () => {
      const model = withRampKept({ ...args, same: false, model: { forgePlan: { ...before.forgePlan, nieuw: { acceptedAt: NOW } } } });
      expect(on(model, '2026-12-11')).toEqual(rampOn({ model: before, strategyId: 'oud', logs: [], date: '2026-12-11', program: null }));
      expect(on(model, '2026-12-18')?.cap).toBe(10);
      expect(on(model, '2026-12-21')).toBeUndefined();
      // Nu al laten ingaan: from then on no old training is left. When this week stays as it is, its trainings keep the limit.
      const started = (from: string) => ({ forgePlan: { nieuw: { ...model.forgePlan?.nieuw, ...planStartedNow(model.forgePlan?.nieuw, '2026-12-21', from)?.after } } });
      expect(on(started('2026-12-09'), '2026-12-11')).toBeUndefined();
      expect(on(started('2026-12-14'), '2026-12-11')?.cap).toBe(10);
      expect(on(started('2026-12-14'), '2026-12-16')).toBeUndefined();
      // It survives a backup, and the next Akkoord takes it over.
      expect(cleanForgePlan(JSON.parse(JSON.stringify(model.forgePlan)))?.nieuw.rampKept).toEqual(model.forgePlan?.nieuw.rampKept);
      const again = withRampKept({ ...args, same: false, before: model, from: 'nieuw', model: { forgePlan: { ...model.forgePlan } } });
      expect(again.forgePlan?.nieuw.rampKept).toEqual(model.forgePlan?.nieuw.rampKept);
    });

    it('a week of full volume in the block before does not hold for new trainings that start in that week', () => {
      const full = { forgePlan: { oud: { ...before.forgePlan.oud, rampFull: [FROM] } } };
      const ramp = { ...entry({ chest: 4 }, { chest: 12 }), from: '2026-12-21' };
      const model = withRampKept({ ...args, before: full, same: false, model: { forgePlan: { nieuw: { acceptedAt: NOW, ramp } } } });
      expect(on(model, '2026-12-11')).toBeUndefined();
      const started = { forgePlan: { nieuw: { ...model.forgePlan?.nieuw, ...planStartedNow(model.forgePlan?.nieuw, '2026-12-21', '2026-12-09')?.after } } };
      expect(on(started, '2026-12-11')?.week).toBe(1);
    });

    it('the same trainings go on with it, also with the number of sets you fixed', () => {
      const same = withRampKept({ ...args, same: true, start: '2026-12-09', model: { forgePlan: { ...before.forgePlan } } });
      expect(on(same, '2026-12-11')?.cap).toBe(10);
      const fixed = { forgePlan: { oud: { ...before.forgePlan.oud, rampRows: [{ kind: 'vast' as const, weekStart: '2026-12-07', at: '2026-12-08T10:00:00.000Z', sets: 9 }] } } };
      const mark = withRampKept({ ...args, same: true, before: fixed, start: '2026-12-09', model: { forgePlan: { ...fixed.forgePlan, nieuw: { acceptedAt: NOW } } } });
      expect(on(mark, '2027-01-08')?.cap).toBe(9);
      const made = withRampKept({ ...args, same: false, before: fixed, model: {} });
      expect(on(made, '2026-12-18')?.cap).toBe(9);
    });

    it('another Akkoord in the week before the start does not end it earlier', () => {
      const first = withRampKept({ ...args, same: false, model: { forgePlan: { ...before.forgePlan } } });
      const later = '2026-12-14';
      const again = withRampKept({ ...args, same: false, before: first, from: 'nieuw', start: later, today: later, model: first });
      expect(on(again, '2026-12-16')?.cap).toBe(10);
      expect(on(again, '2026-12-21')).toBeUndefined();
    });

    it('a build-up you started from a proposal stays one, with the button to stop it', () => {
      const row = { kind: 'start' as const, weekStart: '2026-12-07', at: '2026-12-08T10:00:00.000Z', ramp: before.forgePlan.oud.ramp };
      const model = withRampKept({ ...args, same: true, before: { forgePlan: { oud: { rampRows: [row] } } }, model: { forgePlan: { nieuw: { acceptedAt: NOW } } } });
      expect(model.forgePlan?.nieuw).toEqual({ acceptedAt: NOW, rampRows: [{ ...row, at: NOW }] });
      expect(on(model, '2026-12-11')?.cap).toBe(10);
      expect(rampStatus(model, 'nieuw', [], '2026-12-11', null)?.kind).toBe('start');
    });

    it('a week you set to full volume stays full, and the next one does not', () => {
      const full = { forgePlan: { oud: { ...before.forgePlan.oud, rampFull: ['2026-12-07'] } } };
      for (const same of [true, false]) {
        const model = withRampKept({ ...args, same, before: full, model: { forgePlan: cleanForgePlan({}) } });
        expect(on(model, '2026-12-11')).toBeUndefined();
        expect(on(model, '2026-12-18')?.cap).toBe(10);
      }
    });

    it('without a build-up that still runs nothing is written', () => {
      const done = { forgePlan: { oud: { ramp: entry({ chest: 10 }, { chest: 10 }) } } };
      expect(withRampKept({ ...args, same: true, before: done, model: done })).toBe(done);
      const model = { forgePlan: { oud: {} } };
      expect(withRampKept({ ...args, same: false, before: model, model })).toBe(model);
    });
  });
  it('gives nothing if you are already at full volume', () => {
    const weeks = [week('2026-11-30', { chest: 12 })];
    expect(rampEntryFor({ weeks, today: '2026-12-08', full: only({ chest: 10 }), at: '2026-12-08T09:00:00.000Z' })).toBeUndefined();
  });
});

describe('rampWeek: the week goal during the ramp', () => {
  const e = entry({ chest: 4, quadriceps: 0 }, { chest: 10, quadriceps: 3 });

  it('week 1 is the real volume, even below the minimum of 4', () => {
    const w = rampWeek({ entry: e, weeks: [], date: '2026-12-09', step: 0.2 })!;
    expect(w.week).toBe(1);
    expect(w.targets.chest).toBe(4);
    expect(w.targets.quadriceps).toBe(0);
    expect(w.ratio.chest).toBeCloseTo(0.4);
    // A muscle that is not in the block does not take part.
    expect(w.ratio.biceps).toBe(1);
  });

  it('steps on what you really did, never down', () => {
    // Week 1 had 4 sets for the chest, so week 2 gets at most 5.
    const done = [week(FROM, { chest: 4, quadriceps: 1 })];
    expect(rampWeek({ entry: e, weeks: done, date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(5);
    // With only 2 done, the target does not go below that of week 1.
    const less = [week(FROM, { chest: 2 })];
    expect(rampWeek({ entry: e, weeks: less, date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(4);
    // A week without a strength log keeps the target.
    expect(rampWeek({ entry: e, weeks: [], date: '2026-12-14', step: 0.2 })!.targets.chest).toBe(4);
  });

  it('never above the full volume, and done when every muscle is there', () => {
    const done = [week(FROM, { chest: 9, quadriceps: 3 })];
    expect(rampWeek({ entry: e, weeks: done, date: '2026-12-14', step: 0.2 })).toBeUndefined();
  });

  it('nothing before the block starts', () => {
    expect(rampWeek({ entry: e, weeks: [], date: '2026-12-06', step: 0.2 })).toBeUndefined();
  });
});

describe('rampSlotFactor and rampSlot: Forge gives fewer sets, also with Vast', () => {
  const { templates } = buildDefaultProgramData();
  const upperA = templates.find((t) => t.id === 'tpl_upper_a')!.exercises!;
  const full = weekValue([upperA]);

  it('the main muscle of the exercise decides the share, and at least 1 set remains', () => {
    const ratio = budget(() => 0.5);
    for (const slot of upperA) {
      const f = rampSlotFactor(slot, ratio);
      expect(f).toBeGreaterThan(0);
      expect(f).toBeLessThanOrEqual(1);
      const out = rampSlot(slot, ratio);
      const sets = (s: ExercisePrescription) => s.setTargets?.length || s.sets;
      expect(sets(out)).toBeGreaterThanOrEqual(1);
      expect(sets(out)).toBeLessThanOrEqual(sets(slot));
    }
    const less = weekValue([upperA.map((s) => rampSlot(s, ratio))]);
    expect(less.chest).toBeLessThan(full.chest);
  });

  it('without a ramp (share 1) nothing changes', () => {
    const ratio = budget(() => 1);
    for (const slot of upperA) expect(rampSlot(slot, ratio)).toEqual(slot);
  });
});

describe('rampOn: the ramp of the active block', () => {
  const model = (extra: Partial<StrengthSettings> = {}): StrengthSettings => ({ forgePlan: { blok: { ramp: entry({ chest: 4 }, { chest: 10 }) } }, ...extra });

  it('applies to the block with the ramp, with Vast just as with Slim', () => {
    expect(rampOn({ program: undefined, model: model(), strategyId: 'blok', logs: [], date: '2026-12-09' })?.targets.chest).toBe(4);
    expect(rampOn({ program: undefined, model: model({ forgeMode: 'slim' }), strategyId: 'blok', logs: [], date: '2026-12-09' })?.targets.chest).toBe(4);
    expect(rampOn({ program: undefined, model: model(), strategyId: 'ander', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('the setting off: the full volume right away', () => {
    expect(rampOn({ program: undefined, model: model({ rampOn: false }), strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('Deze week volle volume applies only that week', () => {
    const tapped = withRampFull(model(), 'blok', '2026-12-10');
    expect(tapped.forgePlan?.blok.rampFull).toEqual([FROM]);
    expect(rampOn({ program: undefined, model: tapped, strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
    expect(rampOn({ program: undefined, model: tapped, strategyId: 'blok', logs: [], date: '2026-12-15' })?.targets.chest).toBe(4);
    // Two taps write one row.
    expect(withRampFull(tapped, 'blok', '2026-12-09').forgePlan?.blok.rampFull).toEqual([FROM]);
  });

  it('a light or ease-back week takes precedence', () => {
    const light = model();
    light.forgePlan!.blok.lightWeeks = [{ weekStart: FROM, setsFactor: 0.5, from: 'pauze', at: '2026-12-07T10:00:00.000Z' }];
    expect(rampOn({ program: undefined, model: light, strategyId: 'blok', logs: [], date: '2026-12-09' })).toBeUndefined();
  });

  it('a back-up keeps the ramp and the tapped weeks; a broken ramp is dropped', () => {
    const clean = cleanForgePlan({ blok: { ramp: entry({ chest: 4 }, { chest: 10 }), rampFull: [FROM, 'nee'] }, kapot: { ramp: { from: 'gisteren' } } });
    expect(clean?.blok).toEqual({ ramp: entry({ chest: 4 }, { chest: 10 }), rampFull: [FROM] });
    expect(clean?.kapot).toEqual({});
  });

  it('a back-up keeps perTraining; an older ramp without the field reads in unchanged and does not get it', () => {
    const per: RampEntry = { ...entry({ chest: 4 }, { chest: 10 }), perTraining: { start: 7 } };
    expect(cleanForgePlan({ blok: { ramp: per } })?.blok).toEqual({ ramp: per });
    expect(cleanForgePlan({ blok: { ramp: entry({ chest: 4 }, { chest: 10 }) } })?.blok?.ramp).toEqual(entry({ chest: 4 }, { chest: 10 }));
    expect(cleanForgePlan({ blok: { ramp: { ...per, perTraining: { start: -3 } } } })?.blok?.ramp?.perTraining).toEqual({});
    expect(cleanForgePlan({ blok: { ramp: { ...per, perTraining: 'ja' } } })?.blok?.ramp?.perTraining).toBeUndefined();
  });
});

describe('muscleWeekTargets with ramp: the one week goal function', () => {
  it('the goal per muscle is at most the ramp of that week, without a minimum of 4', () => {
    const plain = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0 }).targets;
    const ramped = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, ramp: { targets: only({ chest: 2 }), ratio: budget((m) => (m === 'chest' ? 0.2 : 1)) } }).targets;
    expect(ramped.chest).toBe(2);
    expect(plain.chest).toBeGreaterThan(2);
    // A muscle without a build-up keeps its target.
    expect(ramped.quadriceps).toBe(plain.quadriceps);
  });
});

describe('rampPreview: the line in the overview', () => {
  it('counts the share of the full volume and the weeks to full volume with an even ramp', () => {
    const p = rampPreview(entry({ chest: 5 }, { chest: 10 }), 0.2);
    expect(p.share).toBeCloseTo(0.5);
    // 5, 6, 7, 8, 9, 10: full after 5 weeks.
    expect(p.weeks).toBe(5);
  });
});

describe('rampOverviewLine', () => {
  it('says where week 1 starts, how it rises and when it is full', () => {
    expect(rampOverviewLine({ choice: 'opbouw', share: 0.52, weeks: 5, step: 0.2, blockWeeks: 8 })).toBe(
      'Week 1 begint bij wat je de laatste weken echt deed, ongeveer 50 procent van dit blok. Daarna per week hooguit 20 procent of 1 set erbij, op wat je echt deed. Na ongeveer 5 weken zit je op het volle volume.',
    );
    expect(rampOverviewLine({ choice: 'opbouw', share: 0, weeks: 10, step: 0.1, blockWeeks: 6 })).toContain('na dit blok');
    expect(rampOverviewLine({ choice: 'opbouw', share: 0.01, weeks: 10, step: 0.2, blockWeeks: 8 })).toContain('ongeveer 5 procent van dit blok');
    expect(rampOverviewLine({ choice: 'opbouw', share: 0, weeks: 10, step: 0.2, blockWeeks: 8 })).toContain('telden geen sets');
    expect(rampOverviewLine({ choice: 'vol', share: 0.5, weeks: 5, step: 0.2, blockWeeks: 8 })).toBe('Week 1 is meteen het volle volume van dit blok.');
  });
});

const logOf = (templateId: string, date: string, sets: number): SessionLog => ({
  id: `log-${templateId}-${date}`, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50,
  strengthData: [{ exerciseId: 'bench_press', exerciseName: 'Bankdrukken', sets: Array.from({ length: sets }, () => ({ reps: 8, weightKg: 60 })) }],
} as unknown as SessionLog);

describe('trainingGrow: at most 2 sets or the percentage', () => {
  it('rises 2 sets as long as the percentage is less', () => {
    expect(trainingGrow(0, 0.2)).toBe(2);
    expect(trainingGrow(7, 0.2)).toBe(9);
    expect(trainingGrow(9, 0.2)).toBe(11);
  });
  it('rises by the percentage if that is more, rounded down', () => {
    expect(trainingGrow(15, 0.2)).toBe(18);
    expect(trainingGrow(18, 0.2)).toBe(21);
    expect(trainingGrow(15, 0.1)).toBe(17);
  });
});

describe('currentTrainingSets: the median of your working sets per training', () => {
  it('takes the logs of the last four weeks before this week and skips warm-up sets', () => {
    const warm = logOf('a', '2026-12-01', 6);
    warm.strengthData![0].sets.push({ reps: 10, weightKg: 20, kind: 'warmup' });
    const logs = [logOf('a', '2026-11-10', 9), warm, logOf('a', '2026-11-24', 12), logOf('a', '2026-12-08', 20)];
    // The newest log is in this week and does not count; the oldest one lies more than four weeks back.
    expect(currentTrainingSets(logs, '2026-12-09')).toBe(9);
  });
  it('gives nothing without a strength log', () => {
    expect(currentTrainingSets([], '2026-12-09')).toBeUndefined();
  });
});

describe('rampTrainingCap: the limit per training', () => {
  const base: RampEntry = { ...entry({ chest: 4 }, { chest: 10 }), perTraining: { start: 7 } };

  it('week 1: the median plus the step', () => {
    expect(rampTrainingCap({ entry: base, week: 1, templateId: 'a', logs: [], date: '2026-12-09', step: 0.2 })).toBe(9);
  });
  it('after that: what you did last time in this training, plus the step', () => {
    const logs = [logOf('a', '2026-12-08', 9), logOf('b', '2026-12-09', 4)];
    expect(rampTrainingCap({ entry: base, week: 2, templateId: 'a', logs, date: '2026-12-15', step: 0.2 })).toBe(11);
    expect(rampTrainingCap({ entry: base, week: 2, templateId: 'b', logs, date: '2026-12-15', step: 0.2 })).toBe(6);
  });
  it('a training without a log since the start falls back to the start', () => {
    expect(rampTrainingCap({ entry: base, week: 3, templateId: 'c', logs: [logOf('c', '2026-11-30', 20)], date: '2026-12-22', step: 0.2 })).toBe(9);
  });
  it('without history no limit in week 1; an older ramp without perTraining never a limit', () => {
    expect(rampTrainingCap({ entry: { ...base, perTraining: {} }, week: 1, templateId: 'a', logs: [], date: '2026-12-09', step: 0.2 })).toBeUndefined();
    const old = entry({ chest: 4 }, { chest: 10 });
    expect(rampTrainingCap({ entry: old, week: 2, templateId: 'a', logs: [logOf('a', '2026-12-08', 9)], date: '2026-12-15', step: 0.2 })).toBeUndefined();
  });
  it('rampOn passes the limit along, also with Meer, and an older ramp does not', () => {
    const model = (ramp: RampEntry): StrengthSettings => ({ forgePlan: { blok: { ramp } } });
    expect(rampOn({ program: undefined, model: model(base), strategyId: 'blok', logs: [], date: '2026-12-09', templateId: 'a' })?.cap).toBe(9);
    expect(rampOn({ program: undefined, model: model(base), strategyId: 'blok', logs: [], date: '2026-12-09' })?.cap).toBe(9);
    expect(rampOn({ program: undefined, model: model(entry({ chest: 4 }, { chest: 10 })), strategyId: 'blok', logs: [], date: '2026-12-09', templateId: 'a' })?.cap).toBeUndefined();
  });
});

describe('rampSets and rampSlots: the strictest limit wins, never below 1 per exercise', () => {
  const { templates } = buildDefaultProgramData();
  const upperA = templates.find((t) => t.id === 'tpl_upper_a')!.exercises!;
  const ratio = budget(() => 0.7);
  const perMuscle = setsOf(upperA.map((s) => rampSlot(s, ratio)));

  it('without a limit, or with a wide limit, nothing changes', () => {
    expect(rampSets(upperA, ratio, undefined)).toBeUndefined();
    expect(rampSets(upperA, ratio, perMuscle)).toBeUndefined();
    expect(setsOf(rampSlots(upperA, ratio, perMuscle + 5))).toBe(perMuscle);
  });
  it('a stricter limit removes sets, one by one, down to the limit', () => {
    const cap = perMuscle - 3;
    const out = rampSlots(upperA, ratio, cap);
    expect(setsOf(out)).toBe(cap);
    expect(out).toHaveLength(upperA.length);
    for (const s of out) expect(s.setTargets?.length || s.sets).toBeGreaterThanOrEqual(1);
  });
  it('a limit below the number of exercises leaves 1 set per exercise and drops nothing', () => {
    const out = rampSlots(upperA, ratio, 1);
    expect(out).toHaveLength(upperA.length);
    expect(setsOf(out)).toBe(upperA.length);
  });
  it('Forge and Week per muscle: planExercise reads the same sets as rampSlots', () => {
    const sets = rampSets(upperA, ratio, perMuscle - 3)!;
    expect(upperA.map((s) => setsOf([rampSlot(s, ratio, sets[s.id])]))).toEqual(rampSlots(upperA, ratio, perMuscle - 3).map((s) => setsOf([s])));
  });
});

describe('ramp per training on the standard programme: never a doubling', () => {
  const { templates } = buildDefaultProgramData();
  const trainings = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].map((id) => templates.find((t) => t.id === id)!).filter((t) => !!t.exercises);
  const full = weekValue(trainings.map((t) => t.exercises!));

  for (const fraction of [0, 0.3, 0.5]) {
    it(`from ${Math.round(fraction * 100)} percent of the full block every training grows by at most 2 sets or 20 percent per week`, () => {
      const startSets = trainings.map((t) => Math.round(setsOf(t.exercises!) * fraction));
      const trainingStart = startSets.reduce((a, b) => a + b, 0) / startSets.length;
      const volume = (f: number) => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, full[m] * f])) as Partial<Record<MuscleGroup, number>>;
      const e = rampEntryFor({ weeks: fraction > 0 ? [week('2026-11-30', volume(fraction))] : [], today: '2026-12-08', full, at: '2026-12-08T09:00:00.000Z', ...(trainingStart > 0 ? { trainingStart } : {}) })!;
      const logs: SessionLog[] = [];
      const weeks: WeekVolume[] = [];
      const done = new Map<string, number>();
      let reached = false;
      for (let w = 1; w <= 12 && !reached; w++) {
        const monday = addDays(FROM, 7 * (w - 1));
        const date = addDays(monday, 2);
        const wk = rampWeek({ entry: e, weeks, date, step: 0.2 });
        if (!wk) { reached = true; break; }
        const madeSlots = trainings.map((t) => {
          const cap = rampTrainingCap({ entry: e, week: w, templateId: t.id, logs, date, step: 0.2 });
          const slots = rampSlots(t.exercises!, wk.ratio, cap);
          const sets = setsOf(slots);
          const before = done.get(t.id) ?? (w === 1 ? trainingStart : undefined);
          if (cap !== undefined) expect(sets).toBeLessThanOrEqual(Math.max(cap, t.exercises!.length));
          if (before !== undefined && before > 0) expect(sets).toBeLessThanOrEqual(Math.max(trainingGrow(before, 0.2), t.exercises!.length));
          done.set(t.id, sets);
          logs.push(logOf(t.id, date, sets));
          return slots;
        });
        weeks.push({ weekStart: monday, sets: weekValue(madeSlots), unknownSets: 0 });
      }
      expect(reached).toBe(true);
    });
  }
});

describe('the overview of the wizard counts week 1 with the same function as Forge', () => {
  const { templates } = buildDefaultProgramData();
  const three = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].map((id) => templates.find((t) => t.id === id)!).filter((t) => !!t.exercises);

  it('week 1 per training is setsOf(rampSlots) with the limit from rampTrainingCap', () => {
    const full = weekValue(three.map((t) => t.exercises!));
    const e = rampEntryFor({ weeks: [week('2026-11-30', Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, full[m] * 0.3])))], today: '2026-12-08', full, at: '2026-12-08T09:00:00.000Z', trainingStart: 6 })!;
    const w1 = rampWeek({ entry: e, weeks: [], date: '2026-12-08', step: 0.2 })!;
    const cap = rampTrainingCap({ entry: e, week: w1.week, logs: [], date: '2026-12-08', step: 0.2 });
    expect(cap).toBe(8);
    const view = overviewView({ templates: three, ratio: w1.ratio, ...(cap !== undefined ? { cap } : {}) });
    view.trainings.forEach((t, i) => {
      const expected = setsOf(rampSlots(three[i].exercises!, w1.ratio, cap));
      expect(t.week1Sets ?? t.sets).toBe(expected);
    });
  });
});

describe('the line above the training names numbers', () => {
  it('with sets and the full block, and the button names the full number', () => {
    expect(rampWorkoutLine(3, 13, 23)).toBe('Opbouw, week 3. 13 sets, het volle blok is 23.');
    expect(rampWorkoutLine(1, 1, 23)).toBe('Opbouw, week 1. 1 set, het volle blok is 23.');
    expect(rampFullLabel(23)).toBe('Deze week volle volume: 23 sets');
    expect(rampFullLabel()).toBe('Deze week volle volume');
  });
});
