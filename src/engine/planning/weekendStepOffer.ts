// The smaller step to the weekends of two hiking days for a plan that already runs: when it changes something, what the
// proposal says, and the program after "Akkoord". The numbers come from weekendHikes.ts. Pure.

import type { TrainingGoal } from '../../models/goals';
import { PHASE_TAPER, WAVE_LENGTH, type Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { formatDateNL, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import type { EnabledSports } from '../history/sports';
import { isMountainGoal } from '../running/ladderRaces';
import { currentRaceLadder } from '../today/calmStart';
import { isUnderWay } from './beginnerQuestion';
import { waveWeek } from './programLayout';
import { plannedMinutesOf } from './substitutions';
import { readWeekendStep, weekendStepFor } from './weekendHikes';

export interface WeekendFacts {
  settings: { longSundaySession?: unknown; enabledSports?: Partial<EnabledSports> };
  goals: readonly TrainingGoal[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  today: string;
  planned: readonly PlannedSession[];
  /** Whether you said no to the smaller step, by the id of the offer. */
  declined?: (id: string) => boolean;
}

/** The id of the offer, so that a "Liever niet" holds for this trek. */
const weekendOfferId = (goalId: string): string => `weekend-step:${goalId}`;

/** The offer for the first trek ahead. None after a no for any trek, also one that is over, because the step holds for the whole plan. */
export function weekendOffer({ goals, today, declined }: Pick<WeekendFacts, 'goals' | 'today' | 'declined'>): string | undefined {
  const treks = goals.filter(isMountainGoal);
  if (treks.some((g) => declined?.(weekendOfferId(g.id)))) return undefined;
  const first = treks.filter((g) => isUnderWay(g, today)).sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? '')).at(0);
  return first && weekendOfferId(first.id);
}

/** The program with the smaller step, or undefined when it has one, or when no trek is ahead or you said no. */
export function withWeekendStep(facts: Omit<WeekendFacts, 'settings' | 'templates' | 'planned'>): Program | undefined {
  const { program, logs, today } = facts;
  return program && !readWeekendStep(program) && weekendOffer(facts) ? { ...program, weekendStep: weekendStepFor(logs, today, mondayOfWeek(today)) } : undefined;
}

/**
 * What it does to the first long hike or weekend ahead that gets shorter, in the minutes Week shows. Empty when none does, and
 * when nothing grows after it any more. `withNow` also names the minutes of the plan as it runs: only true while nothing else
 * changes, because another day of the trek moves the weeks too.
 */
export function weekendStepLines({ settings, templates, today, planned, withNow = false }: Pick<WeekendFacts, 'settings' | 'templates' | 'today' | 'planned'> & { withNow?: boolean }, program: Program | null | undefined, ladder = currentRaceLadder()): string[] {
  // A beginner has smaller steps already.
  if (!program || !readWeekendStep(program) || ladder?.hikes || settings.longSundaySession === 'run' || settings.enabledSports?.hiking === false) return [];
  const { weekendStep: _step, ...written } = program;
  void _step;
  const [dayOne, long] = ['tpl_hike_day_one', 'tpl_mountain_hike'].map((id) => templates.find((t) => t.id === id));
  if (!long) return [];
  const ahead = planned.filter((s) => s.scheduledDate >= today && s.status !== 'skipped').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const hikes = ahead.filter((s) => s.templateId === long.id).map((hike) => {
    // A week with few days has no room for the first day; then only the long hike counts.
    const before = dayOne && ahead.find((s) => s.templateId === dayOne.id && mondayOfWeek(s.scheduledDate) === mondayOfWeek(hike.scheduledDate));
    const minutes = (from: Program) => ({ first: before && dayOne ? plannedMinutesOf(before, dayOne, from) : 0, long: plannedMinutesOf(hike, long, from) });
    return { date: before && before.scheduledDate < hike.scheduledDate ? before.scheduledDate : hike.scheduledDate, sunday: hike.scheduledDate, was: minutes(written), now: minutes(program) };
  });
  const lighter = (date: string) => { const at = resolveProgramWeek(program, date); return !at || at.phase.id === PHASE_TAPER || waveWeek(at) === WAVE_LENGTH; };
  const first = hikes.find((h, i) => h.now.first + h.now.long < h.was.first + h.was.long && !lighter(h.sunday) && hikes.slice(i + 1).some((later) => later.now.long > h.now.long));
  if (!first) return [];
  const { was, now } = first;
  return inDutch(() => {
    const text = goalsText.trek;
    const day = formatDateNL(first.date);
    return [[
      now.first ? text.weekend(day, now.first, now.long) : text.longHike(day, now.long),
      ...(withNow ? [now.first ? text.weekendWas(was.first, was.long) : text.longHikeWas(was.long)] : []),
      text.hikesGrow,
    ].join(' ')];
  });
}
