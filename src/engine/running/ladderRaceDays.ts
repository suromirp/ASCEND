// The days around a race of a plan with the ladder of walking and jogging (ladderRaces.ts): shorter before it and
// calmer after it. Pure; raceBlock.ts applies it after the block itself.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { LADDER_EASY_DAYS, LADDER_NO_LONG_DAYS, LADDER_REST_DAYS, LADDER_TAPER_DAYS, LONG_RUN_SECOND_WEEK } from '../../data/raceLadder';
import type { Program } from '../../models/program';
import { patternSlotOf } from '../planning/programLayout';
import { progressionTarget } from '../planning/programProgression';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { currentSessionCap } from '../planning/sessionCap';
import { calmStrengthCap, currentRaceLadder, LADDER_SATURDAY, raceLadderMinutes, type LadderRace } from '../today/calmStart';
import { isHike } from './ladderHikes';
import { longRunCapAfterRace } from './runGrowth';

const TEST_TEMPLATE_ID = 'tpl_test_run';
const LONG_RUN_TEMPLATE_ID = 'tpl_long_run';
const EASY_RUN_TEMPLATE_ID = 'tpl_easy_run';
const STRIDES_TEMPLATE_ID = 'tpl_strides_run';
// Up or down, both leave heavy legs.
const HILL_RUNS: ReadonlySet<string> = new Set(['tpl_hill_intervals', 'tpl_hills_descent']);
export const RACE_TEMPLATE_ID = 'tpl_race';

// The block may only move, swap, shorten or retemplate what the system planned and nobody fixed
// (PlannedSession.lock).
export const free = (s: PlannedSession) => s.status === 'planned' && !s.lock;

export const WALK_BEFORE = 20;
const WALK_AFTER = 30;
// No running at all on the first days after a race.
const NO_RUN_DAYS = 2;

const MOST_MINUTES = 24 * 60;
const validEase = (e: unknown, known: ReadonlySet<string>): boolean => {
  if (typeof e !== 'object' || e === null) return false;
  const { templateId, plannedMinutes } = e as Record<string, unknown>;
  return typeof templateId === 'string' && templateId !== RACE_TEMPLATE_ID && known.has(templateId)
    && (plannedMinutes === undefined || (typeof plannedMinutes === 'number' && plannedMinutes > 0 && plannedMinutes <= MOST_MINUTES));
};

// The phases already gave a long training its kind in this run, and the plan can have lost its hikes since.
function templateBefore(now: string, before: string): string {
  const hikes = currentRaceLadder()?.hikes;
  // A plan from before the hikes keeps what it did.
  if (!hikes) return before;
  const slot = patternSlotOf(before);
  if (slot === LONG_RUN_TEMPLATE_ID && patternSlotOf(now) === slot) return now;
  return !hikes.planned && isHike(before) ? slot : before;
}

/** Only a quiet run or the test of a week stands in for the hard Saturday run, and keeps the mark (`blockQuiet`) that
 * brings that run back. */
export const keepsSaturdayMark = (templateId: string): boolean => [STRIDES_TEMPLATE_ID, LADDER_SATURDAY, TEST_TEMPLATE_ID].includes(templateId);

/** Free sessions as they were before the days around a race made them lighter, so that every run decides again. */
export function withoutEase(s: PlannedSession, known: ReadonlySet<string>): PlannedSession {
  return free(s) ? beforeEase(s, known) : s;
}

/** The same for one session, also when you fixed it (easeBack.ts). */
export function beforeEase(s: PlannedSession, known: ReadonlySet<string>): PlannedSession {
  if (!s.raceEase) return s;
  const { raceEase, ...row } = s;
  // A damaged backup keeps the training it has.
  if (!validEase(raceEase, known)) return row;
  const { plannedMinutes: _minutes, ...rest } = row;
  void _minutes;
  const templateId = templateBefore(s.templateId, raceEase.templateId);
  if (!keepsSaturdayMark(templateId)) delete rest.blockQuiet;
  return { ...rest, templateId, ...(raceEase.plannedMinutes !== undefined ? { plannedMinutes: raceEase.plannedMinutes } : {}) };
}

const daysAfter = (race: LadderRace, date: string) => daysBetween(race.date, date);
const isEasyDay = (after: number) => after >= 1 && after <= LADDER_EASY_DAYS.value;
export const inEasyDays = (date: string, races: readonly LadderRace[]): boolean => races.some((r) => isEasyDay(daysAfter(r, date)));

/**
 * Around a race: before it no heavy legs and short training, after it a week of recovery and a week of easy training.
 * Only what is free. What is too much becomes a walk and never leaves the plan: the row remembers what it was, so the
 * next run takes it back when the race moves or goes. The days before a trek (`trekDays`) are the same; after it the
 * recovery of the trek holds.
 */
export function easeAroundRaces(open: PlannedSession[], races: readonly LadderRace[], update: Map<string, PlannedSession>, remove: PlannedSession[], byId: Map<string, SessionTemplate>, trekDays: readonly string[] = [], program?: Program | null): void {
  const gone = new Set(remove.map((r) => r.id));
  for (const s of open) {
    if (!free(s) || gone.has(s.id) || s.templateId === RACE_TEMPLATE_ID) continue;
    const current = update.get(s.id) ?? s;
    const t = byId.get(current.templateId);
    if (!t) continue;
    const near = races.flatMap((race) => {
      const after = daysAfter(race, s.scheduledDate);
      return isEasyDay(after) || (race.taper && after < 0 && after >= -LADDER_TAPER_DAYS.value) ? [{ race, after }] : [];
    });
    for (const date of trekDays) {
      const after = daysBetween(date, s.scheduledDate);
      if (after < 0 && after >= -LADDER_TAPER_DAYS.value) near.push({ race: { date, minutes: 0, taper: true }, after });
    }
    if (near.length === 0) continue;
    const eased = (templateId: string, minutes: number) => {
      const { plannedMinutes: _minutes, templateId: _template, ...rest } = current;
      void _minutes; void _template;
      update.set(s.id, { ...rest, templateId, plannedMinutes: minutes, raceEase: { templateId: s.templateId, ...(s.plannedMinutes !== undefined ? { plannedMinutes: s.plannedMinutes } : {}) } });
    };
    const legs = t.type === 'strength' && isLegHeavyTemplate(t);
    const run = t.type !== 'strength' && t.type !== 'recovery';
    const long = !!currentRaceLadder()?.steady && patternSlotOf(t.id) === LONG_RUN_TEMPLATE_ID;
    const hills = !!currentRaceLadder()?.steady && HILL_RUNS.has(t.id) && near.some(({ after }) => after < 0);
    const tooMuch = near.some(({ after }) => (long && after < 0 && after >= -LADDER_NO_LONG_DAYS.value) || (legs && after <= LADDER_REST_DAYS.value) || (run && after >= 1 && after <= NO_RUN_DAYS));
    if (byId.has(LADDER_SATURDAY) && (tooMuch || current.templateId === LADDER_SATURDAY)) {
      eased(LADDER_SATURDAY, Math.min(s.plannedMinutes ?? WALK_AFTER, near.some(({ after }) => after < 0) ? WALK_BEFORE : WALK_AFTER));
      continue;
    }
    if (t.type === 'recovery') continue;
    const easy = hills ? byId.get(EASY_RUN_TEMPLATE_ID) : undefined;
    if (easy) {
      eased(easy.id, Math.min(easy.durationVariants.short ?? WALK_BEFORE, ...limitsOf(easy, s, program)));
      continue;
    }
    const minutes = near.map(({ race, after }) => easedMinutes(t, after, race, s.scheduledDate)).filter((m): m is number => m !== undefined);
    if (minutes.length > 0) eased(current.templateId, Math.min(...minutes, ...limitsOf(t, s, program)));
  }
}

function easedMinutes(t: SessionTemplate, after: number, race: LadderRace, date: string): number | undefined {
  const firstWeek = after <= LADDER_REST_DAYS.value;
  if (patternSlotOf(t.id) === LONG_RUN_TEMPLATE_ID && after > 0) {
    const cap = firstWeek ? longRunCapAfterRace({ completedDate: race.date, durationMinutes: race.minutes }, date) : undefined;
    return Math.min(LONG_RUN_SECOND_WEEK.value, cap ?? LONG_RUN_SECOND_WEEK.value);
  }
  // In the second week after the race only strength and the long run are short; the easy run follows its own build-up.
  return after > 0 && !firstWeek && t.type !== 'strength' ? undefined : t.durationVariants.short;
}

// Never above what the ladder, the time per training or the row itself gives that day.
function limitsOf(t: SessionTemplate, s: PlannedSession, program: Program | null | undefined): number[] {
  const ladder = raceLadderMinutes(t.id, s.scheduledDate, (m) => m);
  const target = progressionTarget(t, program, s.scheduledDate);
  return [target?.limit && target.minutes, ladder && ('set' in ladder ? ladder.set : ladder.cap), calmStrengthCap(t.type, s.scheduledDate), currentSessionCap(), s.plannedMinutes].filter((m): m is number => !!m);
}
