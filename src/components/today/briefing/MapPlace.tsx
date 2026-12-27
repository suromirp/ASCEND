// The place of the map in the Briefing: the search, the question where to start and the chosen loop.

import { routeStartText } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import type { ReactNode } from 'react';
import type { BriefingView } from '../../../engine/today/briefing/briefingModel';
import { climbStretch } from '../../../engine/route/planner/lineClimbs';
import { MIN_ASCENT_TARGET_M } from '../../../engine/route/planner/planInput';
import { easyAroundLine, proposalFacts, proposalNotes } from '../../../engine/route/planner/proposalText';
import { BriefingMark, LoopMark } from '../../route/LoopMark';
import { BRIEFING_MAP_HEIGHT, loopTitle } from '../../../engine/route/routeSheet';
import { Eyebrow } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { RouteMap } from '../../route/RouteMap';
import type { MapShare } from '../../route/mapShare';
import { RouteSearching } from '../../route/RouteSearching';
import { RunLoopButton } from '../../route/guide/RunLoopButton';
import { RouteInfo } from '../../route/RouteInfo';
import { AskStart, RouteFailure, RouteFirstQuestion, StartChips } from '../../route/RoutePanel';
import { PlaceAdviceLine } from '../../route/PlaceAdviceLine';
import { fellBackLine, loopFailures, splitLoopNotes, type AdviceLineView } from '../../../engine/route/placeAdviceUi';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { ROUTE_STYLE_NAME } from '../../../engine/route/sessionRoute';

// Opens the sheet "Route" with the full map and the long text.
const BIGGER = routeWayText.briefing.bigger;
const SEARCH_LOOP = routeWayText.briefing.search;
// Without a home place there is no dead end, but the way to choosing one on the weather page.
export const NO_PLACE_BRIEFING = routeWayText.briefing.noPlace;
export const CHOOSE_PLACE = routeWayText.briefing.choosePlace;

// `covered`: the advice line already says that the target was not reached. `showLoop` is off when the advice is
// indoors. Without `line` the layout without advice is used.
interface MapAdvice {
  line: AdviceLineView | undefined;
  onWhy: () => void;
  showLoop: boolean;
  covered: boolean;
  // Only in the Briefing, not in the route sheet.
  proposal?: ReactNode;
}

export function MapPlace({ view, model, searchOn, declined, onTap, onDecline, onBigger, onPlace, date, advice, noRun = false, share }: {
  view: BriefingView;
  model: RouteSearchModel;
  searchOn: boolean;
  declined: boolean;
  onTap: () => void;
  onDecline: () => void;
  onBigger: () => void;
  // No home place yet: the way to the weather page, where it is chosen.
  onPlace?: () => void;
  // The day of the training, for the lines beside the loop.
  date?: string;
  advice?: MapAdvice;
  // The Briefing's own main button already runs the route.
  noRun?: boolean;
  // One map with the screen behind "Groter" (route/mapShare.ts).
  share?: MapShare;
}) {
  const dim = { color: 'var(--color-ink-dim)' };
  const map = view.map;
  // Indoors there is no map; what to set on the machine is in the line below.
  if (map.kind !== 'route') return null;

  // Also without a loop you know what you are looking for.
  const targetLine = <p className="text-sm leading-snug" style={dim}>{routeWayText.briefing.training(map.line)}</p>;
  const searchRow = (
    <div className="flex flex-col items-start">
      {/* A choice of yours keeps its way back, also without a search. */}
      {advice?.proposal}
      {targetLine}
      <TextButton tone="dim" icon="verder" onClick={onTap}>{SEARCH_LOOP}</TextButton>
    </div>
  );
  const { stage } = model;
  if (stage === 'no-place') {
    return (
      <div className="flex flex-col items-start">
        {advice?.proposal}
        <p className="text-sm leading-snug" style={dim}>{NO_PLACE_BRIEFING}</p>
        {onPlace && <TextButton tone="dim" icon="verder" onClick={onPlace}>{CHOOSE_PLACE}</TextButton>}
      </div>
    );
  }
  // The first question comes only after "Zoek een lus": one tap is enough, and until then nothing leaves the phone.
  if (declined || !searchOn) return stage === 'reading' ? <div className="min-h-[44px]" /> : searchRow;
  if (stage === 'first-question') return <>{advice?.proposal}<RouteFirstQuestion model={model} onDecline={onDecline} /></>;
  // Without an advice line (a flat training, no start point, no map or height data) the screen falls back to the
  // chips with the start place. It is never empty and never falls back to home silently.
  const line = advice?.line;
  const lead = line && advice ? <><PlaceAdviceLine view={line} onWhy={advice.onWhy} extra={model.startLine || undefined} />{advice.proposal}</> : null;
  // Where the loop starts is chosen in the screen behind the map; here only a deviation says so.
  const startLine = model.startLine ? <p role="status" className="text-sm leading-snug" style={dim}>{model.startLine}</p> : null;
  // A fixed height while reading, so that nothing jumps when the line appears.
  if (stage === 'reading') return <div className="min-h-[44px]" />;
  if (stage === 'searching') {
    return (
      <div className="flex flex-col gap-2">
        {lead ?? <>{startLine}{advice?.proposal}</>}
        <RouteSearching key={model.searchKey} steps={model.steps} current={model.currentStep} limitLine={model.limitLine} limitMs={model.limitMs} height={BRIEFING_MAP_HEIGHT} />
        <div className="min-h-[64px]">{targetLine}</div>
      </div>
    );
  }
  // The own location failed: the question where the loop starts takes the place of the map, and nothing is searched
  // until it is answered.
  if (stage === 'ask') {
    return (
      <div className="flex flex-col gap-2">
        {lead ?? advice?.proposal}
        <StartChips model={model} />
        {startLine}
        <AskStart model={model} height={BRIEFING_MAP_HEIGHT} />
        {/* The map here is still, because a swipe scrolls the page; dragging and pinching work in the sheet. */}
        {model.askCenter && <div><TextButton tone="dim" icon="verder" onClick={onBigger} data-sheet-from="">{BIGGER}</TextButton></div>}
        {targetLine}
      </div>
    );
  }
  if (stage === 'offline' || stage === 'timeout') {
    return (
      <div className="flex flex-col gap-2">
        {advice?.proposal}
        <RouteFailure kind={stage} onRetry={model.retry} height={BRIEFING_MAP_HEIGHT} line={model.failLine} model={model} />
        {targetLine}
      </div>
    );
  }
  // The advice is indoors, so the loop is not here; "Anders kiezen" has it.
  if (advice && !advice.showLoop) return <div className="flex flex-col gap-2">{lead}</div>;
  return (
    <div className="flex flex-col gap-2">
      {lead ?? <>{startLine}{advice?.proposal}</>}
      <LoopPlace model={model} onBigger={onBigger} date={date} covered={advice?.covered ?? false} noRun={noRun} share={share} />
    </div>
  );
}

function LoopPlace({ model, onBigger, date, covered, noRun, share }: { model: RouteSearchModel; onBigger: () => void; date?: string; covered: boolean; noRun: boolean; share?: MapShare }) {
  const dim = { color: 'var(--color-ink-dim)' };
  // The target of the search, Langer and Korter included, as in the sheet "Route".
  const { plans, order, okStyles, picked, pickedOutcome, target } = model;
  if (!plans) return null;
  if (okStyles.length === 0) {
    return (
      <div className="flex flex-col items-start gap-1">
        {loopFailures(plans, order, target.ascentM < MIN_ASCENT_TARGET_M, target).map((f) => (
          <p key={f.style ?? 'search'} className="text-sm leading-snug" style={dim}>{f.style ? `${ROUTE_STYLE_NAME[f.style]}: ${f.text}` : f.text}</p>
        ))}
        <TextButton tone="dim" onClick={model.retry}>{routeWayText.briefing.retry}</TextButton>
      </div>
    );
  }
  const proposal = pickedOutcome?.ok ? pickedOutcome.proposal : undefined;
  const notes = proposal ? proposalNotes(proposal, target) : [];
  // When the first loop dropped out, the line says that this is another one.
  const fellBack = fellBackLine(order[0], picked, plans[order[0]].ok, ROUTE_STYLE_NAME);
  const around = proposal ? easyAroundLine(proposal, target) : undefined;
  const amber = proposal ? splitLoopNotes(proposal, target, notes, { covered }).amber : [];
  return (
    <div className="flex flex-col gap-2">
      {/* One sign: what the route misses, else that this is another kind of route. The screen behind the map has the
          way out, another place or another way. */}
      {amber[0] ? <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{amber[0]}</p> : fellBack ? <p className="text-sm leading-snug" style={dim}>{fellBack}</p> : null}
      {model.mapStartPoint && (
        // The still map: the chosen loop and the others, a tap on one of those chooses it. The map layers and the sources are behind the tap.
        <RouteMap
          routes={model.mapRoutes}
          chosen={picked}
          start={model.mapStartPoint}
          base={model.base}
          onChoose={model.setChosen}
          onStart={model.startOnMap}
          onNoMap={model.markNoMap}
          height={BRIEFING_MAP_HEIGHT}
          photo={model.photo}
          piece={proposal ? climbStretch(proposal) : undefined}
          onOpen={onBigger}
          share={share}
        />
      )}
      {proposal && picked && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{ROUTE_STYLE_NAME[picked]}</Eyebrow>
          <p className="text-sm tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{loopTitle(proposal, target, notes)} · {proposalFacts(proposal, target)}<LoopMark proposal={proposal} target={target} /><BriefingMark proposal={proposal} noMap={!!model.mapRetry} onNoMap={onBigger} /></p>
          {around && <p className="text-sm leading-snug" style={dim}>{around}</p>}
          {/* The first loop is there; the search still runs. */}
          {model.more && <p role="status" className="text-xs leading-snug" style={dim}>{routeStartText.stillSearching}</p>}
        </div>
      )}
      {proposal && !noRun && <RunLoopButton points={proposal.points} templateId={model.templateId} />}
      {date && proposal && <RouteInfo proposal={proposal} target={target} date={date} compact />}
      {/* A missing map of the area shows as an icon beside the distance; the explanation is in the sheet "Route". */}
    </div>
  );
}
