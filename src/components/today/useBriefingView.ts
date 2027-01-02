// What the Briefing shows, from the sources of the app. The Briefing screen and the sheet of a training in Week share
// it, so that the two say the same.

import { runHeartRate } from '../../engine/body/heartAnchors';
import { raceKmOn } from '../../engine/goals/goalLabels';
import { walkHrFromSettings } from '../../engine/body/walkHeartRate';
import { useMemo, useState } from 'react';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { useAppData } from '../../state/AppDataContext';
import { briefing } from '../../engine/today/briefing/briefing';
import type { BriefingInput, BriefingView } from '../../engine/today/briefing/briefingModel';
import { showClothingAdvice, showUvAltitude, showWeatherLine } from '../../engine/settings/overviewSettings';
import { adjustFor } from '../../engine/weather/clothingFeedback';
import { templateSport } from '../../engine/history/sports';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { fuelOn } from '../../engine/running/fuelOnTheGo';
import { aerobicTrend, tempoPiecesOn } from '../../engine/running/aerobicTrend';
import { measuredEasy } from '../../engine/running/easyAim';
import { idHasRole } from '../../engine/planning/templateRoles';
import { ownRunPace } from '../../engine/running/recentRunPace';
import { loadBodyKg } from '../../engine/body/weightTrend';
import { toISODate } from '../../utils/dates';
import { resolveWatchBrand } from '../../engine/integrations/watchBrand';
import { isAppleMobile } from '../../utils/applePhone';
import { watchFieldsShown, resolveWatchModel } from '../../engine/integrations/watchFields';
import { useTrainingGuide } from '../../state/useTrainingGuide';
import { useExcludedLogIds } from '../planning/influence/useExcludedLogIds';
import { useAscentAsks } from '../running/useAscentAsks';
import { useWatchStatuses } from '../integrations/useWatchStatus';
import { useWatchLink } from '../integrations/useWatchLink';

interface BriefingSources {
  template: SessionTemplate;
  session?: PlannedSession;
  date: string;
  program: Program | null;
  // The stored choice of place, not validated; when absent the default applies.
  storedPlace?: unknown;
}

export function useBriefingView(sources: BriefingSources): BriefingView | undefined {
  return briefing(useBriefingInput(sources));
}

// Apart from the calculation, because the Briefing calculates a second time with the weather of the chosen place,
// which is known only after the route control.
export function useBriefingInput({ template, session, date, program, storedPlace }: BriefingSources): BriefingInput {
  const { settings, sessionLogs, weather, leavePeriods, templates, trainingGoals } = useAppData();
  const [now] = useState(() => new Date());
  const { watchLink, watchSource } = useWatchLink();
  const { statusOf, ready } = useWatchStatuses();
  const guide = useTrainingGuide(template.id);
  const asks = useAscentAsks();
  const excluded = useExcludedLogIds();
  const today = toISODate(now);
  const pieces = tempoPiecesOn(settings);
  const running = idHasRole(template.id, 'easy_pace');
  const measured = useMemo(() => (running ? measuredEasy(aerobicTrend(sessionLogs, templates, program, settings.heartRate, today, excluded, { pieces }), settings.heartRate) : undefined), [running, sessionLogs, templates, program, settings.heartRate, today, excluded, pieces]);
  const done = session && sessionLogs.find((l) => l.plannedSessionId === session.id && l.hrTime);
  const paces = pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces;
  return {
    template,
    session,
    date,
    now,
    program,
    logs: sessionLogs,
    storedPlace,
    routeOn: settings.routeProposal !== false,
    routeSearch: settings.routeSearch,
    runOver: settings.routeRunOver,
    raceKm: raceKmOn(trainingGoals, date),
    ...(asks ? { ascentAsks: asks } : {}),
    easyPace: paces?.easy,
    bodyKg: loadBodyKg(settings),
    leavePeriods,
    paces,
    recentPace: ownRunPace(sessionLogs, template, today),
    ...(measured ? { measured } : {}),
    watchLink,
    watchSource,
    watch: { showStatus: settings.showWatchStatus !== false, fieldsShown: watchFieldsShown(settings), model: resolveWatchModel(settings.watchModel), brand: resolveWatchBrand(settings.watchBrand, isAppleMobile()), store: settings.watchFieldVersions, hasZonesNote: !!guide?.watchZones },
    watchStatus: session && ready ? statusOf(session, template) : undefined,
    walkHr: walkHrFromSettings(settings),
    // A done training shows the zones it was run with.
    heartRate: done ? runHeartRate(settings, done.completedDate) : settings.heartRate,
    placeWorkout: settings.watchPlaceWorkout,
    forecast: weather.forecast ?? undefined,
    weatherOn: showWeatherLine(settings.overviews),
    uvAltitudeOn: showUvAltitude(settings.overviews),
    clothingOn: showClothingAdvice(settings.overviews),
    clothingAdjust: adjustFor(settings.clothingAdjust, templateSport(template)),
    sweatEntries: settings.sweatEntries,
    fuelOn: fuelOn(settings),
  };
}
