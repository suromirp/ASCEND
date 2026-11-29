// ASCEND: de bronnen van de plekregel (engine/placeAdvice.ts) uit de app, voor de Briefing. Leest instellingen,
// logs, doelen en de stand van de zoektocht en rekent niets zelf: de regel zit in de engine. Plant niets.

import { useMemo } from 'react';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { SavedRoute } from '../models/place';
import { useAppData } from '../state/AppDataContext';
import { placeAdvice, type PlaceAdvice } from '../engine/placeAdvice';
import { descentClockContext } from '../engine/descentClock';
import { adviceLoopState, hillyRaceGoal } from '../engine/placeAdviceUi';
import { todayISO } from '../utils/dates';
import type { RouteSearchModel } from './useRouteSearch';

export function usePlaceAdvice({ template, session, date, minutes, modalityKey, model, on, routes }: {
  template: SessionTemplate;
  session?: PlannedSession;
  date: string;
  minutes: number;
  modalityKey?: string;
  model: RouteSearchModel;
  // Alleen bij een training met een lus buiten: anders geen regel.
  on: boolean;
  // Je bewaarde routes (components/usePlaceStore.ts); zonder: geen eigen plek met een route.
  routes?: readonly SavedRoute[];
}): PlaceAdvice | undefined {
  const { settings, sessionLogs, trainingGoals, goalMilestones, plannedSessions, templates, program } = useAppData();
  const today = todayISO();
  const ascentM = model.pickedOutcome?.ok ? model.pickedOutcome.proposal.ascentM : undefined;
  const loop = adviceLoopState({ stage: model.stage, okCount: model.okStyles.length, ascentM, mapMissing: !!model.mapRetry });
  const tripDate = useMemo(
    () => descentClockContext(settings.descentClock, trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), settings.leavePeriods, today)?.trips[0]?.date,
    [settings.descentClock, trainingGoals, goalMilestones, settings.leavePeriods, today],
  );
  const start = model.mapStartPoint;
  const loopKey = loop ? `${loop.status}|${loop.status === 'found' ? loop.ascentM : ''}` : '';
  return useMemo(() => {
    if (!on || !loop) return undefined;
    return placeAdvice({
      template,
      date,
      today,
      minutes,
      target: model.trainingTarget,
      ...(modalityKey ? { modalityKey } : {}),
      start,
      loop,
      driveLimit: settings.routeDriveMinutes,
      driveFactor: settings.routeDriveFactor,
      ...(model.savedPlaces ? { saved: { places: model.savedPlaces, routes: routes ?? [] } } : {}),
      logs: sessionLogs,
      ...(tripDate ? { tripDate } : {}),
      hillyRaceGoal: hillyRaceGoal(trainingGoals),
      ...(session ? { sessionId: session.id } : {}),
      plannedSessions,
      templates,
      program,
    });
    // `loop` hangt aan loopKey; de rest zijn de bronnen.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [on, loopKey, template, date, today, minutes, model.trainingTarget, modalityKey, start?.lat, start?.lon, settings.routeDriveMinutes, settings.routeDriveFactor, model.savedPlaces, routes, sessionLogs, tripDate, trainingGoals, session?.id, plannedSessions, templates, program]);
}
