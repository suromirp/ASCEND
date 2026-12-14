// ASCEND: "Je week" zonder doel (docs/visie/Zonder doel.md, 2.2 en 2.4). Zet de richting,
// het weekbudget en de logs van deze week om in wat de kaart en het blad zeggen. Alleen
// lezen: niets hier verandert de planning. Puur: geen React, geen IndexedDB.

import { DIRECTIONS, GUIDELINE_MINUTES, type DirectionId } from '../data/directions';
import type { TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { plannedByIdOf } from './logDay';
import { addDays, mondayOfWeek } from '../utils/dates';
import { activeDirection, parseDirectionStart } from './direction';
import type { HeartRateSettings } from './heartRateZones';
import type { Ladder } from './mainGoal';
import { plannedEffort } from './standing';
import type { Program } from '../models/program';
import { resolveEffectiveFullDuration } from './substitutions';
import { resolveStartBuild } from './beginnerStart';
import { startWeekOn } from './beginnerPlan';
import {
  belowGuideline, budgetFor, countedMinutesOfWeek, plannedRestOfWeek, recentAverage, resolveWeekBudget, weekProgress,
  type CountOptions, type WeekBudget, type WeekProgress,
} from './weekBudget';
import { waveShapeFor, waveWeek, type WaveWeek } from './waves';
import { strengthTrainingOn } from './strengthTraining';
import { belowGuidelineLine } from './weekBudgetText';

export interface YourWeekInputs {
  settings: { direction?: unknown; goalWithoutDate?: unknown; directionStart?: unknown; weekBudget?: unknown; heartRate?: HeartRateSettings; strengthTraining?: unknown };
  // De doelen zoals de Ascend-tab ze toont.
  goals: readonly Pick<TrainingGoal, 'id' | 'status' | 'kind' | 'targetDate'>[];
  // Het herstel na een afgesloten doel (engine/goalClosingState.ts#closingRecoveries, uit alle doelen): dan geen
  // aansporing.
  recoveries?: readonly { from: string; until: string }[];
  milestones: Ladder;
  logs: readonly SessionLog[];
  templates: readonly Pick<SessionTemplate, 'id' | 'type' | 'baseStressProfile'>[];
  // De geplande sessies, zodat een log op de dag van zijn geplande training telt (engine/logDay.ts).
  plannedSessions?: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[];
  // Wat er deze week nog gepland staat en meetelt (engine/weekBudget.ts#plannedRestOfWeek). Zonder:
  // alleen wat er nog te gaan is.
  plannedRest?: number;
  // De beginnersstart op heel licht met de ladder: het budget van elke week van de start, op de maandag
  // (startBudgetsFor). Zonder: het budget van je richting.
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
  // Heb je een richting gekozen? Zo niet, dan is dit het advies (Fit blijven).
  chosen: boolean;
  label: string;
  line: string;
  weekStart: string;
  budget: WeekBudget;
  progress: WeekProgress;
  wave?: WaveWeek;
  bars: WaveBar[];
  minutesLine: string;
  // Leeg met krachttraining uit (engine/strengthTraining.ts): dan telt het budget geen kracht.
  strengthLine?: string;
  // Hoe kracht telt, onder Wat telt mee; leeg met krachttraining uit.
  strengthExplain?: string;
  waveLine?: string;
  // Leeg tijdens het herstel na een afgesloten doel: dan geen aansporing (Pathfinder ronde 10).
  remainingLine?: string;
  explain: string;
  belowLine?: string;
  adviceLine?: string;
}

// Hoe de minuten tellen, voor de kaart en voor de planning (engine/directionPlan.ts).
export function countOptions(settings: YourWeekInputs['settings'], templates: YourWeekInputs['templates'], plannedSessions: YourWeekInputs['plannedSessions']): CountOptions {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return {
    hr: settings.heartRate,
    doubleHard: resolveWeekBudget(settings.weekBudget).doubleHard,
    plannedById: plannedSessions ? plannedByIdOf(plannedSessions) : undefined,
    intendedRpe: (log) => {
      const t = byId.get(log.templateId);
      return t ? plannedEffort(t as SessionTemplate) : undefined;
    },
  };
}

const times = (n: number) => `${n} keer`;

// Wat er deze week nog gepland staat en meetelt, met de lengtes zoals de planning ze geeft.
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

// Het weekbudget in de beginnersstart op heel licht met de ladder (docs/visie/Ontwerp beginner rest.md, deel 2): wat
// er die week gepland staat en meetelt, met de lengtes zoals de planning ze geeft, zodat de ring in week 1 niet op rood
// staat bij een plan dat bewust licht is. Per maandag van de start; buiten de start, bij Gewoon of zonder Akkoord op de
// ladder niets.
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

// Undefined zodra je een doel hebt: dan is er geen Je week en blijft alles zoals het is.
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
  // De start van een golf blijft de hele golf gelijk: het gemiddelde van de vier weken ervoor.
  const history = id === 'improve' ? recentAverage(input.logs, wave?.startsOn ?? weekStart, opts) : undefined;
  // In de beginnersstart op heel licht volgt het budget wat er gepland staat (startBudgetsFor).
  const startBudget = input.startBudgets?.[weekStart];
  const planned = budgetFor(id, { choice, history, wave, shape });
  const budget = startBudget !== undefined ? { ...planned, minutes: startBudget } : planned;
  const base = budgetFor(id, { choice, history, shape });
  const strengthOn = strengthTrainingOn(input.settings);
  const counted = weekProgress(input.logs, weekStart, budget, opts);
  // Met kracht uit staat er geen krachtteller, dus ook geen krachttraining in Wat telde. strengthDone en
  // strengthTarget blijven gerekend maar worden dan nergens getoond: lees eerst strengthLine.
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

  // Lukt het met wat er nog staat niet meer, dan zegt de regel dat eerlijk, met wat het wel haalt.
  // Een voorstel doet de app daarvoor niet: een extra wandeling is jouw keuze.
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
  const remainingShown = recovering && progress.minutes < progress.target ? undefined : remainingLine;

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
    minutesLine: `${progress.minutes} van ${progress.target} minuten`,
    strengthLine: strengthOn ? `Kracht: ${progress.strengthDone} van ${times(progress.strengthTarget)}` : undefined,
    strengthExplain: strengthOn ? 'Kracht telt apart, als keer. Een volledige krachttraining is een keer.' : undefined,
    waveLine,
    ...(remainingShown ? { remainingLine: remainingShown } : {}),
    explain,
    belowLine: belowGuideline(base, strengthOn) ? belowGuidelineLine(strengthOn, 'Dat') : undefined,
    adviceLine: active.chosen ? undefined : 'Dit is het advies van Fit blijven. Kies een richting als je het anders wilt.',
  };
}
