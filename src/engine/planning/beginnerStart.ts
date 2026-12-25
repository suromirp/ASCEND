// The beginner start without a goal: no hard training in the first weeks. It ends by itself, because it is derived
// from the Monday your direction started and your logs, and never stored as a flag. The hill run is the only hard
// training in a week without a goal, so in these weeks it is a recovery run.

import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';
import type { SessionLog } from '../../models/training';
import { BEGINNER_LADDER, REFERENCE_SETS, type WalkJog } from '../../data/beginnerLadder';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { isStrengthTemplateId } from '../week/weekShape';

export type BeginnerStartChoice = 'auto' | 'ja' | 'nee';
const BEGINNER_START_CHOICES: BeginnerStartChoice[] = ['auto', 'ja', 'nee'];

// An expert choice, not a measured value.
export const BEGINNER_WEEKS = 4;
// Fewer than two trainings per week, on average over the eight weeks before the start, makes a beginner start.
const LOOKBACK_WEEKS = 8;
const MIN_PER_WEEK = 2;

export function parseBeginnerStart(raw: unknown): BeginnerStartChoice {
  return BEGINNER_START_CHOICES.find((c) => c === raw) ?? 'auto';
}

/** Whether the beginner start applies to a direction that began on `start`. */
export function isBeginnerStart(choice: unknown, logs: readonly SessionLog[], start: string | undefined): boolean {
  if (!start) return false;
  const c = parseBeginnerStart(choice);
  if (c !== 'auto') return c === 'ja';
  const first = mondayOfWeek(start);
  const from = addDays(first, -7 * LOOKBACK_WEEKS);
  const trained = new Set(
    logs
      .filter((l) => l.type !== 'recovery' && l.completedDate >= from && l.completedDate < first)
      .map((l) => `${l.completedDate}|${l.templateId}`),
  ).size;
  return trained / LOOKBACK_WEEKS < MIN_PER_WEEK;
}

// Without a stored choice the build is "Gewoon", although the advice is the light one: a start that is already
// running only changes after "Akkoord".
export type BeginnerBuild = 'licht' | 'gewoon';
export const BEGINNER_BUILD_ADVICE: BeginnerBuild = 'licht';
export function resolveBeginnerBuild(raw: unknown): BeginnerBuild {
  return raw === 'licht' ? 'licht' : 'gewoon';
}

/**
 * 'ladder' is very light with lengths and sets per week, 'licht' is very light with fixed walk and jog sessions and
 * strength as planned, 'gewoon' keeps the runs of your direction. The ladder needs its own "Akkoord": who agreed to
 * the light start alone read nothing about shorter strength, so that start stays as it is until the offer on Today.
 */
export type StartBuild = 'ladder' | 'licht' | 'gewoon';
export function resolveStartBuild(settings: { beginnerBuild?: unknown; beginnerLadder?: unknown }): StartBuild {
  if (resolveBeginnerBuild(settings.beginnerBuild) !== 'licht') return 'gewoon';
  return settings.beginnerLadder === 'agreed' ? 'ladder' : 'licht';
}

/** What "Akkoord" on the very light start with the ladder stores. */
export const LADDER_CONSENT = { beginnerBuild: 'licht', beginnerLadder: 'agreed' } as const;

/**
 * A choice is a proposal when it changes something, also when you choose the light start again without having
 * agreed to the ladder.
 */
export function startBuildPatch(choice: BeginnerBuild): { beginnerBuild: BeginnerBuild; beginnerLadder?: 'agreed' } {
  return choice === 'licht' ? { ...LADDER_CONSENT } : { beginnerBuild: 'gewoon' };
}
export function startBuildChanges(settings: { beginnerBuild?: unknown; beginnerLadder?: unknown }, choice: BeginnerBuild): boolean {
  if (choice !== settings.beginnerBuild) return true;
  return choice === 'licht' && settings.beginnerLadder !== 'agreed';
}

/**
 * Choosing a direction is a proposal that already shows the start, so without an earlier choice the light start
 * with the ladder is part of it. A choice you made earlier stays.
 */
export function buildConsentPatch(settings: { beginnerBuild?: unknown }): { beginnerBuild?: BeginnerBuild; beginnerLadder?: 'agreed' } {
  return settings.beginnerBuild === undefined ? { ...LADDER_CONSENT } : {};
}

export const WALK_JOG_LINE = 'In die weken wandel en jog je om de beurt, op de plek van de rustige en de lange duurloop.';

/** The start covers whole waves: with waves of three or six weeks it takes six weeks. */
export function beginnerWeeksFor(waveLength: number): number {
  return Math.ceil(BEGINNER_WEEKS / waveLength) * waveLength;
}

const WEEKS_WORD: Record<number, string> = { 4: 'vier', 6: 'zes' };

/** The line in the proposal, only while the beginner start runs. */

export function beginnerStartLine(start: string, today: string, waveLength = BEGINNER_WEEKS): string | undefined {
  const weeks = beginnerWeeksFor(waveLength);
  const since = Math.floor(daysBetween(mondayOfWeek(start), mondayOfWeek(today)) / 7);
  if (since < 0 || since >= weeks) return undefined;
  return `Je begint rustig: de eerste ${WEEKS_WORD[weeks] ?? weeks} weken alleen makkelijk, geen harde training. Zo went je lichaam eerst aan het ritme.`;
}

// Week 1 in numbers, for what really stands in that week: `ids` are the templates of the planned week. Never a
// fixed sentence with the numbers of the standard pattern. Undefined for a week without strength and without walk
// and jog.
const WALK_JOG_SLOTS: Readonly<Record<string, 'short' | 'long'>> = { tpl_easy_run: 'short', tpl_long_run: 'long' };

/** `WALK_JOG_LINE` for what really stands in the week: undefined without a run to take the place of. */
export function walkJogLineFor(ids: readonly string[]): string | undefined {
  const runs = [...new Set(ids.map((id) => WALK_JOG_SLOTS[id]).filter(Boolean))];
  if (runs.length === 0) return undefined;
  return runs.length > 1 ? WALK_JOG_LINE : inDutch(() => (runs[0] === 'short' ? ladderText.walkJogShort : ladderText.walkJogLong));
}
export function beginnerWeekOneLine(ids: readonly string[]): string | undefined {
  const w = beginnerWeek(1)!;
  const strength = ids.some((id) => isStrengthTemplateId(id));
  const walks = ids.filter((id) => WALK_JOG_SLOTS[id]).map((id) => (WALK_JOG_SLOTS[id] === 'long' ? w.longMinutes : w.shortMinutes)).sort((x, y) => x - y);
  const parts = [
    ...(strength ? [`kracht tot ${w.strengthMinutes} minuten`] : []),
    ...(walks.length === 1 ? [`één keer wandelen en joggen: ${walks[0]} minuten`] : walks.length > 1 ? [`${walks.length === 2 ? 'twee' : walks.length} keer wandelen en joggen: ${walks.slice(0, -1).join(', ')} en ${walks[walks.length - 1]} minuten`] : []),
  ];
  return parts.length > 0 ? `Week 1: ${parts.join(', ')}. Elke week wordt het iets meer.` : undefined;
}

export interface BeginnerWeekPlan {
  // From 1.
  week: number;
  strengthMinutes: number;
  strengthSets: number;
  shortMinutes: number;
  longMinutes: number;
  // Null is running without breaks.
  walkJog: WalkJog | null;
}

/** The week of the start that `date` falls in, from 1; 0 or less before the start. */
export function beginnerWeekNumber(start: string, date: string): number {
  return Math.floor(daysBetween(mondayOfWeek(start), mondayOfWeek(date)) / 7) + 1;
}

/**
 * What a week of the beginner start asks for. Undefined before the start and after the ladder. `fullSets` are the
 * work sets of the training in the ordinary plan: it gets the same share as "Bovenlichaam A", in week 1 at most
 * half and never more than the ordinary plan.
 */
export function beginnerWeek(week: number, fullSets = REFERENCE_SETS): BeginnerWeekPlan | undefined {
  const rung = Number.isInteger(week) ? BEGINNER_LADDER[week - 1] : undefined;
  if (!rung) return undefined;
  const full = Math.max(0, Math.floor(fullSets));
  const share = Math.round((full * rung.strengthSets.value) / REFERENCE_SETS);
  const strengthSets = Math.min(full, week === 1 ? Math.floor(full / 2) : full, Math.max(full > 0 ? 1 : 0, share));
  return {
    week,
    strengthMinutes: rung.strengthMinutes.value,
    strengthSets,
    shortMinutes: rung.shortMinutes.value,
    longMinutes: rung.longMinutes.value,
    walkJog: rung.walkJog.value ? { ...rung.walkJog.value } : null,
  };
}
