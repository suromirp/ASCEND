// A route that is kept with the training, in the panel of the start screen: its numbers, "Andere route" and "Route
// verwijderen" (which asks first). The map of it is the map of the screen.

import { useState } from 'react';
import type { RouteTarget } from '../../../models/route';
import type { SessionRoute } from '../../../models/sessionRoute';
import { footStartLine } from '../../../engine/route/planner/proposalText';
import { routeKindName, SAVED_ROUTE_TEXT } from '../../../engine/route/sessionRoute';
import { TextButton } from '../../core/TextButton';
import { Eyebrow } from '../../core/ui';
import { routeWayText } from '../../../text/routeWay';
import { routeStartText as text } from '../../../text/routeStart';
import { useBackLine } from '../useBackLine';
import { Facts, HillProfile } from './RouteBlock';

const dim = { color: 'var(--color-ink-dim)' };

export interface KeptUi {
  route: SessionRoute;
  // "Andere route" was tapped: a search runs or its answer shows, and the kept route stays until another is kept.
  changing: boolean;
  onOther: () => void;
  // Back to the kept route.
  onStay: () => void;
  onRemove: () => Promise<boolean>;
}

// `onRemove` here also closes the screen when it worked (RouteStartScreen.tsx).
export function KeptBlock({ route, target, date, onOther, onRemove, rhythm }: { route: SessionRoute; target: RouteTarget; date: string; onOther: () => void; onRemove: () => Promise<boolean>; rhythm?: string }) {
  const dark = useBackLine(route, target, date);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function remove() {
    setBusy(true);
    setFailed(false);
    const ok = await onRemove();
    if (ok) return;
    setBusy(false);
    setFailed(true);
    setAsking(false);
  }
  const foot = footStartLine(route);
  return (
    <div className="flex flex-col gap-2" data-saved-route="">
      <div className="flex flex-col gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
        <Eyebrow tone="var(--color-ink-dim)">{routeKindName(route)}</Eyebrow>
        <Facts proposal={route} target={target} calm />
        {route.hill && <HillProfile proposal={route} />}
        {rhythm && <p className="text-sm leading-snug" style={dim}>{rhythm}</p>}
        {route.repeats && route.repeats > 1 ? <p className="text-sm leading-snug" style={dim}>{route.hill ? `${text.hillKinds[route.hill.kind]}, ${routeWayText.upTimes(route.repeats)}` : text.repeats(route.repeats)}</p> : null}
        {/* Where the loop starts and how you get there, as for a new loop. */}
        {dark && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{dark}</p>}
        {foot && <p className="text-sm leading-snug" style={dim}>{foot}</p>}
      </div>
      {asking ? (
        <div className="flex flex-col items-start">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{SAVED_ROUTE_TEXT.ask}</p>
          <div className="flex gap-4">
            <TextButton tone="danger" disabled={busy} onClick={() => void remove()}>{SAVED_ROUTE_TEXT.confirm}</TextButton>
            <TextButton tone="dim" disabled={busy} onClick={() => setAsking(false)}>{text.cancel}</TextButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-between gap-x-4">
          <TextButton tone="ink" icon="verder" onClick={onOther}>{SAVED_ROUTE_TEXT.other}</TextButton>
          <TextButton tone="danger" onClick={() => setAsking(true)}>{SAVED_ROUTE_TEXT.remove}</TextButton>
        </div>
      )}
      {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{SAVED_ROUTE_TEXT.removeFailed}</p>}
    </div>
  );
}

// Under the panel while another route is looked for: one line and one button back to the kept one.
export function KeptStays({ line, onStay }: { line: string; onStay: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p role="status" className="min-w-0 text-xs leading-snug" style={dim}>{line}</p>
      <TextButton tone="dim" className="shrink-0" onClick={onStay}>{text.cancel}</TextButton>
    </div>
  );
}
