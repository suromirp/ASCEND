import type { RouteProposal, RouteTarget } from '../../models/route';
import { loopIsClean, loopMark } from '../../engine/route/routeSheet';
import { runTimeMark } from '../../engine/route/planner/proposalText';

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
