// What the form saves, as a pure function. The training screen and the "Hoe ging het?" sheet both build their log
// here, so the same input gives the same log.

import type { SessionTemplate, SessionVariant, WorkoutDetails, ExercisePrescription } from '../../../models/training';
import type { ExerciseSetLog, GuidanceMode, SetLog, TrainingEnvironment } from '../../../models/sessionMeasures';
import type { PainReport } from '../../../models/checkIn';
import type { LogSessionInput } from '../../../state/AppDataContext';
import type { LegsAtStart } from '../../../engine/planning/learning';
import { asksLegs } from '../../../engine/planning/learning';
import { cleanDetails, detailForm } from '../../../engine/history/workoutDetails';
import { durationTooShort, entryAmount, entryMinutes } from '../../../engine/forge/session/inputLimits';
import { templateSport } from '../../../engine/history/sports';
import { getModalities, getModality, modalitySport, type ModalityDefinition } from '../../../data/modalities';
import { inclineMetres } from '../../../engine/history/treadmillIncline';

export type Feel = 'better' | 'normal' | 'worse';

// '' means empty.
export interface LogFormValues {
  variant: SessionVariant;
  duration: number | '';
  rpe: number | '';
  notes: string;
  subjectiveFeel: Feel | undefined;
  legsAtStart: LegsAtStart | undefined;
  painReports: PainReport[];
  doneOn: string;
  workout: WorkoutDetails;
  setLogs: Record<string, SetLog[]>;
  guidanceMode: GuidanceMode;
  modalityKey: string | undefined;
  garminSuggestedType: string;
  distanceKm: number | '';
  elevationGainM: number | '';
  elevationLossM: number | '';
  avgHeartRate: number | '';
  backpackWeightKg: number | '';
  poles: boolean;
  cadence: number | '';
  power: number | '';
  steps: number | '';
  machineVerticalM: number | '';
  terrain: string;
  inclinePercent: number | '';
}

export interface LogFormShape {
  hasModalities: boolean;
  selectedModality: ModalityDefinition | undefined;
  // With the Garmin suggestion or a training of your own a fixed set, because the place is unknown.
  fields: ModalityDefinition['fields'];
  environment: TrainingEnvironment | undefined;
  // A real rest day: saved as rest, without minutes.
  isRest: boolean;
}

export function logFormShape(template: SessionTemplate, guidanceMode: GuidanceMode, modalityKey: string | undefined): LogFormShape {
  const hasModalities = !!getModalities(template.id);
  const selectedModality = modalityKey ? getModality(template.id, modalityKey) : undefined;
  // Without the guided plan we do not know what was done, so the fields are a general set.
  const fields = guidanceMode === 'ascend_guided' ? (selectedModality?.fields ?? {}) : { distance: true, elevation: true };
  const environment: TrainingEnvironment | undefined =
    guidanceMode === 'ascend_guided' && (selectedModality?.environment === 'treadmill' || selectedModality?.environment === 'outdoor')
      ? selectedModality.environment
      : undefined;
  const isRest = guidanceMode === 'ascend_guided' && selectedModality?.environment === 'rest';
  return { hasModalities, selectedModality, fields, environment, isRest };
}

// Climb on a treadmill is distance times incline: an estimate, not a measurement. elevationGainM only holds a value
// you typed, and that goes first.
export function elevationOf(values: Pick<LogFormValues, 'distanceKm' | 'inclinePercent' | 'elevationGainM'>, fields: LogFormShape['fields']): { estimated: boolean; gainM: number | ''; lossM: number } {
  const metres = fields.inclinePercent && values.distanceKm !== '' && values.inclinePercent !== ''
    ? inclineMetres(values.distanceKm, values.inclinePercent)
    : undefined;
  // A decline gives descent and no climb, so the climb stays as typed.
  const estimated = values.elevationGainM === '' && metres !== undefined && metres.gainM > 0;
  return { estimated, gainM: estimated ? metres.gainM : values.elevationGainM, lossM: metres?.lossM ?? 0 };
}

// A rest day asks for no duration.
export function blocksSave(values: Pick<LogFormValues, 'duration' | 'guidanceMode' | 'modalityKey'>, template: SessionTemplate): boolean {
  return !logFormShape(template, values.guidanceMode, values.modalityKey).isRest && durationTooShort(values.duration);
}

export interface LogContext {
  template: SessionTemplate;
  plannedSessionId?: string;
  // Strength kept in MacroFactor: no sets from this form.
  quickComplete: boolean;
  exercises: ExercisePrescription[];
}

export function buildManualLog(values: LogFormValues, ctx: LogContext): LogSessionInput {
  const { template, plannedSessionId, quickComplete, exercises } = ctx;
  const { hasModalities, fields, environment, isRest } = logFormShape(template, values.guidanceMode, values.modalityKey);
  const elevation = elevationOf(values, fields);
  const { guidanceMode, modalityKey, garminSuggestedType } = values;
  const loggedMinutes = isRest ? 0 : entryMinutes(values.duration);
  // An empty row would read as a set of 0 reps and pull the strength progression down.
  const filled: ExerciseSetLog[] = template.type === 'strength' && !quickComplete
    ? exercises
      .map((e) => ({ exerciseId: e.id, exerciseName: e.exerciseName, sets: (values.setLogs[e.id] ?? []).filter((set) => set.reps > 0) }))
      .filter((e) => e.sets.length > 0)
    : [];
  const strengthData: ExerciseSetLog[] | undefined = filled.length > 0 ? filled : undefined;

  const activityCommon = {
    durationMinutes: loggedMinutes,
    distanceKm: entryAmount(values.distanceKm),
    elevationGainM: elevation.gainM === '' || elevation.gainM < 0 ? undefined : elevation.gainM,
    // The descent of a treadmill is an estimate and is marked as one.
    ...(elevation.lossM > 0 ? { elevationLossM: elevation.lossM } : {}),
    estimatedElevation: elevation.estimated || elevation.lossM > 0 || undefined,
    environment,
    modality: guidanceMode === 'ascend_guided' ? modalityKey : undefined,
    guidanceMode: hasModalities ? guidanceMode : undefined,
    garminSuggestedType: guidanceMode === 'garmin_suggested' ? garminSuggestedType || undefined : undefined,
    avgHeartRate: values.avgHeartRate === '' ? undefined : values.avgHeartRate,
    cadence: values.cadence === '' ? undefined : values.cadence,
    source: 'manual' as const,
  };

  return {
    plannedSessionId,
    completedDate: values.doneOn,
    templateId: template.id,
    type: template.type,
    // Without these fields the log falls back on type cardio and counts as running.
    ...(template.countedSport ? { countedSport: template.countedSport } : {}),
    ...(template.customSport ? { customSport: template.customSport } : {}),
    // The way you trained decides the sport: a ride on a run day is cycling, also when Garmin suggested the ride.
    sport: (guidanceMode === 'ascend_guided' ? modalitySport(modalityKey) : guidanceMode === 'garmin_suggested' && garminSuggestedType === 'Bike' ? 'cycling' : undefined) ?? templateSport(template),
    variant: values.variant,
    durationMinutes: loggedMinutes,
    rpe: values.rpe === '' || isRest ? undefined : values.rpe,
    notes: values.notes || undefined,
    subjectiveFeel: values.subjectiveFeel,
    legsAtStart: asksLegs(template) && !isRest ? values.legsAtStart : undefined,
    painAreas: values.painReports.length > 0 ? values.painReports.map((p) => p.area) : undefined,
    painReports: values.painReports.length > 0 ? values.painReports : undefined,
    workout: detailForm(template.id) && !isRest ? cleanDetails(values.workout) : undefined,
    strengthData,
    cardioData:
      template.type === 'cardio' || template.type === 'recovery'
        ? { ...activityCommon, power: values.power === '' ? undefined : values.power }
        : undefined,
    outdoorData:
      template.type === 'hiking'
        ? {
            ...activityCommon,
            power: values.power === '' ? undefined : values.power,
            elevationLossM: values.elevationLossM === '' || values.elevationLossM < 0 ? activityCommon.elevationLossM : values.elevationLossM,
            backpackWeightKg: values.backpackWeightKg === '' ? undefined : values.backpackWeightKg,
            poles: fields.elevationLoss && values.poles ? true : undefined,
            terrain: values.terrain || undefined,
            steps: values.steps === '' ? undefined : values.steps,
            machineVerticalM: values.machineVerticalM === '' ? undefined : values.machineVerticalM,
          }
        : undefined,
  };
}
