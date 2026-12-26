// Feeds the place advice engine from the app for the Briefing. Computes and plans nothing
// itself.

import { useMemo } from 'react';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { SavedRoute } from '../../models/place';
import { useAppData } from '../../state/AppDataContext';
import { placeAdvice, type PlaceAdvice } from '../../engine/route/placeAdvice';
import { descentClockContext } from '../../engine/route/descentClock';
import { adviceLoopState, hillyRaceGoal } from '../../engine/route/placeAdviceUi';
import { todayISO } from '../../utils/dates';
import { useGuideSpots } from './useGuideSpots';
import type { RouteSearchModel } from './search/routeSearchModel';

export function usePlaceAdvice({ template, session, date, minutes, modalityKey, model, on, routes }: {
  template: SessionTemplate;
  session?: PlannedSession;
  date: string;
  minutes: number;
  modalityKey?: string;
  model: RouteSearchModel;
  // Only for a training with a loop outdoors; otherwise no line.
  on: boolean;
  // Your saved routes; without them there is no own place with a route.
  routes?: readonly SavedRoute[];
}): PlaceAdvice | undefined {
  const { settings, sessionLogs, trainingGoals, goalMilestones, plannedSessions, templates, program } = useAppData();
  const today = todayISO();
  const ascentM = model.pickedOutcome?.ok ? model.pickedOutcome.proposal.ascentM : undefined;
  const loop = adviceLoopState({ stage: model.more ? 'searching' : model.stage, okCount: model.okStyles.length, ascentM, mapMissing: !!model.mapRetry });
  const tripDate = useMemo(
    () => descentClockContext(settings.descentClock, trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), settings.leavePeriods, today)?.trips[0]?.date,
    [settings.descentClock, trainingGoals, goalMilestones, settings.leavePeriods, today],
  );
  const start = model.mapStartPoint;
  const loopKey = loop ? `${loop.status}|${loop.status === 'found' ? loop.ascentM : ''}` : '';
  const guide = useGuideSpots(on);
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
      // First every place, or the advice would change right after it appeared.
      loop: guide.status === 'loading' ? { status: 'searching' } : loop,
      spots: guide.spots,
      spotsIncomplete: guide.status === 'failed',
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
    // `loop` depends on loopKey; the rest are the sources.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [on, loopKey, guide, template, date, today, minutes, model.trainingTarget, modalityKey, start?.lat, start?.lon, settings.routeDriveMinutes, settings.routeDriveFactor, model.savedPlaces, routes, sessionLogs, tripDate, trainingGoals, session?.id, plannedSessions, templates, program]);
}
