// A light start with strength for someone who never lifted. The step is counted from your trainings and never
// stored: only the day it began and the day of your Akkoord on the barbell are. The planner keeps the load of the
// ordinary training, so the days of the week do not move.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { buildTemplates } from '../../data/defaultProgram';
import { flatChoice } from '../../data/modalities';
import { STEP_FAMILY, STRENGTH_START, TIMES_PER_STAGE, type StrengthStage } from '../../data/strengthStart';
import { strengthStartText } from '../../text/strengthStart';
import { addDays } from '../../utils/dates';
import { isRecord } from '../../utils/guards';
import { isLegHeavyTemplate } from './scheduler';

export interface StrengthStart {
  // The first day of the light start.
  from: string;
  // The day of your Akkoord on the ordinary exercises.
  heavier?: string;
}

const isDay = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

/** Undefined for anything that is no light start. */
export function parseStrengthStart(value: unknown): StrengthStart | undefined {
  if (!isRecord(value) || !isDay(value.from)) return undefined;
  return { from: value.from, ...(isDay(value.heavier) ? { heavier: value.heavier } : {}) };
}

type CountedLog = Pick<SessionLog, 'templateId' | 'completedDate'>;
const counts = (id: string, l: CountedLog) => (STEP_FAMILY[id] ?? [id]).includes(l.templateId);
// `after` leaves the day itself out: a training done before an Akkoord on the same day belongs to the step before it.
const timesSince = (id: string, day: string, logs: readonly CountedLog[], after = false) => logs.filter((l) => counts(id, l) && (after ? l.completedDate > day : l.completedDate >= day)).length;

/** Undefined is the ordinary training. */
export function strengthStageOf(templateId: string, start: StrengthStart | undefined, logs: readonly CountedLog[]): StrengthStage | undefined {
  const own = STRENGTH_START[templateId];
  if (!start || !own) return undefined;
  if (start.heavier) return own.stages[3] && timesSince(templateId, start.heavier, logs, true) < TIMES_PER_STAGE ? 3 : undefined;
  if (timesSince(templateId, start.from, logs) < TIMES_PER_STAGE) return 1;
  return own.stages[2] ? 2 : undefined;
}

// The day the step before ended, also for the ordinary training after the last step. Your time on that step says
// nothing about this one, which has more sets. For step 1 the day before the start.
function stageAfter(templateId: string, stage: StrengthStage | undefined, start: StrengthStart, logs: readonly CountedLog[]): string | undefined {
  const { heavier } = start;
  if (stage === 1) return addDays(start.from, -1);
  if (heavier && (stage === 3 || !STRENGTH_START[templateId]?.stages[3])) return heavier;
  const days = logs.filter((l) => counts(templateId, l) && (heavier ? l.completedDate > heavier : l.completedDate >= start.from)).map((l) => l.completedDate).sort();
  return days[TIMES_PER_STAGE - 1];
}

// Without the addition that calls it heavy.
const lightName = (t: SessionTemplate) => t.name.replace(/\s*\(zwaar\)$/, '');

/** The training as it is on that step. Without a light start the same object comes back. */
export function atStrengthStage(template: SessionTemplate, stage: StrengthStage | undefined): SessionTemplate {
  const own = STRENGTH_START[template.id];
  const content = stage && own?.stages[stage];
  if (!own || !content) return template;
  return {
    ...template,
    name: lightName(template),
    focus: own.focus,
    notes: strengthStartText.notes,
    durationVariants: { ...content.minutes },
    exercises: content.exercises.map((e) => ({ ...e })),
    startStage: stage,
  };
}

// The trainings an imported program fills: your own exercises, so no light start there.
export const programFills = (model: unknown): ReadonlySet<string> => {
  const days = isRecord(model) && isRecord(model.program) && Array.isArray(model.program.days) ? model.program.days : [];
  return new Set(days.flatMap((d: unknown) => (isRecord(d) && typeof d.templateId === 'string' ? [d.templateId] : [])));
};

/**
 * Every training as the light start has it now; without one the ordinary trainings. `templates` may already carry a
 * step.
 */
export function withStrengthStart(templates: SessionTemplate[], start: StrengthStart | undefined, logs: readonly CountedLog[], filled: ReadonlySet<string> = new Set()): SessionTemplate[] {
  const ordinary = templates.some((t) => t.startStage) ? new Map(buildTemplates().map((t) => [t.id, t])) : undefined;
  if (!start && !ordinary) return templates;
  return templates.map((t) => {
    const plain = t.startStage ? (ordinary?.get(t.id) ?? t) : t;
    if (!start || !STRENGTH_START[t.id] || filled.has(t.id)) return plain;
    const stage = strengthStageOf(t.id, start, logs);
    const since = stageAfter(t.id, stage, start, logs);
    return { ...atStrengthStage(plain, stage), ...(since ? { stageAfter: since } : {}) };
  });
}

/** A leg day that may be called heavy. The planner still spaces a light one as any other leg day. */
export const isHeavyLegDay = (t: SessionTemplate): boolean => isLegHeavyTemplate(t) && !t.startStage;

/** The same for one training, by the way it was done or the way you chose for it. On the flat a hill training is for your
 * legs like intervals and a long run like an easy run, and those are no heavy leg day either. Only for what the app says:
 * the planner spaces a flat version as the training itself. */
export const makesHeavyLegDay = (t: SessionTemplate, log: SessionLog | undefined, place?: string): boolean =>
  isHeavyLegDay(t) && !flatChoice(t.id, log ? (log.outdoorData ?? log.cardioData)?.modality : place);

/** Whether this training has not reached the barbell yet. */
export const beforeBarbell = (template: Pick<SessionTemplate, 'startStage'>): boolean => template.startStage === 1 || template.startStage === 2;

// Someone with more trainings than this has started already.
const FEW_TRAININGS = TIMES_PER_STAGE;

/**
 * Whether a new plan begins with the light start. Your own answer about strength goes first; without it "weinig aan
 * het sporten geweest" counts, but only when there are hardly any strength trainings.
 */
export function beginsLight(answers: { strength: boolean; strengthExperience?: string; beginner?: boolean }, logs: readonly Pick<SessionLog, 'type'>[]): boolean {
  if (!answers.strength) return false;
  if (answers.strengthExperience) return answers.strengthExperience === 'beginner';
  return answers.beginner === true && logs.filter((l) => l.type === 'strength').length < FEW_TRAININGS;
}

// Whether a training you did since the start still has a step to go. One you never did says nothing.
function stepsLeft(start: StrengthStart, logs: readonly CountedLog[]): boolean {
  const done = Object.keys(STRENGTH_START).filter((id) => timesSince(id, start.from, logs) > 0);
  return done.length === 0 || !start.heavier || done.some((id) => strengthStageOf(id, start, logs));
}

/**
 * The light start a new plan leaves. Without an answer about strength an older one goes on where it was, and so does
 * it after "Nog weinig" while it still has a step to go: only your own answer that you have done this before ends it.
 */
export function strengthStartFor(answers: Parameters<typeof beginsLight>[0], stored: StrengthStart | undefined, logs: readonly Pick<SessionLog, 'type' | 'templateId' | 'completedDate'>[], today: string): StrengthStart | undefined {
  const beginner = answers.strengthExperience === 'beginner';
  if (stored && (!answers.strength || !answers.strengthExperience || (beginner && stepsLeft(stored, logs)))) return stored;
  return beginsLight(answers, logs) ? { from: today } : undefined;
}

interface StrengthStartChange {
  name: string;
  lines: string[];
}

export interface StrengthStartView {
  // `offer`: a beginner without the light start. `running`: still building up. `ready`: the ordinary exercises may
  // come. `last`: the Akkoord is given, with fewer sets for now.
  kind: 'offer' | 'running' | 'ready' | 'last';
  title: string;
  sub: string;
  lines: string[];
  // Per training what becomes what: at the Akkoord, or in the next step while it runs.
  changes: StrengthStartChange[];
  // While it runs: what an Akkoord on the ordinary exercises would change right now.
  ahead?: StrengthStartChange[];
}

const planned = (templates: readonly SessionTemplate[], ids: ReadonlySet<string>) => templates.filter((t) => ids.has(t.id) && STRENGTH_START[t.id]);

function changesTo(templates: readonly SessionTemplate[], next: (t: SessionTemplate) => SessionTemplate): StrengthStartChange[] {
  return templates.flatMap((t) => {
    const to = next(t);
    const now = new Map((t.exercises ?? []).map((e) => [e.id, e.exerciseName]));
    const swaps = (to.exercises ?? []).flatMap((e) => {
      const was = now.get(e.id);
      return was && was !== e.exerciseName ? [strengthStartText.becomes(was, e.exerciseName)] : [];
    });
    const sets = (x: SessionTemplate) => (x.exercises ?? []).reduce((n, e) => n + e.sets, 0);
    const size = sets(t) !== sets(to) ? [strengthStartText.sets(sets(t), sets(to))] : [];
    const [was, will] = [t.durationVariants.full, to.durationVariants.full];
    const time = was !== will ? [strengthStartText.minutes(was, will)] : [];
    return swaps.length + size.length > 0 ? [{ name: lightName(t), lines: [...swaps, ...size, ...time] }] : [];
  });
}

/**
 * What Forge shows about the light start. `templates` are as they are now, `ordinary` as the app defines them;
 * `upcoming` holds the ids of the trainings that still come.
 */
export function strengthStartView(args: {
  start: StrengthStart | undefined;
  templates: readonly SessionTemplate[];
  ordinary: readonly SessionTemplate[];
  upcoming: ReadonlySet<string>;
  logs: readonly Pick<SessionLog, 'templateId' | 'completedDate' | 'type'>[];
  beginner: boolean;
  /** The level is no answer of yours: the app knows too little. */
  unknown?: boolean;
}): StrengthStartView | undefined {
  const { start, logs } = args;
  const mine = planned(args.templates, args.upcoming);
  if (mine.length === 0) return undefined;
  if (!start) {
    if (!args.beginner || logs.filter((l) => l.type === 'strength').length >= FEW_TRAININGS) return undefined;
    return { kind: 'offer', title: strengthStartText.offerTitle, sub: strengthStartText.offerSub, lines: [args.unknown ? strengthStartText.offerUnknown : strengthStartText.offerLine, strengthStartText.offerPath], changes: changesTo(mine, (t) => atStrengthStage(t, 1)) };
  }
  if (start.heavier) {
    return mine.some((t) => t.startStage) ? { kind: 'last', title: strengthStartText.title, sub: strengthStartText.lastSub, lines: [strengthStartText.lastLine], changes: [] } : undefined;
  }
  const waits = mine.filter((t) => STRENGTH_START[t.id].stages[2]);
  if (waits.length === 0) return undefined;
  const ordinary = new Map(args.ordinary.map((t) => [t.id, t]));
  const heavier = (t: SessionTemplate) => atStrengthStage(ordinary.get(t.id) ?? t, strengthStageOf(t.id, { ...start, heavier: '9999-12-31' }, []));
  const least = Math.min(...waits.map((t) => timesSince(t.id, start.from, logs)));
  const ahead = changesTo(waits, heavier);
  if (least >= 2 * TIMES_PER_STAGE) return { kind: 'ready', title: strengthStartText.readyTitle, sub: strengthStartText.readySub, lines: [strengthStartText.readyLine, strengthStartText.readyPath], changes: ahead };
  const step = least < TIMES_PER_STAGE ? 1 : 2;
  return {
    kind: 'running',
    title: strengthStartText.title,
    sub: strengthStartText.stepSub(step),
    lines: [step === 1 ? strengthStartText.stepOne : strengthStartText.stepTwo, strengthStartText.togo(step, step * TIMES_PER_STAGE - least)],
    changes: step === 1 ? changesTo(waits.filter((t) => t.startStage === 1), (t) => atStrengthStage(t, 2)) : ahead,
    ahead,
  };
}
