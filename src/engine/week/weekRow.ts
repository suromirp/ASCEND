// The one thing on the second line of a day row in Week, after the day and the length. The order of priority is the
// order in `rowExtra`. One exception: "aangepast" also stands next to another word (`also`) when the training has a
// line in "Aangepast door ASCEND", so the number of rows with that word equals the number of adjustments. What drops out
// stands in the action sheet. Only a concern from Let op is a warning (`warn`, the amber dot).

import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { daysBetween, formatWeekdayDayMonthNL, weekdayInTextNL } from '../../utils/dates';
import { logDay } from '../history/logDay';
import { rowMinutes } from '../history/sessionStatus';
import { lengthKnown } from '../planning/passedLengths';
import { weekText } from '../../text/week';
import { resolveEffectiveFullDuration } from '../planning/substitutions';

/**
 * The minutes on a day row: the length of the log when it is done, the length you chose for a fixed appointment,
 * and otherwise the full length with the fixed length of the row itself. A skipped row passes its own length,
 * because the register of fixed lengths leaves skipped rows out.
 */
export function weekRowMinutes(
  session: Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'plannedMinutes' | 'fixed'>,
  template: SessionTemplate,
  program: Program | null | undefined,
  log: Pick<SessionLog, 'durationMinutes'> | undefined,
): number | undefined {
  // Saying nothing is better than the length of a program that came later.
  if (!log && !lengthKnown(session)) return undefined;
  return rowMinutes(log, plannedRowMinutes(session, template, program));
}

/** The planned length of a row, without a log. The row, the mission card, Korter and the sheet on Vandaag share it. */
export function plannedRowMinutes(
  session: Pick<PlannedSession, 'scheduledDate' | 'plannedMinutes' | 'fixed'>,
  template: SessionTemplate,
  program: Program | null | undefined,
): number {
  return session.fixed && session.plannedMinutes ? session.plannedMinutes : resolveEffectiveFullDuration(template, session.scheduledDate, program, session.plannedMinutes);
}

export interface RowFacts {
  // The short text of a concern (`rowNotes`).
  concern?: string;
  // The word always stands in the line, and the grip or the mark on the right.
  missed?: boolean;
  // Past and not done on a day of a reported holiday or illness, or in the taper before a race that has been.
  lapsed?: boolean;
  // Lapsed because you reported ill.
  ill?: boolean;
  // Before the start of the program: calm, without the word "vervallen".
  before?: boolean;
  // Past, not done, and with an unfinished draft in Forge.
  open?: boolean;
  // The same word as on Vandaag, so the row does not read as missed.
  skipped?: boolean;
  // For a catch-up: "verplaatst van wo 28" on the new row.
  catchNote?: string;
  // The catch-up of this missed training lapsed itself (`droppedCatchUps`), and the line says so.
  catchDropped?: boolean;
  // It has a line in "Aangepast door ASCEND".
  adjusted?: boolean;
  // Moved, with the day it came from when that is known.
  moved?: boolean;
  movedFrom?: string;
  // Another kind (`kindFromNote`), such as "was tempoloop". A move goes before it.
  kindNote?: string;
  fixed?: boolean;
  legs?: boolean;
  pairNote?: string;
  // When it is done, only "aangepast" and what the training is remain, and not where it came from.
  done?: boolean;
  // Done on another day than planned (`doneOnOtherDay`): "vr 13", or with the month when further away. The row stays on
  // the planned day and says "gedaan vr 13".
  doneOn?: string;
}

export interface RowExtra {
  text: string;
  warn: boolean;
  // Only "aangepast", next to a concern or another word.
  also?: string;
}

const dayShort = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;

export function rowExtra(f: RowFacts): RowExtra | undefined {
  if (f.concern) return f.adjusted ? { text: f.concern, warn: true, also: 'aangepast' } : { text: f.concern, warn: true };
  // Missed goes first and "aangepast" next to it, so every row that the card about missed trainings counts also says
  // so.
  const doneOn = f.done ? f.doneOn : undefined;
  if (f.adjusted && doneOn) return { text: `gedaan ${doneOn}`, warn: false, also: 'aangepast' };
  if (f.ill) return { text: weekText.illRow, warn: false, ...(f.adjusted ? { also: 'aangepast' } : {}) };
  if (f.adjusted) return f.missed ? { text: 'gemist', warn: false, also: 'aangepast' } : { text: 'aangepast', warn: false };
  if (f.missed) return { text: 'gemist', warn: false };
  if (f.lapsed) return { text: 'vervallen', warn: false };
  if (f.before) return { text: 'voor de start', warn: false };
  if (f.open) return { text: 'loopt nog', warn: false };
  if (f.skipped) return f.catchDropped ? { text: 'overgeslagen', warn: false, also: 'inhalen vervallen' } : { text: 'overgeslagen', warn: false };
  if (!f.done && f.catchNote) return { text: f.catchNote, warn: false };
  if (!f.done && f.moved) return f.movedFrom ? { text: `verplaatst van ${dayShort(f.movedFrom)}`, warn: false } : { text: 'verplaatst', warn: false };
  if (!f.done && f.kindNote) return { text: f.kindNote, warn: false };
  if (doneOn) return { text: `gedaan ${doneOn}`, warn: false };
  if (f.fixed) return { text: 'vaste afspraak', warn: false };
  if (f.legs) return { text: 'zware benen', warn: false };
  if (f.pairNote) return { text: f.pairNote, warn: false };
  return undefined;
}

// Within six days of the planned day, a weekday and a number are unambiguous.
const DONE_ON_NEAR_DAYS = 6;

/**
 * The day a planned training was done, when that is another day than planned: "vr 13", or with the month when
 * further away, so it does not read as the same week. The day is the one from `logDay`, so an imported training
 * that runs past midnight belongs to its planned day and gives nothing. Display only.
 */
export function doneOnOtherDay(session: Pick<PlannedSession, 'id' | 'scheduledDate'>, log: Pick<SessionLog, 'completedDate' | 'plannedSessionId' | 'source'> | undefined): string | undefined {
  if (!log) return undefined;
  const day = logDay(log, new Map([[session.id, session]]));
  if (day === session.scheduledDate) return undefined;
  return Math.abs(daysBetween(session.scheduledDate, day)) > DONE_ON_NEAR_DAYS ? formatWeekdayDayMonthNL(day) : dayShort(day);
}

/**
 * The other way round, for the week strip: a done training stands there on the day of doing and names the day it
 * was planned on, in the same form. Nothing on its own day.
 */
export function plannedOnOtherDay(session: Pick<PlannedSession, 'scheduledDate'>, executedOn: string): string | undefined {
  if (executedOn === session.scheduledDate) return undefined;
  return Math.abs(daysBetween(session.scheduledDate, executedOn)) > DONE_ON_NEAR_DAYS ? formatWeekdayDayMonthNL(session.scheduledDate) : dayShort(session.scheduledDate);
}
