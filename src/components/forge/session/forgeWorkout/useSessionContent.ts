// Which exercises this session has: the draft it goes on with, the steps, additions and extras it keeps, and the
// prescriptions that remain after the time cap.

import { useCallback, useMemo, useState } from 'react';
import { slimBudgetFor, type slimStrategy } from '../../../../engine/forge/session/forgeSlim';
import { useBudgetShadowLog } from '../../program/useBudgetShadowLog';
import { referenceMinutes, resolveTimeCap } from '../../../../engine/forge/session/forgeTimeCap';
import { forgeShown } from '../../../../engine/forge/session/forgeShown';
import { extraSlotsFor } from '../../../../engine/forge/session/sessionExtras';
import { pairsOf, type SupersetPair } from '../../../../engine/forge/session/superset';
import { supersetsFor } from '../../../../engine/forge/session/supersetStore';
import { leftOutPairs } from '../../../../engine/forge/session/leftOutFacts';
import { programExercisesFor } from '../../../../engine/integrations/macrofactorProgram';
import { hasMountainGoal } from '../../../../engine/forge/muscles/mountainMuscles';
import { inDoingOrder, inFixedOrder } from '../../../../engine/forge/program/exerciseOrder';
import type { Program } from '../../../../models/program';
import type { SessionTemplate, SessionVariant } from '../../../../models/training';
import { clearDraft, loadDraft } from '../../../../utils/loggerDraft';
import { calAcceptedOf, draftFromStore, sessionAddedExercises, sessionExtrasOf, sessionExerciseSwaps, sessionStepSwaps, type WorkoutDraft } from '../forgeDraft';
import { shortFromDraft, type ShortVersion } from '../../../../engine/forge/session/shortPlan';
import type { ResolvedStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { AppData } from '../../../../state/appDataTypes';

interface ContentDeps {
  key: string;
  template: SessionTemplate;
  plannedSessionId: string | undefined;
  program: Program | null | undefined;
  initialVariant: SessionVariant;
  preview: boolean;
  strengthExternal: boolean;
  date: string;
  today: string;
  strategyId: ReturnType<typeof slimStrategy>['strategyId'];
  block: ReturnType<typeof slimStrategy>['block'];
  strength: ResolvedStrengthSettings;
  settings: AppData['settings'];
  templates: AppData['templates'];
  plannedSessions: AppData['plannedSessions'];
  sessionLogs: AppData['sessionLogs'];
  trainingGoals: AppData['trainingGoals'];
  goalMilestones: AppData['goalMilestones'];
}

export function useSessionContent({ key, template, plannedSessionId, program, initialVariant, preview, strengthExternal, date, today, strategyId, block, strength, settings, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones }: ContentDeps) {
  const [restored] = useState(() => {
    // Only looking must not touch the draft of the day itself.
    if (preview) return undefined;
    const d = draftFromStore(loadDraft<WorkoutDraft>(key, 'local'));
    if (!d) return undefined;
    // A session ends by finishing or removing it, never by time. Only a training that already is in your logbook is
    // done.
    const logged = !!plannedSessionId && sessionLogs.some((l) => l.plannedSessionId === plannedSessionId);
    if (logged) {
      clearDraft(key, 'local');
      return undefined;
    }
    return d;
  });

  // Your "Akkoord" to the calibration set is a fact of this training and cannot be read from the row, because
  // "Lichter" takes the row away and "Terugzetten" brings it back.
  // A ladder step you accept during this session holds from the next one. The session keeps the steps it opened with,
  // or a reload would change an untouched slot halfway.
  const [calAccepted, setCalAccepted] = useState(() => calAcceptedOf(restored));
  const [sessionSwaps] = useState(() => sessionStepSwaps(restored, settings.strengthModel?.stepSwaps));
  const [blockSwaps] = useState(() => sessionExerciseSwaps(restored, settings.strengthModel?.exerciseSwaps));
  // The same for accepted additions. Taking one out of this training removes it here too.
  const [sessionAdded, setSessionAdded] = useState(() => sessionAddedExercises(restored, settings.strengthModel?.addedExercises));
  // Exercises you added in this session: only today and only in the draft. The time limit never drops them, because
  // you chose them yourself.
  const [sessionExtras, setSessionExtras] = useState<string[]>(() => sessionExtrasOf(restored));
  // The short version you chose for this training (`shortVersion.ts`), only in the draft.
  const [short, setShort] = useState<ShortVersion | undefined>(() => shortFromDraft(restored?.short));
  // The supersets this session opens with; after that the exercises hold them. A draft only has its own.
  const [openPairs] = useState<readonly SupersetPair[]>(() => (restored ? pairsOf(restored.exercises) : strengthExternal ? [] : [...supersetsFor(settings.strengthModel, template.id), ...leftOutPairs(plannedSessions.find((s) => s.id === plannedSessionId), settings.strengthModel)]));
  const [addingExtra, setAddingExtra] = useState(false);
  // The same calculation as the card on "Vandaag". Only the content of this session changes, never the planning.
  const mountainGoal = useMemo(() => strength.mountainMuscles && hasMountainGoal(trainingGoals, goalMilestones), [strength.mountainMuscles, trainingGoals, goalMilestones]);
  // Read once at the start and fixed until the training is done. A run that comes in from a watch, or midnight, must
  // not change the exercises or the sets while you train.
  const [slim] = useState(() => slimBudgetFor({ model: settings.strengthModel, logs: sessionLogs, date, week: { plannedSessionId, planned: plannedSessions, templates, today, strategyId, ...(block ? { block } : {}) } }));
  const shown = useMemo(() => forgeShown({ template, date, variant: initialVariant, program, settings, logs: sessionLogs, mountainGoal, week: { plannedSessionId, planned: plannedSessions, templates, today, strategyId, ...(block ? { block } : {}) }, slim, stepSwaps: sessionSwaps, exerciseSwaps: blockSwaps, row: plannedSessions.find((s) => s.id === plannedSessionId), added: sessionAdded }), [template, date, initialVariant, program, settings, sessionLogs, mountainGoal, sessionSwaps, blockSwaps, sessionAdded, plannedSessionId, plannedSessions, templates, today, strategyId, block, slim]);
  useBudgetShadowLog({ templateId: template.id, date, today, plannedSessionId, shown, logs: sessionLogs, plannedSessions, templates, strengthModel: settings.strengthModel, mountainGoal: !!mountainGoal, slim });
  const allSlots = shown.all;
  const capped = shown.capped;
  const capStrength = settings.forgeCapStrength;
  const capLegs = settings.forgeCapLegs;
  const capSetting = useMemo(() => resolveTimeCap({ forgeCapStrength: capStrength, forgeCapLegs: capLegs }), [capStrength, capLegs]);
  // The reference for the line under the clock.
  const reference = referenceMinutes(template, capSetting, date);
  // The role per slot, from the prescription; a swapped exercise keeps the role of its slot.
  const priorityBySlot = useMemo(() => new Map([...allSlots, ...extraSlotsFor(sessionExtras)].map((s) => [s.id, s.priority])), [allSlots, sessionExtras]);
  const priorityOf = useCallback((slot: string) => priorityBySlot.get(slot) ?? 'core', [priorityBySlot]);
  // Fixed when it opens, so that nothing trades places while you train. A merged training keeps the order you agreed to, and
  // the exercises of an imported program keep the order of that program.
  const [order] = useState(() => {
    if (restored) return Array.isArray(restored.order) ? restored.order : undefined;
    const merged = plannedSessions.find((s) => s.id === plannedSessionId)?.forgeAdd?.kind === 'merge';
    const imported = programExercisesFor(settings.strengthModel?.program, template.id, date) !== undefined;
    return merged || imported ? undefined : inDoingOrder(template.id, capped.slots).map((s) => s.id);
  });
  const slots = useMemo(() => inFixedOrder(capped.slots, order), [capped.slots, order]);

  return { restored, calAccepted, setCalAccepted, sessionSwaps, blockSwaps, sessionAdded, setSessionAdded, sessionExtras, setSessionExtras, short, setShort, openPairs, addingExtra, setAddingExtra, allSlots, capped, reference, priorityOf, order, slots };
}

export type SessionContent = ReturnType<typeof useSessionContent>;
