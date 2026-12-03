// ASCEND: de invoer van Forge week per spier (docs/ontwerp/Forge week per spier 2026-12-03.md, fase 1). Leest
// useAppData en bouwt wat engine/muscleWeek.ts nodig heeft; alleen lezen. Gedaan per dag komt uit de krachtlogs met
// dezelfde telling als muscleVolumeForWeek (muscleVolumeOfLog), gepland per training uit forgeSlotsFor en
// sessionValue (nooit rechtstreeks uit template.exercises), andere sport uit geplande en gelogde sessies.

import { useMemo } from 'react';
import { anySportDefinition, type CountedSportId } from '../../data/sports';
import { forgeSlotsFor } from '../../engine/forgeSlots';
import { prescribedSets } from '../../engine/forgeTimeCap';
import { MUSCLE_GROUPS } from '../../models/exercise';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { monthPerMuscle, weekPerMuscle, type MuscleWeekView, type WeekDayIn } from '../../engine/muscleWeek';
import { referenceTargets, sessionValue, slotValue, type Budget } from '../../engine/muscleBudget';
import { muscleVolumeByWeek, muscleVolumeOfLog } from '../../engine/muscleVolume';
import { restWeekState } from '../../engine/restWeek';
import { intensityOfLog } from '../../engine/sportDays';
import { sportOfLog } from '../../engine/sportOfLog';
import { legRestHours, stressProfileOf } from '../../engine/sportStress';
import { resolveEffectiveStressProfile } from '../../engine/stressProfile';
import { templateSport } from '../../engine/sports';
import { useAppData } from '../../state/AppDataContext';
import { hasRole } from '../../engine/templateRoles';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import type { SessionStressProfile } from '../../models/prescription';

export type MuscleWeekChoice = 'week' | 'next' | 'month';

const PICTO: Partial<Record<CountedSportId | 'cycling', string>> = { swimming: 'zwemmen', padel: 'padel', football: 'voetbal', cycling: 'fietsen' };

// 1 beenzwaar (48 of 72 uur rust), 0,5 matig, 0 licht of bovenlichaam (ontwerp 12, hook).
export function legLoadOf(profile: SessionStressProfile, hike: boolean): 0 | 0.5 | 1 {
  if (legRestHours(profile, { hike }) > 0) return 1;
  return profile.lowerBodyLoad === 'moderate' ? 0.5 : 0;
}

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;

type OtherIn = WeekDayIn['other'][number];

// Een training die geen kracht is en meetelt als beweging: hardlopen, wandelen, een tocht, een sport die meetelt.
function otherOfTemplate(template: SessionTemplate, done: boolean): OtherIn | undefined {
  const walk = hasRole(template, 'plain_walk');
  if (template.type === 'strength' || (template.type === 'recovery' && !walk)) return undefined;
  const sport = templateSport(template);
  const kind: OtherIn['kind'] = walk ? 'wandeling' : template.type === 'hiking' || template.type === 'adventure' ? 'tocht' : sport === 'running' ? 'loop' : 'sport';
  const picto = template.countedSport ? PICTO[template.countedSport] : sport === 'cycling' ? PICTO.cycling : undefined;
  const profile = resolveEffectiveStressProfile(template);
  return { kind, label: template.name, done, legLoad: legLoadOf(profile, sport === 'hiking' && profile.eccentricLoad !== 'none'), ...(picto ? { picto } : {}) };
}

function otherOfLog(log: SessionLog, templateById: ReadonlyMap<string, SessionTemplate>): OtherIn | undefined {
  if (log.type === 'strength') return undefined;
  const counted = sportOfLog(log).countedSport;
  if (counted) {
    const def = anySportDefinition(counted);
    return { kind: 'sport', label: def.label, done: true, legLoad: legLoadOf(stressProfileOf(def, intensityOfLog(log, counted)), false), ...(PICTO[counted] ? { picto: PICTO[counted] } : {}) };
  }
  const template = templateById.get(log.templateId);
  return template ? otherOfTemplate(template, true) : undefined;
}

// De dagen van één week als invoer voor weekPerMuscle.
export function weekDaysFor(args: {
  weekStart: string;
  today: string;
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  strengthModel: Parameters<typeof forgeSlotsFor>[1];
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

  const upcoming = args.planned
    .filter((s) => mondayOfWeek(s.scheduledDate) === weekStart && s.status !== 'skipped' && s.status !== 'optional' && !loggedPlanned.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  for (const s of upcoming) {
    const template = templateById.get(s.templateId);
    if (!template) continue;
    if (template.type === 'strength') {
      const slots = forgeSlotsFor(template, args.strengthModel, s.scheduledDate);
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
  const { plannedSessions, sessionLogs, templateById, settings, program } = useAppData();
  const today = todayISO();
  const model = settings.strengthModel;
  return useMemo(() => {
    const targets = referenceTargets();
    if (view === 'month') {
      const weeks = muscleVolumeByWeek(sessionLogs);
      const thisWeek = mondayOfWeek(today);
      const trainingsByWeek: Record<string, number> = {};
      for (const log of sessionLogs) {
        if (!muscleVolumeOfLog(log).counted) continue;
        const w = mondayOfWeek(log.completedDate);
        trainingsByWeek[w] = (trainingsByWeek[w] ?? 0) + 1;
      }
      const lightWeeks = program ? weeks.filter((w) => w.weekStart < thisWeek && restWeekState(program, w.weekStart, sessionLogs, today).isRestWeek).map((w) => w.weekStart) : [];
      return monthPerMuscle({ today, weeks, targets, lightWeeks, trainingsByWeek });
    }
    const weekStart = view === 'next' ? addDays(mondayOfWeek(today), 7) : mondayOfWeek(today);
    const { days, unknownSets, unknownName } = weekDaysFor({ weekStart, today, planned: plannedSessions, logs: sessionLogs, templateById, strengthModel: model });
    const fresh = !sessionLogs.some((l) => l.type === 'strength' && muscleVolumeOfLog(l).counted);
    return weekPerMuscle({ today, weekStart, days, targets, ...(selectedId ? { selectedId } : {}), unknownSets, ...(unknownName ? { unknownName } : {}), fresh });
  }, [view, selectedId, today, plannedSessions, sessionLogs, templateById, model, program]);
}
