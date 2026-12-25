// The ladder of the very light beginner start: lengths and sets per week, only in the phase "Rustig beginnen" and
// only after your "Akkoord" on the ladder. Derived, never stored. A training with a length of its own keeps it; the
// caller sees to that. When the phase outlasts the ladder, strength is as planned again, while walk and jog and the
// recovery walk keep the last rung, so that they do not step back.

import type { Program } from '../../models/program';
import type { SessionTemplate } from '../../models/training';
import { BEGINNER_LADDER, type WalkJog } from '../../data/beginnerLadder';
import { FIRST_STRENGTH_LINE } from '../../data/forgeReadLines';
import { beginnerWeek, type BeginnerWeekPlan, type StartBuild } from './beginnerStart';
import { PHASE_WAVE_START, START_STAND_INS } from './programLayout';
import { hasRole, idHasRole } from './templateRoles';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';

export interface StartWeek {
  // From 1.
  week: number;
  // 4, or 6 with waves of three or six weeks.
  weeks: number;
  // A Monday.
  startsOn: string;
}

/** The week of the beginner start that `date` falls in, from the phases of the program. Undefined outside the start. */
export function startWeekOn(program: Pick<Program, 'startDate' | 'phases'> | null | undefined, date: string): StartWeek | undefined {
  if (!program) return undefined;
  let weeksBefore = 0;
  for (const phase of program.phases) {
    if (phase.id !== PHASE_WAVE_START) {
      weeksBefore += phase.weekCount;
      continue;
    }
    const startsOn = addDays(mondayOfWeek(program.startDate), weeksBefore * 7);
    const week = Math.floor(daysBetween(startsOn, mondayOfWeek(date)) / 7) + 1;
    return week >= 1 && week <= phase.weekCount ? { week, weeks: phase.weekCount, startsOn } : undefined;
  }
  return undefined;
}

// After the ladder the last rung holds, for walk and jog.
function rungFor(week: number, fullSets?: number): BeginnerWeekPlan | undefined {
  return beginnerWeek(Math.min(week, BEGINNER_LADDER.length), fullSets);
}

/** The last rung is also the size of the brake after the start. */
export function lastRung(): BeginnerWeekPlan {
  return beginnerWeek(BEGINNER_LADDER.length)!;
}

/** In the place of the long run come the long minutes, otherwise the short ones. */
export function walkJogMinutes(templateId: string, rung: Pick<BeginnerWeekPlan, 'shortMinutes' | 'longMinutes'>): number {
  const standInFor = START_STAND_INS[templateId] ?? templateId;
  return idHasRole(standInFor, 'long') ? rung.longMinutes : rung.shortMinutes;
}

const isRecoveryWalk = (t: Pick<SessionTemplate, 'id' | 'type' | 'roles'>) => t.type === 'recovery' && !hasRole(t, 'plain_walk');

/**
 * What the ladder does to the length of this training: `set` is the length itself (walk and jog), `cap` an upper
 * limit (strength, the recovery walk and the recovery run). Undefined outside the start or without the ladder.
 */
export function startLadderMinutes(
  template: Pick<SessionTemplate, 'id' | 'type' | 'roles'>,
  date: string,
  program: Pick<Program, 'startDate' | 'phases'> | null | undefined,
  build: StartBuild,
): { set: number } | { cap: number } | undefined {
  if (build !== 'ladder') return undefined;
  const at = startWeekOn(program, date);
  if (!at) return undefined;
  if (template.type === 'strength') {
    const rung = beginnerWeek(at.week);
    return rung ? { cap: rung.strengthMinutes } : undefined;
  }
  const rung = rungFor(at.week)!;
  if (hasRole(template, 'start_only')) return { set: walkJogMinutes(template.id, rung) };
  if (isRecoveryWalk(template)) return { cap: rung.shortMinutes };
  // The recovery run: at an easy pace, but not the long run.
  if (hasRole(template, 'easy_pace') && !hasRole(template, 'long')) return { cap: rung.shortMinutes };
  return undefined;
}

/** The jogging and walking of that week of the start, for the two walk and jog sessions. */
export function startLadderWalkJog(template: Pick<SessionTemplate, 'id' | 'roles'>, date: string, program: Pick<Program, 'startDate' | 'phases'> | null | undefined, build: StartBuild): WalkJog | undefined {
  const at = build === 'ladder' && hasRole(template, 'start_only') ? startWeekOn(program, date) : undefined;
  return at ? rungFor(at.week)?.walkJog ?? undefined : undefined;
}

/** `base` is the length the planning would give without the ladder. */
export function applyStartLadder(base: number, rule: ReturnType<typeof startLadderMinutes>): number {
  if (!rule) return base;
  return 'set' in rule ? rule.set : Math.min(base, rule.cap);
}

/**
 * The number of work sets for a strength training that has `fullSets` in the ordinary plan. Undefined outside the
 * ladder, and then the training stays as it is.
 */
export function startLadderSets(
  program: Pick<Program, 'startDate' | 'phases'> | null | undefined,
  date: string,
  build: StartBuild,
  fullSets: number,
): number | undefined {
  if (build !== 'ladder') return undefined;
  const at = startWeekOn(program, date);
  return at ? beginnerWeek(at.week, fullSets)?.strengthSets : undefined;
}

/**
 * The line above the first strength training of the start, until you have logged one. It answers the empty weight
 * field without making up a starting weight.
 */
export function firstStrengthLine(
  template: Pick<SessionTemplate, 'type'>,
  date: string,
  program: Pick<Program, 'startDate' | 'phases'> | null | undefined,
  logs: readonly { type: string }[],
): string | undefined {
  if (template.type !== 'strength') return undefined;
  if (!startWeekOn(program, date)) return undefined;
  if (logs.some((l) => l.type === 'strength')) return undefined;
  return FIRST_STRENGTH_LINE;
}
