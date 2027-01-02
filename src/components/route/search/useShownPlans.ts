import { runMinutes } from '../../../engine/route/planner/runTime';
import { routeFigures } from '../../../engine/route/routeAlternatives';
import { useMemo, useState } from 'react';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { HillKind, RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import type { useAppData } from '../../../state/AppDataContext';
import { renotedProposal } from '../../../engine/route/planner/outcomeNotes';
import { plansWithHill, plansWithPriority } from '../../../engine/route/planner/proposeRoutes';
import { isTimedRun } from '../../../engine/route/planner/loopBand';
import { firstLoop } from '../../../engine/route/planner/firstLoop';
import type { AscentLean, LoopPriority } from '../../../engine/route/planner/planInput';
import { resolveHeightCheckMode } from '../../../engine/route/routeClimbPlan';
import { loopShapeOf, repeatPercent } from '../../../engine/route/routeSheet';
import type { RouteSearch } from '../../../storage/route/routeProposal';
import { canReverse, loopPieces, reverseProposal, type LoopAdjust } from '../../../engine/route/routeAdjust';
import { orientByWind, pinWind, windForStart, type WindPin } from '../../../engine/route/routeWind';
import { usualStartHour } from '../../../engine/weather/weather';
import { heightPairs as pairsOf } from '../../../engine/route/heightCalibration';

export interface ShownVariant {
  key: string;
  style: RouteStyle;
  proposal: RouteProposal;
  note?: string;
  via?: true;
}
const SOURCE_NAME = { brouter: 'BRouter', valhalla: 'Valhalla' } as const;

interface ShownPlansInput {
  first: RouteStyle;
  search: RouteSearch | 'busy';
  priority: LoopPriority;
  target: RouteTarget;
  template: SessionTemplate | undefined;
  sessionLogs: SessionLog[];
  date: string;
  exactPoint: RoutePoint | undefined;
  lat: number | undefined;
  lon: number | undefined;
  settings: ReturnType<typeof useAppData>['settings'];
  weather: ReturnType<typeof useAppData>['weather'];
  searchKeyNow: string;
  adjust: LoopAdjust;
  variant: ShownVariant | undefined;
  // The loop you tapped; `here` when you tapped it in this very search. Otherwise it is only the kind you like, and a loop
  // that takes the time still goes first.
  chosen: { style: RouteStyle; here: boolean } | undefined;
  ascentLean: AscentLean;
  hillKind: HillKind;
}

// The loops as they are shown: priority, wind, reversal and "Andere route" applied to one search.
export function useShownPlans({ first, search, priority, target, template, sessionLogs, date, exactPoint, lat, lon, settings, weather, searchKeyNow: key, adjust, variant, chosen, ascentLean, hillKind }: ShownPlansInput) {
  const searchedPlans = search !== 'busy' && search.kind === 'plans' ? search.plans : undefined;
  // A walk and a fixed distance keep your tap; for a run on time a later search only knows the kind you like.
  const keepsTap = chosen !== undefined && (chosen.here || !isTimedRun(target));
  // From the search as it came, so another loop, the other way round or a choice of climb never swaps the two.
  const lead = isTimedRun(target) && adjust.lead?.key === key ? adjust.lead.style : undefined;
  const leads = searchedPlans ? lead ?? searchedPlans.shown ?? firstLoop(searchedPlans, chosen && !keepsTap ? chosen.style : searchedPlans.hill ? 'simple' : first, target, ascentLean) : first;
  const order: RouteStyle[] = leads === 'simple' ? ['simple', 'adventure'] : ['adventure', 'simple'];
  // Height or distance, and how you go over the hill: "Simpel" from the same search.
  const rawPlans = useMemo(() => (searchedPlans ? plansWithHill(plansWithPriority(searchedPlans, priority, target), hillKind) : undefined), [searchedPlans, priority, target, hillKind]);

  // The loop starts into the wind, using the weather already there; weak or unknown wind is
  // ignored. The hour is when you usually start; a self planned walk starts now.
  const startHour = template ? usualStartHour(template, sessionLogs, date).hour : undefined;
  const windStart = exactPoint ?? (lat !== undefined && lon !== undefined ? { lat, lon } : undefined);
  const liveWind = settings.routeWind !== false ? windForStart(weather.forecast, date, startHour, new Date(), windStart) : undefined;
  // The wind is fixed per search, so a new forecast does not turn the loop under your hand.
  const [windPin, setWindPin] = useState<WindPin | undefined>();
  const pinned = pinWind(windPin, key, liveWind, weather.forecast !== undefined);
  if (rawPlans && pinned !== windPin) setWindPin(pinned);
  const loopWind = settings.routeWind === false ? undefined : pinned?.key === key ? pinned.wind : liveWind;
  // A reversed loop has its ascent counted again, so the amber line matches the loop as it
  // stands.
  const renote = (before: RouteProposal, after: RouteProposal) => (after === before ? after : renotedProposal(after, target, rawPlans?.found));
  const orient = (p: RouteProposal) => renote(p, orientByWind(p, loopWind));
  const windPlans: typeof rawPlans = rawPlans && loopWind && rawPlans.adventure.ok
    ? { ...rawPlans, adventure: { ok: true, proposal: orient(rawPlans.adventure.proposal) } }
    : rawPlans;

  // Other way round: the same points backwards, without a new search.
  const reversedPlans: typeof rawPlans = windPlans && adjust.reversed.length > 0
    ? { ...windPlans, ...Object.fromEntries(adjust.reversed.map((st) => { const o = windPlans[st]; return [st, o.ok && canReverse(o.proposal) ? { ok: true, proposal: renotedProposal(reverseProposal(o.proposal), target, rawPlans?.found) } : o]; })) }
    : windPlans;
  // "Andere route": the variant takes the place of its loop.
  const plans: typeof rawPlans = reversedPlans && variant?.key === key && reversedPlans[variant.style].ok
    ? { ...reversedPlans, [variant.style]: { ok: true, proposal: variant.proposal } }
    : reversedPlans;
  const sources = plans ? [...new Set(order.flatMap((s) => { const o = plans[s]; return o.ok ? [SOURCE_NAME[o.proposal.source]] : []; }))] : [];
  const heightFromTiles = !!plans && order.some((s) => { const o = plans[s]; return o.ok && o.proposal.height?.source === 'mapterhorn'; });
  const heightMode = resolveHeightCheckMode(settings.routeHeightCheck);
  const heightPairs = useMemo(() => (heightMode === 'on' ? pairsOf(sessionLogs) : undefined), [heightMode, sessionLogs]);
  const okStyles = plans ? order.filter((s) => plans[s].ok) : [];
  const picked = keepsTap && okStyles.includes(chosen.style) ? chosen.style : okStyles[0];
  const pickedOutcome = plans && picked ? plans[picked] : undefined;
  // For a "Rondje" the part walked twice outside the approach is dotted.
  const mapRoutes = plans ? okStyles.flatMap((s) => { const o = plans[s]; if (!o.ok) return []; const minutes = isTimedRun(target) ? runMinutes(o.proposal, target) : undefined; const repeat = repeatPercent(o.proposal) >= 1 ? loopShapeOf(o.proposal).pieces : undefined; return [{ style: s, points: o.proposal.points, ...routeFigures(o.proposal), ...(minutes !== undefined ? { minutes: Math.round(minutes) } : {}), ...(o.proposal.hill ? { hill: o.proposal.hill } : {}), ...(repeat ? { repeat } : {}) }]; }) : [];
  const pickedRoute = mapRoutes.find((r) => r.style === picked);
  const pieces = pickedOutcome?.ok ? loopPieces(pickedOutcome.proposal.points, pickedOutcome.proposal.height?.kind) : [];

  return { order, searchedPlans, rawPlans, loopWind, orient, plans, sources, heightFromTiles, heightPairs, okStyles, picked, pickedOutcome, mapRoutes, pickedRoute, pieces };
}
