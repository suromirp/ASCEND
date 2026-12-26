// What the small height line of the route card opens: the height profile, the surface and the bail point as drawn
// before, what there is to say about this loop, and the climbing you can add elsewhere. It plans and stores nothing.

import { useEffect, useRef } from 'react';
import type { RouteProposal } from '../../../models/route';
import { proposalNotes } from '../../../engine/route/planner/proposalText';
import { loopTitle } from '../../../engine/route/routeSheet';
import { splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { trayFacts } from '../../../engine/route/startTray';
import { routeCues } from '../../../integrations/routeCues';
import { RunLoopButton } from '../guide/RunLoopButton';
import { LoopMark } from '../LoopMark';
import { RouteInfo } from '../RouteInfo';
import { RouteOutdoorPlus } from '../RouteClimbRows';
import type { RouteSearchModel } from '../search/routeSearchModel';

const dim = { color: 'var(--color-ink-dim)' };

// `proposal`: absent when there is no loop, and then only the climbing elsewhere shows.
export function RouteDetails({ model, proposal, date }: { model: RouteSearchModel; proposal?: RouteProposal; date: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  const { target } = model;
  const notes = proposal ? proposalNotes(proposal, target) : [];
  // The warning the card already shows is not said again.
  const facts = proposal ? trayFacts(proposal, target) : undefined;
  const shown = proposal ? splitLoopNotes(proposal, target, notes, { covered: facts?.off !== undefined || !!facts?.climb?.short }).amber[0] : undefined;
  // Amber here only for the road: a missed goal already stands in amber in the numbers, so its sentence is plain.
  const split = proposal ? splitLoopNotes(proposal, target, notes, { covered: true }) : { amber: [], quiet: [] };
  const amber = split.amber.filter((n) => n !== shown);
  const plain = notes.filter((n) => !split.amber.includes(n) && !split.quiet.includes(n) && n !== shown);
  const lines = [...split.quiet, ...plain, model.other.windLine, ...model.foundLines, model.mapLine].filter(Boolean);
  return (
    <div ref={box} className="flex flex-col gap-2 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }} data-route-details="">
      {proposal && (
        <>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{loopTitle(proposal, target, notes)}<LoopMark proposal={proposal} target={target} /></p>
          {/* The line about the dark stands in the card itself. */}
          <RouteInfo proposal={proposal} target={target} date={date} noBack />
        </>
      )}
      {amber.map((n) => <p key={n} className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{n}</p>)}
      {lines.map((n) => <p key={n} className="text-xs leading-snug" style={dim}>{n}</p>)}
      {model.plus && <RouteOutdoorPlus plus={model.plus} />}
      {/* An app from before the cues: here it says where the new one is. */}
      {proposal && routeCues() === 'missing' && <RunLoopButton telling points={proposal.points} />}
    </div>
  );
}
