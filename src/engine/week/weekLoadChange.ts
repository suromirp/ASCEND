// Training through or putting back a rest week, and repeating a week, touch only what is still open. The load of a week
// is not stored on its trainings: it follows from the place of the week in the program (`resolveProgramWeek`), so a
// change in the middle of the week would also change how the days before it read. The program therefore holds those
// days as they stood (`Program.heldWeekDays`). What you locked keeps its length, but its elevation gain and rucksack
// follow the week.

import type { HeldWeekDays, Program, ResolvedProgramPosition } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, formatDateNL, mondayOfWeek, resolveProgramWeek, weekdayInTextNL } from '../../utils/dates';
import { progressionTarget } from '../planning/programProgression';
import { isLightWeekOf } from '../../models/program';
import { lockLevel } from './weekValidator';
import { BEGINNER_LADDER } from '../../data/beginnerLadder';
import { PHASE_WAVE_START } from '../planning/programLayout';
import { currentRaceLadder } from '../today/calmStart';

// The minutes of a session with this program, as the screens show them.
type MinutesOf = (session: PlannedSession, template: SessionTemplate, program: Program) => number;

export interface WeekLoadContext {
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  minutesOf: MinutesOf;
}

export interface LoadChange {
  // 'past': the week is over. 'done': nothing open changes any more. 'open': there is something to choose.
  state: 'past' | 'done' | 'open';
  // The program as it would be, with the days before `from` held.
  program: Program;
  // The first day the change reaches.
  from: string;
  // Open trainings that get another length, elevation gain or rucksack.
  open: PlannedSession[];
  // Yours, with a lock: they keep their length, as a fixed length.
  kept: { session: PlannedSession; minutes: number }[];
  // More minutes in the open trainings than before.
  heavier: boolean;
  // Some of the open trainings are in a later week, because a repeat shifts the rest of the wave.
  laterWeeks: boolean;
  // One sentence for under the button, or instead of it.
  sentence: string;
  // Per open training what changes, such as "Duurloop op zo 25 okt: 50 naar 70 minuten", and per training of yours that
  // it keeps its length.
  lines: string[];
  keptLines: string[];
}

/**
 * The first day a change of this week may touch: not before today, and only after the last training of the week
 * that is done.
 */
export function changeStart(weekStart: string, today: string, sessions: PlannedSession[], logs: SessionLog[]): string {
  const monday = mondayOfWeek(weekStart);
  const sunday = addDays(monday, 6);
  let from = today > monday ? today : monday;
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  for (const s of sessions) {
    if (logged.has(s.id) && s.scheduledDate <= sunday && s.scheduledDate >= from) from = addDays(s.scheduledDate, 1);
  }
  return from;
}

function holdDaysBefore(program: Program, weekStart: string, from: string): Program {
  const monday = mondayOfWeek(weekStart);
  if (from <= monday) return program;
  const until = from < addDays(monday, 7) ? from : addDays(monday, 7);
  const held = program.heldWeekDays ?? [];
  // Already held up to this day or later, so the present state applies to no day yet.
  if (held.some((h) => h.week === monday && h.until >= until)) return program;
  const entry: HeldWeekDays = {
    week: monday,
    until,
    ...(program.skippedRestWeeks?.includes(monday) ? { restSkipped: true as const } : {}),
    ...(program.repeatedWeeks?.includes(monday) ? { repeated: true as const } : {}),
  };
  const next = [...held, entry].sort((a, b) => a.week.localeCompare(b.week) || a.until.localeCompare(b.until));
  return { ...program, heldWeekDays: next };
}

/** The program as the current choices have it, without the held days, for questions about the week as a whole. */
export function currentChoices(program: Program): Program {
  return program.heldWeekDays ? { ...program, heldWeekDays: undefined } : program;
}

const WALKING_WEEKS = BEGINNER_LADDER.filter((w) => w.walkJog.value).length;

/**
 * A week of a beginner's build-up. The program counts its waves through it, but the weeks grow, so no screen calls
 * one of them a rest week.
 */
export function isBuildUpWeek(position: ResolvedProgramPosition | null | undefined, date: string): boolean {
  if (!position) return false;
  if (position.phase.racePhase === 'calm' || position.phase.id === PHASE_WAVE_START) return true;
  const ladder = currentRaceLadder();
  return !!ladder && date >= ladder.start && date < addDays(ladder.start, 7 * WALKING_WEEKS);
}

export function isRestWeekAt(program: Program, monday: string): boolean {
  const position = resolveProgramWeek(currentChoices(program), monday);
  return !!position && isLightWeekOf(position.phase, position.weekInPhase);
}

// Whole weeks until the next rest week that is not trained through.
function weeksToNextRestWeek(program: Program, weekStart: string): number | undefined {
  const monday = mondayOfWeek(weekStart);
  for (let k = 1; k <= 104; k++) {
    const week = addDays(monday, 7 * k);
    const position = resolveProgramWeek(program, week);
    if (!position) return undefined;
    if (isRestWeekAt(program, week) && !program.skippedRestWeeks?.includes(week) && !isBuildUpWeek(position, week)) return k;
  }
  return undefined;
}

export function doneSentence(program: Program, weekStart: string): string {
  const k = weeksToNextRestWeek(program, weekStart);
  if (k === undefined) return 'Deze week is al zo goed als klaar.';
  return `Deze week is al zo goed als klaar; de volgende rustweek komt ${k === 1 ? 'volgende week' : `over ${k} weken`}.`;
}

const PAST_SENTENCE = 'Deze week is voorbij. Wat je deed blijft staan zoals het was.';

function changeSentence(n: number, heavier: boolean, laterWeeks: boolean): string {
  const what = n === 1 ? 'de training die nog komt' : `de ${n} trainingen die nog komen`;
  const when = laterWeeks ? 'deze week en volgende week' : 'deze week';
  return `Maakt ${what} ${when} ${heavier ? 'zwaarder' : 'lichter'}.`;
}

const kg = (n: number) => String(n).replace('.', ',');

interface Step { elevationGainM?: number; backpackKg?: number }

function stepParts(a?: Step, b?: Step): string[] {
  const parts: string[] = [];
  if ((a?.elevationGainM ?? 0) !== (b?.elevationGainM ?? 0)) parts.push(`${Math.round(a?.elevationGainM ?? 0)} naar ${Math.round(b?.elevationGainM ?? 0)} m omhoog`);
  if ((a?.backpackKg ?? 0) !== (b?.backpackKg ?? 0)) parts.push(`${kg(a?.backpackKg ?? 0)} naar ${kg(b?.backpackKg ?? 0)} kg rugzak`);
  return parts;
}

function loadDiff(was: number, now: number, a?: Step, b?: Step): string {
  const parts: string[] = [];
  if (was !== now) parts.push(`${Math.round(was)} naar ${Math.round(now)} minuten`);
  return [...parts, ...stepParts(a, b)].join(', ');
}

// Yours keeps its length, but the elevation gain and the rucksack follow the week. The line says so, so the sheet hides
// nothing.
function keptLine(on: string, was: number, lengthHeld: boolean, a?: Step, b?: Step): string {
  const step = stepParts(a, b);
  const keeps = lengthHeld ? `houdt zijn ${was} minuten` : 'houdt zijn lengte';
  return step.length ? `${on} zette je zelf vast; die ${keeps}, maar gaat van ${step.join(' en van ')}.` : `${on} zette je zelf vast; die ${keeps}.`;
}

const sameStep = (a: ReturnType<typeof progressionTarget>, b: ReturnType<typeof progressionTarget>) =>
  (a?.step.elevationGainM ?? 0) === (b?.step.elevationGainM ?? 0) && (a?.step.backpackKg ?? 0) === (b?.step.backpackKg ?? 0);

/** What `change` does to the week of `weekStart`, up to `until`, the last day it can reach. */
export function loadChange(program: Program, weekStart: string, until: string, change: (p: Program) => Program, ctx: WeekLoadContext): LoadChange {
  const monday = mondayOfWeek(weekStart);
  const from = changeStart(monday, ctx.today, ctx.sessions, ctx.logs);
  const next = change(holdDaysBefore(program, monday, from));
  const base = { program: next, from, open: [], kept: [], heavier: false, laterWeeks: false, lines: [], keptLines: [] };
  if (addDays(monday, 6) < ctx.today) return { ...base, state: 'past', sentence: PAST_SENTENCE };

  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(ctx.templates.map((t) => [t.id, t]));
  const open: PlannedSession[] = [];
  const kept: LoadChange['kept'] = [];
  const lines: string[] = [];
  const keptLines: string[] = [];
  let before = 0;
  let after = 0;
  for (const s of [...ctx.sessions].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))) {
    const t = byId.get(s.templateId);
    if (!t || t.type === 'recovery' || s.status === 'skipped' || s.scheduledDate < from || s.scheduledDate > until) continue;
    const level = lockLevel(s, logged, ctx.today);
    if (level === 0) continue;
    const was = s.plannedMinutes ?? ctx.minutesOf(s, t, program);
    const now = s.plannedMinutes ?? ctx.minutesOf(s, t, next);
    const stepWas = progressionTarget(t, program, s.scheduledDate);
    const stepNow = progressionTarget(t, next, s.scheduledDate);
    if (was === now && sameStep(stepWas, stepNow)) continue;
    const on = `${t.name} op ${weekdayInTextNL(s.scheduledDate)} ${formatDateNL(s.scheduledDate)}`;
    if (level === 1) {
      if (was !== now) kept.push({ session: s, minutes: was });
      keptLines.push(keptLine(on, was, was !== now, stepWas?.step, stepNow?.step));
      continue;
    }
    open.push(s);
    lines.push(`${on}: ${loadDiff(was, now, stepWas?.step, stepNow?.step)}`);
    before += was;
    after += now;
  }
  if (open.length === 0) return { ...base, kept, keptLines, state: 'done', sentence: doneSentence(program, monday) };
  const heavier = after > before;
  const laterWeeks = open.some((s) => s.scheduledDate > addDays(monday, 6));
  return { ...base, state: 'open', open, kept, keptLines, lines, heavier, laterWeeks, sentence: changeSentence(open.length, heavier, laterWeeks) };
}
