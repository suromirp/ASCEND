// The draft of a Krachtblok. From your choices it makes three things: the example (the week from the rules and what
// is really planned per group), the trainings (a SessionTemplate per day, with an id that is unique per block and
// never overwrites one), and the block with its settings. Saving happens only after Akkoord, all or nothing
// (strengthBlockAccept.ts). No clock, chance or storage here: the same input gives the same result, the ids included.

import { COOLDOWN_LOWER, COOLDOWN_UPPER, DYNAMIC_WARMUP } from '../../../data/stretches';
import { MUSCLE_LABEL, type Exercise, type MuscleGroup } from '../../../models/exercise';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { ExercisePrescription, SessionTemplate, Stretch } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { focusVerdict, groupLevelsFor, type FocusVerdictId } from './focusPlan';
import { setsText } from '../session/forgeReasons';
import type { FocusLevelGroup, FocusLevels } from './strengthSettings/focusLevels';
import type { FocusPlaces, StrengthAim } from './strengthSettings/strengthChoices';
import type { ForgePlanEntry, RampEntry } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { FOCUS_LEVEL_GROUPS, cleanFocusLevels } from './strengthSettings/focusLevels';
import { strengthBlockText } from '../../../text/strengthBlock';
import { DAY_KINDS, asBlockLayout, layoutOfKinds } from './blockLayout';
import { blockWeeks } from './strengthProgram';
import { weekValue } from '../muscles/muscleBudget';
import { HALF_SET } from './fillWeek';
import { exerciseKey } from './strengthHistory';
import { groupMuscles, layoutsFor, resolvedKinds, RUNNING_LEGS, weekFromRules, type BlockLayout, type DayKind, type RunDay, type WeekFromRules, type WeekRulesInput } from './weekFromRules';

/** 'keep' is "Je huidige trainingen houden": no new trainings, the block keeps its list. */
export type DraftLayout = BlockLayout | 'keep';
/**
 * Not higher, because the rule then gives no longer week: with 3 or more days the week is full around 60 to 75
 * minutes, and the training would reserve time that it does not fill.
 */
export const DRAFT_MINUTES = [30, 45, 60, 75, 90] as const;
export const DRAFT_MINUTES_STEP = 15;
const DRAFT_WEEKS = [4, 6, 8] as const;
export const ADVICE_WEEKS = 8;
/** The running block has no length and no end, as every first plan makes it, and you chose none. Akkoord then stores none either. */
export const NO_LENGTH = 0;

export interface StrengthBlockDraft {
  aim: StrengthAim;
  /** 1 to 5 times per week; 1 only when a second training has no day. */
  days: number;
  layout: DraftLayout;
  /** Minutes per training, 30 to 90 in steps of 15. */
  minutes: number;
  /** 4, 6 or 8 weeks, or what a running block already has: its own length, or `NO_LENGTH`. */
  weeks: number;
  levels: FocusLevels;
}

/** What the draft needs from outside. Without a setting the advice holds. */
export interface DraftContext {
  runs?: readonly RunDay[];
  /** Days on which the planner puts no strength training (busyDaysOfWeek in wizardContext.ts). */
  busyDays?: readonly number[];
  phaseId?: string;
  allowed?: (exercise: Exercise) => boolean;
  focusPlaces?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  /** Without a value the advice (on), as in resolveStrengthSettings. */
  repsFollowAim?: boolean;
  /** Your own target per muscle (ownTargets in focusPlan.ts). */
  own?: Partial<Record<MuscleGroup, number>>;
  /**
   * Your level at the start of the block. Akkoord stores it in the level of the block; without it the wizard counts
   * with Gevorderd.
   */
  blockLevel?: BlockLevel;
  /** Somebody who starts with strength (`startsWithStrength` in strengthLevel.ts). */
  starter?: boolean;
  /** The trainings of the running block (`running` in weekFromRules.ts). */
  running?: WeekRulesInput['running'];
  /** What was chosen for that block; a draft with the same choices keeps its week. */
  present?: Omit<StrengthBlockDraft, 'weeks' | 'layout'> & { layout: BlockLayout; heavyRunDays?: number };
}
export type BlockLevel = NonNullable<ForgePlanEntry['level']>;

/** The exercises per training of a block, for `running`; empty when a training holds none. */
function blockTrainings(strategy: StrengthProgramStrategy | undefined, templates: readonly SessionTemplate[]): NonNullable<WeekRulesInput['running']> {
  if (!strategy) return [];
  const byId = new Map(templates.map((t) => [t.id, t]));
  return strategy.sessionTemplateIds.slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))).map((id) => byId.get(id)?.exercises ?? []);
}

/**
 * What a draft needs to know of the present block, also when it is over: its trainings, and while it runs its choices.
 * Only a generated block has those.
 */
export function presentBlock(args: { strategy: StrengthProgramStrategy | undefined; over: boolean; templates: readonly SessionTemplate[]; model: StrengthSettings | undefined }): Pick<DraftContext, 'running' | 'present'> {
  const { strategy, over, templates, model } = args;
  const running = blockTrainings(strategy, templates);
  if (!strategy || running.length === 0) return {};
  const focus = model?.forgePlan?.[strategy.id]?.focus;
  const layout = asBlockLayout(strategy.splitType);
  const minutes = strategy.minutesPerSession;
  if (over || !strategy.generated || !focus?.aim || !layout || minutes === undefined) return { running };
  return { running, present: { aim: focus.aim, days: running.length, minutes, levels: cleanFocusLevels(focus.levels) ?? {}, layout, ...(focus.heavyRunDays !== undefined ? { heavyRunDays: focus.heavyRunDays } : {}) } };
}

const levelOf = (levels: FocusLevels, g: FocusLevelGroup) => levels[g] ?? 'normaal';
function sameChoices(draft: StrengthBlockDraft, present: NonNullable<DraftContext['present']>): boolean {
  return draft.aim === present.aim && draft.days === present.days && draft.minutes === present.minutes && (draft.layout === 'auto' || draft.layout === present.layout)
    && FOCUS_LEVEL_GROUPS.every((g) => levelOf(draft.levels, g) === levelOf(present.levels, g));
}

/** With 'keep' the example counts with Automatisch; it makes no trainings. */
export function draftWeekInput(draft: StrengthBlockDraft, ctx: DraftContext = {}): WeekRulesInput {
  return {
    days: draft.days,
    minutes: draft.minutes,
    aim: draft.aim,
    levels: draft.levels,
    runs: ctx.runs ?? [],
    ...(ctx.busyDays && ctx.busyDays.length > 0 ? { busyDays: ctx.busyDays } : {}),
    layout: draft.layout === 'keep' ? 'auto' : draft.layout,
    repsFollowAim: ctx.repsFollowAim ?? true,
    ...(ctx.allowed ? { allowed: ctx.allowed } : {}),
    ...(ctx.phaseId ? { phaseId: ctx.phaseId } : {}),
    ...(ctx.focusPlaces !== undefined ? { places: ctx.focusPlaces } : {}),
    ...(ctx.setsPerSession !== undefined ? { setsPerSession: ctx.setsPerSession } : {}),
    ...(ctx.spareLegs !== undefined ? { spareLegs: ctx.spareLegs } : {}),
    ...(ctx.fewerPlacesWhenRunning !== undefined ? { fewerPlacesWhenRunning: ctx.fewerPlacesWhenRunning } : {}),
    ...(ctx.own ? { own: ctx.own } : {}),
    ...(ctx.blockLevel ? { groupLevels: groupLevelsFor(ctx.blockLevel) } : {}),
    ...(ctx.starter ? { starter: true } : {}),
    ...(ctx.running ? { running: ctx.running } : {}),
    ...(ctx.present && sameChoices(draft, ctx.present) ? { same: ctx.present.layout, sameHeavyRunDays: ctx.present.heavyRunDays } : {}),
  };
}

// One tap asks for the same week a few times: the example, the layout of Automatisch, whether something changed.
const WEEKS = new WeakMap<DraftContext, Map<string, WeekFromRules>>();
function draftWeek(draft: StrengthBlockDraft, ctx: DraftContext): WeekFromRules {
  const input = draftWeekInput(draft, ctx);
  const known = WEEKS.get(ctx) ?? new Map<string, WeekFromRules>();
  WEEKS.set(ctx, known);
  const key = JSON.stringify([input.aim, input.days, input.minutes, input.layout, input.same, FOCUS_LEVEL_GROUPS.map((g) => levelOf(draft.levels, g))]);
  const week = known.get(key) ?? weekFromRules(input);
  known.set(key, week);
  return week;
}
/** The kinds of day of a draft, before they get weekdays. */
export const draftKinds = (draft: StrengthBlockDraft, ctx: DraftContext = {}): DayKind[] => resolvedKinds(draftWeekInput(draft, ctx), () => draftWeek(draft, ctx));

/**
 * The layout that Akkoord stores; Automatisch is never the value in the block. What Automatisch picks depends on the
 * levels and the heavy running days of that moment, so without the resolved layout a later calculation could give the
 * block a different week than the trainings that are already there. With 'keep' there is none.
 */
export function resolveLayout(draft: StrengthBlockDraft, ctx: DraftContext = {}): BlockLayout | undefined {
  if (draft.layout === 'keep') return undefined;
  return layoutOfKinds(draftKinds(draft, ctx));
}

// The own muscles of a group, for the number on the screen. The rear delts belong to back and shoulders both and do
// not count here; glutes share their muscle with the legs.
const OWN_MUSCLES: Record<FocusLevelGroup, readonly MuscleGroup[]> = {
  rug: ['lats', 'upper_back'], borst: ['chest'], schouders: ['side_delts'], armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings'], bil: ['glutes'], kuit: ['calves'], romp: ['core'],
};

/** Direct sets per week of the own muscles of a group, to compare one week of trainings with another. */
export function groupSetsPerWeek(trainings: readonly (readonly ExercisePrescription[])[], group: FocusLevelGroup): number {
  const week = weekValue(trainings);
  return OWN_MUSCLES[group].reduce((n, m) => n + week[m], 0);
}

interface DraftGroupLine {
  group: FocusLevelGroup;
  /** What is really planned, in direct sets per week, rounded to half a set. */
  sets: number;
  /** What the plan asked for. */
  asked: number;
  verdict: FocusVerdictId;
  /**
   * A muscle of the group is really below its target (isRealShortfall in weekFromRules.ts). A muscle just below it is
   * no shortfall.
   */
  short: boolean;
  warn: boolean;
  /** "15 sets per week, ruim" or "6 sets per week, meer past niet". */
  text: string;
  /** A group on Meer with fewer sets than in the running block or without the emphasis, and why. */
  fewer?: string;
}

export interface DraftPreview {
  week: WeekFromRules;
  lines: DraftGroupLine[];
}

const MORE_DOES_NOT_FIT = 'meer past niet';

function fewerText(less: WeekFromRules['less']): string {
  const t = strengthBlockText.emphasis;
  const why = { tijd: t.timeFull, training: t.trainingsFull, plafond: t.enough };
  const muscles = less.map((x, i) => (i === 0 ? t.first : t.next)(i === 0 ? MUSCLE_LABEL[x.muscle] : MUSCLE_LABEL[x.muscle].toLowerCase(), setsText(x.done), t.before(setsText(x.was), x.than === 'nu')));
  return [t.counted(muscles.join(', ')), ...new Set(less.map((x) => why[x.why]))].join(' ');
}

// The trainings as you do them: exercise, sets and reps, whatever their order in the week.
const trainingsOf = (days: NonNullable<WeekRulesInput['running']>): string =>
  days.map((d) => d.map((x) => `${exerciseKey(x.id, x.exerciseName).key} ${x.sets} ${x.reps}`).sort().join()).sort().join('|');

/**
 * Whether the week of this draft differs from the trainings of the running block. That can be with the same choices: the
 * heavy running days, a target of your own, the goal, your level or a setting changed since.
 */
export function otherWeek(draft: StrengthBlockDraft, ctx: DraftContext): boolean {
  if (!ctx.running || draft.layout === 'keep') return false;
  return trainingsOf(draftWeek(draft, ctx).days.map((d) => d.slots)) !== trainingsOf(ctx.running);
}

/** Whether heavy running days fell away since Akkoord and thighs or hamstrings get more sets for it, neither fewer. */
export function legsComeBack(draft: StrengthBlockDraft, ctx: DraftContext): boolean {
  const { r, week } = draftWeek(draft, ctx);
  if (!ctx.running || r >= (ctx.present?.heavyRunDays ?? 0)) return false;
  const now = weekValue(ctx.running);
  const gains = RUNNING_LEGS.map((m) => week[m] - now[m]);
  return Math.max(...gains) >= HALF_SET && Math.min(...gains) >= 0;
}

/**
 * Per group: the plan plus the smallest deviation of its own muscles, which is what the week plans minus what the
 * plan asked. The target of the arms holds the half sets of big exercises, and those cancel out this way.
 */
export function draftPreview(draft: StrengthBlockDraft, ctx: DraftContext = {}): DraftPreview {
  const week = draftWeek(draft, ctx);
  const groups = week.plan?.groups ?? {};
  const shortSet = new Set(week.low);
  const lines: DraftGroupLine[] = FOCUS_LEVEL_GROUPS.filter((g) => groups[g] !== undefined).map((g) => {
    const asked = groups[g] as number;
    const own = OWN_MUSCLES[g].filter((m) => week.targets[m] > 0);
    const diff = own.length > 0 ? Math.min(...own.map((m) => week.week[m] - week.targets[m])) : 0;
    const lowOwn = own.filter((m) => shortSet.has(m));
    const short = lowOwn.length > 0;
    // A group that says "meer past niet" never shows more sets than the plan asked, and never the target itself (no
    // "4 van 4, meer past niet" at 3.75): down to a half set, from the muscle that really falls short.
    const lowDiff = short ? Math.min(...lowOwn.map((m) => week.week[m] - week.targets[m])) : 0;
    const sets = short ? Math.max(0, Math.min(Math.floor((asked + lowDiff) * 2) / 2, asked - 0.5)) : Math.max(0, Math.round((asked + diff) * 2) / 2);
    // A group with a target of its own below the floor (the trunk at 2) is not "te weinig" when it reaches its
    // target.
    const rawVerdict = focusVerdict(sets);
    const v = !short && rawVerdict.id === 'te_weinig' ? { id: 'vasthouden' as const, text: 'vasthouden', warn: false } : rawVerdict;
    const text = `${setsText(sets)} sets per week, ${short ? MORE_DOES_NOT_FIT : v.text}`;
    const less = week.plan?.levels[g] === 'meer' ? week.less.filter((x) => groupMuscles(g).includes(x.muscle) && x.was - x.done >= HALF_SET) : [];
    return { group: g, sets, asked, verdict: v.id, short, warn: short || v.warn, text, ...(less.length > 0 ? { fewer: fewerText(less) } : {}) };
  });
  return { week, lines };
}

const cooldownFor = (k: DayKind): Stretch[] => {
  const d = DAY_KINDS[k];
  if (d.legs === 'geen') return COOLDOWN_UPPER;
  return d.upper ? [...COOLDOWN_UPPER, ...COOLDOWN_LOWER] : COOLDOWN_LOWER;
};

const ID_PREFIX = 'tpl_kb_';
/**
 * The ids are `tpl_kb_<block id>_<revision>_<n>`. The revision is the first one that does not exist yet, so a changed
 * block gets new ids and a training is never overwritten.
 */
export function nextRevision(blockId: string, existingIds: readonly string[]): number {
  const head = `${ID_PREFIX}${blockId}_`;
  let max = 0;
  for (const id of existingIds) {
    if (!id.startsWith(head)) continue;
    const rev = Number(id.slice(head.length).split('_')[0]);
    if (Number.isInteger(rev) && rev > max) max = rev;
  }
  return max + 1;
}

export const isGeneratedTemplateId = (id: string): boolean => id.startsWith(ID_PREFIX);

/**
 * The short version: 75 percent of your minutes, rounded to 5, the same rule as shortOf in adviceShared.ts. Without
 * `short` the planner and the race block would skip a generated leg day when they shorten, because they read
 * `durationVariants.short`.
 */
export const shortMinutesOf = (full: number): number => Math.max(15, Math.round((full * 0.75) / 5) * 5);
export const GENERATED_MINIMUM_MINUTES = 20;
/**
 * The duration of a generated training is a result: what the rule plans (8 minutes of warming up, 3 per compound set,
 * 2 per isolation set), rounded up to 5 minutes. The minutes you chose are the ceiling.
 */
export const estimatedMinutesOf = (planned: number, ceiling: number): number => (planned > 0 ? Math.min(ceiling, Math.ceil(planned / 5) * 5) : ceiling);

/** The trainings from the example, in the order of the week. With 'keep' none. */
export function draftTemplates(args: { draft: StrengthBlockDraft; week: WeekFromRules; blockId: string; existingIds: readonly string[] }): SessionTemplate[] {
  const { draft, week, blockId, existingIds } = args;
  if (draft.layout === 'keep') return [];
  const rev = nextRevision(blockId, existingIds);
  const seen: Partial<Record<string, number>> = {};
  return week.days.map((d, i) => {
    const family = DAY_KINDS[d.kind].family;
    const n = seen[family] ?? 0;
    seen[family] = n + 1;
    const id = `${ID_PREFIX}${blockId}_${rev}_${i + 1}`;
    const full = estimatedMinutesOf(d.minutes, draft.minutes);
    const short = shortMinutesOf(full);
    return {
      id,
      // No revision behind the name: a changed block keeps "Upper A". The id is what tells two versions apart.
      name: `${family} ${String.fromCharCode(65 + n)}`,
      type: 'strength',
      focus: d.label,
      durationVariants: { full, short, minimum: Math.min(GENERATED_MINIMUM_MINUTES, short) },
      // Every exercise gets an id of its own within the training; the exercise itself stays as the rule gave it.
      exercises: d.slots.map((s) => ({ ...s, id: `kb_${s.id.split(':').at(-1)}` })),
      warmup: DYNAMIC_WARMUP,
      cooldown: cooldownFor(d.kind),
      baseStressProfile: { ...DAY_KINDS[d.kind].stress },
    };
  });
}

/**
 * The lengths you can still choose. A running block keeps its start, so a length that would already be over today is
 * not one: the block would stop the moment you agree.
 */
export function weeksLeftToChoose(start: string, today: string): readonly number[] {
  return DRAFT_WEEKS.filter((n) => addDays(start, n * 7) > today);
}

/**
 * A length that can not be chosen takes that of the running block, so every screen shows the real end. For a new block
 * it becomes the advice.
 */
export function settledWeeks(weeks: number, running: RunningLength | undefined, today: string): number {
  if (weeksLeftToChoose(running?.startDate ?? today, today).includes(weeks)) return weeks;
  return running ? blockWeeks(running) ?? NO_LENGTH : ADVICE_WEEKS;
}

type RunningLength = Pick<StrengthProgramStrategy, 'startDate' | 'plannedBlockWeeks' | 'plannedEndDate'>;

/** What the step shows: the lengths that are left, plus what the running block has (also `NO_LENGTH`), so you can always go back to it. */
export function lengthChoices(running: RunningLength | undefined, today: string): readonly number[] {
  const left = weeksLeftToChoose(running?.startDate ?? today, today);
  const own = running ? blockWeeks(running) ?? NO_LENGTH : undefined;
  return own === undefined || left.includes(own) ? left : [...left, own].sort((a, b) => a - b);
}

/** Only with a running block that has exactly as many trainings as you choose. */
export function keepAvailable(current: StrengthProgramStrategy | undefined, existingIds: readonly string[], days: number): { ok: true } | { ok: false; reason: string } {
  if (!current) return { ok: false, reason: 'Je hebt nog geen blok met eigen trainingen.' };
  const have = (current.sessionTemplateIds ?? []).filter((id) => existingIds.includes(id)).length;
  if (have === 0) return { ok: false, reason: 'Je hebt nog geen blok met eigen trainingen.' };
  if (have !== days) return { ok: false, reason: `Je hebt er ${have} en kiest ${days} keer.` };
  return { ok: true };
}

/** The layouts you can choose for a number of days, plus 'keep' when that is possible. */
export function draftLayouts(days: number, keep: boolean): DraftLayout[] {
  return [...layoutsFor(days), ...(keep ? (['keep'] as const) : [])];
}

/**
 * A running block keeps its id and start; the end moves only when you chose another length. Without a block, or with
 * one that is over, a new block starts on `start`. With 'keep' exactly the current list, in the same order.
 */
export function draftStrategy(args: {
  draft: StrengthBlockDraft;
  current: StrengthProgramStrategy | undefined;
  over: boolean;
  templateIds: readonly string[];
  today: string;
  id: string;
  now: string;
  /** The resolved layout (`resolveLayout`); without it, what the draft had. */
  layout?: BlockLayout;
  /** The weekdays of the example (0 is Monday), in the order of `templateIds`: a preference for the planner. */
  weekdays?: readonly number[];
  /** From when a new block counts (`newBlockStart`); without it today. */
  start?: string;
}): StrengthProgramStrategy {
  const { draft, current, over, templateIds, today, id, now, start = today } = args;
  const keep = draft.layout === 'keep';
  const ids = keep && current ? [...current.sessionTemplateIds] : [...templateIds];
  const shape = {
    sessionsPerWeek: keep ? Math.round(draft.days) : ids.length,
    sessionTemplateIds: ids,
    splitType: keep ? current?.splitType || 'auto' : args.layout ?? draft.layout,
    // With 'keep' the minutes of the block stay (or none): the trainings do not change, so their time does not
    // either.
    ...(keep ? (current?.minutesPerSession !== undefined ? { minutesPerSession: current.minutesPerSession } : {}) : { minutesPerSession: draft.minutes }),
    ...(keep ? (current?.generated !== undefined ? { generated: current.generated } : {}) : { generated: true }),
    ...(keep ? (current?.preferredWeekdays ? { preferredWeekdays: [...current.preferredWeekdays] } : {}) : preferredOf(args.weekdays, ids.length)),
    updatedAt: now,
  };
  if (current && !over) {
    const sameWeeks = blockWeeks(current) === draft.weeks || !weeksLeftToChoose(current.startDate, today).includes(draft.weeks);
    const end = sameWeeks ? {} : { plannedBlockWeeks: draft.weeks, plannedEndDate: addDays(current.startDate, draft.weeks * 7) };
    const base: StrengthProgramStrategy = { ...current, ...end, ...shape };
    if (keep && current.generated === undefined) delete base.generated;
    // New trainings without weekdays: the preference of the old trainings no longer holds.
    if (!('preferredWeekdays' in shape)) delete base.preferredWeekdays;
    return base;
  }
  const weeks = settledWeeks(draft.weeks, undefined, today);
  return {
    id,
    source: 'manual',
    startDate: start,
    plannedBlockWeeks: weeks,
    plannedEndDate: addDays(start, weeks * 7),
    status: 'active',
    createdAt: now,
    ...shape,
  };
}

// Only when there is exactly one valid day for every training.
function preferredOf(weekdays: readonly number[] | undefined, count: number): { preferredWeekdays?: number[] } {
  if (!weekdays || weekdays.length !== count || count === 0) return {};
  if (!weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return {};
  return { preferredWeekdays: [...weekdays] };
}

/**
 * The settings at Akkoord.
 * - `muscles` stays the muscles of the groups on Meer, so everything that reads `muscles` keeps working. With the
 *   same levels as now, the day of choosing stays.
 * - `ramp` is the build-up of this Akkoord (strengthRamp.ts); null takes an old one away, without a value it stays.
 * - `level` is the level the wizard counted with; from here on Forge and Week per spier read it too.
 * - `heavyRunDays` is how many heavy running days the week was made with; keeping the trainings keeps the old number.
 * - `at` is the moment of this Akkoord: rows of an earlier one for starting or fixing the build-up no longer count.
 */
export function draftStrengthModel(model: StrengthSettings | undefined, draft: StrengthBlockDraft, strategyId: string, today: string, ramp?: RampEntry | null, level?: BlockLevel, at?: string, heavyRunDays?: number): StrengthSettings {
  const levels = cleanFocusLevels(draft.levels);
  const plan: Record<string, ForgePlanEntry> = { ...(model?.forgePlan ?? {}) };
  const entry: ForgePlanEntry = { ...(plan[strategyId] ?? {}) };
  if (!levels) delete entry.focus;
  else {
    const muscles = [...new Set(FOCUS_LEVEL_GROUPS.filter((g) => levels[g] === 'meer').flatMap((g) => groupMuscles(g)))];
    const before = entry.focus;
    const same = before?.levels && JSON.stringify(cleanFocusLevels(before.levels)) === JSON.stringify(levels);
    const heavy = draft.layout === 'keep' ? before?.heavyRunDays : heavyRunDays;
    entry.focus = { muscles, from: same && before ? before.from : today, levels, aim: draft.aim, ...(heavy !== undefined ? { heavyRunDays: heavy } : {}) };
  }
  if (ramp === null) delete entry.ramp;
  else if (ramp) entry.ramp = ramp;
  if (level) entry.level = level;
  if (at) entry.acceptedAt = at;
  plan[strategyId] = entry;
  return { ...(model ?? {}), strengthAim: draft.aim, forgePlan: plan };
}
