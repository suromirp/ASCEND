// Brings a running Krachtblok in line with what you do, as a proposal with Akkoord. Two proposals, never at the same
// time: start a build-up (a block without one) or fix the number of sets (during one), both after three weeks with
// strength logs below 70 percent of what was asked. What the plan itself took away does not count. The trainings stay
// stored at the full volume: the build-up is only a mark, and one tap takes it back.

import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { Program } from '../../../models/program';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { addDays, daysBetween, mondayOfWeek } from '../../../utils/dates';
import { forgeSlotsFor } from '../session/forgeSlots';
import { weekValue, type Budget } from '../muscles/muscleBudget';
import { muscleVolumeByWeek, type WeekVolume } from '../muscles/muscleVolume';
import { lightPlanOn } from './lightWeek';
import { setsOf } from './prescribedSets';
import { activeRampRow, rampEntryFor, rampEntryOf, rampOn, rampSlots } from './strengthRamp';
import { strengthDoneWeeks, type StrengthDoneWeek } from './strengthDoneWeeks';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { ForgePlanEntry, RampEntry, RampRow, RampRowKind } from './strengthSettings/forgePlan';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

// Below this share of the plan, this many weeks with strength logs in a row. The 70 percent is a guess.
const RAMP_ASK_SHARE = 0.7;
const RAMP_ASK_WEEKS = 3;
/** At most one proposal per this many days per block, also after Liever niet. */
export const RAMP_ASK_GAP_DAYS = 28;
// The three weeks lie within this many days before today; older weeks say nothing about now.
const RAMP_ASK_WINDOW_DAYS = 56;

export interface RampProposal {
  kind: RampRowKind;
  blockId: string;
  /** The Monday of this week, where the build-up or the fixing starts. */
  weekStart: string;
  /** About this many working sets per training were done (the median of the three weeks). */
  doneSets: number;
  /** This many the block asked per training (the median of the planned trainings in those weeks). */
  askSets: number;
  /** With `start`: the build-up that Akkoord writes. */
  ramp?: RampEntry;
}

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * What Forge planned on that day for a training of the block: the exercises of that day and, during the build-up, the
 * same rule as Forge and Week per spier (rampSlots in strengthRamp.ts).
 */
export function plannedSlotsFor(args: { model: StrengthSettings | undefined; strategyId: string; logs: readonly SessionLog[]; templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[]; program: Program | null | undefined; weeks?: readonly WeekVolume[] }): (s: Pick<PlannedSession, 'templateId' | 'scheduledDate'>) => ExercisePrescription[] {
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  return (s) => {
    const t = byId.get(s.templateId);
    if (!t) return [];
    const slots = forgeSlotsFor(t, args.model, s.scheduledDate);
    const ramp = rampOn({ model: args.model, strategyId: args.strategyId, logs: args.logs, date: s.scheduledDate, program: args.program, templateId: t.id, ...(args.weeks ? { weeks: args.weeks } : {}) });
    return ramp ? rampSlots(slots, ramp.ratio, ramp.cap) : slots;
  };
}

// Not within four weeks after Liever niet or after an earlier row.
function askedRecently(plan: ForgePlanEntry | undefined, today: string): boolean {
  const days = [plan?.rampAsked, ...(plan?.rampRows ?? []).flatMap((r) => [r.at.slice(0, 10), r.undoneAt?.slice(0, 10)])].filter((d): d is string => !!d);
  return days.some((d) => daysBetween(d, today) < RAMP_ASK_GAP_DAYS);
}

/** `weeks` is strengthDoneWeeks of the block up to this week; `volume` and `full` are for the build-up to start. */
export function rampProposal(args: {
  model: StrengthSettings | undefined;
  blockId: string;
  blockStart: string;
  weeks: readonly StrengthDoneWeek[];
  logs: readonly SessionLog[];
  volume: readonly WeekVolume[];
  full: Budget;
  program: Program | null | undefined;
  today: string;
  now: string;
}): RampProposal | undefined {
  const s = resolveStrengthSettings(args.model);
  if (!s.rampOn) return undefined;
  const plan = args.model?.forgePlan?.[args.blockId];
  if (askedRecently(plan, args.today)) return undefined;
  if (activeRampRow(plan, 'vast')) return undefined;
  const entry = rampEntryOf(plan);
  let kind: RampRowKind;
  let from = args.blockStart;
  if (entry) {
    // Fixing only during a running build-up.
    if (!rampOn({ model: args.model, strategyId: args.blockId, logs: args.logs, date: args.today, program: args.program, weeks: args.volume })) return undefined;
    kind = 'vast';
    from = entry.from > from ? entry.from : from;
  } else kind = 'start';
  const monday = mondayOfWeek(args.today);
  const last = args.weeks
    .filter((w) => w.weekStart >= mondayOfWeek(from) && w.weekStart < monday && w.weekStart >= addDays(monday, -RAMP_ASK_WINDOW_DAYS))
    .slice(-RAMP_ASK_WEEKS);
  if (last.length < RAMP_ASK_WEEKS) return undefined;
  if (!last.every((w) => w.doneSets < RAMP_ASK_SHARE * w.plannedSets)) return undefined;
  const doneSets = Math.round(median(last.flatMap((w) => w.trainingSets)));
  const askSets = Math.round(median(last.flatMap((w) => w.sessions.map((x) => x.plannedSets)).filter((n) => n > 0)));
  if (!(doneSets >= 1) || !(askSets > doneSets)) return undefined;
  if (kind === 'vast') return { kind, blockId: args.blockId, weekStart: monday, doneSets, askSets };
  const ramp = rampEntryFor({ weeks: args.volume, today: args.today, full: args.full, at: args.now, trainingStart: doneSets });
  return ramp ? { kind, blockId: args.blockId, weekStart: monday, doneSets, askSets, ramp } : undefined;
}

const setsWord = (n: number): string => (n === 1 ? '1 set' : `${n} sets`);

const RAMP_START_TITLE = 'Opbouw starten';
const RAMP_FIXED_TITLE = 'Opbouw vastzetten';
const RAMP_STOP_BUTTON = 'Opbouw stoppen';
const RAMP_RESUME_BUTTON = 'Opbouw hervatten';
export const RAMP_DECLINE_LINE = `Liever niet: Forge vraagt dit de komende ${RAMP_ASK_GAP_DAYS / 7} weken niet.`;

export interface RampProposalText { title: string; row: string; lines: string[] }

export function rampProposalText(p: RampProposal): RampProposalText {
  if (p.kind === 'start') {
    return {
      title: RAMP_START_TITLE,
      row: `Je deed ongeveer ${setsWord(p.doneSets)} per training. Je blok vraagt ${p.askSets}.`,
      lines: [
        `Je deed de laatste drie weken ongeveer ${setsWord(p.doneSets)} per training. Je blok vraagt ${p.askSets}.`,
        `Opbouwen vanaf ${p.doneSets}? Elke week komt er iets bij. Je doel blijft je doel.`,
      ],
    };
  }
  return {
    title: RAMP_FIXED_TITLE,
    row: `Je doet al drie weken ongeveer ${setsWord(p.doneSets)} per training.`,
    lines: [
      `Je doet al drie weken ongeveer ${setsWord(p.doneSets)} per training.`,
      `Vastzetten op ${p.doneSets}? Het blok groeit dan niet verder tot je ${RAMP_RESUME_BUTTON} tikt.`,
    ],
  };
}

/** The state after an accepted proposal, with the one tap back. Undefined when nothing runs. */
export interface RampStatus { kind: RampRowKind; line: string; button: string }
export function rampStatus(model: StrengthSettings | undefined, blockId: string | undefined, logs: readonly SessionLog[], today: string, program: Program | null | undefined, volume?: readonly WeekVolume[]): RampStatus | undefined {
  if (!blockId || !resolveStrengthSettings(model).rampOn) return undefined;
  const plan = model?.forgePlan?.[blockId];
  const fixed = activeRampRow(plan, 'vast');
  if (fixed?.sets !== undefined && rampEntryOf(plan)) {
    return { kind: 'vast', line: `Opbouw vastgezet op ${setsWord(fixed.sets)} per training. Het blok groeit niet verder.`, button: RAMP_RESUME_BUTTON };
  }
  const start = activeRampRow(plan, 'start');
  if (start && !plan?.ramp && rampOn({ model, strategyId: blockId, logs, date: today, program, ...(volume ? { weeks: volume } : {}) })) {
    return { kind: 'start', line: 'Opbouw gestart op je voorstel. Elke week komt er iets bij.', button: RAMP_STOP_BUTTON };
  }
  return undefined;
}

/** Akkoord only adds one row, to what was just read from storage. */
export function rampProposalAccepted(model: StrengthSettings | undefined, p: RampProposal, now: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[p.blockId] ?? {}) };
  // When there is already a row of this kind by now (a second tap, another tab), nothing is added.
  if (activeRampRow(entry, p.kind) || (p.kind === 'start' && rampEntryOf(entry))) return { ...(model ?? {}) };
  const row: RampRow = p.kind === 'start' && p.ramp
    ? { kind: 'start', weekStart: p.weekStart, at: now, ramp: { ...p.ramp, at: now } }
    : { kind: 'vast', weekStart: p.weekStart, at: now, sets: p.doneSets };
  entry.rampRows = [...(entry.rampRows ?? []), row];
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [p.blockId]: entry } };
}

/** Liever niet: the day, so the proposal stays away for four weeks. */
export function rampProposalDeclined(model: StrengthSettings | undefined, blockId: string, today: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[blockId] ?? {}), rampAsked: today };
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

/** Stopping or resuming the build-up sets `undoneAt` on the running row of that kind; the row itself stays. */
export function rampRowUndone(model: StrengthSettings | undefined, blockId: string, kind: RampRowKind, now: string): StrengthSettings {
  const entry: ForgePlanEntry = { ...(model?.forgePlan?.[blockId] ?? {}) };
  const active = activeRampRow(entry, kind);
  if (!active) return { ...(model ?? {}) };
  entry.rampRows = (entry.rampRows ?? []).map((r) => (r === active ? { ...r, undoneAt: now } : r));
  return { ...(model ?? {}), forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry } };
}

/**
 * Everything together for the screen: the weeks of the block, the quiet weeks (a light week for strength or a rest
 * week of the running program) and the full volume of the trainings of the block.
 */
export function rampProposalFor(args: {
  model: StrengthSettings | undefined;
  strategy: Pick<StrengthProgramStrategy, 'id' | 'startDate' | 'sessionTemplateIds' | 'sessionsPerWeek'> | undefined;
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly Pick<SessionTemplate, 'id' | 'exercises'>[];
  leftOut: (id: string) => boolean;
  restWeek?: (monday: string) => boolean;
  program: Program | null | undefined;
  today: string;
  now: string;
}): RampProposal | undefined {
  const st = args.strategy;
  if (!st || !resolveStrengthSettings(args.model).rampOn) return undefined;
  const volume = muscleVolumeByWeek([...args.logs]);
  const ids = st.sessionTemplateIds.slice(0, Math.max(0, Math.round(st.sessionsPerWeek)));
  const byId = new Map(args.templates.map((t) => [t.id, t]));
  const slotsOf = plannedSlotsFor({ model: args.model, strategyId: st.id, logs: args.logs, templates: args.templates, program: args.program, weeks: volume });
  const weeks = strengthDoneWeeks({
    planned: args.planned,
    logs: args.logs,
    templateIds: new Set(ids),
    leftOut: args.leftOut,
    plannedSetsOf: (session) => setsOf(slotsOf(session)),
    quietWeek: (monday) => !!lightPlanOn(args.model, monday, args.program) || !!args.restWeek?.(monday),
    from: addDays(mondayOfWeek(args.today), -RAMP_ASK_WINDOW_DAYS) > st.startDate ? addDays(mondayOfWeek(args.today), -RAMP_ASK_WINDOW_DAYS) : st.startDate,
    before: args.today,
  });
  const full = weekValue(ids.map((id) => byId.get(id)).filter((t): t is Pick<SessionTemplate, 'id' | 'exercises'> => !!t).map((t) => forgeSlotsFor(t, args.model, args.today)));
  return rampProposal({ model: args.model, blockId: st.id, blockStart: st.startDate, weeks, logs: args.logs, volume, full, program: args.program, today: args.today, now: args.now });
}
