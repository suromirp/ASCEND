import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { calmStartOpen } from '../../engine/calmStart';
import { isOpenOn, isSoreness } from '../../engine/injuryKind';
import { effectiveAmbition } from '../../engine/ambition';
import { plansHikes } from '../../engine/mountainMuscles';
import { hasIdleWish, steeringGoals } from '../../engine/wishGoal';
import { hasBodyFat } from '../../engine/bodyFat';
import { weightsInUse } from '../../engine/bodyWeight';
import { weightShown } from '../../engine/weightTrend';
import { predictDuration } from '../../engine/durationLearning';
import { usableSweatEntries } from '../../engine/sweat';
import { journeyProgress, tasksForShelter, normalizeJourneyState, withBootsDone, withDerivedDone } from '../../engine/journey';
import { bootBreakInStatus, bootGoalKm, breakInTotals } from '../../engine/bootBreakIn';
import { baseWeightGrams, resolvePackItems } from '../../engine/packList';
import { journeyShelter } from '../../engine/trekShelter';
import { JOURNEY_TASKS } from '../../data/journeyTasks';
import { programAnchorDate } from '../../engine/programLayout';
import { DEFAULT_WATCH_USE } from '../../engine/watchUse';
import type { SettingsFacts } from '../../engine/settingsSummary';
import { onHealthConnectChange } from '../../storage/healthConnect';
import { onWatchChange } from '../../storage/externalActivities';
import { subscribeAutoBackup } from '../../storage/autoBackup';
import { webBackupFileAdapter } from '../../storage/backupFileAdapter';
import { buildLabel } from '../../utils/buildLabel';
import { liveUpdatePort } from '../../integrations/liveUpdate';
import { ALL_SOURCES, EMPTY, settingsParts, type Loaded } from './settingsFactsParts';
import { startFactsLoading, type LoaderState, type SourceLink } from './factsLoader';
import { resolveProgramWeek, todayISO } from '../../utils/dates';
import { mainGoal as findMainGoal } from '../../engine/mainGoal';
import { listedGoals } from '../../engine/goalList';
import { hasTrekGoal } from '../../engine/journeyAccess';
import { descentClockContext } from '../../engine/descentClock';

const FACT_LINKS: SourceLink[] = [
  { subscribe: onWatchChange, sources: ['watch'] },
  { subscribe: subscribeAutoBackup, sources: ['autoBackup', 'snapshots'] },
  { subscribe: onHealthConnectChange, sources: ['healthConnect'] },
];

export function useSettingsFacts(): { facts: SettingsFacts; reload: () => void } {
  const app = useAppData();
  // De laadstand per bron (components/settings/factsLoader.ts): wat al bekend is blijft staan.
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
    const goalDate = programAnchorDate(trainingGoals, goalMilestones, today);
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    const mainGoal = findMainGoal(trainingGoals, ladder);
    const mainIsTrek = !!mainGoal?.requirements.some((r) => r.discipline === 'hiking' || r.kind === 'elevationGain' || r.kind === 'elevationLoss');
    const periods = (settings.leavePeriods ?? []).filter((p) => p.endDate >= today);
    const shown = weightShown(weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect), settings.weightTrend);
    const w = shown?.latest;
    const estimates = settings.sessionDurationEstimates ?? {};
    const strength = templates.filter(
      (t) => t.type === 'strength' && !t.weeklyProgression && (t.defaultDayOfWeek || plannedSessions.some((s) => s.templateId === t.id && s.scheduledDate >= today)),
    );
    const journeyState = normalizeJourneyState(settings.journey).state;
    const shelter = journeyShelter(trainingGoals, ladder, today);
    const boots = bootBreakInStatus({ boots: journeyState?.boots, logs: sessionLogs, goalKm: bootGoalKm(settings.bootBreakInKm), today, departure: goalDate });
    const progress = goalDate ? journeyProgress(tasksForShelter(JOURNEY_TASKS, shelter), withBootsDone(withDerivedDone(journeyState, usableSweatEntries(settings.sweatEntries, sessionLogs)), boots, today)) : undefined;
    const use = loaded.watch?.use ?? DEFAULT_WATCH_USE;
    return {
      today,
      settings,
      templates,
      dailyTimeBudget: goalEngineConfig.availability.dailyTimeBudget,
      timeBudgetOn: goalEngineConfig.availability.dailyTimeBudgetEnabled !== false,
      pairing: goalEngineConfig.strategy.sameDayPairingPreference,
      position: position ? { weekInProgram: position.weekInProgram, totalWeeks: position.totalWeeksInProgram, phaseName: position.phase.name } : null,
      goal: mainGoal && mainGoal.status === 'active' && goalDate ? { name: mainGoal.name, date: mainGoal.targetDate } : null,
      idleWish: hasIdleWish(trainingGoals, settings),
      treks: periods.filter((p) => p.trek).length,
      vacations: periods.filter((p) => !p.trek).length,
      activeInjuries: injuryNotes.filter((n) => isOpenOn(n, today) && !isSoreness(n)).length,
      ambition: effectiveAmbition(settings.ambition, sessionLogs, templateById, program, today),
      hasBodyFat: hasBodyFat(weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect)),
      weight: w ? { kg: w.kg, source: w.source, date: w.date, ...(shown?.trend ? { trendKg: shown.trend.kg } : {}) } : null,
      watch: loaded.watch
        ? { linked: loaded.linked, syncedAt: loaded.watch.fetchedAt, use, autoTick: loaded.watch.autoTick, leads: loaded.watch.garminLeads, corrections: loaded.watch.takeCorrections, sendEnabled: loaded.sendEnabled, hrBasis: loaded.hrBasis }
        : null,
      strengthDurations: strength.map((t) => {
        const p = predictDuration(t, sessionLogs, estimates[t.id]);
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
      // Alleen waar de planning bergtochten zet (I-244): bij een loopdoel blijft de lange duurloop, de keuze doet dan niets.
      longSundayVisible: plansHikes(trainingGoals, ladder, settings) && (!mainIsTrek || settings.longSundaySession === 'run'),
      calmStartOpen: calmStartOpen(settings.calmStart, today),
      // Zonder de instelling Doel zonder datum: anders verdwijnt de keuze Wacht op een datum zodra je Stuurt je plan al kiest.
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
