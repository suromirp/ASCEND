import { trainingDaysNow } from '../../engine/week/trainingDays';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { calmStartOpen } from '../../engine/today/calmStart';
import { strengthStartNow } from '../../engine/forge/program/strengthStartNow';
import { strengthStartText } from '../../text/strengthStart';
import { raceLadderOf } from '../../engine/running/ladderRaces';
import { isOpenOn, isSoreness } from '../../engine/body/injuryKind';
import { effectiveAmbition } from '../../engine/goals/ambition';
import { plansHikes } from '../../engine/forge/muscles/mountainMuscles';
import { hasIdleWish, steeringGoals } from '../../engine/goals/wishGoal';
import { hasBodyFat } from '../../engine/body/bodyFat';
import { weightsInUse } from '../../engine/body/bodyWeight';
import { weightShown } from '../../engine/body/weightTrend';
import { predictDuration, withoutReturnWeeks } from '../../engine/history/durationLearning';
import { usableSweatEntries } from '../../engine/body/sweat';
import { journeyProgress, tasksForShelter, normalizeJourneyState, withBootsDone, withDerivedDone } from '../../engine/goals/journey';
import { bootBreakInStatus, bootGoalKm, breakInTotals } from '../../engine/body/bootBreakIn';
import { baseWeightGrams, resolvePackItems } from '../../engine/goals/packList';
import { journeyShelter } from '../../engine/route/trekShelter';
import { JOURNEY_TASKS } from '../../data/journeyTasks';
import { shownPhaseWeeks } from '../../engine/planning/phaseNames';
import { programAnchorDate } from '../../engine/planning/programLayout';
import { DEFAULT_WATCH_USE } from '../../engine/integrations/watchUse';
import type { SettingsFacts } from '../../engine/settings/summary/summaryTypes';
import { onHealthConnectChange } from '../../storage/integrations/healthConnect';
import { onWatchChange } from '../../storage/integrations/externalActivities';
import { subscribeAutoBackup } from '../../storage/integrations/autoBackup';
import { webBackupFileAdapter } from '../../storage/integrations/backupFileAdapter';
import { buildLabel } from '../../utils/buildLabel';
import { liveUpdatePort } from '../../integrations/liveUpdate';
import { ALL_SOURCES, EMPTY, settingsParts, type Loaded } from './settingsFactsParts';
import { startFactsLoading, type LoaderState, type SourceLink } from './factsLoader';
import { resolveProgramWeek, todayISO } from '../../utils/dates';
import { mainGoal as findMainGoal } from '../../engine/goals/mainGoal';
import { upcomingRaceGoal } from '../../engine/goals/raceGoal';
import { goalSettingUse } from '../../engine/goals/settingUse';
import { phoneFacts } from './phoneFacts';
import { listedGoals } from '../../engine/goals/goalList';
import { hasTrekGoal } from '../../engine/goals/journeyAccess';
import { descentClockContext } from '../../engine/route/descentClock';

const FACT_LINKS: SourceLink[] = [
  { subscribe: onWatchChange, sources: ['watch'] },
  { subscribe: subscribeAutoBackup, sources: ['autoBackup', 'snapshots'] },
  { subscribe: onHealthConnectChange, sources: ['healthConnect'] },
];

export function useSettingsFacts(): { facts: SettingsFacts; reload: () => void } {
  const app = useAppData();
  // The loading state per source (components/settings/factsLoader.ts): what is known stays.
  const [state, setState] = useState<LoaderState<Loaded>>({ loaded: EMPTY, pending: ALL_SOURCES, unknown: [] });
  const control = useRef<{ reload: () => void } | null>(null);
  const reload = useCallback(() => control.current?.reload(), []);

  useEffect(() => {
    const run = startFactsLoading(settingsParts, EMPTY, ALL_SOURCES, FACT_LINKS, setState);
    control.current = run;
    return () => {
      control.current = null;
      run.stop();
    };
  }, []);
  const { loaded, pending, unknown } = state;

  const { settings, goalEngineConfig, program, trainingGoals, goalMilestones, injuryNotes, templates, plannedSessions, templateById, sessionLogs } = app;

  const facts = useMemo<SettingsFacts>(() => {
    const today = todayISO();
    const position = program ? resolveProgramWeek(program, today) : null;
    const inPhase = position ? shownPhaseWeeks(position) : null;
    const goalDate = programAnchorDate(trainingGoals, goalMilestones, today);
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoal = findMainGoal(trainingGoals, ladder);
    const mainIsTrek = !!mainGoal?.requirements.some((r) => r.discipline === 'hiking' || r.kind === 'elevationGain' || r.kind === 'elevationLoss');
    const periods = (settings.leavePeriods ?? []).filter((p) => p.endDate >= today);
    const shown = weightShown(weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect), settings.weightTrend);
    const w = shown?.latest;
    const estimates = settings.sessionDurationEstimates ?? {};
    const usualLogs = withoutReturnWeeks(sessionLogs, settings.reentryWeeks);
    const strength = templates.filter(
      (t) => t.type === 'strength' && !t.weeklyProgression && (t.defaultDayOfWeek || plannedSessions.some((s) => s.templateId === t.id && s.scheduledDate >= today)),
    );
    const journeyState = normalizeJourneyState(settings.journey).state;
    const shelter = journeyShelter(trainingGoals, ladder, today);
    const boots = bootBreakInStatus({ boots: journeyState?.boots, logs: sessionLogs, goalKm: bootGoalKm(settings.bootBreakInKm), today, departure: goalDate });
    const progress = goalDate ? journeyProgress(tasksForShelter(JOURNEY_TASKS, shelter), withBootsDone(withDerivedDone(journeyState, usableSweatEntries(settings.sweatEntries, sessionLogs)), boots, today)) : undefined;
    const use = loaded.watch?.use ?? DEFAULT_WATCH_USE;
    const light = strengthStartNow({ settings, templates, plannedSessions, logs: sessionLogs, today });
    return {
      today,
      settings,
      templates,
      trainingDays: trainingDaysNow(settings, goalEngineConfig.availability.allowedDays),
      dailyTimeBudget: goalEngineConfig.availability.dailyTimeBudget,
      timeBudgetOn: goalEngineConfig.availability.dailyTimeBudgetEnabled !== false,
      pairing: goalEngineConfig.strategy.sameDayPairingPreference,
      position: position && inPhase ? { weekInProgram: position.weekInProgram, totalWeeks: position.totalWeeksInProgram, phaseName: position.phase.name, phaseWeek: inPhase.week, phaseWeeks: inPhase.of } : null,
      goal: mainGoal && mainGoal.status === 'active' && goalDate ? { name: mainGoal.name, date: mainGoal.targetDate } : null,
      raceGoal: upcomingRaceGoal(trainingGoals, today),
      goalUse: goalSettingUse(trainingGoals, ladder, today),
      phone: phoneFacts(),
      idleWish: hasIdleWish(trainingGoals, settings),
      treks: periods.filter((p) => p.trek).length,
      vacations: periods.filter((p) => !p.trek).length,
      activeInjuries: injuryNotes.filter((n) => isOpenOn(n, today) && !isSoreness(n)).length,
      ambition: effectiveAmbition(settings.ambition, sessionLogs, templateById, program, today),
      hasBodyFat: hasBodyFat(weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect)),
      weight: w ? { kg: w.kg, source: w.source, date: w.date, ...(shown?.trend ? { trendKg: shown.trend.kg } : {}) } : null,
      watch: loaded.watch
        ? { linked: loaded.linked, syncedAt: loaded.watch.fetchedAt, use, autoTick: loaded.watch.autoTick, leads: loaded.watch.watchLeads, corrections: loaded.watch.takeCorrections, sendEnabled: loaded.sendEnabled, hrBasis: loaded.hrBasis, threshold: loaded.threshold, beats: loaded.beats }
        : null,
      strengthDurations: strength.map((t) => {
        const p = predictDuration(t, usualLogs, estimates[t.id]);
        return { name: t.name, minutes: p.minutes, source: p.source, basedOn: p.basedOn };
      }),
      bootKm: journeyState?.boots ? breakInTotals(sessionLogs, journeyState.boots.since).km : undefined,
      journeyOpen: progress ? progress.total - progress.done : undefined,
      packKg: Math.round(baseWeightGrams(resolvePackItems(settings.packList, shelter)) / 100) / 10,
      shelter,
      folderSupported: webBackupFileAdapter.supportsPreferredDirectory(),
      folderChosen: loaded.folderChosen,
      autoBackup: loaded.autoBackup,
      storage: loaded.storage,
      streamsBytes: loaded.streamsBytes,
      storageUse: loaded.storageUse,
      snapshots: loaded.snapshots,
      buildLabel: buildLabel(),
      mainIsTrek,
      trekGoal: hasTrekGoal(trainingGoals, ladder, today),
      mountain: !!descentClockContext('advies', trainingGoals, ladder, settings.leavePeriods, today),
      // Only where the planning places mountain hikes. With a running goal the long run stays, so the choice does
      // nothing there.
      longSundayVisible: plansHikes(trainingGoals, ladder, settings) && (!mainIsTrek || settings.longSundaySession === 'run'),
      calmStartOpen: calmStartOpen(settings.calmStart, today, raceLadderOf(settings, trainingGoals, sessionLogs, today)),
      ...(light ? { strengthStart: { value: light.kind === 'offer' ? strengthStartText.setting.off : light.sub, off: light.kind === 'offer' } } : {}),
      // Without looking at the setting itself: otherwise the choice to wait for a date disappears as soon
      // as you choose the other one.
      noGoal: steeringGoals(listedGoals(trainingGoals, ladder, today).map((l) => l.goal)).length === 0 && !!program && plannedSessions.length > 0,
      notice: loaded.notice,
      device: loaded.device,
      liveUpdate: liveUpdatePort().available,
      watchUnreadable: loaded.watchUnreadable,
      healthConnect: loaded.healthConnect,
      pending,
      unknown,
    };
  }, [settings, goalEngineConfig, program, trainingGoals, goalMilestones, injuryNotes, templates, plannedSessions, templateById, sessionLogs, loaded, pending, unknown]);

  return { facts, reload };
}
