// Decides what goes to the agenda of intervals.icu, which passes it on to Garmin Connect and the watch;
// integrations/intervals/workoutEvents.ts does the sending. The text is the workout builder syntax of intervals.icu (Workout
// Builder Syntax Quick Guide on its forum): one line per step, "- cue duration target", and a repeat is a header ending
// in "2x" with an empty line before and after the block. A whole workout has one kind of target, heart rate or pace,
// never both.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { WORKOUTS, type StepKind } from '../../data/workoutStructure';
import { addDays, formatWeekdayDayMonthNL } from '../../utils/dates';
import { buildWorkoutPlan, formatClock, type PlanStep, type WorkoutPlan } from '../forge/session/workoutPlan';
import { formatPace, type PaceRange, type RacePaces } from '../running/racePaces';
import { hrPercentTarget, stepBpm, type WatchHrPlan } from './watchHeartRate';
import type { BeatCheck, Beats } from './watchBeats';
import { resolvePlace } from '../route/trainingPlace';
import { flatChoice, getModality } from '../../data/modalities';
import { placeBrief } from '../../data/placeBrief';
import type { HeartRateSettings } from '../body/heartRateZones';
import { walkBpm, walkBpmText } from '../body/walkHeartRate';
import { stringHashKey } from '../../utils/stringHash';
import { SHORT_TEST_RUN_ID, clockPace, shortTestFits, shortTestRunMinutes, shortTestSteps, shortTestWay } from '../running/shortTest';
import { SHORT_TEST_RULES } from '../running/shortTestRules';
import { inDutch } from '../../text/language';
import { paceInWords } from '../../utils/paceInWords';

export const WATCH_EXTERNAL_PREFIX = 'ascend:';
/** intervals.icu sends about the coming week to the watch (observed), so the agenda is filled no further. */
export const WATCH_DAYS = 7;

/** In front of every name, to tell the trainings of ASCEND apart from your own in intervals.icu and Garmin Connect. */
export type WatchNamePrefix = 'short' | 'long' | 'none';
export const WATCH_NAME_PREFIXES: Record<WatchNamePrefix, string> = { short: 'ASC ', long: 'ASCEND \u00b7 ', none: '' };
/** Short, for the small screen of the watch. */
export const DEFAULT_WATCH_NAME_PREFIX: WatchNamePrefix = 'short';

export interface WatchBuildOptions {
  /**
   * Which prefix goes before the name and, unless none, adds a short dated line to the description. Absent is short.
   */
  namePrefix?: WatchNamePrefix;
  /**
   * How a heart rate target is written; absent is the name of the zone. Only for runs, because the zones are running
   * zones.
   */
  hr?: WatchHrPlan;
  /**
   * The stored choice of "Waar train je?" per planned training, not checked yet. A run with the StairMaster chosen goes
   * to the watch as a walking workout. Absent is the workout of the training.
   */
  places?: Record<string, string>;
  /** Absent is on; off ignores `places`. */
  placeWorkout?: boolean;
  /**
   * The heart rate settings when "Hartslag bij wandelen" is on. A walking workout gets fixed beats as a line above the
   * steps and never a zone on a step, because intervals.icu files walking under Other, which has no zones. Absent
   * leaves that out.
   */
  walkHr?: HeartRateSettings;
  /** The planned easy runs that carry the short test, and the fixed pace of the series. */
  shortTest?: { ids: ReadonlySet<string>; paceSecKm: number };
}

export type WatchSport = 'Run' | 'Walk' | 'Hike' | 'Ride';
type WatchTarget = 'HR' | 'PACE';

export interface WatchWorkout {
  plannedId: string;
  /** The external_id of the event in intervals.icu: the only way ASCEND ever recognises its own events. */
  externalId: string;
  date: string;
  name: string;
  type: WatchSport;
  description: string;
  movingTimeSec: number;
  target: WatchTarget;
  /** Changes whenever anything that the watch would show changes. */
  fingerprint: string;
  /** The beats that the percentages in the text stand for, each once. Absent when a step names a zone instead. */
  beats?: Beats[];
}

// A race is never sent, whatever its structure says: you run your own race.
const NOT_SENT = new Set(['tpl_race']);
// The test is a distance and not a time. It has no target, because a beep would spoil a test that is run by feel.
export const DISTANCE_STEPS: Record<string, string> = { tpl_test_run: '5km' };
// Sessions whose hard blocks run on pace when there is a test.
export const PACE_SESSIONS = new Set(['tpl_tempo_run', 'tpl_intervals']);

const HR_MIN_SECONDS = 120;
const PACE_MIN_SECONDS = 60;

export function externalIdFor(plannedId: string): string {
  return `${WATCH_EXTERNAL_PREFIX}${plannedId}`;
}

/** "1h30m", "10m", "1m30s": whole units, none of them zero. */
export function formatStepDuration(seconds: number): string {
  const total = Math.max(1, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h ? `${h}h` : ''}${m ? `${m}m` : ''}${s ? `${s}s` : ''}`;
}

/** Absolute pace, the form that reaches the watch. */
export function paceTarget(range: PaceRange): string {
  const fast = Math.min(range.fast, range.slow);
  const slow = Math.max(range.fast, range.slow);
  return `${formatPace(fast)}/km-${formatPace(slow)}/km Pace`;
}

// The cue shows on the watch. Digits and symbols in it could be read as part of a duration, so only letters and spaces
// stay.
function cue(label: string): string {
  return label.replace(/[^\p{L} ]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function stepRange(step: PlanStep, template: SessionTemplate, paces: RacePaces): PaceRange {
  if (step.kind === 'work') {
    return template.id === 'tpl_intervals' ? paces.interval : paces.threshold;
  }
  return paces.easy;
}

// Done by feel, so there is no target.
const OPEN_KINDS = new Set<StepKind>(['warmup', 'cooldown', 'walk']);

function hrTarget(step: PlanStep, hr?: WatchHrPlan | 'none'): string | undefined {
  if (hr === 'none') return undefined;
  if (step.noTarget || step.byTalking || step.kind === 'recover' || OPEN_KINDS.has(step.kind) || step.seconds < HR_MIN_SECONDS) return undefined;
  if (hr?.kind === 'bpm') {
    const percent = hrPercentTarget(hr, step.intensity);
    if (percent) return percent;
  }
  if (step.intensity === 4) return 'Z4-Z5 HR';
  return `Z${step.intensity} HR`;
}

function beatsOf(plan: WorkoutPlan, template: SessionTemplate, hr: WatchHrPlan | undefined): Beats[] | undefined {
  if (hr?.kind !== 'bpm') return undefined;
  const out: Beats[] = [];
  for (const step of plan.timeline) {
    if (DISTANCE_STEPS[template.id] && step.kind === 'work') continue;
    if (!hrTarget(step, hr)) continue;
    const beats = hrPercentTarget(hr, step.intensity) ? stepBpm(step.intensity, hr.heartRate, hr.calm) : undefined;
    if (!beats) return undefined;
    if (!out.some((b) => b[0] === beats[0] && b[1] === beats[1])) out.push(beats);
  }
  return out.length > 0 ? out : undefined;
}

// The step that the rest of a run with the short test goes on with.
const restStep = (plan: WorkoutPlan): PlanStep => plan.timeline.find((s) => s.kind === 'run') ?? plan.timeline[0];
const planSeconds = (plan: WorkoutPlan): number => plan.timeline.reduce((sum, s) => sum + s.seconds, 0);

const HEADER: Partial<Record<StepKind, string>> = { warmup: 'Warming-up', cooldown: 'Cooling-down' };

interface WorkoutText {
  text: string;
  target: WatchTarget;
}

// Without `paces` every session runs on heart rate zones. A short step gets no heart rate target, because the heart
// rate lags, and a recovery step never gets one, because a beep there is the opposite of recovery. With `hr` 'none' no
// step has a heart rate target (a walking workout with fixed beats in the text instead).
function intervalsWorkoutText(plan: WorkoutPlan, template: SessionTemplate, paces?: RacePaces, hr?: WatchHrPlan | 'none'): WorkoutText {
  const target: WatchTarget = paces && PACE_SESSIONS.has(template.id) ? 'PACE' : 'HR';
  const distance = DISTANCE_STEPS[template.id];

  const stepCue = (step: PlanStep): string => (distance && step.kind === 'work' ? 'Test' : cue(step.label));
  const line = (step: PlanStep): string => {
    const label = stepCue(step);
    const amount = distance && step.kind === 'work' ? distance : formatStepDuration(step.seconds);
    let goal: string | undefined;
    if (distance && step.kind === 'work') goal = undefined;
    else if (OPEN_KINDS.has(step.kind)) goal = undefined;
    else if (target === 'PACE') goal = step.seconds >= PACE_MIN_SECONDS && paces ? paceTarget(stepRange(step, template, paces)) : undefined;
    else goal = hrTarget(step, hr);
    return ['-', label, amount, goal].filter(Boolean).join(' ');
  };

  const blocks: string[] = [];
  for (const item of plan.items) {
    if ('step' in item) {
      const header = HEADER[item.step.kind];
      blocks.push(header ? `${header}\n${line(item.step)}` : line(item.step));
    } else {
      blocks.push(`Herhalingen ${item.repeat}x\n${item.steps.map(line).join('\n')}`);
    }
  }
  return { text: blocks.join('\n\n'), target };
}

// intervals.icu passes on one kind of target per workout, so the whole run steers on heart rate and the test piece says its
// pace in the cue. The rest of the run is the easy run it was, with the same target.
function shortTestWorkoutText(plan: WorkoutPlan, paceSecKm: number, hr: WatchHrPlan | undefined): WorkoutText {
  const run = restStep(plan);
  const lines = shortTestSteps(planSeconds(plan)).map(({ part, seconds }) => {
    const time = formatStepDuration(seconds);
    if (part === 'warmup') return `Warming-up\n- Inlopen ${time}`;
    if (part === 'test') return `- Korte test ${paceInWords(paceSecKm)} ${time}`;
    if (part === 'stand') return `- Stilstaan ${time}`;
    return ['-', cue(run.label), time, hrTarget({ ...run, seconds }, hr)].filter(Boolean).join(' ');
  });
  return { text: lines.join('\n\n'), target: 'HR' };
}

// One rule for the workout that is sent and for the steps to build by hand, with the same conditions as the Briefing
// (engine/running/shortTest.ts#shortTestBriefing). The chosen way is read from the stored choice also with
// `placeWorkout` off, and the test must fit in the shorter of the planned minutes and the workout.
export function carriedShortTest(
  session: Pick<PlannedSession, 'id' | 'plannedMinutes'>,
  template: SessionTemplate,
  raw: WorkoutPlan,
  stored: unknown,
  placeWorkout: boolean | undefined,
  shortTest: WatchBuildOptions['shortTest'],
): { paceSecKm: number } | undefined {
  if (!shortTest || template.id !== SHORT_TEST_RUN_ID || sportOf(template) !== 'Run' || !shortTest.ids.has(session.id)) return undefined;
  if (watchPlaceOf(template, stored, placeWorkout) || !shortTestWay(resolvePlace(template, stored))) return undefined;
  return shortTestFits(shortTestRunMinutes(session, raw)) ? shortTest : undefined;
}

/**
 * The same steps as shortTestWorkoutText, in the words of the other workouts to build by hand. By hand the test piece
 * does get its pace as a target, because Garmin Connect takes another kind per step. Undefined when this run does not
 * carry the test; then watchManualFor holds.
 */
export function shortTestManualFor(
  session: Pick<PlannedSession, 'id' | 'plannedMinutes'> | undefined,
  template: SessionTemplate,
  plan: WorkoutPlan | undefined,
  stored: unknown,
  placeWorkout: boolean | undefined,
  shortTest: WatchBuildOptions['shortTest'],
): WatchManual | undefined {
  if (!session || !plan?.garmin) return undefined;
  const test = carriedShortTest(session, template, plan, stored, placeWorkout, shortTest);
  if (!test) return undefined;
  const r = SHORT_TEST_RULES;
  const [warmup, piece, stand, rest] = shortTestSteps(planSeconds(plan)).map((s) => formatClock(s.seconds));
  const fast = clockPace(test.paceSecKm * (1 - r.paceTolerance));
  const slow = clockPace(test.paceSecKm * (1 + r.paceTolerance));
  return {
    sport: plan.garmin.sport,
    lines: [
      `Warming-up · ${warmup} · geen doel`,
      `Hardlopen · ${piece} · doel: tempo ${fast} tot ${slow} per km`,
      `Herstel · ${stand} · stilstaan`,
      `Hardlopen · ${rest} · doel: hartslag zone ${restStep(plan).intensity}`,
    ],
    note: `Met de korte test aan het begin: 4 minuten op ${clockPace(test.paceSecKm)} per km, daarna 1 minuut rechtop stilstaan.`,
    tag: 'met de korte test',
  };
}

export function watchSportOf(template: SessionTemplate): WatchSport | undefined {
  return sportOf(template);
}

// A fixed list on purpose: a new way needs names for its steps, zones and a true sentence in the Briefing of its own.
const OWN_WORKOUT_PLACES = new Set(['stairmaster_intervals', 'stairmaster']);

/**
 * Undefined when the workout of the training stands. intervals.icu and Garmin have no stair stepper as a kind of
 * planned workout (observed), so it goes as a walk.
 */
export function watchPlaceOf(template: SessionTemplate, stored: unknown, placeWorkout?: boolean): string | undefined {
  if (placeWorkout === false || typeof stored !== 'string' || !OWN_WORKOUT_PLACES.has(stored) || sportOf(template) !== 'Run') return undefined;
  const place = resolvePlace(template, stored);
  return place === stored && getModality(template.id, place) ? place : undefined;
}

export function watchSportFor(template: SessionTemplate, stored: unknown, placeWorkout?: boolean): WatchSport | undefined {
  return watchPlaceOf(template, stored, placeWorkout) ? 'Walk' : sportOf(template);
}

// The steps in the names of the chosen way; minutes and repeats stay.
function renamedPlan(plan: WorkoutPlan, templateId: string, place: string): WorkoutPlan {
  const steps = placeBrief(templateId, place)?.steps;
  if (!steps) return plan;
  const relabel = (s: PlanStep): PlanStep => (steps[s.label] ? { ...s, label: steps[s.label].label } : s);
  return { ...plan, items: plan.items.map((it) => ('step' in it ? { step: relabel(it.step) } : { repeat: it.repeat, steps: it.steps.map(relabel) })) };
}

// The flat version stays a run with the same steps; only "bergop" is not true there. `placeWorkout` off keeps the plan.
export function flatRunPlan(plan: WorkoutPlan, templateId: string, stored: unknown, placeWorkout?: boolean): WorkoutPlan {
  const flat = flatChoice(templateId, stored);
  return placeWorkout !== false && flat ? renamedPlan(plan, templateId, flat) : plan;
}

// A hard block shorter than two minutes has no heart rate target, because the heart rate lags, so the effort is in
// words.
function walkingNote(plan: WorkoutPlan, templateId: string, place: string): string {
  const label = getModality(templateId, place)?.label ?? 'Wandelen';
  const hard = plan.timeline.some((s) => s.intensity === 4 && s.kind !== 'warmup' && s.kind !== 'cooldown');
  return hard ? `${label}. Op gevoel en hartslag, geen tempo. De stevige blokken: RPE 8-9.` : `${label}. Op gevoel en hartslag, geen tempo.`;
}

/**
 * The workout to rebuild by hand, with the same names and the same line above the steps as the one that goes to the
 * watch.
 */
export interface WatchManual {
  sport: string;
  lines: string[];
  /** Above the steps: how hard, in words. */
  note?: string;
  /** Behind the sport and the number of steps in the row: "met de korte test". */
  tag?: string;
}
/** `walkHr` as in WatchBuildOptions, so that it shows the same beats as the workout on the watch. */
export function watchManualFor(template: SessionTemplate, plan: WorkoutPlan | undefined, stored: unknown, placeWorkout?: boolean, walkHr?: HeartRateSettings): WatchManual | undefined {
  const place = watchPlaceOf(template, stored, placeWorkout);
  if (!plan || !place) {
    const sport = sportOf(template);
    const bpm = plan?.garmin && (sport === 'Walk' || sport === 'Hike') ? walkBpm(plan, walkHr) : undefined;
    return plan?.garmin && bpm ? { ...plan.garmin, note: walkBpmText(bpm) } : plan?.garmin;
  }
  const named = renamedPlan(plan, template.id, place);
  const line = (s: PlanStep, indent = '') => `${indent}${s.label} · ${formatClock(s.seconds)}`;
  const lines = named.items.flatMap((it) => ('step' in it ? [line(it.step)] : [`Herhaal ${it.repeat}×`, ...it.steps.map((s) => line(s, '   '))]));
  const bpm = walkBpm(named, walkHr);
  const note = [walkingNote(named, template.id, place), bpm ? walkBpmText(bpm) : undefined].filter(Boolean).join(' ');
  // Without the name of the way in front, because the Briefing already says it.
  return { sport: 'Wandelen', lines, note: note.slice(note.indexOf('. ') + 2) };
}

function sportOf(template: SessionTemplate): WatchSport | undefined {
  const spec = WORKOUTS[template.id]?.garminSport;
  if (!spec) return undefined;
  if (spec.startsWith('Hardlopen')) return 'Run';
  if (spec.startsWith('Fietsen')) return 'Ride';
  if (spec.includes('Hike')) return 'Hike';
  if (spec.startsWith('Wandelen')) return 'Walk';
  return undefined;
}

// The hash (djb2) only shows whether something changed. Other numbers would send every workout on the watch again.
function fingerprintOf(text: string): string {
  return stringHashKey(text, { multiplier: 33, seed: 5381 });
}

/** Undefined for what is not sent. Strength is left out because a workout without exercises starts nothing useful. */
/** The watch stays Dutch, whatever the language of the app: the text decides whether a workout is sent again. */
export function buildWatchWorkout(...args: Parameters<typeof watchWorkoutInDutch>): WatchWorkout | undefined {
  return inDutch(() => watchWorkoutInDutch(...args));
}

function watchWorkoutInDutch(
  session: PlannedSession,
  template: SessionTemplate,
  program: Program | null | undefined,
  paces?: RacePaces,
  options: WatchBuildOptions = {},
): WatchWorkout | undefined {
  if (NOT_SENT.has(template.id)) return undefined;
  const base = sportOf(template);
  if (!base) return undefined;
  const raw = buildWorkoutPlan(template, session.scheduledDate, program);
  if (!raw) return undefined;
  // The same steps in time, named by the way, as a walking workout without pace.
  const place = watchPlaceOf(template, options.places?.[session.id], options.placeWorkout);
  const type: WatchSport = place ? 'Walk' : base;
  const plan = place ? renamedPlan(raw, template.id, place) : flatRunPlan(raw, template.id, options.places?.[session.id], options.placeWorkout);
  // Fixed beats from the running zones in the text, never a zone (engine/body/walkHeartRate.ts).
  const walking = type === 'Walk' || type === 'Hike';
  const bpm = walking ? walkBpm(plan, options.walkHr) : undefined;
  const bpmLine = bpm ? walkBpmText(bpm) : undefined;
  const planSec = planSeconds(plan);
  // The same conditions as the Briefing, so that the watch never gets a test that the Briefing does not show.
  const shortTest = carriedShortTest(session, template, raw, options.places?.[session.id], options.placeWorkout, options.shortTest);
  const built = shortTest
    ? shortTestWorkoutText(plan, shortTest.paceSecKm, options.hr)
    : intervalsWorkoutText(plan, template, place ? undefined : paces, type === 'Run' ? options.hr : walking && options.walkHr ? 'none' : undefined);
  const target = built.target;
  const prefix = WATCH_NAME_PREFIXES[options.namePrefix ?? DEFAULT_WATCH_NAME_PREFIX];
  const marked = options.namePrefix !== 'none';
  const note = [place ? walkingNote(plan, template.id, place) : undefined, bpmLine].filter(Boolean).join(' ');
  const steps = note ? `${note}\n\n${built.text}` : built.text;
  const text = marked ? `Gepland door ASCEND voor ${formatWeekdayDayMonthNL(session.scheduledDate)}\n\n${steps}` : steps;
  const movingTimeSec = planSec;
  const base0 = { plannedId: session.id, externalId: externalIdFor(session.id), date: session.scheduledDate, name: `${prefix}${template.name}`, type, description: text, movingTimeSec, target };
  const beats = type === 'Run' && target === 'HR' ? beatsOf(shortTest ? { ...plan, timeline: [restStep(plan)] } : plan, template, options.hr) : undefined;
  return {
    ...base0,
    fingerprint: fingerprintOf(JSON.stringify([base0.date, base0.name, base0.type, base0.description, base0.movingTimeSec, base0.target])),
    ...(beats ? { beats } : {}),
  };
}

export interface SelectInput {
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  paces?: RacePaces;
  today: string;
  days?: number;
  options?: WatchBuildOptions;
}

/** The planned trainings of today and the coming days that are not done and not skipped, in order. */
export function selectWatchWorkouts(input: SelectInput): WatchWorkout[] {
  const { sessions, logs, templates, program, paces, today, options } = input;
  const last = addDays(today, (input.days ?? WATCH_DAYS) - 1);
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const out: { w: WatchWorkout; order: number }[] = [];
  for (const s of sessions) {
    if (s.scheduledDate < today || s.scheduledDate > last) continue;
    if (s.status === 'skipped' || logged.has(s.id)) continue;
    const template = byId.get(s.templateId);
    if (!template) continue;
    const w = buildWatchWorkout(s, template, program, paces, options);
    if (w) out.push({ w, order: s.order });
  }
  return out.sort((a, b) => a.w.date.localeCompare(b.w.date) || a.order - b.order).map((x) => x.w);
}

/** What is remembered of an event that ASCEND put in the agenda. */
export interface TrackedWorkout {
  externalId: string;
  date: string;
  fingerprint: string;
  eventId?: number;
  /**
   * When the event was last written (ISO timestamp). Older records have none; engine/integrations/watchStatus.ts then
   * falls back to the last round.
   */
  sentAt?: string;
  /** The kind of workout that was written. Older records have none and were always the workout of the training. */
  type?: WatchSport;
  /** The beats that were meant, and what intervals.icu made of them; `check` is absent until it was looked at. */
  beats?: Beats[];
  check?: BeatCheck;
}

export interface SyncPlan {
  create: WatchWorkout[];
  update: { workout: WatchWorkout; tracked: TrackedWorkout }[];
  remove: { plannedId: string; tracked: TrackedWorkout }[];
  // Done or past with the removal switched off: it stays in the agenda and ASCEND stops tracking it.
  forget: string[];
}

/**
 * Only things in `tracked` are ever updated or removed, so an event that the user made in intervals.icu is never
 * touched. With `removeDone` a training that is done or past is taken out of the agenda too. The activity itself is a
 * separate thing in intervals.icu and stays.
 */
export function planWatchSync(
  desired: WatchWorkout[],
  tracked: Record<string, TrackedWorkout>,
  today: string,
  loggedPlannedIds: Set<string>,
  options: { removeDone?: boolean } = {},
): SyncPlan {
  const plan: SyncPlan = { create: [], update: [], remove: [], forget: [] };
  const wanted = new Set(desired.map((d) => d.plannedId));
  for (const w of desired) {
    const t = tracked[w.plannedId];
    if (!t) plan.create.push(w);
    else if (t.fingerprint !== w.fingerprint || t.date !== w.date) plan.update.push({ workout: w, tracked: t });
  }
  for (const [plannedId, t] of Object.entries(tracked)) {
    if (wanted.has(plannedId)) continue;
    const done = t.date < today || loggedPlannedIds.has(plannedId);
    if (done && options.removeDone === false) plan.forget.push(plannedId);
    else plan.remove.push({ plannedId, tracked: t });
  }
  return plan;
}
