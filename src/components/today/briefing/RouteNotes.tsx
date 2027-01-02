// What there is to say about the route on the map of the Briefing, under the numbers: a warning, that it is another kind
// of route than asked, or that a better one came.

import type { SessionRoute } from '../../../models/sessionRoute';
import type { RouteProposal } from '../../../models/route';
import { easyAroundLine, proposalNotes } from '../../../engine/route/planner/proposalText';
import { bailMark, bailPoint } from '../../../engine/route/routeInfo';
import { fellBackLine, splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { ROUTE_STYLE_NAME } from '../../../engine/route/sessionRoute';
import { trayFacts } from '../../../engine/route/startTray';
import { briefingText as text } from '../../../text/briefing';
import { routeStartText } from '../../../text/routeStart';
import { TextButton } from '../../core/TextButton';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { useBackLine } from '../../route/useBackLine';

const dim = { color: 'var(--color-ink-dim)' };
const amber = { color: 'var(--color-warning)' };
const LINE = 'px-1 text-sm leading-snug';

function Ask({ line, label, onTap, disabled, tone }: { line: string; label: string; onTap: () => void; disabled?: boolean; tone: typeof dim }) {
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <p role="status" className="min-w-0 text-sm leading-snug" style={tone}>{line}</p>
      <TextButton tone="ink" disabled={disabled} onClick={onTap}>{label}</TextButton>
    </div>
  );
}

/** `kept`: a route you saved with the training; then only the safety line is left. `covered`: the advice above already says that the climb is missed. `asks`: the search is done, so a line with a button no longer moves. */
export function RouteNotes({ model, route, kept, date, covered, asks }: { model: RouteSearchModel; route: RouteProposal | SessionRoute; kept: boolean; date: string; covered: boolean; asks: boolean }) {
  const { target, picked, plans, order } = model;
  const dark = useBackLine(route, kept ? model.trainingTarget : target, date);
  const proposal = !kept && model.pickedOutcome?.ok ? model.pickedOutcome.proposal : undefined;
  if (!proposal || !picked || !plans) return dark ? <p className={LINE} style={amber}>{dark}</p> : null;
  // The numbers above say in amber what the route misses in minutes and metres.
  const facts = trayFacts(proposal, target);
  const [warning] = splitLoopNotes(proposal, target, proposalNotes(proposal, target), { covered: covered || facts.off !== undefined || !!facts.climb?.short }).amber;
  // The ring on the map: where turning back is the shortest.
  const bail = bailMark(bailPoint(proposal));
  const quiet = [
    bail && text.bail(bail),
    fellBackLine(order[0], picked, plans[order[0]].ok, ROUTE_STYLE_NAME),
    easyAroundLine(proposal, target),
  ].filter((line): line is string => !!line);
  return (
    <>
      {warning && <p className={LINE} style={amber}>{warning}</p>}
      {dark && <p className={LINE} style={amber}>{dark}</p>}
      {asks && model.mapRetry && <Ask line={model.mapRetry.line} label={routeStartText.again} onTap={model.mapRetry.run} disabled={model.mapRetry.busy} tone={model.mapRetry.calm ? dim : amber} />}
      {asks && model.takeBetter && <Ask line={routeStartText.better} label={routeStartText.see} onTap={model.takeBetter} tone={{ color: 'var(--color-ink)' }} />}
      {quiet.map((line) => <p key={line} role="status" className={LINE} style={dim}>{line}</p>)}
    </>
  );
}
