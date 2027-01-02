// Muscles for the mountain. With a mountain goal ASCEND watches the calves, the tibialis and the glutes, which an
// ordinary strength programme often skips, and as a fourth row balance exercises. When one gets too little over the
// last four weeks there is one quiet proposal to add one exercise, and nothing changes before Akkoord.

import { ONLY_BY_CHOICE } from '../../../data/exerciseFamilies';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import type { Exercise, MuscleGroup } from '../../../models/exercise';
import type { GoalKindId, TrainingGoal } from '../../../models/goals';
import type { InjuryNote } from '../../../models/injury';
import type { LeavePeriod } from '../../../models/leave';
import type { Program } from '../../../models/program';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { addedPrescription } from '../session/addedExercises';
import { goalKindOf } from '../../goals/goalLabels';
import { readGoalClosing } from '../../goals/goalClosingState';
import { mainGoal, type Ladder } from '../../goals/mainGoal';
import { steeringGoals } from '../../goals/wishGoal';
import { muscleVolumeByWeek, servesMuscle } from './muscleVolume';
import { loadMusclesOf } from '../../../data/loadMuscles';
import { exerciseKey } from '../program/strengthHistory';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import { isOpenOn, isSoreness } from '../../body/injuryKind';
import { periodsInWeek } from '../../week/leave';
import { hasRole, isGymStrengthTemplate } from '../../planning/templateRoles';
import { openRestWeek } from '../program/lightWeek';
import { noticeExerciseName } from '../exercises/exerciseNames';
import { isWorkSet } from '../session/workSets';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { secondLegMoment } from './secondLegMoment';
import { legMomentText } from '../../../text/legMoment';

export const MOUNTAIN_MUSCLES: readonly MuscleGroup[] = ['calves', 'tibialis', 'glutes'];
// The three muscles, ankle and balance, and the second leg moment (secondLegMoment.ts).
type MountainArea = MuscleGroup | 'balance' | 'legs';
// The average number of work sets per week below which balance is short. An own choice: less than one short round of
// two sets; the studies trained two to three times a week.
const BALANCE_FLOOR_SETS = 2;
// The easiest form, on one leg with open eyes. Harder goes through the explanation or through Ruilen in the family.
const BALANCE_START = 'single-leg-stance';
// In a week with such a period you do not train in Forge, so counting it would give a notice after every vacation.
// Days off do count.
const LEAVE_SKIP: ReadonlySet<LeavePeriod['kind']> = new Set(['no_training', 'trek', 'no_gym']);
// An open pain complaint in one of these places: no proposal for balance.
const BALANCE_INJURY_PARTS = ['enkel', 'voet'];
// Below this average per week it is too little to keep the level. Derived, not measured.
const MOUNTAIN_FLOOR_SETS = 4;
const MOUNTAIN_WINDOW_WEEKS = 4;
/** How long a muscle stays quiet after "Liever niet". */
export const DECLINE_QUIET_WEEKS = 8;

export const MOUNTAIN_KINDS: ReadonlySet<GoalKindId> = new Set(['trek_hut', 'trek_tent', 'day_hike', 'mountaineering']);

// How a muscle is called in a sentence.
const NAMED: Record<string, { your: string; got: string }> = {
  calves: { your: 'je kuiten', got: 'kregen' },
  tibialis: { your: 'je scheenspier', got: 'kreeg' },
  glutes: { your: 'je bilspieren', got: 'kregen' },
};

/** Only the main goal counts; a goal without a kind is an old trek. */
export function mainGoalIsMountain(goals: readonly TrainingGoal[], milestones: Ladder): boolean {
  const main = mainGoal(goals, milestones, 'active');
  if (!main) return false;
  const kind = goalKindOf(main);
  return kind === undefined || MOUNTAIN_KINDS.has(kind);
}

/**
 * Whether the planning puts in mountain hikes, on the long Sunday and on the hiking day. The main goal decides, else
 * any active or paused goal of that kind. A goal for running, such as 10 km, keeps its long run. Without any goal it
 * stays as it is, because a plan without a goal changes only with Akkoord.
 */
export function plansHikes(allGoals: readonly TrainingGoal[], milestones: Ladder, settings?: { goalWithoutDate?: unknown }): boolean {
  // A wish (a goal without a date) steers nothing unless its setting says so; a list with only wishes counts as no
  // goal.
  const goals = steeringGoals(allGoals, settings);
  const main = mainGoal(goals, milestones, 'activeFirst');
  if (main) {
    const kind = goalKindOf(main);
    return kind === undefined || MOUNTAIN_KINDS.has(kind);
  }
  const live = goals.filter((g) => g.status === 'active' || g.status === 'paused');
  if (live.length === 0) {
    // A goal you closed keeps counting until there is another goal or a direction, or closing would turn every long
    // run into a mountain hike, also after "Niet nu". The one closed last decides.
    const closed = goals
      .filter((g) => g.status === 'completed' && !!readGoalClosing(g.closing))
      .sort((a, b) => readGoalClosing(b.closing)!.closedAt.localeCompare(readGoalClosing(a.closing)!.closedAt))[0];
    if (!closed) return true;
    const kind = goalKindOf(closed);
    return !kind || MOUNTAIN_KINDS.has(kind);
  }
  // A goal without a kind is an old trek, as with the main goal above.
  return live.some((g) => { const kind = goalKindOf(g); return !kind || MOUNTAIN_KINDS.has(kind); });
}

/** The main goal is a mountain goal, or another active goal is of such a kind. */
export function hasMountainGoal(goals: readonly TrainingGoal[], milestones: Ladder): boolean {
  if (mainGoalIsMountain(goals, milestones)) return true;
  return goals.some((g) => g.status === 'active' && !!g.kind && MOUNTAIN_KINDS.has(g.kind));
}

export interface MuscleShort {
  muscle: MountainArea;
  /** The average number of hard sets per week over the weeks that count. */
  avgSets: number;
  /** How many weeks counted. */
  weeks: number;
  /** Whether a week fell out of the window: a rest week, a vacation, a trek or no gym. */
  restLeftOut: boolean;
  /** Hard sets in those weeks of exercises ASCEND does not know; they count nowhere. */
  unknownSets: number;
}

// The weeks with at least one work set in a strength log.
function strengthWeeks(logs: readonly SessionLog[]): Set<string> {
  const out = new Set<string>();
  for (const log of logs) {
    if ((effectiveStrengthData(log) ?? []).some((entry) => (entry.sets ?? []).some((set) => !!set && isWorkSet(set)))) out.add(mondayOfWeek(log.completedDate));
  }
  return out;
}

// The weeks that count in the window of four that ends with `lastWeekStart`: inside the programme, no rest week (one
// you train through counts), and
// no week with a vacation, a trek or no gym. A week of leave in which you did strength work counts after all.
// `leftOut` says whether a week fell away.
function countedWeeks(lastWeekStart: string, logs: readonly SessionLog[], program?: Program | null, leave?: readonly LeavePeriod[]): { weeks: string[]; leftOut: boolean } {
  const last = mondayOfWeek(lastWeekStart);
  const start = program ? mondayOfWeek(program.startDate) : undefined;
  const inProgram = Array.from({ length: MOUNTAIN_WINDOW_WEEKS }, (_, k) => addDays(last, -7 * k)).filter((w) => start === undefined || w >= start);
  const trained = strengthWeeks(logs);
  const away = (w: string) => !trained.has(w) && periodsInWeek([...(leave ?? [])], w).some((p) => LEAVE_SKIP.has(p.kind));
  const weeks = inProgram.filter((w) => !openRestWeek(program, w) && !away(w));
  return { weeks, leftOut: weeks.length < inProgram.length };
}

/**
 * The mountain muscles below the floor, the lowest first. Empty with less than two weeks that count or without any
 * strength work in them.
 */
export function mountainMusclesShort(logs: readonly SessionLog[], lastWeekStart: string, program?: Program | null, leave?: readonly LeavePeriod[]): MuscleShort[] {
  const { weeks, leftOut: restLeftOut } = countedWeeks(lastWeekStart, logs, program, leave);
  if (weeks.length < 2) return [];
  const byWeek = new Map(muscleVolumeByWeek(logs as SessionLog[]).map((v) => [v.weekStart, v]));
  const counted = weeks.map((w) => byWeek.get(w)).filter((v) => !!v);
  const anything = counted.some((v) => v.unknownSets > 0 || Object.values(v.sets).some((n) => n > 0));
  if (!anything) return [];
  const unknownSets = counted.reduce((n, v) => n + v.unknownSets, 0);
  return MOUNTAIN_MUSCLES
    .map((muscle) => ({ muscle, avgSets: counted.reduce((n, v) => n + v.sets[muscle], 0) / weeks.length, weeks: weeks.length, restLeftOut, unknownSets }))
    .filter((m) => m.avgSets < MOUNTAIN_FLOOR_SETS)
    .sort((a, b) => a.avgSets - b.avgSets || MOUNTAIN_MUSCLES.indexOf(a.muscle as MuscleGroup) - MOUNTAIN_MUSCLES.indexOf(b.muscle as MuscleGroup));
}

const isBalance = (e: Exercise | undefined): boolean => e?.pattern === 'balance';

// Work sets of balance exercises per week (its Monday), and whether any strength was logged that week.
function balanceSetsByWeek(logs: readonly SessionLog[]): Map<string, { sets: number; strength: boolean }> {
  const out = new Map<string, { sets: number; strength: boolean }>();
  for (const log of logs) {
    const data = effectiveStrengthData(log);
    if (!data || data.length === 0) continue;
    const week = mondayOfWeek(log.completedDate);
    const row = out.get(week) ?? { sets: 0, strength: false };
    for (const entry of data) {
      const work = (entry.sets ?? []).filter((set) => !!set && isWorkSet(set)).length;
      if (work === 0) continue;
      row.strength = true;
      if (isBalance(exerciseKey(entry.exerciseId, entry.exerciseName).exercise)) row.sets += work;
    }
    out.set(week, row);
  }
  return out;
}

/**
 * Balance below its floor, or null. It leaves out the same weeks as the muscles, and is silent with less than two
 * weeks that count or without strength work.
 */
export function balanceShort(logs: readonly SessionLog[], lastWeekStart: string, program?: Program | null, leave?: readonly LeavePeriod[]): MuscleShort | null {
  const { weeks, leftOut } = countedWeeks(lastWeekStart, logs, program, leave);
  if (weeks.length < 2) return null;
  const byWeek = balanceSetsByWeek(logs);
  if (!weeks.some((w) => byWeek.get(w)?.strength)) return null;
  const avgSets = weeks.reduce((n, w) => n + (byWeek.get(w)?.sets ?? 0), 0) / weeks.length;
  if (avgSets >= BALANCE_FLOOR_SETS) return null;
  return { muscle: 'balance', avgSets, weeks: weeks.length, restLeftOut: leftOut, unknownSets: 0 };
}

/**
 * An open pain complaint in an ankle or foot; muscle soreness and stiffness do not count. Balancing on a painful
 * ankle with nobody there is for a physiotherapist.
 */
export function ankleComplaintOpen(injuries: readonly InjuryNote[] | undefined, today: string): boolean {
  return (injuries ?? []).some((n) => !isSoreness(n) && isOpenOn(n, today) && n.date <= today && BALANCE_INJURY_PARTS.some((p) => new RegExp(`(^|[^a-z])${p}($|[^a-z])`).test(n.bodyPart.toLowerCase())));
}

/** The muscles that Ruilen puts first, with the number of weeks that counted. */
export function swapWindow(input: { on: boolean; goals: readonly TrainingGoal[]; milestones: Ladder; logs: readonly SessionLog[]; today: string; program?: Program | null; leave?: readonly LeavePeriod[] }): { prefer: MuscleGroup[]; weeks: number } {
  if (!input.on || !hasMountainGoal(input.goals, input.milestones)) return { prefer: [], weeks: 0 };
  // The four full weeks before this one, because the present week is not over yet.
  const short = mountainMusclesShort(input.logs, addDays(mondayOfWeek(input.today), -7), input.program, input.leave);
  return { prefer: short.map((m) => m.muscle as MuscleGroup), weeks: short[0]?.weeks ?? 0 };
}

export function swapPreference(input: Parameters<typeof swapWindow>[0]): MuscleGroup[] {
  return swapWindow(input).prefer;
}

/** The reason in the swap sheet, with the real number of weeks that counted. */
export function swapReason(exercise: Exercise, prefer: readonly MuscleGroup[], weeks: number = MOUNTAIN_WINDOW_WEEKS): string | undefined {
  if (isBalance(exercise)) return undefined;
  const muscle = prefer.find((m) => servesMuscle(exercise, m));
  return muscle ? `Ook voor ${NAMED[muscle].your}, die ${NAMED[muscle].got} weinig de laatste ${WEEKS_WORD[weeks] ?? weeks} weken.` : undefined;
}

export interface MuscleDecline {
  muscle: MountainArea;
  weekStart: string;
}

export interface MuscleProposal extends MuscleShort {
  templateId: string;
  templateName: string;
  exerciseId: string;
  exerciseName: string;
  sets: number;
  reps: string;
  /** Only for the legs: in how many of `weeks` there was no leg work. */
  missed?: number;
}

export interface MuscleProposalInput {
  on: boolean;
  weekStart: string;
  /** The silence after "Liever niet" counts from the week you said it until now, also in an old review. */
  today: string;
  /**
   * Whether the training has room for one more exercise. Without room there is no proposal, because Akkoord would do
   * nothing.
   */
  canAdd?: (templateId: string) => boolean;
  logs: readonly SessionLog[];
  program?: Program | null;
  goals: readonly TrainingGoal[];
  milestones: Ladder;
  templates: readonly SessionTemplate[];
  /** The exercises of a training as Forge would plan them now. */
  exercisesOf: (template: SessionTemplate) => ExercisePrescription[];
  profile: Pick<GymProfile, 'barsKg'>;
  declined?: readonly MuscleDecline[];
  /** The setting for ankle and balance; without it: on. */
  balance?: boolean;
  /** Vacations, treks and periods without a gym: weeks that count for no row. */
  leave?: readonly LeavePeriod[];
  /** Complaints from Lichaam, for ankle and balance. */
  injuries?: readonly InjuryNote[];
  /** The planning, for the second leg moment; without it that proposal does not come. */
  planned?: readonly PlannedSession[];
}

const RESISTANCE_ORDER = ['bodyweight', 'dumbbell', 'pack_or_vest', 'cable', 'machine_stack', 'machine_plates', 'barbell'];

function idsIn(slots: ExercisePrescription[]): Set<string> {
  return new Set(slots.map((s) => exerciseKey(s.id, s.exerciseName).exercise?.id).filter((id): id is string => !!id));
}

// Main muscle means the frozen lists of data/loadMuscles.ts here and not the growth weights of data/exercises.ts.
// With those the seated calf raise would no longer have the calf as its main muscle and there would be a notice for a
// muscle already in your plan. What counts (the week volume) does follow the growth weights. A ladder step is never
// picked: it would get the starting dose of a step instead of a range.
const mainMuscle = (e: Exercise, muscle: MuscleGroup): boolean => loadMusclesOf(e).primary.includes(muscle);

export function mountainPickFor(muscle: MuscleGroup, inTarget: ReadonlySet<string>, profile: Pick<GymProfile, 'barsKg'>): Exercise | undefined {
  return EXERCISES
    .filter((e) => mainMuscle(e, muscle) && !e.ladder && !ONLY_BY_CHOICE.has(e.id) && !isBalance(e) && !inTarget.has(e.id) && (e.resistance !== 'barbell' || profile.barsKg.length > 0))
    .sort((a, b) => loadMusclesOf(a).primary.length - loadMusclesOf(b).primary.length || RESISTANCE_ORDER.indexOf(a.resistance) - RESISTANCE_ORDER.indexOf(b.resistance) || a.name.localeCompare(b.name))[0];
}

/**
 * The one notice, or null: first the second leg moment, then the mountain muscles. No mountain muscle when the training that would get the exercise already has such a muscle as a main
 * muscle, when there is no strength training to add it to, or when you recently said "Liever niet".
 */
export function mountainMuscleProposal(input: MuscleProposalInput): MuscleProposal | null {
  if (!input.on) return null;
  const now = mondayOfWeek(input.today);
  const quiet = (m: MountainArea) => (input.declined ?? []).some((d) => d.muscle === m && d.weekStart <= now && addDays(d.weekStart, 7 * DECLINE_QUIET_WEEKS) > now);
  // The legs first, and with every goal: a week without any leg work costs more than one muscle that is short.
  if (input.planned && !quiet('legs')) {
    const { weeks, leftOut } = countedWeeks(input.weekStart, input.logs, input.program, input.leave);
    const legs = secondLegMoment({ ...input, planned: input.planned, weeks });
    if (legs) return { ...legs, muscle: 'legs', avgSets: 0, restLeftOut: leftOut, unknownSets: 0 };
  }
  if (!hasMountainGoal(input.goals, input.milestones)) return null;
  const strength = input.templates.filter((t) => isGymStrengthTemplate(t) || hasRole(t, 'strength'));
  if (strength.length === 0) return null;
  const legWork = (t: SessionTemplate) => [...idsIn(input.exercisesOf(t))].filter((id) => exerciseById(id)?.loadsLegs).length;
  // An addition goes into a training you will do; without any planned the choice is as before.
  const ahead = new Set((input.planned ?? []).filter((p) => p.status === 'planned' && p.scheduledDate >= input.today).map((p) => p.templateId));
  const doing = strength.filter((t) => ahead.has(t.id));
  const target = [...(doing.length > 0 ? doing : strength)].sort((a, b) => legWork(b) - legWork(a) || a.name.localeCompare(b.name))[0];
  const inTarget = idsIn(input.exercisesOf(target));
  const inPlan = new Set(strength.flatMap((t) => [...idsIn(input.exercisesOf(t))]));
  if (input.canAdd && !input.canAdd(target.id)) return null;
  for (const short of mountainMusclesShort(input.logs, input.weekStart, input.program, input.leave)) {
    if (quiet(short.muscle)) continue;
    const muscle = short.muscle as MuscleGroup;
    if ([...inPlan].some((id) => { const e = exerciseById(id); return !!e && !isBalance(e) && mainMuscle(e, muscle); })) continue;
    const pick = mountainPickFor(muscle, inTarget, input.profile);
    if (!pick) continue;
    return { ...short, templateId: target.id, templateName: target.name, exerciseId: pick.id, exerciseName: pick.name, ...addedPrescription(pick) };
  }
  // Balance only when no muscle is due.
  if (input.balance === false || quiet('balance') || ankleComplaintOpen(input.injuries, input.today)) return null;
  if ([...inPlan].some((id) => isBalance(exerciseById(id)))) return null;
  const short = balanceShort(input.logs, input.weekStart, input.program, input.leave);
  const pick = exerciseById(BALANCE_START);
  if (!short || !pick || inTarget.has(pick.id)) return null;
  return { ...short, templateId: target.id, templateName: target.name, exerciseId: pick.id, exerciseName: pick.name, ...addedPrescription(pick) };
}

/**
 * The last full week before today. Forge and the week review use the same one, so they never show different
 * proposals, also around midnight on Monday.
 */
export function muscleProposalWeek(today: string): string {
  return addDays(mondayOfWeek(today), -7);
}

/** Only for this week or the previous one; an older review is about that time. */
export function reviewShowsMuscleProposal(reviewWeekStart: string, today: string): boolean {
  return reviewWeekStart >= muscleProposalWeek(today);
}

const WEEKS_WORD: Record<number, string> = { 2: 'twee', 3: 'drie', 4: 'vier' };
const TIMES_WORD: Record<number, string> = { 1: 'Eén', 2: 'Twee', 3: 'Drie', 4: 'Vier', 5: 'Vijf' };

// One sentence per row with "kan helpen", never "voorkomt".
const WHY: Partial<Record<MountainArea, string>> = {
  calves: 'Sterkere kuiten kunnen helpen bij bergop en bergaf met een rugzak.',
  tibialis: 'Een sterkere scheenspier kan helpen bij lange afdalingen.',
  glutes: 'Sterkere bilspieren kunnen helpen bij klimmen met een rugzak.',
  balance: 'Evenwichtsoefeningen kunnen je enkels helpen op ongelijke paden en bij afdalen.',
};

export interface MuscleNoticeText {
  /** Above the notice in Forge. */
  heading: string;
  /** The Dutch name of the exercise. */
  name: string;
  /** The training that gets it. */
  where: string;
  /** What you do, in ordinary words, with the dose. */
  how: string;
  /** The plain fact first, then what it can help. */
  why: string;
  /**
   * What makes the count less certain: sets that could not be tied to an exercise. On the screen, never only behind
   * the i.
   */
  unknown?: string;
  /** When Forge has another name for the exercise: "In Forge heet hij Single Leg Stance." */
  forgeName?: string;
  /** Behind the i: what counts, what did not, and what Liever niet does. */
  info: string;
  /** What happens after Akkoord. */
  after: string;
  /** After Akkoord: that it is there, and where. */
  done: string;
}

/**
 * The words of the proposal, shared by Forge and the week review. The exercise has its Dutch name only here; in
 * Forge, logs and MacroFactor it keeps its own. An added exercise comes after those of the training, so the newest is
 * the last one.
 */
export function muscleNoticeText(p: MuscleProposal): MuscleNoticeText {
  const avg = Math.round(p.avgSets * 10) / 10;
  const balance = p.muscle === 'balance';
  const legs = p.muscle === 'legs';
  const span = `de laatste ${WEEKS_WORD[p.weeks] ?? p.weeks} weken`;
  const exercise = exerciseById(p.exerciseId);
  const name = noticeExerciseName(p.exerciseId, p.exerciseName);
  const [low, high] = p.reps.split('-');
  const times = TIMES_WORD[p.sets] ?? String(p.sets);
  // No duration in minutes, because the app does not know it.
  let how: string;
  if (exercise?.measure === 'hold') {
    how = balance ? `Sta op één been tot je gaat wiebelen, dan op het andere been. ${times} keer per been.` : `${times} keer, zo lang je de houding goed houdt.`;
  } else {
    const line = exercise?.guide?.short[0];
    how = `${line ? `${line} ` : ''}${p.sets} sets van ${low}${high ? ` tot ${high}` : ''} herhalingen${exercise?.perSide ? ' per been' : ''}.`;
  }
  const many = (n: number) => `${formatNumberNL(n, n % 1 === 0 ? 0 : 1)} ${n === 1 ? 'set' : 'sets'}`;
  // Zero is no average; then it just says that there was nothing.
  const fact = legs ? legMomentText.why(p.missed ?? 0, p.weeks) : balance
    ? (avg === 0 ? `Je deed ${span} geen evenwichtsoefening.` : `Je deed ${span} gemiddeld ${many(avg)} per week met een evenwichtsoefening.`)
    : (avg === 0 ? `Je deed ${span} geen sets voor ${NAMED[p.muscle].your}.` : `Je deed ${span} gemiddeld ${many(avg)} per week voor ${NAMED[p.muscle].your}.`);
  const fewer = p.restLeftOut ? `, daarom gaat het hier over ${WEEKS_WORD[p.weeks] ?? p.weeks} weken` : '';
  const unknown = Math.round(p.unknownSets);
  const info = legs ? legMomentText.info : [
    // As weightOf counts. The i stays below 48 words.
    balance ? 'Elke werkset van een evenwichtsoefening telt, opwarmen niet.' : 'Een set telt met hoogstens 4 herhalingen over, ook als je dat niet invulde. Meehelpen telt half of een kwart.',
    `Een rustweek telt niet mee, een week met vakantie, tocht of zonder sportschool alleen met krachtwerk${fewer}.`,
    `Na Liever niet blijft het acht weken stil over ${balance ? 'je evenwicht' : NAMED[p.muscle].your}.`,
  ].filter(Boolean).join(' ');
  const inForge = exercise?.name ?? p.exerciseName;
  const forgeName = inForge && inForge !== name ? `In Forge heet hij ${inForge}.` : undefined;
  return {
    heading: legs ? legMomentText.heading : 'Kracht voor de berg',
    name,
    ...(unknown > 0 ? { unknown: `${unknown} ${unknown === 1 ? 'set telt' : 'sets tellen'} hier niet mee: ${unknown === 1 ? 'hij kon' : 'ze konden'} niet aan een oefening gekoppeld worden.` } : {}),
    ...(forgeName ? { forgeName } : {}),
    where: `Erbij in ${p.templateName}`,
    how,
    why: `${fact} ${WHY[p.muscle] ?? ''}`.trim(),
    info,
    // The name of the training comes last, so a name with brackets still reads as an ordinary sentence.
    after: `${PROPOSAL_LINE} Daarna is hij vanaf je volgende keer de laatste oefening in ${p.templateName}. Weghalen kan in het blad van de oefening.`,
    done: `Vanaf je volgende keer is ${name} de laatste oefening in ${p.templateName}.${forgeName ? ` ${forgeName}` : ''}`,
  };
}
