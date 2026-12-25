// The old shortening (capSlots) next to the new one (trimByBudget), on golden A to E, three made-up persons and a
// made-up uneven week. The week always comes through forgeSlotsFor. The comparison is in a snapshot, so every shift
// is visible in a review.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import type { PlannedSession, SessionLog, SessionTemplate, SetTarget } from '../../../models/training';
import type { TrainingGoal } from '../../../models/goals';
import { addDays } from '../../../utils/dates';
import { doneThisWeek, plannedThisWeek, shadowLine, shadowSession, shadowWeek, slotsLine, weekSlots, weekSoFarFor, type ShadowDay, type WeekShadow } from './budgetShadow';
import { forgeSlotsFor } from '../session/forgeSlots';
import { capForTemplate, prescribedSets, resolveTimeCap, setsOf } from '../session/forgeTimeCap';
import { referenceTargets, sessionValue, slotValue, weekValue } from '../muscles/muscleBudget';
import type { ProgramExercise, StoredStrengthProgram } from './strengthProgramStore';

const { templates } = buildDefaultProgramData();
const tpl = (id: string): SessionTemplate => templates.find((t) => t.id === id)!;

const sets = (n: number, low: number, high: number, rir = 2): SetTarget[] => Array.from({ length: n }, () => ({ repsLow: low, repsHigh: high, rir }));
const pe = (name: string, n: number, low = 8, high = 10): ProgramExercise => ({ name, sets: sets(n, low, high) });

// What every shadow has to live up to, for every session.
function holds(w: WeekShadow, days: readonly ShadowDay[], model: Parameters<typeof forgeSlotsFor>[1]): void {
  const slots = weekSlots(days, model);
  w.sessions.forEach((s, k) => {
    expect(s.before).toBe(setsOf(slots[k]));
    // The new shortening meets the limit, or says that it cannot.
    if (Number.isFinite(s.maxSets)) expect(s.newSets).toBe(Math.max(s.maxSets, s.newSets - s.over));
    if (s.over > 0) expect(s.limit).toBe('grens_niet_haalbaar');
    // The core keeps at least 2 sets (or what it had).
    for (const core of slots[k].filter((x) => x.priority === 'core')) {
      const kept = s.newSlots.find((x) => x.id === core.id);
      expect(kept ? prescribedSets(kept) : 0).toBeGreaterThanOrEqual(Math.min(2, prescribedSets(core)));
    }
    // Without a limit nothing changes.
    if (!Number.isFinite(s.maxSets) || s.before <= s.maxSets) {
      expect(s.diffs).toEqual([]);
      expect(s.oldSets).toBe(s.before);
      expect(s.newSets).toBe(s.before);
    }
    for (const d of s.diffs) expect(d.old).not.toBe(d.new);
  });
  // Filling up: never on the core, at most 3 muscles per day.
  w.fill.forEach((f, k) => {
    expect(new Set(f.steps.map((x) => x.muscle)).size).toBeLessThanOrEqual(3);
    for (const core of slots[k].filter((x) => x.priority === 'core')) expect(f.added.find((x) => x.id === core.id)).toBeUndefined();
  });
}

const report = (w: WeekShadow): string[] => [
  `week: ${MUSCLE_GROUPS.filter((m) => w.planned[m] > 0).map((m) => `${m} ${w.planned[m]}`).join(', ')}`,
  ...w.sessions.flatMap((s) => [shadowLine(s), `  oud: ${slotsLine(s.oldSlots)}`, `  nieuw: ${slotsLine(s.newSlots)}`]),
  ...w.fill.map((f, k) => `aanvullen ${w.sessions[k].templateId}: ${f.steps.map((x) => `${x.id} +${x.sets} ${x.muscle} (${x.reason})`).join(', ') || 'niets'}${f.short.length > 0 ? `; tekort ${f.short.join(', ')}` : ''}`),
];

describe('the made-up lopsided week: upper, upper, lower, no arms, no time limit', () => {
  // An imported program with two cycles. The back far above 10, the chest about half, side delts and calves nothing.
  // One name is on day 2 twice (id with -2), and day 3 has an exercise the list does not know.
  const program: StoredStrengthProgram = {
    name: 'Nagemaakt drie dagen',
    startMonday: '2026-11-30',
    cycleCount: 2,
    importedOn: '2026-11-30',
    days: [
      {
        templateId: 'tpl_upper_a',
        name: 'Boven 1',
        cycles: [
          [pe('Barbell Bench Press', 3, 5, 8), pe('Bent-Over Underhand Grip Barbell Row', 4), pe('Underhand Grip Cable Lat Pulldown', 4), pe('Seated Cable Row', 3), pe('Cable Face Pull', 3, 12, 15)],
          [pe('Barbell Bench Press', 3, 4, 6), pe('Bent-Over Underhand Grip Barbell Row', 4), pe('Chin-Up', 4, 6, 8), pe('Seated Cable Row', 3), pe('Cable Face Pull', 3, 12, 15)],
        ],
      },
      {
        templateId: 'tpl_upper_b',
        name: 'Boven 2',
        cycles: [[pe('Chin-Up', 4, 6, 8), pe('Chest-Supported Dumbbell Row', 4), pe('Single Arm Dumbbell Row', 3), pe('45° Incline Dumbbell Press', 3), pe('Single Arm Dumbbell Row', 2, 12, 15)], []],
      },
      {
        templateId: 'tpl_lower_a',
        name: 'Onder',
        cycles: [[pe('Barbell Back Squat', 4, 5, 8), pe('Barbell Romanian Deadlift', 3), pe('Pin-Loaded Leg Press', 3), pe('Nagemaakte machine zonder naam', 2)], []],
      },
    ],
  };
  const model = { program };
  const monday = '2026-11-30';
  const days: ShadowDay[] = [
    { template: tpl('tpl_upper_a'), date: monday },
    { template: tpl('tpl_upper_b'), date: addDays(monday, 2) },
    { template: tpl('tpl_lower_a'), date: addDays(monday, 4) },
  ];

  it('the week comes through toPrescriptions and forgeSlotsFor: ids mf-, a double name -2, fallback to the name', () => {
    const [a, b, c] = weekSlots(days, model);
    expect(a.map((s) => s.id)).toEqual(['mf-barbell-bench-press', 'mf-bent-over-underhand-grip-barbell-row', 'mf-underhand-grip-cable-lat-pulldown', 'mf-seated-cable-row', 'mf-cable-face-pull']);
    expect(b.map((s) => s.id)).toContain('mf-single-arm-dumbbell-row-2');
    // Never from the template: the default template has other ids (ex1, ex2, ...).
    expect(tpl('tpl_upper_a').exercises!.map((s) => s.id)).not.toContain(a[0].id);
    // An mf id is no exercise id, so the value comes from the name. An unknown name gives zeros.
    expect(slotValue(a[0]).chest).toBe(3);
    expect(slotValue(b.find((s) => s.id === 'mf-single-arm-dumbbell-row-2')!).lats).toBe(2);
    const unknown = c.find((s) => s.exerciseName === 'Nagemaakte machine zonder naam')!;
    expect(unknown.id).toBe('mf-nagemaakte-machine-zonder-naam');
    expect(Object.values(slotValue(unknown)).every((v) => v === 0)).toBe(true);
  });

  it('cycles count: the second week of the program has chin-ups instead of the pulldown, an empty cycle falls back to the first', () => {
    const next = days.map((d) => ({ ...d, date: addDays(d.date, 7) }));
    const [a, b] = weekSlots(next, model);
    expect(a.map((s) => s.id)).toContain('mf-chin-up');
    expect(a.map((s) => s.id)).not.toContain('mf-underhand-grip-cable-lat-pulldown');
    expect(b).toEqual(weekSlots(days, model)[1]);
  });

  it('is lopsided: back well above 10, chest around half, side shoulder, arms and calf low', () => {
    const w = weekValue(weekSlots(days, model));
    expect(w.lats).toBeGreaterThan(14);
    expect(w.upper_back).toBeGreaterThan(14);
    expect(w.chest).toBe(6);
    expect(w.side_delts).toBe(0);
    expect(w.calves).toBe(0);
    expect(w.triceps).toBe(3);
  });

  it('without a time limit: old and new do nothing, filling up sees the shortages', () => {
    const w = shadowWeek({ days, model });
    holds(w, days, model);
    for (const s of w.sessions) expect(s.maxSets).toBe(Infinity);
    const muscles = new Set(w.fill.flatMap((f) => f.steps.map((x) => x.muscle)));
    expect(muscles.has('calves')).toBe(true);
    expect(muscles.has('side_delts')).toBe(true);
    // Every new exercise has its own prefix, never mf-.
    for (const f of w.fill) for (const x of f.steps.filter((y) => y.isNew)) expect(x.id.startsWith('budget:')).toBe(true);
    expect(report(w)).toMatchSnapshot();
  });

  it('with a trial limit of 12 sets: the new one removes from the back (surplus), the old one by label', () => {
    const trial = days.map((d) => ({ ...d, maxSets: 12 }));
    const w = shadowWeek({ days: trial, model });
    holds(w, trial, model);
    const upper = w.sessions[0];
    expect(upper.before).toBe(17);
    expect(upper.newSets).toBe(12);
    // The old way lets the face pull (extra) go first; the new one keeps the rear delts.
    const reasons = Object.fromEntries(upper.diffs.map((d) => [d.muscle, d.reason]));
    expect(reasons.lats ?? reasons.upper_back).toBe('overschot');
    expect(report(w)).toMatchSnapshot();
  });

  it('the same input gives the same output', () => {
    const trial = days.map((d) => ({ ...d, maxSets: 10 }));
    expect(shadowWeek({ days: trial, model })).toEqual(shadowWeek({ days: trial, model }));
  });
});

describe('made-up test persons', () => {
  it('advanced: four days from an imported program, limit 60 minutes', () => {
    const heavy = (names: string[]): ProgramExercise[] => names.map((n, i) => pe(n, i < 2 ? 4 : 3));
    const program: StoredStrengthProgram = {
      name: 'Nagemaakt gevorderd',
      startMonday: '2026-11-30',
      cycleCount: 1,
      importedOn: '2026-11-30',
      days: [
        { templateId: 'tpl_upper_a', name: 'A', cycles: [heavy(['Barbell Bench Press', 'Bent-Over Underhand Grip Barbell Row', 'Barbell Overhead Press', 'Underhand Grip Cable Lat Pulldown', 'Standing Dumbbell Lateral Raise', 'Barbell Curl', 'Cable V-Bar Triceps Pushdown'])] },
        { templateId: 'tpl_lower_a', name: 'B', cycles: [heavy(['Barbell Back Squat', 'Barbell Romanian Deadlift', 'Pin-Loaded Leg Press', 'Lying Leg Curl', 'Standing Calf Raise', 'Plank'])] },
        { templateId: 'tpl_upper_b', name: 'C', cycles: [heavy(['45° Incline Dumbbell Press', 'Chin-Up', 'Seated Cable Row', 'Horizontal Cable Fly', 'Cable Face Pull', 'Hammer Curl', 'Overhead Triceps Extension'])] },
        { templateId: 'tpl_lower_b', name: 'D', cycles: [heavy(['Conventional Deadlift', 'Bulgarian Split Squat', 'Leg Extension', 'Seated Hamstring Curl', 'Barbell Hip Thrust', 'Standing Calf Raise'])] },
      ],
    };
    const model = { program };
    const days: ShadowDay[] = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'].map((id, k) => ({ template: tpl(id), date: addDays('2026-11-30', [0, 1, 3, 4][k]), cap: 60, fullMinutes: 80 }));
    const w = shadowWeek({ days, model });
    holds(w, days, model);
    for (const s of w.sessions) expect(s.templateId.startsWith('tpl_')).toBe(true);
    expect(weekSlots(days, model)[0][0].id).toBe('mf-barbell-bench-press');
    expect(report(w)).toMatchSnapshot();
  });

  it('beginner: two days from the standard template, without a program, limit 45 minutes', () => {
    const days: ShadowDay[] = [
      { template: tpl('tpl_upper_a'), date: '2026-11-30', cap: 45, fullMinutes: tpl('tpl_upper_a').durationVariants.full },
      { template: tpl('tpl_lower_a'), date: '2026-12-03', cap: 45, fullMinutes: tpl('tpl_lower_a').durationVariants.full },
    ];
    const w = shadowWeek({ days, model: undefined });
    holds(w, days, undefined);
    // Without a program forgeSlotsFor fills in the template.
    expect(weekSlots(days, undefined)[0]).toEqual(tpl('tpl_upper_a').exercises);
    expect(report(w)).toMatchSnapshot();
  });

  it('calisthenics: three times the same training with bodyweight, trial limit 12 sets', () => {
    const cali: SessionTemplate = {
      ...tpl('tpl_upper_a'),
      id: 'tpl_nagemaakt_cali',
      exercises: [
        { id: 'c1', exerciseName: 'Pull-Up', sets: 4, reps: '5-8', priority: 'core' },
        { id: 'c2', exerciseName: 'Dips', sets: 4, reps: '6-10', priority: 'core' },
        { id: 'c3', exerciseName: 'Pistol Squat', sets: 3, reps: '5', priority: 'accessory' },
        { id: 'c4', exerciseName: 'Inverted Row', sets: 3, reps: '8-12', priority: 'accessory' },
        { id: 'c5', exerciseName: 'Push-Up', sets: 3, reps: '10-15', priority: 'accessory' },
        { id: 'c6', exerciseName: 'Pike Push-Up', sets: 2, reps: '6-10', priority: 'optional' },
        { id: 'c7', exerciseName: 'Plank', sets: 2, reps: '30s', priority: 'optional' },
      ],
    };
    const days: ShadowDay[] = [0, 2, 4].map((d) => ({ template: cali, date: addDays('2026-11-30', d), maxSets: 12, fullMinutes: 50 }));
    const w = shadowWeek({ days, model: undefined, whenStuck: 'minimum' });
    holds(w, days, undefined);
    expect(sessionValue(cali.exercises!).lats).toBeGreaterThan(0);
    expect(report(w)).toMatchSnapshot();
  });
});

describe('shadowSession', () => {
  const upperA = tpl('tpl_upper_a').exercises!;

  it('at the same limit as capSlots: the old one lets the extra exercises go first, the new one keeps the arms', () => {
    const rest = weekValue([tpl('tpl_upper_b').exercises!.filter((s) => s.priority !== 'optional'), tpl('tpl_lower_a').exercises!]);
    const s = shadowSession({ templateId: 'tpl_upper_a', date: '2026-11-30', slots: upperA, fullMinutes: 69, cap: 45, weekSoFar: rest });
    expect(s.maxSets).toBe(15);
    expect(s.newSets).toBe(15);
    expect(s.oldSlots.map((x) => x.id)).not.toContain('ex6');
    const biceps = s.diffs.find((d) => d.muscle === 'biceps');
    expect(biceps && biceps.new > biceps.old).toBe(true);
    expect(biceps?.reason).toBe('tekort');
    expect(shadowLine(s)).toMatch(/^Schaduw tpl_upper_a 2026-11-30: grens 15 sets, van 23 naar oud \d+, nieuw 15; /);
  });

  it('without a limit and without a trial limit: no difference', () => {
    const s = shadowSession({ templateId: 't', date: '2026-11-30', slots: upperA, fullMinutes: 69, cap: 0, weekSoFar: referenceTargets() });
    expect(s.diffs).toEqual([]);
    expect(shadowLine(s)).toContain('grens geen');
    expect(shadowLine(s)).toContain('geen verschil per spier');
  });

  it('doneThisWeek counts the strength logs of this week up to and including the day', () => {
    const log = (id: string, date: string, name: string): SessionLog => ({
      id, templateId: 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`, variant: 'full', durationMinutes: 50, source: 'manual',
      strengthData: [{ exerciseName: name, sets: [{ reps: 8, weightKg: 40, rir: 2 }, { reps: 8, weightKg: 40, rir: 2 }] }],
    }) as SessionLog;
    const logs = [log('a', '2026-11-29', 'Barbell Bench Press'), log('b', '2026-11-30', 'Barbell Bench Press'), log('c', '2026-12-02', 'Barbell Bench Press'), log('d', '2026-12-03', 'Barbell Bench Press'), log('e', '2026-12-04', 'Barbell Bench Press')];
    expect(doneThisWeek(logs, '2026-12-03').chest).toBe(6);
    // The log of this session itself does not count.
    const own = logs.map((l) => (l.id === 'd' ? { ...l, plannedSessionId: 'ps-vandaag' } : l));
    expect(doneThisWeek(own, '2026-12-03', 'ps-vandaag').chest).toBe(4);
  });

  it('weekSoFarFor: done plus planned, so that Monday does not stand at zero', () => {
    const plan = (id: string, templateId: string, scheduledDate: string, status: PlannedSession['status'] = 'planned') => ({ id, templateId, scheduledDate, status });
    const planned = [
      // This session.
      plan('ps-ma', 'tpl_upper_a', '2026-11-30'),
      plan('ps-wo', 'tpl_lower_a', '2026-12-02'),
      plan('ps-vr', 'tpl_upper_b', '2026-12-04', 'moved'),
      plan('ps-za', 'tpl_lower_b', '2026-12-05', 'skipped'),
      plan('ps-zo', 'tpl_easy_run', '2026-12-06'),
      plan('ps-volgende', 'tpl_lower_b', '2026-12-07'),
    ];
    const all = [...templates, { id: 'tpl_easy_run', type: 'cardio' as const, exercises: [] }];
    const args = { planned, templates: all, model: undefined, date: '2026-11-30', today: '2026-11-30', logs: [] as SessionLog[], plannedSessionId: 'ps-ma' };
    const expected = weekValue([forgeSlotsFor(tpl('tpl_lower_a'), undefined, '2026-12-02'), forgeSlotsFor(tpl('tpl_upper_b'), undefined, '2026-12-04')]);
    expect(plannedThisWeek(args)).toEqual(expected);
    expect(weekSoFarFor(args)).toEqual(expected);
    expect(weekSoFarFor(args).chest).toBeGreaterThan(0);
    // A row with a log counts only as done; a missed row from before today does not count.
    const logs = [{ id: 'l', templateId: 'tpl_lower_a', type: 'strength', plannedSessionId: 'ps-wo', completedDate: '2026-11-30', completedAt: '2026-11-30T07:00:00Z', variant: 'full', durationMinutes: 50, source: 'manual', strengthData: [{ exerciseName: 'Barbell Back Squat', sets: [{ reps: 5, weightKg: 80, rir: 2 }] }] } as SessionLog];
    expect(plannedThisWeek({ ...args, logs })).toEqual(weekValue([forgeSlotsFor(tpl('tpl_upper_b'), undefined, '2026-12-04')]));
    expect(weekSoFarFor({ ...args, logs }).quadriceps).toBeGreaterThan(plannedThisWeek({ ...args, logs }).quadriceps);
    expect(plannedThisWeek({ ...args, date: '2026-12-04', today: '2026-12-03', plannedSessionId: 'ps-vr' })).toEqual(weekValue([]));
    // With a program the row comes from forgeSlotsFor and not from the template.
    const program: StoredStrengthProgram = { name: 'Nagemaakt', startMonday: '2026-11-30', cycleCount: 1, importedOn: '2026-11-30', days: [{ templateId: 'tpl_lower_a', name: 'Onder', cycles: [[pe('Standing Calf Raise', 4)]] }] };
    expect(plannedThisWeek({ ...args, model: { program } }).calves).toBeGreaterThanOrEqual(4);
  });
});

// The same setup as planGolden.test.ts, which guards the planning. Here only the first full week after the start
// counts: the strength trainings through forgeSlotsFor, with their own time limit and a trial limit of 12 sets.
describe('golden A up to E in the shadow', () => {
  const TODAY = '2026-10-26';
  const WEEK = '2026-11-02';

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    const db = await import('../../../storage/core/database');
    await db.wipeAllData();
  });
  afterEach(() => vi.useRealTimers());

  async function setup(which: 'A' | 'B' | 'C' | 'D' | 'E'): Promise<void> {
    const db = await import('../../../storage/core/database');
    const { runBootMigrations } = await import('../../../storage/core/bootMigrations');
    const { applyHorizonPlanNow, computeHorizonPlan } = await import('../../../storage/planning/horizonPlan');
    const { buildFirstPlan, defaultAnswers } = await import('../../planning/firstPlan');
    type Answers = Parameters<typeof buildFirstPlan>[0];
    const log = (id: string, daysAgo: number, over: Partial<SessionLog>): SessionLog => {
      const d = addDays(TODAY, -daysAgo);
      return { id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: d, completedAt: `${d}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...over };
    };
    const firstPlan = async (answers: Answers) => {
      const set = buildFirstPlan(answers, await db.SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
      const { marathonRaceType, marathonTargetDate, ...rest } = set.settings;
      const input = {
        title: set.title, why: 'Golden.', explanation: 'Golden.', trigger: 'goal_created' as const,
        program: set.program, goals: set.goals,
        settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
        firstPlan: { milestones: set.milestones, strategy: set.strategy, allowedDays: set.allowedDays, restDay: set.settings.restDay },
      };
      expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    };
    if (which === 'B' || which === 'C') {
      await runBootMigrations({ build: 'test-golden' });
      await firstPlan(which === 'B' ? { ...defaultAnswers('fit'), daysPerWeek: 4 } : { ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 4 });
      await db.syncProgramHorizon();
      return;
    }
    await db.seedIfEmpty();
    await runBootMigrations({ build: 'test-golden', seedProgram: true });
    if (which === 'A') {
      const main = (await db.TrainingGoalsRepo.getAll())[0];
      await db.TrainingGoalsRepo.put({ ...main, status: 'active', targetDate: '2027-07-25' } as TrainingGoal);
      const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await db.SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`).goals[0];
      await db.TrainingGoalsRepo.put({ ...race, id: 'goal-golden-10k' });
      await db.SettingsRepo.set({ restDay: 1 });
      await db.SessionLogsRepo.put(log('golden-strength', 3, { templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 55 }));
      await db.SessionLogsRepo.put(log('golden-longrun', 9, { templateId: 'tpl_long_run', type: 'hiking', sport: 'running', durationMinutes: 80, outdoorData: { source: 'manual' as const, durationMinutes: 80, distanceKm: 12, elevationGainM: 250 } }));
      await db.SessionLogsRepo.put(log('golden-hike', 16, { templateId: 'tpl_mountain_hike', type: 'hiking', sport: 'hiking', durationMinutes: 150, outdoorData: { source: 'manual' as const, durationMinutes: 150, distanceKm: 11, elevationGainM: 600, elevationLossM: 600 } }));
      await db.syncProgramHorizon();
      await db.syncProgramHorizon();
      return;
    }
    for (const g of await db.TrainingGoalsRepo.getAll()) await db.TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
    await db.SettingsRepo.set({ restDay: 1 });
    await db.SessionLogsRepo.put(log(`golden-${which.toLowerCase()}-strength`, 3, { templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 55 }));
    await db.SessionLogsRepo.put(log(`golden-${which.toLowerCase()}-run`, 5, { durationMinutes: 40 }));
    await db.syncProgramHorizon();
    if (which === 'D') await db.syncProgramHorizon();
    else {
      const input = { title: 'Golden.', why: 'Golden.', explanation: 'Golden.', trigger: 'direction_changed' as const, settings: { noGoalWaves: 'agreed' as const } };
      expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
      await db.syncProgramHorizon();
    }
  }

  async function strengthWeek(): Promise<{ days: ShadowDay[]; model: Parameters<typeof forgeSlotsFor>[1] }> {
    const db = await import('../../../storage/core/database');
    const settings = await db.SettingsRepo.get();
    const byId = new Map((await db.SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const capSetting = resolveTimeCap(settings);
    const planned = (await db.PlannedSessionsRepo.getAll())
      .filter((s) => s.scheduledDate >= WEEK && s.scheduledDate <= addDays(WEEK, 6) && s.status !== 'skipped' && byId.get(s.templateId)?.type === 'strength')
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
    const days = planned.map((s) => {
      const template = byId.get(s.templateId)!;
      return { template, date: s.scheduledDate, cap: capForTemplate(template, capSetting, 0, s.scheduledDate), fullMinutes: settings.sessionDurationEstimates?.[template.id] ?? template.durationVariants.full };
    });
    return { days, model: settings.strengthModel };
  }

  for (const which of ['A', 'B', 'C', 'D', 'E'] as const) {
    it(`${which}: the first full week, with the own limit and with a trial limit of 12 sets`, async () => {
      await setup(which);
      const { days, model } = await strengthWeek();
      expect(days.length).toBeGreaterThan(0);
      const own = shadowWeek({ days, model });
      holds(own, days, model);
      const trialDays = days.map((d) => ({ ...d, maxSets: 12 }));
      const trial = shadowWeek({ days: trialDays, model });
      holds(trial, trialDays, model);
      expect(trial.sessions.every((s) => s.newSets <= 12 || s.over > 0)).toBe(true);
      expect({ own: report(own), trial: report(trial) }).toMatchSnapshot();
    });
  }
});
