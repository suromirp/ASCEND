// What the small height line of the route card opens, short and drawn first: the height profile and the surface band,
// where you can bail out, and at most a few lines about this loop. Then the climbing you can add elsewhere. It plans and
// stores nothing.

import { useEffect, useRef } from 'react';
import type { RouteProposal, RouteStyle } from '../../../models/route';
import { proposalNotes } from '../../../engine/route/planner/proposalText';
import { loopTitle } from '../../../engine/route/routeSheet';
import { detailsAround, splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { detailLines, trayFacts } from '../../../engine/route/startTray';
import { routeCues } from '../../../integrations/routeCues';
import { RunLoopButton } from '../guide/RunLoopButton';
import { LoopMark } from '../LoopMark';
import { RouteInfo } from '../RouteInfo';
import { RouteOutdoorPlus } from '../RouteClimbRows';
import type { ClimbPlace } from '../../../engine/route/startPlaces';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { GpxFallback } from './GpxFallback';

const dim = { color: 'var(--color-ink-dim)' };

// `proposal`: absent when there is no loop, and then only the climbing elsewhere shows. `offered`: the first place with
// a hill that has a tile on this screen; the plan with a hill is then about that place and nothing here says there is none.
export function RouteDetails({ model, proposal, date, style, offered, onTake, fileBelow = false }: { model: RouteSearchModel; proposal?: RouteProposal; date: string; style?: RouteStyle; offered?: ClimbPlace; onTake?: () => void;
  // The file already has its button under the main button.
  fileBelow?: boolean }) {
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
  const plus = (offered && model.plusAt?.(offered.key)) || model.plus;
  const round = proposal?.style === 'adventure';
  const said = detailsAround({ notice: proposal?.notice, notes, around: model.foundLines, round, offered: !!offered, plan: !!plus });
  const amber = split.amber.filter((n) => n !== shown && said.notes.includes(n));
  const plain = said.notes.filter((n) => !split.amber.includes(n) && !split.quiet.includes(n) && n !== shown);
  const lines = detailLines({ wind: model.other.windLine, map: model.mapLine, around: said.around, loop: [...split.quiet.filter((n) => said.notes.includes(n)), ...plain] });
  return (
    <div ref={box} className="flex flex-col gap-2 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)' }} data-route-details="">
      {proposal && (
        <>
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{loopTitle(proposal, target, notes)}<LoopMark proposal={proposal} target={target} /></p>
          {/* The line about the dark stands in the card itself. */}
          <RouteInfo proposal={proposal} target={target} date={date} noBack band flatLine={!round} />
        </>
      )}
      {amber.map((n) => <p key={n} className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{n}</p>)}
      {lines.map((n) => <p key={n} className="text-xs leading-snug" style={dim}>{n}</p>)}
      {plus && <RouteOutdoorPlus plus={plus} short />}
      {/* With a watch app the main way sends the route; the file itself comes straight from here, nothing sent. */}
      {proposal && model.sender && !fileBelow && <GpxFallback key={proposal.distanceM} points={proposal.points} style={style ?? 'simple'} distanceM={proposal.distanceM} date={date} hold={model.hold} onTake={onTake} />}
      {/* An app from before the cues: here it says where the new one is. */}
      {proposal && routeCues() === 'missing' && <RunLoopButton telling points={proposal.points} />}
    </div>
  );
}
