// The state of the form with its draft, shared by the training screen (rest days and what is not on foot) and the "Hoe
// ging het?" sheet (running and walking).

import { inDoingOrder } from '../../../engine/forge/program/exerciseOrder';
import { useEffect, useRef, useState } from 'react';
import type { SessionTemplate, SessionVariant, WorkoutDetails } from '../../../models/training';
import type { GuidanceMode, SetLog } from '../../../models/sessionMeasures';
import type { Program } from '../../../models/program';
import type { PainReport } from '../../../models/checkIn';
import type { LegsAtStart } from '../../../engine/planning/learning';
import { exercisesForVariant, durationForVariant, resolveVariantDuration } from '../../../engine/planning/substitutions';
import { buildWorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { plannedDetails } from '../../../engine/history/workoutDetails';
import { progressionTarget } from '../../../engine/planning/programProgression';
import { resolvePlace } from '../../../engine/route/trainingPlace';
import { getTrainingPlace, saveTrainingPlace } from '../../../storage/route/trainingPlace';
import { clearDraft, clearDraftIfSame, draftKey, draftSnapshot, draftNumber, loadDraft, saveDraft } from '../../../utils/loggerDraft';
import { todayISO } from '../../../utils/dates';
import { INTENSITY, type Intensity } from '../../../data/workoutStructure';
import { getCompatibility } from '../../../data/garminSuggested';
import { buildManualLog, elevationOf, logFormShape, type Feel, type LogFormValues } from './manualLog';

// Only these offer the choice between the plan, the Garmin suggestion and a free training.
const GUIDANCE_MODE_DAYS = new Set(['tpl_easy_run', 'tpl_bergconditie', 'tpl_hill_intervals', 'tpl_long_run']);

// The draft as stored on the phone. Everything is optional, so an older draft or one with missing fields still works.
// Keep this shape: a draft must survive an update.
export interface LoggerDraft extends Omit<LogFormValues, 'modalityKey'> {
  modalityKey: string | undefined;
  reachedForm: boolean;
}

export interface LogFormProps {
  template: SessionTemplate;
  plannedSessionId?: string;
  scheduledDate?: string;
  program?: Program | null;
  initialVariant?: SessionVariant;
  startAtForm?: boolean;
  // Read only: no draft.
  preview?: boolean;
  // Strength kept in MacroFactor.
  quickComplete?: boolean;
}

export function useLogForm({ template, plannedSessionId, scheduledDate, program, initialVariant = 'full', startAtForm = false, preview = false, quickComplete = false }: LogFormProps) {
  // The draft comes back when you open the sheet again after a reload.
  const storageKey = draftKey(template.id, plannedSessionId, scheduledDate);
  // Reading only does not touch the draft: that belongs to the day itself.
  const [restored] = useState(() => (preview ? undefined : loadDraft<LoggerDraft>(storageKey)));
  const [variant, setVariant] = useState<SessionVariant>(restored?.variant ?? initialVariant);

  function resolveDuration(v: SessionVariant): number {
    if (!scheduledDate) return durationForVariant(template, v);
    return resolveVariantDuration(template, v, scheduledDate, program);
  }

  // Empty is allowed: empty or 0 means no duration.
  const [duration, setDuration] = useState<number | ''>(() => draftNumber(restored?.duration, resolveDuration(variant)));
  const [rpe, setRpe] = useState<number | ''>(draftNumber(restored?.rpe, ''));
  const [notes, setNotes] = useState(typeof restored?.notes === 'string' ? restored.notes : '');
  const [subjectiveFeel, setSubjectiveFeel] = useState<Feel | undefined>(restored?.subjectiveFeel);
  const [legsAtStart, setLegsAtStart] = useState<LegsAtStart | undefined>(restored?.legsAtStart);
  const [painReports, setPainReports] = useState<PainReport[]>(Array.isArray(restored?.painReports) ? restored.painReports : []);
  // Pain without a place: Opslaan is off until there is a place or a no.
  const [painWhereMissing, setPainWhereMissing] = useState(false);
  // Ticking off a session from an earlier day defaults to that day. A loose training can be logged for a past day too.
  const today = todayISO();
  const plannedInPast = !!plannedSessionId && !!scheduledDate && scheduledDate < today;
  const [doneOn, setDoneOn] = useState<string>(typeof restored?.doneOn === 'string' ? restored.doneOn : plannedInPast ? scheduledDate! : today);
  // The same plan the guide shows for this day.
  const plan = buildWorkoutPlan(template, scheduledDate ?? today, program);
  const conditioningSteps = plan?.timeline.filter((s) => s.kind !== 'strength') ?? [];
  const peak = conditioningSteps.length > 0 ? (Math.max(...conditioningSteps.map((s) => s.intensity)) as Intensity) : undefined;
  const [workout, setWorkout] = useState<WorkoutDetails>(() => restored?.workout ?? plannedDetails(template.id, plan));
  const [reachedForm, setReachedForm] = useState(startAtForm || restored?.reachedForm === true);
  // The targets of this week fill the form.
  const plannedStep = progressionTarget(template, program, scheduledDate ?? today)?.step;

  const exercises = inDoingOrder(template.id, exercisesForVariant(template, variant));
  const [setLogs, setSetLogs] = useState<Record<string, SetLog[]>>(() =>
    Object.fromEntries(
      exercises.map((e) => [e.id, restored?.setLogs?.[e.id] ?? Array.from({ length: e.sets }, () => ({ reps: 0, weightKg: e.targetWeightKg }))]),
    ),
  );

  const supportsGuidanceMode = GUIDANCE_MODE_DAYS.has(template.id);
  const [guidanceMode, setGuidanceMode] = useState<GuidanceMode>(restored?.guidanceMode ?? 'ascend_guided');
  // On a rest day the screen only opens to log a walk.
  const [modalityKey, setModalityKey] = useState<string | undefined>(() => restored?.modalityKey ?? resolvePlace(template, undefined));
  // The stored place counts for this one planned training and stays on this device. It is the starting value, unless
  // the draft or a tap of yours already says something.
  const placeTouched = useRef(restored?.modalityKey !== undefined);
  useEffect(() => {
    if (!plannedSessionId || placeTouched.current) return;
    let live = true;
    void getTrainingPlace(plannedSessionId).then((stored) => {
      if (live && stored !== undefined && !placeTouched.current) setModalityKey(resolvePlace(template, stored));
    });
    return () => {
      live = false;
    };
  }, [plannedSessionId, template]);
  const choosePlace = (key: string) => {
    placeTouched.current = true;
    setModalityKey(key);
    if (plannedSessionId) void saveTrainingPlace(plannedSessionId, scheduledDate ?? today, key);
  };
  const [garminSuggestedType, setGarminSuggestedType] = useState<string>(restored?.garminSuggestedType ?? '');
  const shape = logFormShape(template, guidanceMode, modalityKey);
  const compatibility = garminSuggestedType ? getCompatibility(template.id, garminSuggestedType) : undefined;

  const [distanceKm, setDistanceKm] = useState<number | ''>(draftNumber(restored?.distanceKm, ''));
  const [elevationGainM, setElevationGainM] = useState<number | ''>(draftNumber(restored?.elevationGainM, ''));
  const [elevationLossM, setElevationLossM] = useState<number | ''>(draftNumber(restored?.elevationLossM, ''));
  const [avgHeartRate, setAvgHeartRate] = useState<number | ''>(draftNumber(restored?.avgHeartRate, ''));
  const [backpackWeightKg, setBackpackWeightKg] = useState<number | ''>(() => draftNumber(restored?.backpackWeightKg, progressionTarget(template, program, scheduledDate ?? todayISO())?.step.backpackKg ?? ''));
  const [poles, setPoles] = useState(restored?.poles === true);
  const [cadence, setCadence] = useState<number | ''>(draftNumber(restored?.cadence, ''));
  const [power, setPower] = useState<number | ''>(draftNumber(restored?.power, ''));
  const [steps, setSteps] = useState<number | ''>(draftNumber(restored?.steps, ''));
  const [machineVerticalM, setMachineVerticalM] = useState<number | ''>(draftNumber(restored?.machineVerticalM, ''));
  const [terrain, setTerrain] = useState(typeof restored?.terrain === 'string' ? restored.terrain : '');
  const [inclinePercent, setInclinePercent] = useState<number | ''>(draftNumber(restored?.inclinePercent, ''));
  const elevation = elevationOf({ distanceKm, inclinePercent, elevationGainM }, shape.fields);

  const values: LogFormValues = {
    variant, duration, rpe, notes, subjectiveFeel, legsAtStart, painReports, doneOn, workout, setLogs, guidanceMode, modalityKey,
    garminSuggestedType, distanceKm, elevationGainM, elevationLossM, avgHeartRate, backpackWeightKg, poles, cadence, power, steps,
    machineVerticalM, terrain, inclinePercent,
  };

  // True for a restored draft, a place you tapped or a value that differs from the start. The place the app reads from
  // storage by itself does not count.
  const { modalityKey: _place, ...rest } = values;
  const restJson = JSON.stringify(rest);
  const [initialJson] = useState(restJson);
  const filled = () => !!restored || placeTouched.current || restJson !== initialJson;

  useEffect(() => {
    if (preview) return;
    const snapshot: LoggerDraft = {
      variant, duration, rpe, notes, subjectiveFeel, legsAtStart, painReports, doneOn, workout, setLogs, guidanceMode,
      // Only a choice you tapped yourself: otherwise an old draft would push out a newer stored choice.
      modalityKey: placeTouched.current ? modalityKey : undefined,
      garminSuggestedType, reachedForm, distanceKm, elevationGainM, elevationLossM, avgHeartRate, backpackWeightKg, poles, cadence, power,
      steps, machineVerticalM, terrain, inclinePercent,
    };
    saveDraft(storageKey, snapshot);
  }, [preview, storageKey, variant, duration, rpe, notes, subjectiveFeel, legsAtStart, painReports, doneOn, workout, setLogs, guidanceMode, modalityKey, garminSuggestedType, reachedForm, distanceKm, elevationGainM, elevationLossM, avgHeartRate, backpackWeightKg, poles, cadence, power, steps, machineVerticalM, terrain, inclinePercent]);

  function selectVariant(v: SessionVariant) {
    setVariant(v);
    setDuration(resolveDuration(v));
    const newExercises = exercisesForVariant(template, v);
    setSetLogs(
      Object.fromEntries(
        newExercises.map((e) => [e.id, setLogs[e.id] ?? Array.from({ length: e.sets }, () => ({ reps: 0, weightKg: e.targetWeightKg }))]),
      ),
    );
  }

  function updateSet(exerciseId: string, index: number, patch: Partial<SetLog>) {
    setSetLogs((prev) => ({
      ...prev,
      [exerciseId]: prev[exerciseId].map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
  }

  return {
    storageKey, today, plannedInPast, plan, conditioningSteps, peak, planRpe: peak ? rpeRange(INTENSITY[peak].rpe) : undefined, plannedStep, exercises,
    supportsGuidanceMode, shape, compatibility, elevation, values, reachedForm, setReachedForm, filled, painWhereMissing, setPainWhereMissing,
    setDuration, setRpe, setNotes, setSubjectiveFeel, setLegsAtStart, setPainReports, setDoneOn, setWorkout, setGuidanceMode, choosePlace,
    setGarminSuggestedType, setDistanceKm, setElevationGainM, setElevationLossM, setAvgHeartRate, setBackpackWeightKg, setPoles, setCadence,
    setPower, setSteps, setMachineVerticalM, setTerrain, setInclinePercent, selectVariant, updateSet,
    // Annuleren or going back drops the draft; a reload does not.
    clearDraft: () => { if (!preview) clearDraft(storageKey); },
    // Takes the draft at the moment of saving, and clears it only when it has not changed since: a late yes must not
    // drop newer input.
    draftSnapshot: () => draftSnapshot(storageKey),
    clearDraftIf: (snapshot: string | null) => { if (!preview) clearDraftIfSame(storageKey, snapshot); },
    buildInput: () => buildManualLog(values, { template, plannedSessionId, quickComplete, exercises }),
  };
}

export type LogForm = ReturnType<typeof useLogForm>;

// "RPE 8-9" gives [8, 9].
function rpeRange(text: string): [number, number] | undefined {
  const m = text.match(/(\d+)(?:-(\d+))?/);
  if (!m) return undefined;
  return [Number(m[1]), Number(m[2] ?? m[1])];
}
