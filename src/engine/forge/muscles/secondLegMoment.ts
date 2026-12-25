// One leg day that often does not happen leaves the legs weeks without strength work. Then there is a proposal for one
// single-leg exercise in an upper body training, so that every week has something for the legs. It only adds, never
// a day, and the leg day itself stays as it is. A second leg moment in every new block was measured and not taken: at
// 60 minutes it costs the upper body sets it is already short of (decision 2026-12-23-second-leg-moment.md).

import { exerciseById } from '../../../data/exercises';
import type { InjuryNote } from '../../../models/injury';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { isOpenOn, isSoreness } from '../../body/injuryKind';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import { hasRole, isGymStrengthTemplate } from '../../planning/templateRoles';
import { exerciseKey } from '../program/strengthHistory';
import { addedPrescription } from '../session/addedExercises';
import { muscleVolumeByWeek } from './muscleVolume';

/** In this many of the last weeks with strength work the leg day did not happen. */
const MISSED_WEEKS = 2;
// Fewer hard sets than this for the thighs and the glutes is a week without leg work.
const LEG_WEEK_SETS = 2;
// How far ahead the planning is read, for the place and for the one leg day.
const AHEAD_DAYS = 14;
// In the weeks before a race nothing new comes in the legs.
const QUIET_BEFORE_RACE_DAYS = 21;
// Stepping up costs less muscle soreness than a lunge, and both hold up a running or hiking week.
const PICKS = ['step-up', 'reverse-lunge'] as const;
const LEG_PARTS = ['been', 'benen', 'knie', 'heup', 'lies', 'dij', 'bovenbeen', 'hamstring', 'kuit', 'scheen', 'enkel', 'voet', 'achilles'];
const THIGH = ['quadriceps', 'hamstrings', 'glutes'] as const;

export interface LegMomentInput {
  today: string;
  /** The weeks that count (countedWeeks), as Mondays. */
  weeks: readonly string[];
  logs: readonly SessionLog[];
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  exercisesOf: (template: SessionTemplate) => ExercisePrescription[];
  canAdd?: (templateId: string) => boolean;
  injuries?: readonly InjuryNote[];
}

export interface LegMoment {
  templateId: string;
  templateName: string;
  exerciseId: string;
  exerciseName: string;
  sets: number;
  reps: string;
  /** The weeks without leg work, out of `weeks` that had strength work and a leg day in the planning. */
  missed: number;
  weeks: number;
}

/** An open pain complaint in a leg. Soreness and stiffness do not count. */
function legComplaintOpen(injuries: readonly InjuryNote[] | undefined, today: string): boolean {
  return (injuries ?? []).some((n) => !isSoreness(n) && isOpenOn(n, today) && n.date <= today && LEG_PARTS.some((p) => n.bodyPart.toLowerCase().includes(p)));
}

/** The proposal, or null. Every condition reads what really happened or what is planned; nothing changes here. */
export function secondLegMoment(input: LegMomentInput): LegMoment | null {
  const { today } = input;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const isStrength = (t: SessionTemplate) => isGymStrengthTemplate(t) || hasRole(t, 'strength');
  const trainsThighs = (t: SessionTemplate) => input.exercisesOf(t).some((s) => exerciseKey(s.id, s.exerciseName).exercise?.primary.some((m) => (THIGH as readonly string[]).includes(m)));
  const isLegDay = (t: SessionTemplate) => isStrength(t) && trainsThighs(t);
  const byPlanned = new Map(input.planned.map((s) => [s.id, s]));
  const all = input.planned.flatMap((s) => {
    const template = byId.get(s.templateId);
    return template ? [{ template, date: s.scheduledDate, skipped: s.status === 'skipped' }] : [];
  });
  const live = all.filter((s) => !s.skipped);
  if (live.some((s) => s.date >= today && s.date <= addDays(today, QUIET_BEFORE_RACE_DAYS) && hasRole(s.template, 'race'))) return null;
  if (legComplaintOpen(input.injuries, today)) return null;

  const ahead = live.filter((s) => s.date >= today && s.date < addDays(today, AHEAD_DAYS));
  const strength = [...new Set(ahead.map((s) => s.template))].filter(isStrength);
  const legDays = strength.filter(isLegDay);
  if (legDays.length !== 1) return null;

  // A leg day counts as missed when it was planned, has no log, and the week still had no leg work, so one you caught up
  // on another day does not count. A log without sets, or with an exercise the app does not know, is still a leg day.
  // The log counts for the week of its planned session too, for a Sunday training you did on Monday.
  const legTemplates = new Set(input.templates.filter(isLegDay).map((t) => t.id));
  const loggedWeeks = new Set(input.logs.flatMap((l) => {
    const plannedDay = byPlanned.get(l.plannedSessionId ?? '');
    if (!legTemplates.has(plannedDay?.templateId ?? l.templateId)) return [];
    return [l.completedDate, ...(plannedDay ? [plannedDay.scheduledDate] : [])].map(mondayOfWeek);
  }));
  const volume = new Map(muscleVolumeByWeek(input.logs as SessionLog[]).map((v) => [v.weekStart, v.sets]));
  const counted = input.weeks.flatMap((w) => {
    const sets = volume.get(w);
    const planned = all.some((s) => mondayOfWeek(s.date) === w && isLegDay(s.template));
    return sets && planned && Object.values(sets).some((n) => n > 0) ? [{ sets, logged: loggedWeeks.has(w) }] : [];
  });
  const missed = counted.filter(({ sets, logged }) => !logged && THIGH.every((m) => sets[m] < LEG_WEEK_SETS)).length;
  if (missed < MISSED_WEEKS) return null;

  // Never the day before something heavy for the legs: a run, a hike or the leg day itself.
  const heavyDates = new Set(live.filter((s) => isLegHeavyTemplate(s.template)).map((s) => s.date));
  const clashes = (t: SessionTemplate) => ahead.filter((s) => s.template === t && heavyDates.has(addDays(s.date, 1))).length;
  const target = strength
    .filter((t) => t !== legDays[0] && (input.canAdd?.(t.id) ?? true) && clashes(t) === 0)
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))[0];
  const inPlan = new Set(strength.flatMap((t) => input.exercisesOf(t).map((s) => exerciseKey(s.id, s.exerciseName).exercise?.id)));
  const pick = PICKS.map((id) => exerciseById(id)).find((e) => e && !inPlan.has(e.id));
  if (!target || !pick) return null;
  return { templateId: target.id, templateName: target.name, exerciseId: pick.id, exerciseName: pick.name, ...addedPrescription(pick), missed, weeks: counted.length };
}
