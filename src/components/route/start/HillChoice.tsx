// A route over the hill you start at: how much of the climb fits in your time, as one bar, and the two routes to choose
// from. What stands there is decided in engine/route/hillChoice.ts.

import type { HillKind, RouteProposal, RouteTarget } from '../../../models/route';
import { hillLimit, type HillChoiceRow } from '../../../engine/route/hillChoice';
import { formatNumberNL } from '../../../utils/number';
import { routeStartText as text } from '../../../text/routeStart';
import { Tile } from './ClimbChoice';

const metres = (m: number) => formatNumberNL(m, 0);

// Filled to the climb of this route, a mark at the most that fits, the whole bar is what the training asks.
export function HillBar({ proposal, target }: { proposal: RouteProposal; target: RouteTarget }) {
  const limit = hillLimit(proposal, target);
  if (!limit) return null;
  const share = (m: number) => `${Math.min(100, (m / limit.asked) * 100)}%`;
  return (
    <div className="flex flex-col gap-1" data-hill-bar="">
      <div aria-hidden className="relative h-1.5 rounded-full" style={{ background: 'var(--color-card-border)' }}>
        <div className="h-full rounded-full" style={{ width: share(limit.now), background: 'var(--color-ink)' }} />
        <div className="absolute -top-0.5 h-2.5 w-0.5 rounded-full" style={{ left: share(limit.most), background: 'var(--color-ink-dim)' }} />
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 text-xs leading-tight tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
        <span>{text.hillMost(String(limit.minutes), metres(limit.most))}</span>
        <span className="whitespace-nowrap">{text.hillAsked(metres(limit.asked))}</span>
      </p>
    </div>
  );
}

export function HillChoiceTiles({ rows, onPick }: { rows: readonly HillChoiceRow[]; onPick: (kind: HillKind) => void }) {
  if (rows.length === 0) return null;
  return (
    <div role="group" aria-label={text.hillKind} className="grid grid-cols-2 gap-2">
      {rows.map((r) => (
        <Tile key={r.kind} title={text.hillKinds[r.kind]} chosen={r.picked} onClick={() => onPick(r.kind)}>{text.climbTimes(r.times, metres(r.ascentM))}</Tile>
      ))}
    </div>
  );
}
