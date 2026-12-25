// What goes where on "Je stand": three lines at the top, the card for pace in zone 2 and one list. It only chooses;
// the numbers are calculated elsewhere.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { zone2RunsText } from '../../text/zone2Runs';
import { leftOutNotes, WEEKS, type AerobicTrend } from '../running/aerobicTrend';
import { isOnOwnNumbers } from '../running/runClimb';
import { logSport } from '../history/sports';
import { goalsText } from '../../text/goals';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { LOAD_JUMP } from './standing';
import { standingLines } from '../today/yourDay';
import { formatNumberNL } from '../../utils/number';

export type StandingLineId = 'benen' | 'belasting' | 'ritme';
export type StandingListId = 'kracht' | 'lopen' | 'invloed';

const LINE_IDS: readonly string[] = ['benen', 'belasting', 'ritme'];
const LIST_IDS: readonly string[] = ['kracht', 'lopen', 'invloed'];

/**
 * The stored order (settings.cardOrder) is one list. The mutual order of Benen, Belasting and Ritme gives the lines,
 * that of "Kracht", "Lopen" and "Wat speelde er" the rows.
 */
export function standingLayout(order: string[]): { lines: StandingLineId[]; list: StandingListId[] } {
  return {
    lines: order.filter((id) => LINE_IDS.includes(id)) as StandingLineId[],
    list: order.filter((id) => LIST_IDS.includes(id)) as StandingListId[],
  };
}

/**
 * Writes the two lists of the setting back as one stored order, so that the stored shape stays the same and an older
 * order keeps working.
 */
export function standingOrderFrom(layout: { lines: StandingLineId[]; list: StandingListId[] }): string[] {
  return [...layout.lines, ...layout.list];
}

/** Only the lines and the rows count, not where "Kracht" stood between the lines in the older long list. */
export function isDefaultStandingLayout(order: string[], standard: string[]): boolean {
  const a = standingLayout(order);
  const b = standingLayout(standard);
  return a.lines.join() === b.lines.join() && a.list.join() === b.list.join();
}

/**
 * The amber dot, with the same limits as "Stand en morgen" on Vandaag (yourDay.ts#standingLines). Ritme never gets one:
 * being behind is a fact, not a warning.
 */
export function standingWarnings(input: { legsWord: string; legsLevel: number; load?: { doneRatio: number } }): Record<StandingLineId, boolean> {
  const lines = standingLines({ legsWord: input.legsWord, legsLevel: input.legsLevel, load: input.load, loadJump: LOAD_JUMP });
  return {
    benen: lines.some((l) => l.key === 'legs' && l.warn),
    belasting: lines.some((l) => l.key === 'week' && l.warn),
    ritme: false,
  };
}

/** Only when the sentence says something that the three lines do not. */
export function standingSentenceShown(input: { empty: boolean; restWeek: boolean }): boolean {
  return input.empty || input.restWeek;
}

/**
 * The most striking word from the running trends, otherwise the first one with data, otherwise the pace next to your
 * test. Efficiency is left out, because it reads the same calculation as the zone 2 card on this page. With runs but too
 * few for any trend it says so. Undefined means no row.
 */
export function runRowValue(rows: { key: string; title: string; word: string; points?: readonly unknown[] }[], paceCurve: boolean): string | undefined {
  const withData = rows.filter((r) => r.key !== 'efficiency' && r.word !== 'Te weinig gegevens');
  const pick = withData.find((r) => r.word === 'Beter' || r.word === 'Slechter') ?? withData[0];
  if (pick) return `${pick.title}, ${pick.word.toLowerCase()}`;
  if (paceCurve) return 'Tempo naast je test';
  return hasRunTrendPoints(rows) ? zone2RunsText.trendsGrowing : undefined;
}

/** At least one run gave something to measure, also when no trend is ready. */
export const hasRunTrendPoints = (rows: { key: string; points?: readonly unknown[] }[]): boolean => rows.some((r) => r.key !== 'efficiency' && (r.points?.length ?? 0) > 0);

/**
 * How many reasons you noted yourself. Without a note of your own, how many reasons, such as a short night that the
 * app sees, already have an outcome.
 */
export function influenceRowValue(ownReasons: number, withOutcome: number): string {
  if (ownReasons > 0) return `${ownReasons} ${ownReasons === 1 ? 'reden' : 'redenen'} vastgelegd`;
  return `${withOutcome} ${withOutcome === 1 ? 'reden' : 'redenen'} met een uitkomst`;
}

/**
 * The empty card of Tempo bij zone 2 while the Logboek does have runs: one line with why none of them shows.
 * undefined without any run. Reads the outcome of aerobicTrend and filters nothing itself.
 */
export function zone2EmptyLine(
  logs: SessionLog[],
  trend: Pick<AerobicTrend, 'measurements' | 'outsideZone' | 'afterHard'>,
  today: string,
): string | undefined {
  const runs = logs.filter((l) => logSport(l) === 'running' && l.completedDate <= today);
  if (runs.length === 0) return undefined;
  const since = addDays(mondayOfWeek(today), -7 * (WEEKS - 1));
  const recent = runs.filter((l) => l.completedDate >= since);
  if (recent.length === 0) return goalsText.zone2Empty.old;
  const sourceHeartRate = (l: SessionLog) => !isOnOwnNumbers(l) && (!!l.zone2Pieces || !!l.runDetail?.kms.some((k) => k.hrAvg !== undefined));
  const noHeartRate = recent.every((l) => !(l.cardioData ?? l.outdoorData)?.avgHeartRate && !sourceHeartRate(l));
  if (noHeartRate) return goalsText.zone2Empty.noHeartRate(recent.length);
  const notes = leftOutNotes(trend);
  const warm = trend.measurements.filter((m) => !m.counts).length;
  // A reason is only given when it holds for every one of these runs.
  if (notes.length === 1 && trend.outsideZone + trend.afterHard === recent.length) return notes[0];
  if (warm === recent.length) return goalsText.zone2Empty.warm(warm);
  return goalsText.zone2Empty.other;
}

/** Whether strength is part of this person's training: planned from this week on, or ever logged. */
export function hasStrength(logs: SessionLog[], plannedSessions: PlannedSession[], templates: SessionTemplate[], today: string): boolean {
  if (logs.some((l) => l.type === 'strength')) return true;
  const strength = new Set(templates.filter((t) => t.type === 'strength').map((t) => t.id));
  const from = mondayOfWeek(today);
  return plannedSessions.some((p) => p.scheduledDate >= from && strength.has(p.templateId));
}

/**
 * From top to bottom. Slaap and "Gewicht" have a fixed place and are not in the stored order. A row without a value
 * is left out. "Kracht" is there with "Aanzetten" when the setting is off, and is left out only when the setting is
 * on and there is no strength at all (hasStrength).
 */
export type StandingRowId = 'week' | StandingListId | 'slaap' | 'gewicht';
export interface StandingRow { id: StandingRowId; label: string; value: string; off?: boolean; warn?: boolean }

export function standingListRows(input: {
  order: StandingListId[];
  week?: string;
  forge: { off: boolean; line: string; none?: boolean };
  run?: string;
  influence?: string;
  /** Amber for a short pattern (sleepPattern.ts). */
  sleep?: { value: string; warn: boolean };
  weight?: string;
}): StandingRow[] {
  const rows: StandingRow[] = [];
  if (input.week) rows.push({ id: 'week', label: 'Je week', value: input.week });
  for (const id of input.order) {
    if (id === 'kracht' && !input.forge.none) rows.push({ id, label: 'Kracht', value: firstSentence(input.forge.line), off: input.forge.off });
    if (id === 'lopen' && input.run) rows.push({ id, label: 'Lopen', value: input.run });
    if (id === 'invloed' && input.influence) rows.push({ id, label: 'Wat speelde er', value: input.influence });
  }
  if (input.sleep) rows.push({ id: 'slaap', label: 'Slaap', value: input.sleep.value, warn: input.sleep.warn });
  if (input.weight) rows.push({ id: 'gewicht', label: 'Gewicht', value: input.weight });
  return rows;
}

/** The same condition as the card itself (InfluenceCard.tsx). */
export function influenceRowShown(overviewSetting: boolean | undefined, ownReasons: number, anythingToShow: boolean): boolean {
  return overviewSetting !== false && (ownReasons > 0 || anythingToShow);
}

// The rest of the text is in Forge itself.
function firstSentence(text: string): string {
  const m = /^(.+?[.!?])(\s|$)/.exec(text.trim());
  return (m ? m[1] : text.trim()).replace(/\.$/, '');
}

/**
 * The fact under the word at Benen, in words that need no explanation; the number of the index is on the screen
 * Benen. When no training counts any more but the index is above 0, it comes from soreness or pain you reported.
 */
export function legsFact(stillCounting: number, index = 0): string {
  if (stillCounting <= 0) return index > 0 ? 'wat je meldde telt mee' : 'niets werkt nog door';
  return stillCounting === 1 ? '1 training werkt nog door' : `${stillCounting} trainingen werken nog door`;
}

/** How many heavy days (heavy or very heavy) are in the calendar. */
export function legDaysValue(levels: number[]): string {
  const heavy = levels.filter((l) => l >= 3).length;
  const weeks = Math.ceil(levels.length / 7);
  const span = weeks === 1 ? 'één week' : `${weeks} weken`;
  if (heavy === 0) return `geen zware dag in ${span}`;
  return `${heavy} ${heavy === 1 ? 'zware dag' : 'zware dagen'} in ${span}`;
}

/** How often the index and your own feeling agreed. Without a check there is no row. */
export function indexCheckValue(checks: { agrees: boolean }[]): string | undefined {
  if (checks.length === 0) return undefined;
  const agree = checks.filter((c) => c.agrees).length;
  return `${agree} van ${checks.length} keer klopte het`;
}

/** The metres of the last four weeks. Without any descent there is only a row when your goal asks for descending. */
export function descentRowValue(weeks: { metres: number }[], goalAsksDescent: boolean): string | undefined {
  if (weeks.every((w) => w.metres <= 0)) return goalAsksDescent ? 'nog niets gemeten' : undefined;
  const last4 = weeks.slice(-4).reduce((n, w) => n + w.metres, 0);
  return last4 <= 0 ? 'niets in vier weken' : `${formatNumberNL(last4, 0)} m in vier weken`;
}

/** Undefined when the setting is off, so there is no row. */
export function climbRowValue(state: { state: 'enough'; pace: { upMph: number } } | { state: 'notYet' } | undefined): string | undefined {
  if (!state) return undefined;
  if (state.state === 'notYet') return 'nog te weinig klimmen';
  return `${formatNumberNL(state.pace.upMph, 0)} m per uur omhoog`;
}

/**
 * Does not repeat what the heading says. With a first estimate the heading already gives the pace, so then it is the
 * sentence about when you will see a change.
 */
export function zone2CardSentence(verdict: string | undefined, firstEstimate: boolean): string | undefined {
  if (!verdict) return undefined;
  const first = firstSentence(verdict);
  if (!firstEstimate) return `${first}.`;
  const rest = verdict.trim().slice(verdict.trim().indexOf(first) + first.length + 1).trim();
  return rest || `${first}.`;
}
