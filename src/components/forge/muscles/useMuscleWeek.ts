// The input of Week per spier, read only. What is done comes from the strength logs with the count of
// muscleVolumeForWeek. What is planned comes from forgeSlotsFor and never straight from template.exercises, so it
// equals what Forge shows.

import { leftOutHoldsFor, mergedGuestIds, topUpLapsedFor } from '../../../engine/history/sessionMerge';
import { useMemo } from 'react';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import { otherOfLog, otherOfTemplate } from '../../../engine/body/legLoad';
import { prescribedSets } from '../../../engine/forge/session/forgeTimeCap';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { monthPerMuscle, weekPerMuscle, type MuscleWeekView, type WeekDayIn } from '../../../engine/forge/muscles/muscleWeek';
import { sessionValue, slotValue, type Budget } from '../../../engine/forge/muscles/muscleBudget';
import { slimStrategy, weekAimTargets } from '../../../engine/forge/session/forgeSlim';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { muscleVolumeByWeek, muscleVolumeOfLog } from '../../../engine/forge/muscles/muscleVolume';
import { lightPlanOn, lightSlot, openRestWeek } from '../../../engine/forge/program/lightWeek';
import { rampOn, rampSlots } from '../../../engine/forge/program/strengthRamp';
import { useAppData } from '../../../state/AppDataContext';
import { addDays, mondayOfWeek, todayISO } from '../../../utils/dates';

export type MuscleWeekChoice = 'week' | 'next' | 'month';

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;

/** The days of one week as input for weekPerMuscle. */
export function weekDaysFor(args: {
  weekStart: string;
  today: string;
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  strengthModel: Parameters<typeof forgeSlotsFor>[1];
  program: Program | null | undefined;
  // The build-up of a new block for that training on that day: the share per muscle and the limit per training, or
  // nothing.
  rampOn?: (date: string, templateId: string) => { ratio: Budget; cap?: number } | undefined;
}): { days: WeekDayIn[]; unknownSets: number; unknownName?: string } {
  const { weekStart, today, templateById } = args;
  const days = new Map<string, WeekDayIn>();
  const day = (date: string): WeekDayIn => {
    let d = days.get(date);
    if (!d) days.set(date, (d = { date, strength: [], other: [] }));
    return d;
  };
  const weekLogs = args.logs.filter((l) => mondayOfWeek(l.completedDate) === weekStart);
  const loggedPlanned = new Set(args.logs.flatMap((l) => (l.plannedSessionId ? [l.plannedSessionId] : [])));
  let unknownSets = 0;
  let unknownName: string | undefined;

  for (const log of weekLogs) {
    // A log with strength data counts as strength too, as in the month view.
    const one = muscleVolumeOfLog(log);
    if (log.type === 'strength' || one.counted) {
      unknownSets += one.unknownSets;
      unknownName ??= one.unknownNames[0];
      if (!one.counted) continue;
      day(log.completedDate).strength.push({
        id: log.plannedSessionId ?? log.id,
        name: templateById.get(log.templateId)?.name ?? 'Krachttraining',
        done: true,
        value: one.sets,
        parts: one.parts,
      });
    } else {
      const other = otherOfLog(log, templateById);
      if (other) day(log.completedDate).other.push(other);
    }
  }

  // A guest that was merged is not missed and gives no volume of its own: that is in the log of the host.
  const merged = mergedGuestIds(args.planned, loggedPlanned, today);
  const topUpLapsed = topUpLapsedFor(args.planned, loggedPlanned, today);
  const leftOutHolds = leftOutHoldsFor(args.planned, args.logs);
  const upcoming = args.planned
    .filter((s) => mondayOfWeek(s.scheduledDate) === weekStart && s.status !== 'skipped' && s.status !== 'optional' && !loggedPlanned.has(s.id) && !merged.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  for (const s of upcoming) {
    const template = templateById.get(s.templateId);
    if (!template) continue;
    if (template.type === 'strength') {
      // In a light week the same sets as Forge gives.
      const light = lightPlanOn(args.strengthModel, s.scheduledDate, args.program);
      // A host with a merge counts with its merged list, like Forge.
      const base = forgeSlotsFor(template, args.strengthModel, s.scheduledDate, { row: s, templateOf: (id) => templateById.get(id), merged, topUpLapsed, leftOutHolds });
      const ramp = args.rampOn?.(s.scheduledDate, template.id);
      // During the build-up the same sets as Forge, with the limit per training.
      const slots = light ? base.map((slot) => lightSlot(slot, light.setsFactor)) : ramp ? rampSlots(base, ramp.ratio, ramp.cap) : base;
      day(s.scheduledDate).strength.push({
        id: s.id,
        name: template.name,
        done: false,
        value: sessionValue(slots),
        parts: slots.map((slot) => {
          const value = slotValue(slot);
          const sets = prescribedSets(slot);
          const perSet = emptyBudget();
          if (sets > 0) for (const m of MUSCLE_GROUPS) perSet[m] = value[m] / sets;
          return { name: slot.exerciseName, value, perSet };
        }),
      });
    } else if (s.scheduledDate >= today) {
      // A missed run or trek does not count for the legs; only what is still to come does.
      const other = otherOfTemplate(template, false);
      if (other) day(s.scheduledDate).other.push(other);
    }
  }
  return { days: [...days.values()], unknownSets, ...(unknownName ? { unknownName } : {}) };
}

/** `selectedId` is the chosen training; without it the next one counts. */
export function useMuscleWeek(view: MuscleWeekChoice, selectedId?: string): MuscleWeekView {
  const { plannedSessions, sessionLogs, templateById, templates, settings, program, strengthProgramStrategies } = useAppData();
  const today = todayISO();
  const model = settings.strengthModel;
  return useMemo(() => {
    // The target per muscle from your strength goal, also with Vast. The same source as Forge slim (weekAimTargets):
    // the shape of the block with the phase of your goal, and the heavy leg days from the planning. The old focus of
    // one group does not count here.
    const week = { planned: plannedSessions, templates, today, ...slimStrategy(activeStrengthStrategy(strengthProgramStrategies), templates, { program, date: today }) };
    const rampFor = (date: string, templateId: string) => rampOn({ model, strategyId: week.strategyId, logs: sessionLogs, date, program, templateId });
    const targets = weekAimTargets({ model, logs: sessionLogs, date: today, week, oldFocus: false });
    // During the build-up a week without targets says what happens, not "geen enkele spier op doel".
    const rampWeekNo = rampOn({ model, strategyId: week.strategyId, logs: sessionLogs, date: today, program })?.week;
    const rampArg = rampWeekNo ? { rampWeek: rampWeekNo } : {};
    if (view === 'month') {
      const weeks = muscleVolumeByWeek(sessionLogs);
      const thisWeek = mondayOfWeek(today);
      const trainingsByWeek: Record<string, number> = {};
      for (const log of sessionLogs) {
        if (!muscleVolumeOfLog(log).counted) continue;
        const w = mondayOfWeek(log.completedDate);
        trainingsByWeek[w] = (trainingsByWeek[w] ?? 0) + 1;
      }
      // A rest week of the running programme or a light week for strength counts for half the target.
      const lightWeeks = weeks.filter((w) => w.weekStart < thisWeek && (openRestWeek(program, w.weekStart) || lightPlanOn(model, w.weekStart, program))).map((w) => w.weekStart);
      return monthPerMuscle({ today, weeks, targets, lightWeeks, trainingsByWeek, ...rampArg });
    }
    const weekStart = view === 'next' ? addDays(mondayOfWeek(today), 7) : mondayOfWeek(today);
    const { days, unknownSets, unknownName } = weekDaysFor({ weekStart, today, planned: plannedSessions, logs: sessionLogs, templateById, strengthModel: model, program, rampOn: rampFor });
    const fresh = !sessionLogs.some((l) => l.type === 'strength' && muscleVolumeOfLog(l).counted);
    const light = lightPlanOn(model, weekStart, program);
    return weekPerMuscle({ today, weekStart, days, targets, ...(selectedId ? { selectedId } : {}), unknownSets, ...(unknownName ? { unknownName } : {}), fresh, ...rampArg, ...(light ? { lightFactor: light.setsFactor, ...(light.restart ? { lightRestart: true } : {}) } : {}) });
  }, [view, selectedId, today, plannedSessions, sessionLogs, templateById, templates, model, program, strengthProgramStrategies]);
}
