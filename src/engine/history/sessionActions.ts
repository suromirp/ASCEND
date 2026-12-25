// What the sheet of a planned training offers, and in which order. The main choice fits the day: ticking off or
// starting for today or a past day, moving for a day to come, doing it after all for a skipped one. Ticking off is
// never the main choice for a day to come; it stays possible as "Vandaag al doen".

import { formatDateNL, mondayOfWeek, resolveProgramWeek, weekdayLongNL } from '../../utils/dates';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { weekPositionLabel } from '../week/weekLabel';
import { nameKey, type MacroFactorWorkout } from '../integrations/macrofactorImport';
import { isWorkSet } from '../forge/session/workSets';

// done: the short step for strength in MacroFactor, else the form.
// start: the training screen.
// swap: trade days with another training of the same week, only in Week.
// kind: change an open run to another kind on the same day, only in Week.
// backOnPlan: "Toch doen", a skipped training back on its own day.
// doToday: a training of a later day, done today.
// preview: the training screen of a later day, read-only.
// saveWorkout: saves the MacroFactor workout that is in the last file read, so ticking off is not needed.
// briefing: takes the place of "Hoe je het doet" (start and preview) for a training outdoors on foot.
export type SheetAction = 'done' | 'start' | 'move' | 'swap' | 'kind' | 'skip' | 'backOnPlan' | 'doToday' | 'preview' | 'saveWorkout' | 'briefing';

// quick: strength kept in MacroFactor, one short step in the sheet. inApp: strength kept in ASCEND. log: the form, for
// anything else.
export type DoneKind = 'quick' | 'inApp' | 'log';

export interface SheetActions {
  main: SheetAction;
  rows: SheetAction[];
}

export function sessionSheetActions({ date, today, skipped, canComeBack, kind, workoutWaiting = false, canSwap = false, canKind = false, briefing = false, watchTicks = false }: {
  date: string;
  today: string;
  skipped: boolean;
  // Skipped, on a day that has not passed, and the page can put it back.
  canComeBack: boolean;
  kind: DoneKind;
  // pendingMacroFactorWorkout found one for this training.
  workoutWaiting?: boolean;
  // Week has another training of this week to trade days with.
  canSwap?: boolean;
  canKind?: boolean;
  // A training on foot: Briefing replaces "Hoe je het doet". For a past day this function leaves the choices as they
  // are; the sheet then maps them with entryAction, so the row still opens the Briefing.
  briefing?: boolean;
  // Your watch ticks this training off, so on the day itself Briefing is the main button and Gedaan becomes a row.
  watchTicks?: boolean;
}): SheetActions {
  const actions = sheetActions({ date, today, skipped, canComeBack, kind, workoutWaiting, canSwap, canKind });
  if (!briefing || date < today) return actions;
  const swapIn = (a: SheetAction): SheetAction => (a === 'start' || a === 'preview' ? 'briefing' : a);
  const swapped = { main: swapIn(actions.main), rows: actions.rows.map(swapIn) };
  if (watchTicks && swapped.main === 'done') {
    return { main: 'briefing', rows: swapped.rows.map((a) => (a === 'briefing' ? 'done' : a)) };
  }
  return swapped;
}

function sheetActions({ date, today, skipped, canComeBack, kind, workoutWaiting, canSwap, canKind }: {
  date: string;
  today: string;
  skipped: boolean;
  canComeBack: boolean;
  kind: DoneKind;
  workoutWaiting: boolean;
  canSwap: boolean;
  canKind: boolean;
}): SheetActions {
  // Swapping and changing the kind stand together, right after moving. Changing the kind is never the main choice.
  const swap: SheetAction[] = [...(canSwap && !skipped ? ['swap' as const] : []), ...(canKind && !skipped && date >= today ? ['kind' as const] : [])];
  const due = date <= today;
  // Saving goes first, with Gedaan and Verplaatsen still there in case this is not that workout.
  if (workoutWaiting && due && kind === 'quick') return { main: 'saveWorkout', rows: ['done', 'move'] };
  const tick: SheetAction = kind === 'inApp' ? 'start' : 'done';
  if (skipped) {
    if (canComeBack) return { main: 'backOnPlan', rows: ['move'] };
    // Its day is over: move it to a day that comes, or say it happened after all.
    return { main: 'move', rows: due ? [tick] : [] };
  }
  if (due) return { main: tick, rows: kind === 'log' ? ['start', 'move', ...swap, 'skip'] : ['move', ...swap, 'skip'] };
  // Reading how it goes comes first because it is harmless, then the choices that change something.
  return { main: 'move', rows: [...swap, 'preview', 'doToday', 'skip'] };
}

// A past training that lapsed (illness, a break) without a log gets no mint main button: you rarely tick it off or
// start it there, so all choices are quiet rows.
export function quietLapsed(input: { reasonWord?: 'Vervallen' | 'Overgeslagen'; scheduledDate: string; today: string; logged: boolean }): boolean {
  return !input.logged && input.reasonWord === 'Vervallen' && input.scheduledDate < input.today;
}

export function quietSheetActions(actions: SheetActions): { main?: SheetAction; rows: SheetAction[] } {
  return { rows: [actions.main, ...actions.rows.filter((a) => a !== actions.main)] };
}

// The day and week of the training itself, never today's: "Donderdag 29 oktober · Week 6 van 12, opbouwfase". Without
// a program, or outside it, only the day.
export function previewDayLine(date: string, program: Program | null | undefined): string {
  const day = weekdayLongNL(date);
  const position = program ? resolveProgramWeek(program, date) : null;
  const week = position ? weekPositionLabel(position) : undefined;
  return [`${day.charAt(0).toUpperCase()}${day.slice(1)} ${formatDateNL(date)}`, week].filter(Boolean).join(' · ');
}

// The duration the short "Gedaan" step proposes, with an honest source: the minutes of the MacroFactor workout when
// the last file read holds one, otherwise the planned minutes.
export interface DoneDuration {
  minutes: number;
  source: 'macrofactor' | 'plan';
}

export interface MacroFactorSource {
  workouts: MacroFactorWorkout[];
  mapping: Record<string, string | null>;
  dismissed: string[];
}

// The MacroFactor workout for this training on this day in the last file read, not saved and not turned down. Saved
// means a log carries its id, as its own or in manualMeasured. A log of the same training in the same week counts as
// well: the MacroFactor card adds the workout to that one, so the sheet must not save a second log.
export function pendingMacroFactorWorkout(
  date: string,
  templateId: string,
  macroFactor: MacroFactorSource | undefined,
  logs: (Pick<SessionLog, 'externalId'> & Partial<Pick<SessionLog, 'templateId' | 'completedDate' | 'manualMeasured'>>)[] = [],
): MacroFactorWorkout | undefined {
  if (!macroFactor) return undefined;
  const saved = new Set([
    ...macroFactor.dismissed,
    ...logs.map((l) => l.externalId).filter((id): id is string => !!id),
    ...logs.map((l) => l.manualMeasured?.strength?.workoutId).filter((id): id is string => !!id),
  ]);
  const week = mondayOfWeek(date);
  if (logs.some((l) => l.templateId === templateId && l.completedDate && mondayOfWeek(l.completedDate) === week)) return undefined;
  return macroFactor.workouts.find((w) => w.date === date && macroFactor.mapping[nameKey(w.name)] === templateId && !saved.has(w.externalId));
}

const minutesAndSets = (minutes: number | undefined, sets: number) =>
  [minutes ? `${minutes} min` : null, sets > 0 ? `${sets} ${sets === 1 ? 'set' : 'sets'}` : null].filter(Boolean).join(', ');

// "Uit MacroFactor: 50 min, 18 sets", for a workout in the file or a log that has its numbers from it.
export function macroFactorLine(item: MacroFactorWorkout | SessionLog): string | undefined {
  let text: string;
  if ('setCount' in item) {
    text = minutesAndSets(item.durationSec ? Math.max(1, Math.round(item.durationSec / 60)) : undefined, item.setCount);
  } else {
    const fromMacroFactor = item.source === 'macrofactor' || !!item.externalId?.startsWith('macrofactor:') || !!item.manualMeasured?.strength;
    if (!fromMacroFactor) return undefined;
    text = minutesAndSets(item.durationMinutes, (item.strengthData ?? []).reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0));
  }
  return text ? `Uit MacroFactor: ${text}` : 'Uit MacroFactor';
}

export function strengthDoneDuration(
  session: Pick<PlannedSession, 'scheduledDate'>,
  template: Pick<SessionTemplate, 'id'>,
  plannedMinutes: number,
  macroFactor?: MacroFactorSource,
  logs: Pick<SessionLog, 'externalId'>[] = [],
): DoneDuration {
  const workout = pendingMacroFactorWorkout(session.scheduledDate, template.id, macroFactor, logs);
  if (workout?.durationSec) return { minutes: Math.max(1, Math.round(workout.durationSec / 60)), source: 'macrofactor' };
  return { minutes: plannedMinutes, source: 'plan' };
}

// ASCEND_HEURISTIC(SESSION-RPE-FROM-4): ten cells of at least 44 px do not fit one row at 360 px, and the plan never
// asks for a whole strength training below RPE 4. The form of the training screen keeps the full scale from 1.
export const QUICK_RPE_SCALE = [4, 5, 6, 7, 8, 9, 10] as const;
