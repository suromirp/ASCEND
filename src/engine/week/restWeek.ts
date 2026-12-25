// Training through a rest week. A planned deload is a tool to manage fatigue, not a law (Bell et al. 2023), so it may
// be left out when there is little fatigue to shed. Two limits stay: never two rest weeks in a row skipped, and not
// right after pain. The skipped week becomes a normal build week (`waveWeek`), so a run still grows at most 10% over
// the month before.

import { hasSignificantPain } from '../body/pain';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import { addDays, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { PHASE_BASE, WAVE_LENGTH } from '../planning/programLayout';
import { isLightWeekOf, phaseWaveLength } from '../../models/program';
import { logSport, templateSport } from '../history/sports';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { currentChoices, isBuildUpWeek, loadChange, type LoadChange, type WeekLoadContext } from './weekLoadChange';

export interface RestWeekState {
  // A rest week in the plan, skipped or not.
  isRestWeek: boolean;
  skipped: boolean;
  canSkip: boolean;
  // Why it cannot be skipped.
  reason?: string;
}

export function restWeekState(program: Program, weekStart: string, logs: SessionLog[], today: string): RestWeekState {
  const monday = mondayOfWeek(weekStart);
  // The week as you chose it now, not the days held from before a change.
  const position = resolveProgramWeek(currentChoices(program), monday);
  // A growing week of a beginner's build-up is no rest week. One you already train through can still go back.
  const isRestWeek = !!position && isLightWeekOf(position.phase, position.weekInPhase) && (!!position.restSkipped || !isBuildUpWeek(position, monday));
  const skipped = isRestWeek && !!position?.restSkipped;
  if (!isRestWeek) return { isRestWeek, skipped, canSkip: false };
  if (monday < mondayOfWeek(today)) return { isRestWeek, skipped, canSkip: false, reason: 'Deze week is al voorbij.' };
  if (program.skippedRestWeeks?.includes(addDays(monday, -7 * (position ? phaseWaveLength(position.phase) : WAVE_LENGTH)))) {
    return { isRestWeek, skipped, canSkip: false, reason: 'Je sloeg de vorige rustweek al over. Twee keer achter elkaar doorgaan stapelt vermoeidheid op, juist dan komt de rust binnen.' };
  }
  const since = addDays(today, -14);
  if (logs.some((l) => l.completedDate >= since && hasSignificantPain(l))) {
    return { isRestWeek, skipped, canSkip: false, reason: 'Je gaf de afgelopen twee weken pijn aan. Dan is deze rustweek juist nodig.' };
  }
  return { isRestWeek, skipped, canSkip: true };
}

export function withRestWeekSkipped(program: Program, weekStart: string, skip: boolean): Program {
  const monday = mondayOfWeek(weekStart);
  const others = (program.skippedRestWeeks ?? []).filter((w) => w !== monday);
  const next = skip ? [...others, monday].sort() : others;
  return { ...program, skippedRestWeeks: next.length ? next : undefined };
}

/**
 * What training through, or putting the rest week back, does to the week. Only trainings that are still open
 * change, and a change in the middle of the week holds the days before it.
 */
export function restWeekChange(program: Program, weekStart: string, skip: boolean, ctx: WeekLoadContext): LoadChange {
  const monday = mondayOfWeek(weekStart);
  return loadChange(program, monday, addDays(monday, 6), (p) => withRestWeekSkipped(p, monday, skip), ctx);
}

// REST-WEEK-SKIP: a rest week sheds the fatigue of the weeks before it. When you ran clearly less than planned in those
// weeks, ASCEND proposes to train through. Only in the first phase, where the load is still low. The 75% is a practical
// line of our own, not a number from a study.

const LOW_LOAD_SHARE = 0.75;

export interface RestWeekSkipProposal {
  // One id per rest week, so Liever niet holds for that week.
  id: string;
  weekStart: string;
  plannedMinutes: number;
  doneMinutes: number;
}

export interface RestWeekSkipInputs {
  program: Program;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  illnessEpisodes?: IllnessEpisode[];
  respondedIds: Set<string>;
  // What lapsed in a week with only what matters most was not planned any more.
  lapsed?: ReadonlySet<string>;
}

export function proposeRestWeekSkip(inputs: RestWeekSkipInputs): RestWeekSkipProposal | undefined {
  const { program, today } = inputs;
  // The rest week of this week or next, offered from the weekend before until the Wednesday of the rest week itself.
  for (const weekStart of [mondayOfWeek(today), addDays(mondayOfWeek(today), 7)]) {
    if (today < addDays(weekStart, -2) || today > addDays(weekStart, 2)) continue;
    const id = `rest-week-skip:${weekStart}`;
    if (inputs.respondedIds.has(id)) continue;
    const position = resolveProgramWeek(program, weekStart);
    if (!position || position.phase.id !== PHASE_BASE) continue;
    const state = restWeekState(program, weekStart, inputs.logs, today);
    if (!state.isRestWeek || state.skipped || !state.canSkip) continue;

    const since = addDays(today, -14);
    if ((inputs.illnessEpisodes ?? []).some((e) => !e.endDate || e.endDate >= since)) continue;
    // Felt heavier than normal, over the sessions the rest week lowers. Strength has its own deload, which the rest
    // week does not touch.
    if (inputs.logs.filter((l) => l.completedDate >= since && l.subjectiveFeel === 'worse' && l.type !== 'strength').length > 1) continue;

    // Running in the three weeks before the rest week, up to today.
    const from = addDays(weekStart, -7 * (WAVE_LENGTH - 1));
    const until = today < weekStart ? today : addDays(weekStart, -1);
    const byId = new Map(inputs.templates.map((t) => [t.id, t]));
    const plannedMinutes = inputs.plannedSessions
      .filter((s) => s.scheduledDate >= from && s.scheduledDate <= until && !inputs.lapsed?.has(s.id))
      .reduce((n, s) => {
        const t = byId.get(s.templateId);
        return t && templateSport(t) === 'running' ? n + (s.plannedMinutes ?? resolveEffectiveFullDuration(t, s.scheduledDate, program)) : n;
      }, 0);
    const doneMinutes = inputs.logs
      .filter((l) => l.completedDate >= from && l.completedDate <= until && logSport(l) === 'running')
      .reduce((n, l) => n + l.durationMinutes, 0);
    if (plannedMinutes === 0 || doneMinutes >= plannedMinutes * LOW_LOAD_SHARE) continue;
    return { id, weekStart, plannedMinutes: Math.round(plannedMinutes), doneMinutes: Math.round(doneMinutes) };
  }
  return undefined;
}
