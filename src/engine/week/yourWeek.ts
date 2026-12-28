// The card and sheet Je week without a goal: turns the direction, the week budget and the logs of this week into what
// they say. Nothing here changes the planning.

import { DIRECTIONS, GUIDELINE_MINUTES, type DirectionId } from '../../data/directions';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { plannedByIdOf } from '../history/logDay';
import { startText } from '../../text/start';
import { addDays, longDayNL, mondayOfWeek } from '../../utils/dates';
import { activeDirection, parseDirectionStart } from '../goals/direction';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { heartRateOn } from '../body/heartAnchors';
import type { HeartRateSettings } from '../body/heartRateZones';
import type { Ladder } from '../goals/mainGoal';
import { plannedEffort } from '../goals/standing';
import type { Program } from '../../models/program';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { resolveStartBuild } from '../planning/beginnerStart';
import { startWeekOn } from '../planning/beginnerPlan';
import {
  belowGuideline, budgetFor, countedMinutesOfWeek, plannedRestOfWeek, recentAverage, resolveWeekBudget, weekProgress,
  type CountOptions, type WeekBudget, type WeekProgress,
} from './weekBudget';
import { waveShapeFor, waveWeek, type WaveWeek } from '../planning/waves';
import { strengthTrainingOn } from '../forge/program/strengthTraining';
import { belowGuidelineLine } from './weekBudgetText';

export interface YourWeekInputs {
  settings: { direction?: unknown; goalWithoutDate?: unknown; directionStart?: unknown; weekBudget?: unknown; heartRate?: HeartRateSettings; heartRateHistory?: AnchorEntry[]; zoneAnswers?: ZoneAnswer[]; strengthTraining?: unknown };
  // The goals as the tab Ascend shows them.
  goals: readonly Pick<TrainingGoal, 'id' | 'status' | 'kind' | 'targetDate'>[];
  // The recovery after a closed goal (`closingRecoveries`): then there is no encouragement to do more.
  recoveries?: readonly { from: string; until: string }[];
  /** The first Monday of the program: before it nothing is asked of the week. */
  programStart?: string;
  milestones: Ladder;
  logs: readonly SessionLog[];
  templates: readonly Pick<SessionTemplate, 'id' | 'type' | 'baseStressProfile'>[];
  // With the planned sessions, a log counts on the day of its planned training (`logDay`).
  plannedSessions?: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[];
  // What is still planned this week and counts (`plannedRestOfWeek`). Without it, only what is left to go.
  plannedRest?: number;
  // The start for beginners on very light, with the ladder: the budget of each week by its Monday (`startBudgetsFor`).
  // Without it, the budget of your direction.
  startBudgets?: Readonly<Record<string, number>>;
  today: string;
}

interface WaveBar {
  week: number;
  budget: number;
  done: number;
  current: boolean;
  future: boolean;
}

export interface YourWeek {
  directionId: DirectionId;
  // Whether you chose a direction. If not, this is the advice, Fit blijven.
  chosen: boolean;
  label: string;
  line: string;
  weekStart: string;
  budget: WeekBudget;
  progress: WeekProgress;
  wave?: WaveWeek;
  bars: WaveBar[];
  minutesLine: string;
  // Absent with strength training off, because the budget then counts no strength.
  strengthLine?: string;
  // How strength counts. Absent with strength training off.
  strengthExplain?: string;
  waveLine?: string;
  // Absent during the recovery after a closed goal.
  remainingLine?: string;
  explain: string;
  belowLine?: string;
  adviceLine?: string;
}

/** How the minutes count, for the card and for the planning. */
export function countOptions(settings: YourWeekInputs['settings'], templates: YourWeekInputs['templates'], plannedSessions: YourWeekInputs['plannedSessions']): CountOptions {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return {
    hr: settings.heartRate,
    hrOn: (day) => heartRateOn(settings, day),
    doubleHard: resolveWeekBudget(settings.weekBudget).doubleHard,
    plannedById: plannedSessions ? plannedByIdOf(plannedSessions) : undefined,
    intendedRpe: (log) => {
      const t = byId.get(log.templateId);
      return t ? plannedEffort(t as SessionTemplate) : undefined;
    },
  };
}

const times = (n: number) => `${n} keer`;

/** What is still planned this week and counts, with the lengths as the planning gives them. */
export function plannedRestFor(input: {
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  logs: readonly SessionLog[];
  program: Program | null | undefined;
  settings: { weekBudget?: unknown };
  today: string;
}): number {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const kinds = new Map(input.templates.map((t) => [t.id, { type: t.type, intendedRpe: plannedEffort(t) }]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  return plannedRestOfWeek(
    input.plannedSessions, kinds,
    (s) => { const t = byId.get(s.templateId); return t ? resolveEffectiveFullDuration(t, s.scheduledDate, input.program) : 0; },
    input.today, mondayOfWeek(input.today), logged, resolveWeekBudget(input.settings.weekBudget).doubleHard,
  );
}

/**
 * The week budget during the start for beginners on very light with the ladder: what is planned that week and
 * counts, so the ring does not look bad next to a plan that is light on purpose. By the Mondays of the start, and
 * nothing outside the start, on Gewoon or without Akkoord on the ladder.
 */
export function startBudgetsFor(input: {
  plannedSessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  program: Program | null | undefined;
  settings: { weekBudget?: unknown; beginnerBuild?: unknown; beginnerLadder?: unknown };
  today: string;
}): Record<string, number> | undefined {
  if (resolveStartBuild(input.settings) !== 'ladder') return undefined;
  const at = startWeekOn(input.program, input.today);
  if (!at) return undefined;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const kinds = new Map(input.templates.map((t) => [t.id, { type: t.type, intendedRpe: plannedEffort(t) }]));
  const doubleHard = resolveWeekBudget(input.settings.weekBudget).doubleHard;
  const minutesOf = (s: { templateId: string; scheduledDate: string }) => { const t = byId.get(s.templateId); return t ? resolveEffectiveFullDuration(t, s.scheduledDate, input.program) : 0; };
  const out: Record<string, number> = {};
  for (let w = 0; w < at.weeks; w++) {
    const monday = addDays(at.startsOn, w * 7);
    out[monday] = plannedRestOfWeek(input.plannedSessions, kinds, minutesOf, monday, monday, new Set(), doubleHard);
  }
  return out;
}

/** Undefined as soon as you have a goal, because then there is no Je week. */
export function yourWeek(input: YourWeekInputs): YourWeek | undefined {
  const active = activeDirection(input.settings, input.goals, input.milestones);
  if (active.kind === 'goal') return undefined;
  const id = active.id;
  const spec = DIRECTIONS[id];
  const choice = resolveWeekBudget(input.settings.weekBudget);
  const opts = countOptions(input.settings, input.templates, input.plannedSessions);
  const weekStart = mondayOfWeek(input.today);
  const shape = waveShapeFor(id, (input.settings as { waves?: unknown }).waves);
  const start = active.chosen ? parseDirectionStart(input.settings.directionStart) : undefined;
  const wave = shape ? waveWeek(start, input.today, shape.weeks) : undefined;
  // The start of a wave stays the same through the wave: the average of the four weeks before it.
  const history = id === 'improve' ? recentAverage(input.logs, wave?.startsOn ?? weekStart, opts) : undefined;
  // In the start for beginners the budget follows what is planned.
  const startBudget = input.startBudgets?.[weekStart];
  const planned = budgetFor(id, { choice, history, wave, shape });
  const budget = startBudget !== undefined ? { ...planned, minutes: startBudget } : planned;
  const base = budgetFor(id, { choice, history, shape });
  const strengthOn = strengthTrainingOn(input.settings);
  const counted = weekProgress(input.logs, weekStart, budget, opts);
  // With strength off there is no strength counter, and so no strength training among the items. `strengthDone` and
  // `strengthTarget` are still worked out, so read `strengthLine` first.
  const progress = strengthOn ? counted : { ...counted, items: counted.items.filter((i) => i.kind !== 'strength') };

  const bars: WaveBar[] = wave && shape
    ? Array.from({ length: shape.weeks }, (_, i) => {
        const monday = addDays(wave.startsOn, i * 7);
        const w = i + 1;
        return {
          week: w,
          budget: input.startBudgets?.[monday] ?? budgetFor(id, { choice, history, shape, wave: { week: w, light: w === shape.weeks } }).minutes,
          done: monday <= weekStart ? Math.round(countedMinutesOfWeek(input.logs, monday, opts)) : 0,
          current: w === wave.week,
          future: monday > weekStart,
        };
      })
    : [];

  const waveLine = wave
    ? wave.light && shape && shape.lightCut > 0
      ? `Week ${wave.week} van ${wave.length}. Deze week is lichter.`
      : shape && shape.step > 0
        ? `Week ${wave.week} van ${wave.length}. Deze week bouw je op.`
        : `Week ${wave.week} van ${wave.length}. Deze week houd je het niveau vast.`
    : undefined;

  // When what is left cannot reach the budget, the line says so, with what it does reach. There is no proposal for it:
  // an extra walk is your choice.
  const reach = input.plannedRest !== undefined ? progress.minutes + input.plannedRest : undefined;
  const short = reach !== undefined && reach < progress.target ? progress.target - reach : 0;
  const recovering = (input.recoveries ?? []).some((r) => input.today >= r.from && input.today <= r.until);
  const remainingLine = progress.minutes >= progress.target
    ? 'Je minuten voor deze week zijn gehaald.'
    : short > 0
      ? `Met wat er nog staat kom je op ${reach} minuten. Een extra wandeling van ${short} ${short === 1 ? 'minuut' : 'minuten'} brengt je op ${progress.target}.`
      : progress.minutes === 0
        ? 'Deze week nog niets. Elke training telt.'
        : `Nog ${progress.remaining} ${progress.remaining === 1 ? 'minuut' : 'minuten'} te gaan.`;
  // Nothing is asked of the week before a plan that is still to begin.
  const notYet = input.programStart && input.programStart > input.today ? longDayNL(input.programStart) : undefined;
  const remainingShown = notYet ? startText.begin.nextNote(notYet) : recovering && progress.minutes < progress.target ? undefined : remainingLine;

  const explain = choice.doubleHard
    ? `Matige minuten tellen 1, pittige tellen 2. ${GUIDELINE_MINUTES} is de beweegrichtlijn.`
    : `Elke minuut telt 1. ${GUIDELINE_MINUTES} is de beweegrichtlijn.`;

  return {
    directionId: id,
    chosen: active.chosen,
    label: spec.label,
    line: spec.line,
    weekStart,
    budget,
    progress,
    wave,
    bars,
    minutesLine: notYet ? startText.begin.todayTitle : `${progress.minutes} van ${progress.target} minuten`,
    strengthLine: strengthOn && !notYet ? `Kracht: ${progress.strengthDone} van ${times(progress.strengthTarget)}` : undefined,
    strengthExplain: strengthOn ? 'Kracht telt apart, als keer. Een volledige krachttraining is een keer.' : undefined,
    waveLine,
    ...(remainingShown ? { remainingLine: remainingShown } : {}),
    explain,
    belowLine: belowGuideline(base, strengthOn) ? belowGuidelineLine(strengthOn, 'Dat') : undefined,
    adviceLine: active.chosen ? undefined : 'Dit is het advies van Fit blijven. Kies een richting als je het anders wilt.',
  };
}
