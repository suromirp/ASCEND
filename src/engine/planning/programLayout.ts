// The phases are counted backward from the day of the main goal, so the taper always lands right before departure
// and the basis takes the time that is left. Without a goal date the four blocks are followed by "Onderhoud", which
// keeps growing, so no week is ever empty.

import { PHASE_TAPER, WAVE_LENGTH, phaseWaveLength, type Phase, type Program, type ProgramDirection, type ProgramDirectionId, type ResolvedProgramPosition } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { TrainingGoal, GoalMilestone } from '../../models/goals';
import { addDays, daysBetween, localDateOf, mondayOfWeek } from '../../utils/dates';
import { goalTiming } from '../goals/goalRoute';
import { mainGoal } from '../goals/mainGoal';
import { steeringGoals } from '../goals/wishGoal';
import { goalEndDay, readGoalClosing } from '../goals/goalClosingState';

export const PHASE_BASE = 'phase_1';
export const PHASE_BUILD = 'phase_2';
export const PHASE_MOUNTAIN = 'phase_3';
export const PHASE_EXPEDITION = 'phase_4';
export { PHASE_TAPER, WAVE_LENGTH };
export const PHASE_MAINTENANCE = 'phase_onderhoud';
// Without a goal: neutral waves of three build weeks and one light week, without mountain capacity or a backpack.
export const PHASE_WAVE = 'phase_golf';
// The beginner's start: the first weeks of a direction, without hard training.
export const PHASE_WAVE_START = 'phase_golf_start';
export const isWavePhase = (id: string | undefined): boolean => id === PHASE_WAVE || id === PHASE_WAVE_START;

const PHASE_TEXT: Record<string, { name: string; description: string }> = {
  [PHASE_BASE]: {
    name: 'BASISFASE',
    description: 'Kracht, een rustige aerobe basis en het weekendblok met heuvels en een lange duurloop. Golven van vier weken: wennen, opbouw, zwaarste week, rustweek.',
  },
  [PHASE_BUILD]: {
    name: 'OPBOUW',
    description: 'Je lopen bouwen echt op: de lange duurloop groeit elk blok ongeveer 10% tot rond de 2 uur, de rustige loop wordt langer, en als het goed gaat volgt een voorstel voor een extra training.',
  },
  [PHASE_MOUNTAIN]: {
    name: 'BERGCAPACITEIT',
    description: 'De lange zondag wordt een bergtocht: meer hoogtemeters omhoog en omlaag, en de rugzak gaat in stappen van 1 tot 2 kg richting je rugzakdoel, nooit in dezelfde week als meer hoogtemeters.',
  },
  [PHASE_EXPEDITION]: {
    name: 'EXPEDITIEKLAAR',
    description: 'Twee wandeldagen achter elkaar in het weekend, met de rugzak op tochtgewicht (in de zwaarste weken tot 1 kg erboven). Voor een tocht van één dag blijft het bij de zondag.',
  },
  [PHASE_TAPER]: {
    name: 'NAAR DE START',
    description: 'Minder volume, dezelfde intensiteit. Je komt fris aan de start. Geen nieuwe zware afdalingen meer.',
  },
  [PHASE_WAVE_START]: {
    name: 'RUSTIG BEGINNEN',
    description: 'De eerste vier weken van je richting alleen makkelijk: de heuvelloop is dan een herstelloop. Zo went je lichaam eerst aan het ritme, en elke week wordt het iets meer. Daarna lopen je weken gewoon in golven.',
  },
  [PHASE_WAVE]: {
    name: 'GOLVEN',
    description: 'Je hebt geen doel met een datum. Je weken lopen in golven van vier: drie weken opbouwen, dan een lichtere week. Er komt geen bergtocht en geen rugzak in, tot je een tocht als doel kiest.',
  },
  [PHASE_MAINTENANCE]: {
    name: 'ONDERHOUD',
    description: 'Er is geen doeldatum ingesteld. Je houdt vast wat je hebt opgebouwd tot je een nieuw doel kiest.',
  },
};

function phase(id: string, order: number, weekCount: number): Phase {
  return { id, order, weekCount, ...PHASE_TEXT[id] };
}
const basePhase = phase;

/** The date of the main goal, the one with the Ascent Ladder, only while it is active and still ahead. */
export function programAnchorDate(goals: TrainingGoal[], milestones: GoalMilestone[], today: string): string | undefined {
  const withLadder = new Set(milestones.map((m) => m.goalId));
  const main = mainGoal(goals, withLadder);
  if (!main || main.status !== 'active') return undefined;
  return main.targetDate > today ? main.targetDate : undefined;
}

/**
 * The day the plan ends. Unlike `programAnchorDate` it keeps the day of the main goal once that day has come, so no
 * maintenance weeks appear on the trip itself. With `after` on "maintain" those weeks follow once the trip is over,
 * never during it.
 * After a closing, `closingEndDay` decides. `chosen` holds the settings of the direction: a direction chosen after
 * the closing lets the plan run on.
 */
export function planEndDay(goals: TrainingGoal[], milestones: GoalMilestone[], today: string, after: 'stop' | 'maintain' = 'stop', chosen?: { directionStart?: unknown; goalWithoutDate?: unknown }): string | undefined {
  return planLayoutDay(goals, milestones, today, after) ?? closingEndDay(goals, chosen);
}

/**
 * The day the phases are counted back to. The end of a plan after a closing is not a goal, so it gets no taper and
 * no phases.
 */
export function planLayoutDay(goals: TrainingGoal[], milestones: GoalMilestone[], today: string, after: 'stop' | 'maintain' = 'stop'): string | undefined {
  const ahead = programAnchorDate(goals, milestones, today);
  if (ahead) return ahead;
  const withLadder = new Set(milestones.map((m) => m.goalId));
  const main = mainGoal(goals, withLadder);
  if (main?.status === 'active') {
    if (after === 'maintain' && goalTiming(main, today).state === 'past') return undefined;
    return main.targetDate;
  }
  // An older closing stored "Niet nu" as `later`: the goal day stays the end of the plan.
  const closed = goals.find((g) => g.status === 'completed' && withLadder.has(g.id) && readGoalClosing(g.closing)?.next === 'later');
  if (!closed || !goals.every((g) => g.status !== 'active' || !withLadder.has(g.id))) return undefined;
  return after === 'maintain' ? undefined : closed.targetDate;
}

/**
 * The end of the plan after a closing with `stop` or `goal`: the day after the recovery, or without recovery the
 * day after the closing. Not while another goal is active or paused, and not once a direction started on or after
 * the closing day. The other choices (`direction`, `onward`, `later`) give no end here.
 */
export function closingEndDay(goals: readonly TrainingGoal[], chosen?: { directionStart?: unknown; goalWithoutDate?: unknown }): string | undefined {
  // A wish, a goal without a date, does not keep the plan open after a closing.
  if (steeringGoals(goals, chosen).some((g) => g.status === 'active' || g.status === 'paused')) return undefined;
  const latest = goals
    .map((g) => ({ g, c: g.status === 'completed' ? readGoalClosing(g.closing) : undefined }))
    .filter((x): x is { g: TrainingGoal; c: NonNullable<ReturnType<typeof readGoalClosing>> } => !!x.c)
    .sort((a, b) => b.c.closedAt.localeCompare(a.c.closedAt))[0];
  if (!latest || (latest.c.next !== 'stop' && latest.c.next !== 'goal')) return undefined;
  const closedDay = localDateOf(latest.c.closedAt);
  const start = typeof chosen?.directionStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(chosen.directionStart) ? chosen.directionStart : undefined;
  if (start && start >= closedDay) return undefined;
  if (latest.c.recovery) return addDays(latest.c.recovery.until, 1);
  const end = goalEndDay(latest.g);
  const after = addDays(closedDay, 1);
  return end && addDays(end, 1) > after ? addDays(end, 1) : after;
}

/**
 * What switching "Na je hoofddoel" does. Before and during the goal it changes nothing yet, so it can be stored
 * directly. Once the goal is past it adds weeks or takes sessions off, so it must be a proposal with "Akkoord".
 */
export function afterMainGoalChange(
  goals: TrainingGoal[],
  milestones: GoalMilestone[],
  today: string,
  planned: PlannedSession[],
  logs: SessionLog[],
  from: 'stop' | 'maintain',
  to: 'stop' | 'maintain',
): { proposal: boolean; lines: string[] } {
  if (from === to) return { proposal: false, lines: [] };
  const withLadder = new Set(milestones.map((m) => m.goalId));
  const main = mainGoal(goals, withLadder);
  if (!main || goalTiming(main, today).state !== 'past') return { proposal: false, lines: [] };
  if (to === 'maintain') {
    return { proposal: true, lines: ['Vanaf deze week weer gewone onderhoudsweken, met je weekschema en je rustdag.', 'Je geschiedenis blijft zoals hij is.'] };
  }
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const open = planned.filter((s) => s.scheduledDate >= today && s.status !== 'skipped' && !logged.has(s.id)).length;
  if (open === 0) return { proposal: false, lines: [] };
  return {
    proposal: true,
    lines: [`${open} geplande ${open === 1 ? 'training gaat' : 'trainingen gaan'} van de planning. Tot je een nieuw doel kiest, wordt er niets meer gepland.`, 'Wat je al deed blijft staan.'],
  };
}

// Rounded up: a goal on a Wednesday still gets the Monday and Tuesday of that week.
function weeksUntilGoal(startDate: string, goalDate: string): number {
  return Math.ceil(daysBetween(mondayOfWeek(startDate), goalDate) / 7);
}

// What is not set follows the automatic layout. Normally the basis fills the weeks that are left; with a basis of
// your own the "Opbouw" takes them instead.
export type AdjustablePhaseId = typeof PHASE_BASE | typeof PHASE_BUILD | typeof PHASE_MOUNTAIN | typeof PHASE_EXPEDITION | typeof PHASE_TAPER;
export type PhaseLengthOverrides = Partial<Record<AdjustablePhaseId, number>>;

// In weeks. The taper goes per week, the other phases per whole wave, so the rest week stays the fourth.
export const PHASE_LENGTH_LIMITS: Record<AdjustablePhaseId, { step: number; min: number; max: number }> = {
  [PHASE_BASE]: { step: WAVE_LENGTH, min: WAVE_LENGTH, max: 24 },
  [PHASE_BUILD]: { step: WAVE_LENGTH, min: 0, max: 24 },
  [PHASE_MOUNTAIN]: { step: WAVE_LENGTH, min: 0, max: 16 },
  [PHASE_EXPEDITION]: { step: WAVE_LENGTH, min: 0, max: 8 },
  [PHASE_TAPER]: { step: 1, min: 0, max: 3 },
};

function clampLength(id: AdjustablePhaseId, value: number): number {
  const { step, min, max } = PHASE_LENGTH_LIMITS[id];
  return Math.min(max, Math.max(min, Math.round(value / step) * step));
}

export function layoutPhasesForGoal(startDate: string, goalDate: string, overrides: PhaseLengthOverrides = {}): Phase[] | null {
  const total = weeksUntilGoal(startDate, goalDate);
  if (total < 1) return null;
  const pick = (id: AdjustablePhaseId, auto: number, rest: number) =>
    Math.min(rest, overrides[id] !== undefined ? clampLength(id, overrides[id]!) : auto);
  // A choice that does not fit before the goal is shortened, from the earliest phase on, because the order below
  // gives the phases closest to the goal their weeks first.
  let rest = total;
  const taper = pick(PHASE_TAPER, total >= 8 ? 2 : total >= 3 ? 1 : 0, rest);
  rest -= taper;
  const expedition = pick(PHASE_EXPEDITION, Math.min(WAVE_LENGTH, rest), rest);
  rest -= expedition;
  const mountain = pick(PHASE_MOUNTAIN, Math.min(rest >= 20 ? 8 : WAVE_LENGTH, rest), rest);
  rest -= mountain;
  let build: number;
  let basis: number;
  if (overrides[PHASE_BASE] !== undefined) {
    basis = Math.min(rest, clampLength(PHASE_BASE, overrides[PHASE_BASE]!));
    build = rest - basis;
  } else {
    build = pick(PHASE_BUILD, Math.min(rest >= 24 ? 12 : rest >= 12 ? 8 : WAVE_LENGTH, rest), rest);
    basis = rest - build;
  }
  const counts: [string, number][] = [
    [PHASE_BASE, basis],
    [PHASE_BUILD, build],
    [PHASE_MOUNTAIN, mountain],
    [PHASE_EXPEDITION, expedition],
    [PHASE_TAPER, taper],
  ];
  return counts.filter(([, n]) => n > 0).map(([id, n], i) => phase(id, i + 1, n));
}

// Keeps at least `horizonWeeks` of planning ahead of today.
export function layoutPhasesWithoutGoal(startDate: string, today: string, horizonWeeks = 12): Phase[] {
  return withMaintenance([PHASE_BASE, PHASE_BUILD, PHASE_MOUNTAIN, PHASE_EXPEDITION].map((id, i) => phase(id, i + 1, WAVE_LENGTH)), startDate, today, horizonWeeks);
}

function withMaintenance(blocks: Phase[], startDate: string, today: string, horizonWeeks = 12): Phase[] {
  const neededWeeks = Math.floor(daysBetween(mondayOfWeek(startDate), mondayOfWeek(today)) / 7) + 1 + horizonWeeks;
  const extra = neededWeeks - blocks.reduce((sum, p) => sum + p.weekCount, 0);
  if (extra <= 0) return blocks;
  // Whole waves, so the light week stays where it belongs.
  return [...blocks, phase(PHASE_MAINTENANCE, blocks.length + 1, Math.ceil(extra / WAVE_LENGTH) * WAVE_LENGTH)];
}

// Which week of the wave a date is follows from the calendar and is never stored per week.
// `waveStart` is the Monday the direction began. The waves count from there, so the first week of the wave is the
// week of the choice; the weeks before it are a piece of their own. `beginnerWeeks` count as the first wave, so the
// later waves keep their rhythm.
export function layoutWaves(startDate: string, today: string, horizonWeeks = 12, waveStart?: string, beginnerWeeks = 0, wave?: { length: number; light: boolean }): Phase[] {
  const len = wave ? phaseWaveLength({ wave }) : WAVE_LENGTH;
  const phase = (id: string, order: number, weekCount: number): Phase => ({ ...basePhase(id, order, weekCount), ...(wave ? { wave: { length: len, light: wave.light } } : {}) });
  const first = mondayOfWeek(startDate);
  const neededWeeks = Math.max(1, Math.floor(daysBetween(first, mondayOfWeek(today)) / 7) + 1 + horizonWeeks);
  const rawLead = waveStart ? Math.floor(daysBetween(first, mondayOfWeek(waveStart)) / 7) : 0;
  const lead = rawLead > 0 && rawLead < neededWeeks ? rawLead : 0;
  const out: Phase[] = [];
  if (lead > 0) out.push(phase(PHASE_WAVE, out.length + 1, lead));
  // Rounded up to whole waves, so the later waves stay in step with the direction.
  const begin = waveStart && rawLead >= 0 && rawLead < neededWeeks && beginnerWeeks > 0 ? Math.ceil(beginnerWeeks / len) * len : 0;
  if (begin > 0) out.push(phase(PHASE_WAVE_START, out.length + 1, begin));
  const rest = Math.max(1, neededWeeks - lead - begin);
  out.push(phase(PHASE_WAVE, out.length + 1, Math.ceil(rest / len) * len));
  return out;
}

/**
 * `free` means there is no goal at all and gives the neutral waves. A goal without a date keeps the fixed blocks,
 * so a plan with a goal does not change. `runsOn` adds maintenance after the goal, for a day that does not end the plan.
 */
export function layoutPhases(startDate: string, goalDate: string | undefined, today: string, overrides?: PhaseLengthOverrides, opts: { free?: boolean; waveStart?: string; beginnerWeeks?: number; wave?: { length: number; light: boolean }; runsOn?: boolean } = {}): Phase[] {
  if (goalDate) {
    const toGoal = layoutPhasesForGoal(startDate, goalDate, overrides);
    if (toGoal) return opts.runsOn ? withMaintenance(toGoal, startDate, today) : toGoal;
  }
  return opts.free ? layoutWaves(startDate, today, 12, opts.waveStart, opts.beginnerWeeks, opts.wave) : layoutPhasesWithoutGoal(startDate, today);
}

/** The header of Today in a wave, and nothing outside one. */
export function waveHeader(position: ResolvedProgramPosition | null | undefined): string | undefined {
  if (!position || !isWavePhase(position.phase.id)) return undefined;
  if (position.phase.wave && !position.phase.wave.light && position.phase.id === PHASE_WAVE) return 'Je vaste week';
  const len = phaseWaveLength(position.phase);
  return `Week ${((position.weekInPhase - 1) % len) + 1} van ${len} van je golf`;
}

// Read defensively, because an old or damaged backup may hold anything.
const PROGRAM_DIRECTIONS: ProgramDirectionId[] = ['maintain', 'improve', 'stronger', 'easy'];
export function readProgramDirection(raw: unknown): ProgramDirection | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { id?: unknown; factors?: unknown };
  const id = PROGRAM_DIRECTIONS.find((d) => d === r.id);
  if (!id) return undefined;
  const factors = Array.isArray(r.factors) && r.factors.length >= 1 && r.factors.length <= 8 && r.factors.every((f) => typeof f === 'number' && Number.isFinite(f) && f > 0 && f <= 3) ? (r.factors as number[]) : undefined;
  return { id, ...(factors ? { factors } : {}) };
}

export function programEndDate(program: Program): string {
  const weeks = program.phases.reduce((sum, p) => sum + p.weekCount, 0);
  return addDays(mondayOfWeek(program.startDate), weeks * 7);
}

// A repeated week, and the weeks after it in the same wave, read the load of the week before.
export function loadWeekInPhase(position: ResolvedProgramPosition): number {
  return position.weekInPhase - (position.loadShift ?? 0);
}

/**
 * Which week of the wave this is, from 1. A rest week you chose to train through counts as a normal build week (2),
 * not as a second heaviest week in a row.
 */
export function waveWeek(position: ResolvedProgramPosition): number {
  const len = phaseWaveLength(position.phase);
  const wave = ((loadWeekInPhase(position) - 1) % len) + 1;
  return wave === len && position.restSkipped && position.phase.id !== PHASE_TAPER ? 2 : wave;
}

/**
 * From "Bergcapaciteit" on the training turns to hikes with climbing and a pack, and before the trip to two hiking
 * days in a row. A hike takes the slot of the session it replaces.
 */
export interface PatternSwap {
  from: string;
  to: string;
  phases: string[];
}

export const PATTERN_SWAPS: PatternSwap[] = [
  { from: 'tpl_long_run', to: 'tpl_mountain_hike', phases: [PHASE_MOUNTAIN, PHASE_EXPEDITION, PHASE_TAPER] },
  { from: 'tpl_hill_intervals', to: 'tpl_hike_day_one', phases: [PHASE_EXPEDITION] },
];

// The easy direction never has a hard session, so the hill run becomes a recovery run.
const CALM_SWAPS: PatternSwap[] = [
  { from: 'tpl_hill_intervals', to: 'tpl_recovery_run', phases: [PHASE_WAVE, PHASE_WAVE_START] },
];
// The beginner's start makes the same swap, and puts walking and jogging in place of the easy and the long run.
// These are two templates, so each keeps the slot of its own run and turns back into exactly that run afterwards.
const BEGINNER_SWAPS: PatternSwap[] = [
  { from: 'tpl_hill_intervals', to: 'tpl_recovery_run', phases: [PHASE_WAVE_START] },
  { from: 'tpl_easy_run', to: 'tpl_walk_jog', phases: [PHASE_WAVE_START] },
  { from: 'tpl_long_run', to: 'tpl_walk_jog_long', phases: [PHASE_WAVE_START] },
];
// What only the beginner's start places. Outside it these become the run they stood in for.
const BEGINNER_ONLY_SWAPS = BEGINNER_SWAPS.filter((s) => !CALM_SWAPS.some((c) => c.to === s.to));
/**
 * Which run walking and jogging stands in for: the cap of 110% measures the first run after the start against what
 * was really done in it.
 */
export const START_STAND_INS: Readonly<Record<string, string>> = Object.fromEntries(BEGINNER_ONLY_SWAPS.map((s) => [s.to, s.from]));

/**
 * `light` is the very light build of the start. Only then walking and jogging comes in: without "Akkoord" a running
 * start stays as it was.
 */
export function directionSwaps(direction: ProgramDirection | undefined, beginner = false, light = false): PatternSwap[] {
  const walkJog = beginner && light ? BEGINNER_ONLY_SWAPS : [];
  // Easy never trains hard, and stronger keeps the legs fresh for the strength days.
  if (direction?.id === 'easy' || direction?.id === 'stronger') return [...CALM_SWAPS, ...walkJog];
  return beginner ? [...BEGINNER_SWAPS.filter((s) => !BEGINNER_ONLY_SWAPS.includes(s)), ...walkJog] : [];
}

/**
 * The pattern session whose place in the week a session fills. What protects a session, and where it goes when the
 * rest day changes, follows this place and not the template.
 */
const SLOT_OF: Record<string, string> = {
  tpl_tempo_run: 'tpl_easy_run',
  tpl_test_run: 'tpl_easy_run',
  tpl_intervals: 'tpl_hill_intervals',
  tpl_hills_descent: 'tpl_hill_intervals',
  tpl_hike_day_one: 'tpl_hill_intervals',
  tpl_mountain_hike: 'tpl_long_run',
  tpl_walk_jog: 'tpl_easy_run',
  tpl_walk_jog_long: 'tpl_long_run',
};
export function patternSlotOf(templateId: string): string {
  return SLOT_OF[templateId] ?? templateId;
}

export interface SwapSettings {
  // 'hike' is the default. 'run' keeps the long run every week.
  longSundaySession?: 'hike' | 'run';
  // Whether the main goal is a mountain or a trek. With a running goal the long run stays, also in the last weeks
  // before the race. Absent counts as a trek, as in the default program.
  hikeGoal?: boolean;
  // The most days in a row of your trek, once the plan follows its route (engine/goals/trekDay.ts).
  trekDays?: number;
}

export function activeSwaps(templates: SessionTemplate[], settings: SwapSettings, plannable: (t: SessionTemplate) => boolean): PatternSwap[] {
  if (settings.longSundaySession === 'run' || settings.hikeGoal === false) return [];
  const byId = new Map(templates.map((t) => [t.id, t]));
  return PATTERN_SWAPS.filter((s) => {
    const to = byId.get(s.to);
    // Two hiking days in a row prepare for a second day, and a trip of one day has none.
    if (settings.trekDays === 1 && s.to === 'tpl_hike_day_one') return false;
    return !!to && plannable(to);
  });
}

export interface PatternSlot {
  template: SessionTemplate;
  dayOfWeek: number;
}

/** `pattern` must already be filtered by sport. */
export function patternForWeek(pattern: SessionTemplate[], allTemplates: SessionTemplate[], swaps: PatternSwap[], phaseId: string | undefined): PatternSlot[] {
  const byId = new Map(allTemplates.map((t) => [t.id, t]));
  return pattern
    .filter((t) => t.defaultDayOfWeek)
    .map((t) => {
      const swap = phaseId ? swaps.find((s) => s.from === t.id && s.phases.includes(phaseId)) : undefined;
      const template = (swap && byId.get(swap.to)) || t;
      return { template, dayOfWeek: t.defaultDayOfWeek as number };
    });
}

/**
 * Which template a planned session should be in the phase its week now falls in, for when the phases move. `level`
 * says who may touch the session: only the system's own (3) follows the phase, while yours, a test or race and
 * history stay as they are. Without it, for a new pattern week, the phase always counts.
 */
export function templateForPhase(templateId: string, swaps: PatternSwap[], phaseId: string | undefined, level?: 0 | 1 | 2 | 3): string {
  if (!phaseId || (level !== undefined && level < 3)) return templateId;
  const forward = swaps.find((s) => s.from === templateId && s.phases.includes(phaseId));
  if (forward) return forward.to;
  // A hike in a week that no longer asks for one goes back to the original session. Walking and jogging exists only
  // in the beginner's start, so anywhere else it becomes the run of its slot.
  const back = PATTERN_SWAPS.find((s) => s.to === templateId) ?? (isWavePhase(phaseId) ? CALM_SWAPS.find((s) => s.to === templateId) : undefined) ?? BEGINNER_ONLY_SWAPS.find((s) => s.to === templateId);
  if (back && !swaps.some((s) => s.to === templateId && s.phases.includes(phaseId))) return back.from;
  return templateId;
}
