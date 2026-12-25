import { describe, expect, it } from 'vitest';
import { PHASE_WAVE_START } from '../../planning/programLayout';
import type { TrainingGoal } from '../../../models/goals';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../../models/training';
import type { ExerciseSetLog } from '../../../models/sessionMeasures';
import { exerciseById } from '../../../data/exercises';
import { DECLINE_QUIET_WEEKS, ankleComplaintOpen, plansHikes, balanceShort, hasMountainGoal, mountainMuscleProposal, mountainMusclesShort, mountainPickFor, MOUNTAIN_MUSCLES, muscleNoticeText, swapPreference, swapReason, swapWindow, type MuscleProposalInput } from './mountainMuscles';
import { muscleVolumeByWeek } from './muscleVolume';
import { resolveStrengthSettings, normalizeStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { addedPrescription } from '../session/addedExercises';
import type { InjuryNote } from '../../../models/injury';
import type { LeavePeriod } from '../../../models/leave';

// A hiker who only squats and bench presses for four weeks.
function log(id: string, date: string, strengthData: ExerciseSetLog[]): SessionLog {
  return { id, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData };
}
const sets = (n: number, kind?: 'warmup') => Array.from({ length: n }, () => ({ reps: 8, weightKg: 60, rir: 2, ...(kind ? { kind } : {}) }));
const squat = (n: number): ExerciseSetLog => ({ exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat', sets: sets(n) });
const calf = (n: number): ExerciseSetLog => ({ exerciseId: 'standing-calf-raise', exerciseName: 'Standing Calf Raise', sets: sets(n) });
const tib = (n: number, kind?: 'warmup'): ExerciseSetLog => ({ exerciseId: 'tibialis-raise', exerciseName: 'Tibialis Raise', sets: sets(n, kind) });
const unknown = (n: number): ExerciseSetLog => ({ exerciseId: 'mf_iets', exerciseName: 'Iets wat niemand kent', sets: sets(n) });

// One day in each of four weeks in a row.
const WEEKS = ['2026-10-07', '2026-10-14', '2026-10-21', '2026-10-28'];
const LAST = '2026-10-26';

const goal = (over: Partial<TrainingGoal> = {}): TrainingGoal => ({ id: 'g', name: 'Tocht', status: 'active', kind: 'trek_hut', requirements: [], createdAt: '', updatedAt: '', ...over }) as TrainingGoal;
const ladder = new Set(['g']);

const slot = (id: string, name: string): ExercisePrescription => ({ id, exerciseName: name, sets: 3, reps: '8-10', priority: 'core' });
const tpl = (id: string, name: string, exercises: ExercisePrescription[]): SessionTemplate => ({ id, name, type: 'strength', exercises, durationVariants: { full: 60 } } as unknown as SessionTemplate);
const lower = tpl('tpl_lower_a', 'Onderlichaam A', [slot('ex8', 'Barbell Back Squat'), slot('ex9', 'Barbell Romanian Deadlift')]);
const upper = tpl('tpl_upper_a', 'Bovenlichaam A', [slot('ex1', 'Barbell Bench Press')]);

const input = (over: Partial<MuscleProposalInput> = {}): MuscleProposalInput => ({
  on: true,
  weekStart: LAST,
  today: '2026-11-02',
  logs: WEEKS.map((d, i) => log(`l${i}`, d, [squat(4)])),
  goals: [goal()],
  milestones: ladder,
  templates: [upper, lower],
  exercisesOf: (t) => t.exercises ?? [],
  profile: { barsKg: [20] },
  ...over,
});

describe('a mountain goal', () => {
  it('a trek, mountain trek or mountaineering as main goal, or the old main goal without a kind', () => {
    expect(hasMountainGoal([goal()], ladder)).toBe(true);
    expect(hasMountainGoal([goal({ kind: 'day_hike' })], ladder)).toBe(true);
    expect(hasMountainGoal([goal({ kind: undefined })], ladder)).toBe(true);
    expect(hasMountainGoal([goal({ kind: 'run_race' })], ladder)).toBe(false);
    expect(hasMountainGoal([goal({ kind: 'stronger' })], new Set())).toBe(false);
    expect(hasMountainGoal([goal({ kind: 'mountaineering' })], new Set())).toBe(true);
    expect(hasMountainGoal([goal({ status: 'archived' })], ladder)).toBe(false);
  });
});

describe('mountain muscles below the lower limit', () => {
  it('on average below 4 hard sets per week over four weeks, the lowest first', () => {
    const short = mountainMusclesShort(input().logs, LAST);
    // The squat gives the glutes 4 per week, which is on the floor and not below it.
    expect(short.map((s) => s.muscle)).toEqual(['calves', 'tibialis']);
    expect(short[0]).toMatchObject({ avgSets: 0, weeks: 4, restLeftOut: false, unknownSets: 0 });
  });

  it('a warm-up set does not count, working sets do (isWorkSet)', () => {
    const logs = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), tib(6, 'warmup'), calf(5)]));
    expect(mountainMusclesShort(logs, LAST).map((s) => s.muscle)).toEqual(['tibialis']);
  });

  it('counts a rest week you train through, and a growing week of a beginner', () => {
    const program = { id: 'p', name: 'p', startDate: '2026-10-05', phases: [{ id: 'f', name: 'Basis', order: 1, weekCount: 8 }] };
    const logs = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), calf(3)]));
    const weeks = (p: object) => mountainMusclesShort(logs, LAST, p as never)[0];
    expect(weeks(program)).toMatchObject({ weeks: 3, restLeftOut: true });
    expect(weeks({ ...program, skippedRestWeeks: [LAST] })).toMatchObject({ weeks: 4, restLeftOut: false });
    expect(weeks({ ...program, phases: [{ ...program.phases[0], id: PHASE_WAVE_START }] })).toMatchObject({ weeks: 4, restLeftOut: false });
  });

  it('does not count a rest week in the average', () => {
    // Waves of four: the last of these weeks is the rest week.
    const program = { id: 'p', name: 'p', startDate: '2026-10-05', phases: [{ id: 'f', name: 'Basis', order: 1, weekCount: 8 }] } as never;
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4), calf(3)]));
    // Over four weeks 9 calf sets is 2.25 per week, too little.
    expect(mountainMusclesShort(logs, LAST).find((s) => s.muscle === 'calves')?.avgSets).toBe(2.25);
    // Without the rest week 9 over three weeks is 3, still too little, and the tibialis has 0.
    const rest = mountainMusclesShort(logs, LAST, program);
    expect(rest[0].weeks).toBe(3);
    expect(rest.find((s) => s.muscle === 'calves')?.avgSets).toBe(3);
    const p = mountainMuscleProposal(input({ logs, program, templates: [upper, tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex11', 'Tibialis Raise')])] }));
    const text = muscleNoticeText(p!);
    expect(text.why).toMatch(/^Je deed de laatste drie weken gemiddeld 3 sets per week voor je kuiten\. /);
    expect(text.info).toContain('Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk, daarom gaat het hier over drie weken.');
  });

  // The same weeks fall away as for balance.
  const away = (kind: LeavePeriod['kind'], startDate: string, endDate: string): LeavePeriod => ({ id: kind, kind, startDate, endDate });

  it('a week with vacation, a trek or without a gym does not count for the muscles; days off do', () => {
    // Three weeks of 5 calf sets and one week away: 3.75 over four weeks is too little, 5 over three is enough.
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4), calf(5), tib(5)]));
    expect(mountainMusclesShort(logs, LAST).map((s) => [s.muscle, s.avgSets])).toEqual([['glutes', 3], ['calves', 3.75], ['tibialis', 3.75]]);
    for (const kind of ['no_training', 'trek', 'no_gym'] as const) expect(mountainMusclesShort(logs, LAST, null, [away(kind, '2026-10-27', '2026-10-31')]), kind).toEqual([]);
    expect(mountainMusclesShort(logs, LAST, null, [away('free_days', '2026-10-27', '2026-10-28')]).map((s) => s.muscle)).toEqual(['glutes', 'calves', 'tibialis']);
    // One day of the period inside the week is enough for the week to fall away.
    expect(mountainMusclesShort(logs, LAST, null, [away('no_training', '2026-11-01', '2026-11-08')])).toEqual([]);
  });

  it('a vacation week in the window for calves: the text is about three weeks and the i says why', () => {
    // Three weeks of 2 calf sets and a week of vacation: 2 per week over three weeks, not 1.5 over four.
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4), calf(2)]));
    const withTib = tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex11', 'Tibialis Raise')]);
    const before = muscleNoticeText(mountainMuscleProposal(input({ logs, templates: [upper, withTib] }))!);
    expect(before.why).toMatch(/^Je deed de laatste vier weken gemiddeld 1,5 sets per week voor je kuiten\. /);
    const p = mountainMuscleProposal(input({ logs, templates: [upper, withTib], leave: [away('no_training', '2026-10-26', '2026-11-01')] }));
    expect(p).toMatchObject({ muscle: 'calves', weeks: 3, avgSets: 2, restLeftOut: true });
    const text = muscleNoticeText(p!);
    expect(text.why).toBe('Je deed de laatste drie weken gemiddeld 2 sets per week voor je kuiten. Sterkere kuiten kunnen helpen bij bergop en bergaf met een rugzak.');
    expect(text.info).toBe('Een set telt met hoogstens 4 herhalingen over, ook als je dat niet invulde. Meehelpen telt half of een kwart. Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk, daarom gaat het hier over drie weken. Na Liever niet blijft het acht weken stil over je kuiten.');
    // The proposal plans nothing.
    expect(p).not.toHaveProperty('date');
  });

  it('less than two weeks left because of vacation or a trek: it keeps quiet, also the proposal and Ruilen in Forge', () => {
    const trek = [away('trek', '2026-10-12', '2026-10-31')];
    // Strength only in the first week; nothing in the weeks of the trek.
    const logs = [log('l0', WEEKS[0], [squat(4)])];
    expect(mountainMusclesShort(logs, LAST, null, trek)).toEqual([]);
    expect(mountainMuscleProposal(input({ logs }))?.muscle).toBe('calves');
    expect(mountainMuscleProposal(input({ logs, leave: trek }))).toBeNull();
    const swap = { on: true, goals: [goal()], milestones: ladder, logs, today: '2026-11-02' };
    expect(swapPreference(swap)).toContain('calves');
    expect(swapPreference({ ...swap, leave: trek })).toEqual([]);
    // Exactly two weeks left: it counts again.
    const two = WEEKS.slice(0, 2).map((d, i) => log(`l${i}`, d, [squat(4)]));
    expect(mountainMusclesShort(two, LAST, null, [away('no_gym', '2026-10-19', '2026-10-31')])[0]).toMatchObject({ muscle: 'calves', weeks: 2, restLeftOut: true });
  });

  it('a week with leave in which you still did strength work counts', () => {
    // One day of vacation in a week in which you trained: the week stays.
    const oneDay = [away('no_training', '2026-10-30', '2026-10-30')];
    expect(mountainMusclesShort(input().logs, LAST, null, oneDay)[0]).toMatchObject({ muscle: 'calves', weeks: 4, restLeftOut: false });
    const three = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4)]));
    expect(mountainMusclesShort(three, LAST, null, oneDay)[0]).toMatchObject({ weeks: 3, restLeftOut: true });
    // Warm-up sets alone are no strength work.
    const warm = [...three, log('w', WEEKS[3], [tib(3, 'warmup')])];
    expect(mountainMusclesShort(warm, LAST, null, oneDay)[0]).toMatchObject({ weeks: 3 });
  });

  it('Ruilen in Forge follows: a muscle that only seemed too little through the vacation week gets no priority any more', () => {
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4), calf(5)]));
    const swap = { on: true, goals: [goal()], milestones: ladder, logs, today: '2026-11-02' };
    expect(swapPreference(swap)).toEqual(['tibialis', 'glutes', 'calves']);
    expect(swapPreference({ ...swap, leave: [away('no_training', '2026-10-26', '2026-11-01')] })).toEqual(['tibialis']);
  });

  it('a rest week and a vacation week together: both drop out', () => {
    const program = { id: 'p', name: 'p', startDate: '2026-10-05', phases: [{ id: 'f', name: 'Basis', order: 1, weekCount: 8 }] } as never;
    const logs = input().logs.filter((l) => l.completedDate !== WEEKS[2]);
    const short = mountainMusclesShort(logs, LAST, program, [away('no_training', '2026-10-19', '2026-10-25')]);
    expect(short[0]).toMatchObject({ muscle: 'calves', weeks: 2, restLeftOut: true });
  });

  it('says nothing without strength work or with too few weeks', () => {
    expect(mountainMusclesShort([], LAST)).toEqual([]);
    const program = { id: 'p', name: 'p', startDate: '2026-10-26', phases: [{ id: 'f', name: 'Basis', weekCount: 8, focus: '' }] } as never;
    expect(mountainMusclesShort(input().logs, LAST, program)).toEqual([]);
  });

  it('honestly counts sets that could not be linked apart', () => {
    const logs = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), unknown(2)]));
    expect(mountainMusclesShort(logs, LAST)[0].unknownSets).toBe(8);
  });
});

describe('the proposal in the week review', () => {
  it('one exercise for the lowest muscle, in the strength training with the most leg work', () => {
    const p = mountainMuscleProposal(input());
    expect(p).toMatchObject({ muscle: 'calves', templateId: 'tpl_lower_a', templateName: 'Onderlichaam A', sets: 3 });
    expect(exerciseById(p!.exerciseId)!.primary).toContain('calves');
    const text = muscleNoticeText(p!);
    expect(text.why).toBe('Je deed de laatste vier weken geen sets voor je kuiten. Sterkere kuiten kunnen helpen bij bergop en bergaf met een rugzak.');
    expect(text.where).toBe('Erbij in Onderlichaam A');
    expect(text.how).toMatch(/3 sets van \d+ tot \d+ herhalingen\.$/);
    expect(Object.values(text).join(' ')).not.toMatch(/voorkomt|voorkomen|harde set|[–—]/i);
    expect(text.info).not.toMatch(/gekoppeld/);
  });

  it('names sets that could not be linked', () => {
    const p = mountainMuscleProposal(input({ logs: WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), unknown(1)])) }));
    const text = muscleNoticeText(p!);
    expect(text.unknown).toBe('4 sets tellen hier niet mee: ze konden niet aan een oefening gekoppeld worden.');
    // On the screen and not only behind the i.
    expect(text.info).not.toMatch(/gekoppeld/);
  });

  it('if the muscle is already in the plan, then the next; if everything is in it, then nothing', () => {
    const withCalf = tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex10', 'Standing Calf Raise')]);
    expect(mountainMuscleProposal(input({ templates: [upper, withCalf] }))?.muscle).toBe('tibialis');
    const all = tpl('tpl_lower_a', 'Onderlichaam A', [...withCalf.exercises!, slot('ex11', 'Tibialis Raise')]);
    // With all three muscles in the plan balance is due, and with that in it too nothing.
    expect(mountainMuscleProposal(input({ templates: [upper, all] }))?.muscle).toBe('balance');
    expect(mountainMuscleProposal(input({ templates: [upper, all], balance: false }))).toBeNull();
    const withBalance = tpl('tpl_lower_a', 'Onderlichaam A', [...all.exercises!, slot('ex12', 'Single Leg Stance')]);
    expect(mountainMuscleProposal(input({ templates: [upper, withBalance] }))).toBeNull();
  });

  it('not without a mountain goal, not with the setting off, not without a strength training', () => {
    expect(mountainMuscleProposal(input({ goals: [goal({ kind: 'run_race' })] }))).toBeNull();
    expect(mountainMuscleProposal(input({ on: false }))).toBeNull();
    expect(mountainMuscleProposal(input({ templates: [] }))).toBeNull();
  });

  it('Eigen gewicht (without a gym) never gets the exercise, not even with the most leg work', () => {
    const bodyweight = tpl('tpl_bodyweight', 'Eigen gewicht', [slot('bw1', 'Eccentric Squat'), slot('bw2', 'Reverse Lunge')]);
    expect(mountainMuscleProposal(input({ templates: [upper, lower, bodyweight] }))?.templateId).toBe('tpl_lower_a');
    expect(mountainMuscleProposal(input({ templates: [bodyweight] }))).toBeNull();
  });

  it('after Liever niet quiet for eight weeks for that muscle, counted from this week', () => {
    const p = mountainMuscleProposal(input({ declined: [{ muscle: 'calves', weekStart: '2026-10-19' }] }));
    expect(p?.muscle).toBe('tibialis');
    expect(mountainMuscleProposal(input({ declined: [{ muscle: 'calves', weekStart: '2026-08-03' }] }))?.muscle).toBe('calves');
    // Liever niet said this week also silences an old review.
    expect(mountainMuscleProposal(input({ weekStart: '2026-10-12', declined: [{ muscle: 'calves', weekStart: '2026-11-02' }] }))?.muscle).toBe('tibialis');
    expect(mountainMuscleProposal(input({ today: '2026-12-28', declined: [{ muscle: 'calves', weekStart: '2026-11-02' }] }))?.muscle).toBe('calves');
  });

  it('into the whole body training when that is the strength training you have planned', () => {
    const whole = tpl('tpl_full_body', 'Full body', [slot('ex8', 'Barbell Back Squat')]);
    const row = (templateId: string) => ({ id: templateId, templateId, scheduledDate: '2026-11-04', weekStartDate: LAST, status: 'planned' }) as NonNullable<MuscleProposalInput['planned']>[number];
    expect(mountainMuscleProposal(input({ templates: [upper, lower, whole] }))?.templateId).toBe('tpl_lower_a');
    // The question about a second leg moment comes first; without it the muscle goes where you train.
    const quietLegs = [{ muscle: 'legs' as const, weekStart: LAST }];
    expect(mountainMuscleProposal(input({ templates: [upper, lower, whole], planned: [row('tpl_full_body')], declined: quietLegs as never }))?.templateId).toBe('tpl_full_body');
  });

  it('no proposal when there is no room left in that training', () => {
    expect(mountainMuscleProposal(input({ canAdd: () => false }))).toBeNull();
    expect(mountainMuscleProposal(input({ canAdd: (id) => id === 'tpl_lower_a' }))?.templateId).toBe('tpl_lower_a');
  });

  it('a tibialis notice speaks in the singular', () => {
    const withCalf = tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex10', 'Standing Calf Raise')]);
    const p = mountainMuscleProposal(input({ templates: [upper, withCalf] }))!;
    expect(muscleNoticeText(p).why).toMatch(/voor je scheenspier\. Een sterkere scheenspier kan helpen bij lange afdalingen\.$/);
  });
});

describe('swapping with priority', () => {
  it('only with a mountain goal and with the setting on, over the four whole weeks before this week', () => {
    const base = { on: true, goals: [goal()], milestones: ladder, logs: input().logs, today: '2026-11-04' };
    expect(swapPreference(base)).toEqual(['calves', 'tibialis']);
    expect(swapPreference({ ...base, on: false })).toEqual([]);
    expect(swapPreference({ ...base, goals: [goal({ kind: 'run_race' })] })).toEqual([]);
  });

  it('a short reason with an exercise that serves such a muscle', () => {
    // In the step-up the calves only help lightly (0.25), which does not serve them.
    expect(swapReason(exerciseById('step-up')!, ['calves'])).toBeUndefined();
    expect(swapReason(exerciseById('seated-calf-raise')!, ['calves'])).toBe('Ook voor je kuiten, die kregen weinig de laatste vier weken.');
    expect(swapReason(exerciseById('back-squat')!, ['calves'])).toBeUndefined();
    expect(swapReason(exerciseById('step-up')!, [])).toBeUndefined();
    // The real number of weeks that counted, not always four.
    expect(swapReason(exerciseById('seated-calf-raise')!, ['calves'], 3)).toBe('Ook voor je kuiten, die kregen weinig de laatste drie weken.');
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4)]));
    expect(swapWindow({ on: true, goals: [goal()], milestones: ladder, logs, today: '2026-11-02', leave: [{ id: 'v', kind: 'no_training', startDate: '2026-10-26', endDate: '2026-11-01' }] })).toMatchObject({ weeks: 3 });
  });
});

describe('ankle and balance', () => {
  const stance = (n: number): ExerciseSetLog => ({ exerciseId: 'single-leg-stance', exerciseName: 'Single Leg Stance', sets: Array.from({ length: n }, () => ({ reps: 1, seconds: 30 })) });
  // The three muscles are in the plan, so only balance can be due.
  const full = tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex10', 'Standing Calf Raise'), slot('ex11', 'Tibialis Raise')]);
  const base = (over: Partial<MuscleProposalInput> = {}) => input({ templates: [upper, full], ...over });
  const pain = (bodyPart: string, over: Partial<InjuryNote> = {}): InjuryNote => ({ id: 'i', date: '2026-10-30', bodyPart, severity: 'licht', kind: 'pijn', ...over });
  const away = (kind: LeavePeriod['kind'], startDate: string, endDate: string): LeavePeriod => ({ id: kind, kind, startDate, endDate });

  it('four weeks nothing on one leg: a proposal to stand on one leg, in the training with the most leg work', () => {
    const p = mountainMuscleProposal(base());
    expect(p).toMatchObject({ muscle: 'balance', exerciseId: 'single-leg-stance', templateId: 'tpl_lower_a', sets: 3, avgSets: 0, weeks: 4 });
    const text = muscleNoticeText(p!);
    expect(text.why).toBe('Je deed de laatste vier weken geen evenwichtsoefening. Evenwichtsoefeningen kunnen je enkels helpen op ongelijke paden en bij afdalen.');
    // The notice has the Dutch name; the exercise itself stays Single Leg Stance.
    expect(text.name).toBe('Op één been staan');
    expect(text.where).toBe('Erbij in Onderlichaam A');
    expect(text.how).toBe('Sta op één been tot je gaat wiebelen, dan op het andere been. Drie keer per been.');
    expect(p!.exerciseName).toBe('Single Leg Stance');
    expect(Object.values(text).join(' ')).not.toMatch(/minuten|voorkomt|voorkomen|werk op één been|zo lang je stil|[–—]/);
  });

  it('the muscles go first: with calves and balance both too little the calf comes first', () => {
    expect(mountainMuscleProposal(input())?.muscle).toBe('calves');
  });

  it('working sets on one leg count, warm-ups do not; from 2 per week no proposal', () => {
    const logs = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), stance(2)]));
    expect(balanceShort(logs, LAST)).toBeNull();
    const one = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), stance(1)]));
    expect(balanceShort(one, LAST)).toMatchObject({ muscle: 'balance', avgSets: 1 });
    expect(muscleNoticeText(mountainMuscleProposal(base({ logs: one }))!).why).toMatch(/^Je deed de laatste vier weken gemiddeld 1 set per week met een evenwichtsoefening\. /);
    const warm = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), { ...stance(3), sets: stance(3).sets.map((x) => ({ ...x, kind: 'warmup' as const })) }]));
    expect(balanceShort(warm, LAST)?.avgSets).toBe(0);
  });

  it('balance is not a hard set for a muscle and gives no reason with Ruilen', () => {
    const logs = WEEKS.map((d, i) => log(`l${i}`, d, [squat(4), stance(6)]));
    expect(muscleVolumeByWeek(logs)[0].sets.calves).toBe(0);
    expect(mountainMusclesShort(logs, LAST).map((s) => s.muscle)).toEqual(['calves', 'tibialis']);
    expect(swapReason(exerciseById('single-leg-stance')!, ['calves'])).toBeUndefined();
  });

  it('never picks a balance exercise for a muscle, and a balance exercise in the plan does not count as calf work', () => {
    const withStance = tpl('tpl_lower_a', 'Onderlichaam A', [...lower.exercises!, slot('ex12', 'Single Leg Stance')]);
    const p = mountainMuscleProposal(input({ templates: [upper, withStance] }));
    expect(p?.muscle).toBe('calves');
    expect(exerciseById(p!.exerciseId)!.pattern).not.toBe('balance');
  });

  it('Spieren voor de berg off, or only Enkel en evenwicht off', () => {
    expect(mountainMuscleProposal(base({ on: false }))).toBeNull();
    expect(mountainMuscleProposal(base({ balance: false }))).toBeNull();
  });

  it('no goal or no mountain goal: nothing', () => {
    expect(mountainMuscleProposal(base({ goals: [] }))).toBeNull();
    expect(mountainMuscleProposal(base({ goals: [goal({ kind: 'run_race' })] }))).toBeNull();
  });

  it('a week with vacation, a trek or without a gym does not count; days off do', () => {
    // Three weeks of balance and one week away: without that week it is above the floor.
    const logs = WEEKS.slice(0, 3).map((d, i) => log(`l${i}`, d, [squat(4), stance(2)]));
    expect(balanceShort(logs, LAST)?.avgSets).toBe(1.5);
    for (const kind of ['no_training', 'trek', 'no_gym'] as const) expect(balanceShort(logs, LAST, null, [away(kind, '2026-10-27', '2026-10-31')]), kind).toBeNull();
    expect(balanceShort(logs, LAST, null, [away('free_days', '2026-10-27', '2026-10-28')])?.avgSets).toBe(1.5);
    expect(balanceShort([logs[0]], LAST, null, [away('trek', '2026-10-12', '2026-10-31')])).toBeNull();
    // A trek in weeks in which you did strength after all: those weeks count.
    expect(balanceShort(logs, LAST, null, [away('trek', '2026-10-05', '2026-10-25')])?.avgSets).toBe(1.5);
    const p = mountainMuscleProposal(base({ logs: input().logs.slice(0, 3), leave: [away('trek', '2026-10-27', '2026-10-31')] }));
    const text = muscleNoticeText(p!);
    expect(text.why).toMatch(/^Je deed de laatste drie weken geen evenwichtsoefening\. /);
    expect(text.info).toContain('Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk, daarom gaat het hier over drie weken.');
    // The proposal plans nothing; it only names a training.
    expect(p).not.toHaveProperty('date');
  });

  it('an open pain complaint at an ankle or foot: no proposal; muscle soreness, stiffness, a resolved complaint or a knee does give one', () => {
    expect(mountainMuscleProposal(base({ injuries: [pain('Enkel links')] }))).toBeNull();
    expect(mountainMuscleProposal(base({ injuries: [pain('Voet rechts', { severity: 'ernstig' })] }))).toBeNull();
    expect(mountainMuscleProposal(base({ injuries: [pain('Enkel links', { resolvedDate: '2026-11-01' })] }))?.muscle).toBe('balance');
    expect(mountainMuscleProposal(base({ injuries: [pain('Enkel links', { kind: 'stijf' })] }))?.muscle).toBe('balance');
    expect(mountainMuscleProposal(base({ injuries: [pain('Knie links')] }))?.muscle).toBe('balance');
    expect(ankleComplaintOpen(undefined, '2026-11-02')).toBe(false);
    // A word that contains 'voet' is no foot complaint.
    expect(mountainMuscleProposal(base({ injuries: [pain('Voetbalknie')] }))?.muscle).toBe('balance');
    expect(mountainMuscleProposal(base({ injuries: [pain('Linker voet')] }))).toBeNull();
    // An ankle complaint silences only the balance row, not the muscles.
    expect(mountainMuscleProposal(input({ injuries: [pain('Enkel links')] }))?.muscle).toBe('calves');
  });

  it('after Liever niet quiet for eight weeks, apart from the muscles', () => {
    expect(mountainMuscleProposal(base({ declined: [{ muscle: 'balance', weekStart: '2026-10-26' }] }))).toBeNull();
    expect(mountainMuscleProposal(base({ declined: [{ muscle: 'calves', weekStart: '2026-10-26' }] }))?.muscle).toBe('balance');
  });

  it('an old back-up without the field reads as on; something odd is left out', () => {
    expect(resolveStrengthSettings(undefined).mountainBalance).toBe(true);
    expect(resolveStrengthSettings({ mountainMuscles: true } as never).mountainBalance).toBe(true);
    expect(normalizeStrengthSettings({ mountainBalance: 'ja' })?.mountainBalance).toBeUndefined();
    expect(resolveStrengthSettings(normalizeStrengthSettings({ mountainBalance: false })).mountainBalance).toBe(false);
  });

  it('the added exercise: three sets; Forge plans a hold in seconds', () => {
    expect(addedPrescription(exerciseById('single-leg-stance')!)).toEqual({ sets: 3, reps: '4-6' });
    expect(exerciseById('single-leg-stance')!.measure).toBe('hold');
    expect(exerciseById('star-excursion-reach')!.measure).toBeUndefined();
  });
});

// Made by hand, so every row and every number is fixed.
describe('the words of the proposal', () => {
  const make = (over: Partial<Parameters<typeof muscleNoticeText>[0]>) => muscleNoticeText({
    muscle: 'calves', avgSets: 0, weeks: 4, restLeftOut: false, unknownSets: 0,
    templateId: 't', templateName: 'Benen B', exerciseId: 'bodyweight-calf-raise', exerciseName: 'Bodyweight Calf Raise', sets: 3, reps: '10-15', ...over,
  });

  it('each of the four rows: the fact, what it can help, and what counts behind the i', () => {
    expect(make({}).why).toBe('Je deed de laatste vier weken geen sets voor je kuiten. Sterkere kuiten kunnen helpen bij bergop en bergaf met een rugzak.');
    expect(make({ muscle: 'tibialis', exerciseId: 'tibialis-raise', reps: '15-20' }).why).toBe('Je deed de laatste vier weken geen sets voor je scheenspier. Een sterkere scheenspier kan helpen bij lange afdalingen.');
    expect(make({ muscle: 'glutes', exerciseId: 'glute-bridge', reps: '10-12' }).why).toBe('Je deed de laatste vier weken geen sets voor je bilspieren. Sterkere bilspieren kunnen helpen bij klimmen met een rugzak.');
    expect(make({ muscle: 'balance', exerciseId: 'single-leg-stance', reps: '4-6' }).why).toBe('Je deed de laatste vier weken geen evenwichtsoefening. Evenwichtsoefeningen kunnen je enkels helpen op ongelijke paden en bij afdalen.');
    // The same weeks fall away in every row.
    for (const muscle of ['calves', 'tibialis', 'glutes'] as const) expect(make({ muscle }).info).toContain('Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk.');
    expect(make({ muscle: 'balance', exerciseId: 'single-leg-stance' }).info).toBe('Elke werkset van een evenwichtsoefening telt, opwarmen niet. Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk. Na Liever niet blijft het acht weken stil over je evenwicht.');
    expect(make({ muscle: 'glutes', exerciseId: 'glute-bridge' }).info).toBe('Een set telt met hoogstens 4 herhalingen over, ook als je dat niet invulde. Meehelpen telt half of een kwart. Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk. Na Liever niet blijft het acht weken stil over je bilspieren.');
    // The i stays short.
    const words = (t: string) => t.split(/\s+/).length;
    for (const muscle of ['calves', 'tibialis', 'glutes', 'balance'] as const) {
      expect(words(make({ muscle }).info), muscle).toBeLessThanOrEqual(48);
      expect(words(make({ muscle, weeks: 3, restLeftOut: true }).info), muscle).toBeLessThanOrEqual(55);
    }
    // That a set without RIR counts and a helper counts half is said only for a muscle, not for balance.
    expect(make({ muscle: 'balance', exerciseId: 'single-leg-stance' }).info).not.toMatch(/half|invulde/);
  });

  it('average 0, 1 and a fraction', () => {
    expect(make({ avgSets: 1 }).why).toMatch(/^Je deed de laatste vier weken gemiddeld 1 set per week voor je kuiten\. /);
    expect(make({ avgSets: 1.5 }).why).toMatch(/^Je deed de laatste vier weken gemiddeld 1,5 sets per week voor je kuiten\. /);
    expect(make({ muscle: 'balance', exerciseId: 'single-leg-stance', avgSets: 1.5 }).why).toMatch(/^Je deed de laatste vier weken gemiddeld 1,5 sets per week met een evenwichtsoefening\. /);
    expect(make({ avgSets: 0.04 }).why).toMatch(/geen sets voor je kuiten/);
  });

  it('four weeks against three weeks with a dropped week', () => {
    expect(make({}).why).toContain('de laatste vier weken');
    const three = make({ weeks: 3, restLeftOut: true });
    expect(three.why).toContain('de laatste drie weken');
    // On the screen only the weeks; what did not count stands behind the i.
    expect(three.why).not.toMatch(/zonder|rustweek|vakantie/);
    expect(three.info).toContain('Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk, daarom gaat het hier over drie weken.');
    expect(make({ weeks: 2, restLeftOut: true }).why).toContain('de laatste twee weken');
  });

  it('with a guide the first line and the dose, without a guide only the dose; a hold in ordinary words', () => {
    expect(make({}).how).toBe('Voorvoet op een trede, kom hoog op je tenen. 3 sets van 10 tot 15 herhalingen.');
    // An exercise without a guide shows the dose.
    expect(make({ muscle: 'glutes', exerciseId: 'dumbbell-frog-pump', exerciseName: 'Dumbbell Frog Pump', reps: '10-12' }).how).toBe('Voetzolen tegen elkaar, knieën open, heupen omhoog. 3 sets van 10 tot 12 herhalingen.');
    expect(make({ muscle: 'glutes', exerciseId: 'lateral-band-walk', exerciseName: 'Banded Lateral Walk', reps: '10-12' }).how).toBe('Band boven je knieën, zak iets door, stap opzij. 3 sets van 10 tot 12 herhalingen.');
    expect(exerciseById('machine-torso-rotation')?.guide).toBeUndefined();
    expect(make({ muscle: 'glutes', exerciseId: 'machine-torso-rotation', exerciseName: 'Machine Torso Rotation', reps: '10-12' }).how).toBe('3 sets van 10 tot 12 herhalingen.');
    expect(make({ muscle: 'glutes', exerciseId: 'bestaat-niet', exerciseName: 'Eigen oefening', reps: '10-12' }).how).toBe('3 sets van 10 tot 12 herhalingen.');
    expect(make({ muscle: 'balance', exerciseId: 'single-leg-stance', exerciseName: 'Single Leg Stance', reps: '4-6' }).how).toBe('Sta op één been tot je gaat wiebelen, dan op het andere been. Drie keer per been.');
  });

  it('the title, where it goes, what Akkoord does and the text after Akkoord', () => {
    const t = make({ muscle: 'balance', exerciseId: 'single-leg-stance', exerciseName: 'Single Leg Stance' });
    expect(t.name).toBe('Op één been staan');
    expect(t.where).toBe('Erbij in Benen B');
    expect(t.after).toBe('Eerst een voorstel, pas na Akkoord verandert er iets. Daarna is hij vanaf je volgende keer de laatste oefening in Benen B. Weghalen kan in het blad van de oefening.');
    expect(t.forgeName).toBe('In Forge heet hij Single Leg Stance.');
    expect(t.done).toBe('Vanaf je volgende keer is Op één been staan de laatste oefening in Benen B. In Forge heet hij Single Leg Stance.');
    // A name with brackets comes last in the sentence.
    const heavy = make({ muscle: 'tibialis', exerciseId: 'tibialis-raise', exerciseName: 'Tibialis Raise', templateName: 'Benen A (zwaar)', reps: '15-20' });
    expect(heavy.name).toBe('Tenen optrekken tegen de muur');
    expect(heavy.where).toBe('Erbij in Benen A (zwaar)');
    expect(heavy.after).toMatch(/de laatste oefening in Benen A \(zwaar\)\. Weghalen/);
    expect(heavy.done).toBe('Vanaf je volgende keer is Tenen optrekken tegen de muur de laatste oefening in Benen A (zwaar). In Forge heet hij Tibialis Raise.');
    // With the same name in Forge there is no sentence about the name.
    const same = make({ exerciseId: 'bestaat-niet', exerciseName: 'Eigen oefening' });
    expect(same.forgeName).toBeUndefined();
    expect(same.done).toBe('Vanaf je volgende keer is Eigen oefening de laatste oefening in Benen B.');
  });

  it('no dashes, no "voorkomt", no hard sets in the text', () => {
    for (const muscle of ['calves', 'tibialis', 'glutes', 'balance'] as const) {
      expect(Object.values(make({ muscle, unknownSets: 2 })).join(' ')).not.toMatch(/[–—]|voorkom|harde set/i);
    }
  });
});

describe('the name in the proposal', () => {
  it('every candidate for calves, shin muscle and glutes, and the balance exercise, has a Dutch name', async () => {
    const { EXERCISES } = await import('../../../data/exercises');
    const { dutchExerciseAlias } = await import('../exercises/exerciseNames');
    const candidates = EXERCISES.filter((e) => ['calves', 'tibialis', 'glutes'].some((m) => e.primary.includes(m as never)) && e.pattern !== 'balance').map((e) => e.id);
    expect(candidates.length).toBeGreaterThan(30);
    for (const id of [...candidates, 'single-leg-stance']) expect(dutchExerciseAlias(id), id).toBeDefined();
  });
});

describe('edges of the words', () => {
  const make = (over: Partial<Parameters<typeof muscleNoticeText>[0]>) => muscleNoticeText({
    muscle: 'glutes', avgSets: 0, weeks: 4, restLeftOut: false, unknownSets: 0,
    templateId: 't', templateName: 'Benen B', exerciseId: 'glute-bridge', exerciseName: 'Glute Bridge', sets: 3, reps: '10-12', ...over,
  });

  it('an exercise per side gets "per been"', () => {
    expect(exerciseById('pistol-squat')?.perSide).toBe(true);
    expect(make({ exerciseId: 'pistol-squat', exerciseName: 'Pistol Squat' }).how).toMatch(/3 sets van 10 tot 12 herhalingen per been\.$/);
    expect(make({}).how).not.toMatch(/per been/);
  });

  it('per been on: every exercise on one leg or alternating; off: on two legs', () => {
    const ONE_LEG = ['single-leg-calf-raise', 'bulgarian-split-squat', 'split-squat', 'walking-lunge', 'reverse-lunge', 'step-up', 'step-up-pack', 'step-down', 'step-down-pack', 'single-leg-rdl'];
    for (const id of ONE_LEG) {
      expect(exerciseById(id)?.perSide, id).toBe(true);
      expect(make({ exerciseId: id, exerciseName: exerciseById(id)!.name }).how, id).toMatch(/herhalingen per been\.$/);
    }
    expect(make({ muscle: 'calves', exerciseId: 'single-leg-calf-raise', exerciseName: 'Single Leg Calf Raise', reps: '10-15' }).how).toMatch(/ 3 sets van 10 tot 15 herhalingen per been\.$/);
    for (const id of ['bodyweight-calf-raise', 'standing-calf-raise', 'tibialis-raise', 'glute-bridge', 'hip-thrust', 'back-squat', 'lateral-band-walk', 'leg-press']) {
      expect(exerciseById(id)?.perSide, id).toBeUndefined();
      expect(make({ exerciseId: id, exerciseName: exerciseById(id)!.name }).how, id).not.toMatch(/per been/);
    }
  });

  it('per been is only text: the prescription of the addition and the counting of sets stay equal', () => {
    // Forge plans the same three sets in the same range, and a set counts once, not per leg.
    expect(addedPrescription(exerciseById('single-leg-calf-raise')!)).toEqual({ sets: 3, reps: '10-15' });
    expect(addedPrescription(exerciseById('step-up')!)).toEqual({ sets: 3, reps: '10-12' });
    const logs = [log('l', '2026-10-28', [{ exerciseId: 'single-leg-calf-raise', exerciseName: 'Single Leg Calf Raise', sets: sets(3) }])];
    expect(muscleVolumeByWeek(logs)[0].sets.calves).toBe(3);
  });

  it('one set that could not be linked: singular, and without such sets no sentence', () => {
    expect(make({ unknownSets: 1 }).unknown).toBe('1 set telt hier niet mee: hij kon niet aan een oefening gekoppeld worden.');
    expect(make({}).unknown).toBeUndefined();
  });

  it('Liever niet: exactly eight weeks quiet, as the i says', () => {
    expect(DECLINE_QUIET_WEEKS).toBe(8);
    expect(make({}).info).toContain('acht weken stil');
    const declined = [{ muscle: 'calves' as const, weekStart: '2026-11-02' }];
    // The last silent week; the week after it may be proposed again.
    expect(mountainMuscleProposal(input({ today: '2026-12-21', declined }))?.muscle).toBe('tibialis');
    expect(mountainMuscleProposal(input({ today: '2026-12-28', declined }))?.muscle).toBe('calves');
  });
});

describe('Spieren voor de berg picks no ladder exercise', () => {
  it('also when everything before is already in the training: never a step of a ladder, and so never the start dose 3 times 5', () => {
    for (const muscle of MOUNTAIN_MUSCLES) {
      const taken = new Set<string>();
      for (let pick = mountainPickFor(muscle, taken, { barsKg: [20] }); pick; pick = mountainPickFor(muscle, taken, { barsKg: [20] })) {
        expect(pick.ladder, `${muscle}: ${pick.id}`).toBeUndefined();
        taken.add(pick.id);
      }
      expect(taken.size).toBeGreaterThan(0);
    }
    // The one-leg squat has the glutes as a main muscle, so without the rule it would be a candidate.
    expect(exerciseById('assisted-pistol-squat')?.primary).toContain('glutes');
  });

  it('a shortage in glutes gives a range, not a ladder step', () => {
    const bench = (id: string, date: string): SessionLog => log(id, date, [{ exerciseId: 'bench-press', exerciseName: 'Barbell Bench Press', sets: sets(4) }]);
    const legs = tpl('tpl_lower_a', 'Onderlichaam A', [slot('c1', 'Standing Calf Raise'), slot('t1', 'Tibialis Raise')]);
    const p = mountainMuscleProposal(input({ logs: WEEKS.map((d, i) => bench(`b${i}`, d)), templates: [upper, legs] }));
    expect(p?.muscle).toBe('glutes');
    expect(exerciseById(p!.exerciseId)?.ladder).toBeUndefined();
    expect(p?.reps).not.toBe('5');
  });
});

describe('plansHikes: a goal without a kind is the old trek', () => {
  const goal = (over: Partial<TrainingGoal>): TrainingGoal => ({ id: 'g', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', ...over } as unknown as TrainingGoal);
  it('main goal or running goal without a kind: mountain treks; a running goal without a main goal does not', () => {
    expect(plansHikes([goal({})], new Set(['g']))).toBe(true);
    expect(plansHikes([goal({})], new Set())).toBe(true);
    expect(plansHikes([goal({ kind: 'run_race' })], new Set())).toBe(false);
    expect(plansHikes([], new Set())).toBe(true);
  });
});
