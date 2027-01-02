// How the session is planned: the context of the prescriptions, "Lichter" on a leg day, whether a calibration set may
// be there, and the rows the training opens with.

import { legFactorsOf } from '../../../../engine/body/legIndexLearning';
import { useCallback, useMemo, useState } from 'react';
import { withPairs } from '../../../../engine/forge/session/superset';
import { planWithExtras, sessionSlotsWith } from '../../../../engine/forge/session/sessionExtras';
import { calibrationBlock, hasCalibrationRow, syncCalibrationFor, withAutoCalibration } from '../../../../engine/forge/session/calibration';
import { draftReplanned, resumeDraft } from '../../../../engine/forge/session/forgeInput';
import type { PlanContext } from '../../../../engine/forge/session/forgeWorkout/planState';
import type { Program } from '../../../../models/program';
import { quietWeeks } from '../../../../engine/body/quietWeeks';
import { closingRecoveries } from '../../../../engine/goals/goalClosingState';
import { strengthTrainingOn } from '../../../../engine/forge/program/strengthTraining';
import type { ExercisePrescription, SessionTemplate } from '../../../../models/training';
import { useLegEase } from '../../../body/useLegEase';
import { decisionFor, easeBecause, easeSlots } from '../../../../engine/body/legDayEase';
import { resolveLegEaseHow } from '../../../../engine/settings/legEaseSettings';
import { todayISO } from '../../../../utils/dates';
import { makeId } from '../../../../utils/id';
import { otherDraftHasCalibration } from '../../../../utils/forgeSessionStore';
import { calAcceptedOf, initialForgeLog } from '../forgeDraft';
import { lightPlanOn, lightQuietWeek } from '../../../../engine/forge/program/lightWeek';
import { rampOn, rampSets } from '../../../../engine/forge/program/strengthRamp';
import type { ResolvedStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { AppData } from '../../../../state/appDataTypes';
import type { SessionContent } from './useSessionContent';

// Only in a light week does `light` go into the plan; without it the plan stays the same.
const lightCtx = (model: unknown, date: string, program: Program | null | undefined): { light?: NonNullable<ReturnType<typeof lightPlanOn>> } => {
  const light = lightPlanOn(model, date, program);
  return light ? { light } : {};
};

// Only while a new block builds up does `ramp` go into the plan.
const rampCtx = (model: Parameters<typeof rampOn>[0]['model'], strategyId: string | undefined, logs: Parameters<typeof rampOn>[0]['logs'], date: string, program: Program | null | undefined, templateId: string, slots: readonly ExercisePrescription[]): { ramp?: NonNullable<ReturnType<typeof rampOn>>['ratio']; rampSets?: Record<string, number> } => {
  const ramp = rampOn({ model, strategyId, logs, date, program, templateId });
  if (!ramp) return {};
  // The limit per training, from the same function as "Week per spier" and the overview of the wizard.
  const rampSetsNow = rampSets(slots, ramp.ratio, ramp.cap);
  return { ramp: ramp.ratio, ...(rampSetsNow ? { rampSets: rampSetsNow } : {}) };
};

interface PlanDeps {
  key: string;
  session: SessionContent;
  template: SessionTemplate;
  plannedSessionId: string | undefined;
  program: Program | null | undefined;
  preview: boolean;
  readOnly: boolean;
  date: string;
  strategyId: string | undefined;
  bodyKg: number | undefined;
  strength: ResolvedStrengthSettings;
  settings: AppData['settings'];
  templates: AppData['templates'];
  plannedSessions: AppData['plannedSessions'];
  sessionLogs: AppData['sessionLogs'];
  injuryNotes: AppData['injuryNotes'];
  trainingGoals: AppData['trainingGoals'];
}

export function useWorkoutPlan({ key, session, template, plannedSessionId, program, preview, readOnly, date, strategyId, bodyKg, strength, settings, templates, plannedSessions, sessionLogs, injuryNotes, trainingGoals }: PlanDeps) {
  const { restored, sessionExtras, openPairs, slots, short } = session;
  // The plan of the rows is made once. Later only a choice of yours changes it, such as stopping the calm restart,
  // the build-up, or another gym.
  // The build-up reads `capped.slots`, by importance: at equal sets the last one gives a set, so the order you do them
  // in (`slots`) would take it from another exercise.
  const [dayCtx, setBaseCtx] = useState<PlanContext>(() => ({ logs: sessionLogs, templates, program, bodyKg, settings: strength, date, today: todayISO(), modelOn: strength.enabled, sore: { injuries: injuryNotes, checkIns: settings.morningCheckIns ?? [] }, reentryWeeks: settings.reentryWeeks, legFactor: legFactorsOf(settings).safe, ...lightCtx(settings.strengthModel, date, program), ...rampCtx(settings.strengthModel, strategyId, sessionLogs, date, program, template.id, session.capped.slots) }));
  // The short version goes along in every plan of this session, also after another gym or "Lichter".
  const baseCtx = useMemo<PlanContext>(() => {
    const { short: _old, ...rest } = dayCtx;
    void _old;
    return short ? { ...rest, short: short.sets } : rest;
  }, [dayCtx, short]);
  // The week number of the build-up for the line above the training, fixed when it opens like `baseCtx`.
  const [rampWeekNo, setRampWeekNo] = useState(() => rampOn({ model: settings.strengthModel, strategyId, logs: sessionLogs, date, program })?.week);
  // All sets again in a light week: the build-up of the block, which gives way to a light week, counts again.
  const withoutLight = (model: AppData['settings']['strengthModel']): PlanContext => {
    const { light: _gone, ...rest } = baseCtx;
    void _gone;
    const next = { ...rest, ...rampCtx(model, strategyId, sessionLogs, date, program, template.id, session.capped.slots) };
    setBaseCtx(next);
    setRampWeekNo(rampOn({ model, strategyId, logs: sessionLogs, date, program })?.week);
    return next;
  };
  // With "Lichter" the prescriptions of the leg exercises are lighter. That is only this screen; the training itself
  // does not change.
  const legEase = useLegEase(preview ? null : (plannedSessionId ?? null));
  const easeHow = resolveLegEaseHow(settings);
  const decision = !preview && plannedSessionId ? decisionFor(settings.legEaseDays, date, plannedSessionId) : undefined;
  // With the setting off, an earlier choice must not silently make the rows lighter. A training you already started
  // keeps the choice it started with, so that a later choice on "Vandaag" does not change ticked rows.
  const [easeOn, setEaseOn] = useState(() => {
    if (legEase.mode === 'uit') return false;
    if (restored && restored.exercises.some((e) => e.rows.some((r) => r.done))) return restored.eased ?? false;
    return decision?.choice === 'lichter';
  });
  const [easeReasons] = useState(() => decision?.reasons ?? []);
  const ease = useMemo(() => (easeOn ? { how: easeHow, because: easeBecause(legEase.state?.signals.reasons ?? easeReasons) } : undefined), [easeOn, easeHow, legEase.state, easeReasons]);
  const ctx = useMemo<PlanContext>(() => ({ ...baseCtx, ...(ease ? { ease } : {}) }), [baseCtx, ease]);
  const effSlots = useMemo(() => (easeOn ? easeSlots(slots, easeHow).slots : slots), [easeOn, slots, easeHow]);
  // The prescriptions with the added exercises, so that swapping works for those too.
  const sessionSlots = useMemo(() => sessionSlotsWith(effSlots, sessionExtras, easeOn ? easeHow : undefined), [effSlots, sessionExtras, easeOn, easeHow]);
  // Why there can be no calibration set now. `pendingCal` reads once whether another running training already has one
  // in its draft.
  const [pendingCal] = useState(() => !readOnly && otherDraftHasCalibration(key));
  const illnessEpisodes = settings.illnessEpisodes;
  const leavePeriods = settings.leavePeriods;
  // No calibration set in a quiet week either. A light week counts as one, because such a set goes close to failure.
  // It uses the same mark as the training (`baseCtx.light`).
  const quiet = useMemo(
    () => [...quietWeeks({ program, reentryWeeks: settings.reentryWeeks, around: date }), ...(baseCtx.light ? [lightQuietWeek(date)] : [])],
    [program, settings.reentryWeeks, date, baseCtx.light],
  );
  const strengthOff = !strengthTrainingOn(settings);
  // The recovery after a closed goal: no calibration set up to and including its last day.
  const recovery = useMemo(() => closingRecoveries(trainingGoals), [trainingGoals]);
  const calBlockFor = useCallback((eased: boolean) => calibrationBlock({ date, lastAt: strength.calibratedAt, planned: plannedSessions, templates, illness: illnessEpisodes, leave: leavePeriods, eased, pending: pendingCal, quietWeeks: quiet, strengthOff, recovery }), [date, strength.calibratedAt, plannedSessions, templates, illnessEpisodes, leavePeriods, pendingCal, quiet, strengthOff, recovery]);
  const calBlocked = useMemo(() => !!calBlockFor(easeOn), [calBlockFor, easeOn]);
  // With the automatic setting the calibration set is there when the training opens, without starting the session.
  // The same rule holds after "Lichter" goes on or off and for a draft that was planned again. A draft that keeps its
  // rows also keeps the set, or that you took it away.
  const calInput = (eased: boolean, accepted: boolean) => ({ mode: strength.calibrationMode, blocked: !!calBlockFor(eased), accepted, readOnly });
  const [opening] = useState(() => {
    const plan = planWithExtras(slots, sessionExtras, ctx, openPairs);
    const replanned = draftReplanned(restored?.exercises, restored?.eased, easeOn);
    // An untouched exercise gets the plan of now in `mergeDraft`, so that plan needs the calibration set when the
    // draft had it.
    const draftCal = restored && !replanned ? restored.exercises.find((e) => hasCalibrationRow([e]))?.slot : undefined;
    const withCal = draftCal ? withAutoCalibration(plan) : undefined;
    const fresh = withCal && withCal.slot === draftCal ? withCal.workout : plan;
    const w = restored ? withPairs(resumeDraft(restored.exercises, restored.eased, easeOn, fresh), openPairs) : plan;
    const log = initialForgeLog(w, restored, readOnly);
    // A reopened draft follows the setting: when it is off, a calibration set that is still open goes away.
    if (readOnly || (!replanned && strength.calibrationMode !== 'uit')) return { workout: w, log };
    return syncCalibrationFor(w, log, calInput(easeOn, calAcceptedOf(restored)), Date.now(), () => makeId('fe'));
  });

  return { baseCtx, setBaseCtx, withoutLight, rampWeekNo, legEase, easeHow, easeOn, setEaseOn, easeReasons, ctx, effSlots, sessionSlots, calBlocked, calInput, opening };
}

export type WorkoutPlan = ReturnType<typeof useWorkoutPlan>;
