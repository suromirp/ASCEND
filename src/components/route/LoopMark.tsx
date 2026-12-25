import type { RouteProposal, RouteTarget } from '../../models/route';
import { loopIsClean, loopMark } from '../../engine/route/routeSheet';
import { runTimeMark } from '../../engine/route/planner/proposalText';
import { bailMark, bailPoint } from '../../engine/route/routeInfo';
import { Icon } from '../core/icons';

// The one number next to the distance of a "Rondje": "6% dubbel" or "+0,8 km", no sentence. Amber only when it asks your
// attention: a loop that repeats no more than your setting allows is simply a good loop.
export function LoopMark({ proposal, target }: { proposal: RouteProposal; target: RouteTarget }) {
  const mark = loopMark(proposal, target);
  if (!mark) return null;
  const fine = mark.kind === 'repeat' && loopIsClean(proposal, target);
  return (
    <>
      {' · '}
      <span className="whitespace-nowrap tabular-nums" style={fine ? undefined : { color: 'var(--color-warning)' }}>{mark.text}</span>
    </>
  );
}

// The same for a run on time, in a row to choose from: "20 min langer". Elsewhere a sentence says it.
export function RunTimeMark({ proposal, target }: { proposal: RouteProposal; target: RouteTarget }) {
  const text = runTimeMark(proposal, target);
  return text ? <>{' · '}<span className="whitespace-nowrap tabular-nums" style={{ color: 'var(--color-warning)' }}>{text}</span></> : null;
}

// On the Briefing map at most one mark next to the distance: "Zonder kaart" (ice blue, a tap
// opens the Route sheet with the explanation and "Opnieuw"), otherwise the bail point as a small
// ring like the one on the map with the straight-line distance back. The ring is the legend.
export function BriefingMark({ proposal, noMap, onNoMap }: { proposal: RouteProposal; noMap: boolean; onNoMap: () => void }) {
  if (noMap) {
    return (
      <button type="button" onClick={onNoMap} aria-label="Zonder kaart" data-sheet-from="" className="-my-3 ml-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center align-middle" style={{ color: 'var(--color-status)' }}>
        <Icon name="zonderKaart" size={18} />
      </button>
    );
  }
  const bail = bailMark(bailPoint(proposal));
  if (!bail) return null;
  return (
    <>
      {' · '}
      <span className="inline-flex items-center whitespace-nowrap align-middle tabular-nums" aria-label={`Afhaken: ${bail} hemelsbreed terug`} title={`Afhaken: ${bail} hemelsbreed terug`}>
        <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full" style={{ border: '2px solid var(--color-ink)', background: 'var(--color-bg)' }} />
        {bail}
      </span>
    </>
  );
}
