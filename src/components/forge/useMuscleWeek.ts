// ASCEND: de invoer van Forge week per spier (docs/ontwerp/Forge week per spier 2026-12-03.md, fase 1). Leest
// useAppData en bouwt wat engine/muscleWeek.ts nodig heeft; alleen lezen. Gedaan per dag komt uit de krachtlogs met
// dezelfde telling als muscleVolumeForWeek (muscleVolumeOfLog), gepland per training uit forgeSlotsFor en
// sessionValue (nooit rechtstreeks uit template.exercises), andere sport uit geplande en gelogde sessies.

import { mergedGuestIds, topUpLapsedFor } from '../../engine/sessionMerge';
import { useMemo } from 'react';
import { forgeSlotsFor } from '../../engine/forgeSlots';
import { otherOfLog, otherOfTemplate } from '../../engine/legLoad';
import { prescribedSets } from '../../engine/forgeTimeCap';
import { MUSCLE_GROUPS } from '../../models/exercise';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { monthPerMuscle, weekPerMuscle, type MuscleWeekView, type WeekDayIn } from '../../engine/muscleWeek';
import { sessionValue, slotValue, type Budget } from '../../engine/muscleBudget';
import { slimStrategy, weekAimTargets } from '../../engine/forgeSlim';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { muscleVolumeByWeek, muscleVolumeOfLog } from '../../engine/muscleVolume';
import { restWeekState } from '../../engine/restWeek';
import { lightPlanOn, lightSlot } from '../../engine/lightWeek';
import { rampOn, rampSlots } from '../../engine/strengthRamp';
import { useAppData } from '../../state/AppDataContext';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';

export type MuscleWeekChoice = 'week' | 'next' | 'month';

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;

// De dagen van één week als invoer voor weekPerMuscle.
export function weekDaysFor(args: {
  weekStart: string;
  today: string;
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  strengthModel: Parameters<typeof forgeSlotsFor>[1];
  // De opbouw van een nieuw blok op die dag voor die training (I-385, strengthRamp.ts#rampOn): het deel per spier en de
  // grens per training (I-430), of niets.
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
    // Ook een log met krachtgegevens telt als kracht, zoals in de maandweergave.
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

  // Een samengevoegde gast (I-382) is niet gemist en geeft zelf geen volume: dat zit in het log van de gastheer.
  const merged = mergedGuestIds(args.planned, loggedPlanned, today);
  const topUpLapsed = topUpLapsedFor(args.planned, loggedPlanned, today);
  const upcoming = args.planned
    .filter((s) => mondayOfWeek(s.scheduledDate) === weekStart && s.status !== 'skipped' && s.status !== 'optional' && !loggedPlanned.has(s.id) && !merged.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  for (const s of upcoming) {
    const template = templateById.get(s.templateId);
    if (!template) continue;
    if (template.type === 'strength') {
      // In een lichte week dezelfde sets als Forge geeft (engine/lightWeek.ts#lightSlot).
      const light = lightPlanOn(args.strengthModel, s.scheduledDate);
      // Een gastheer met een samenvoeging (I-382) telt met zijn samengevoegde lijst, net als Forge.
      const base = forgeSlotsFor(template, args.strengthModel, s.scheduledDate, { row: s, templateOf: (id) => templateById.get(id), merged, topUpLapsed });
      const ramp = args.rampOn?.(s.scheduledDate, template.id);
      // Tijdens de opbouw dezelfde sets als Forge (engine/strengthRamp.ts#rampSlots, met de grens per training).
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
      // Een gemiste loop of tocht telt niet mee voor de benen; alleen wat nog komt.
      const other = otherOfTemplate(template, false);
      if (other) day(s.scheduledDate).other.push(other);
    }
  }
  return { days: [...days.values()], unknownSets, ...(unknownName ? { unknownName } : {}) };
}

// `view`: deze week, de volgende of vier weken. `selectedId`: de gekozen training (anders de eerstvolgende).
export function useMuscleWeek(view: MuscleWeekChoice, selectedId?: string): MuscleWeekView {
  const { plannedSessions, sessionLogs, templateById, templates, settings, program, strengthProgramStrategies } = useAppData();
  const today = todayISO();
  const model = settings.strengthModel;
  return useMemo(() => {
    // Het doel per spier uit je krachtdoel, ook bij Vast (Krachtblok-wizard E1.5); een blok met niveaus via
    // focusPlan. De oude focus van één groep telde hier nooit mee en blijft weg (E1.15). Dezelfde bron als Forge slim
    // (weekAimTargets): de vorm van het blok met de fase van je doel, en de beenzware dagen uit de planning.
    const week = { planned: plannedSessions, templates, today, ...slimStrategy(activeStrengthStrategy(strengthProgramStrategies), templates, { program, date: today }) };
    const rampFor = (date: string, templateId: string) => rampOn({ model, strategyId: week.strategyId, logs: sessionLogs, date, templateId });
    const targets = weekAimTargets({ model, logs: sessionLogs, date: today, week, oldFocus: false });
    // Tijdens de opbouw zegt een week zonder doelen wat er gebeurt (I-430, Lookout), geen "geen enkele spier op doel".
    const rampWeekNo = rampOn({ model, strategyId: week.strategyId, logs: sessionLogs, date: today })?.week;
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
      // Een rustweek van het loopprogramma of een lichte week voor kracht telt voor de helft van het doel.
      const lightWeeks = weeks.filter((w) => w.weekStart < thisWeek && ((program && restWeekState(program, w.weekStart, sessionLogs, today).isRestWeek) || lightPlanOn(model, w.weekStart))).map((w) => w.weekStart);
      return monthPerMuscle({ today, weeks, targets, lightWeeks, trainingsByWeek, ...rampArg });
    }
    const weekStart = view === 'next' ? addDays(mondayOfWeek(today), 7) : mondayOfWeek(today);
    const { days, unknownSets, unknownName } = weekDaysFor({ weekStart, today, planned: plannedSessions, logs: sessionLogs, templateById, strengthModel: model, rampOn: rampFor });
    const fresh = !sessionLogs.some((l) => l.type === 'strength' && muscleVolumeOfLog(l).counted);
    const light = lightPlanOn(model, weekStart);
    return weekPerMuscle({ today, weekStart, days, targets, ...(selectedId ? { selectedId } : {}), unknownSets, ...(unknownName ? { unknownName } : {}), fresh, ...rampArg, ...(light ? { lightFactor: light.setsFactor, ...(light.restart ? { lightRestart: true } : {}) } : {}) });
  }, [view, selectedId, today, plannedSessions, sessionLogs, templateById, templates, model, program, strengthProgramStrategies]);
}
