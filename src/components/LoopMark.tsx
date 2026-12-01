import type { RouteProposal, RouteTarget } from '../models/route';
import { loopMark } from '../engine/routeSheet';

// Het ene getal bij een Rondje, naast de afstand: "6% dubbel" of "+0,8 km". Amber, geen zin (besluit 2026-12-01-echte-lus.md).
export function LoopMark({ proposal, target }: { proposal: RouteProposal; target: RouteTarget }) {
  const mark = loopMark(proposal, target);
  if (!mark) return null;
  return (
    <>
      {' · '}
      <span className="tabular-nums" style={{ color: 'var(--color-warning)' }}>{mark.text}</span>
    </>
  );
}

