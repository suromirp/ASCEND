// The Route block of the Briefing with a saved route: the quiet map, the numbers, "Andere route"
// and "Route verwijderen". The loop needs no search or network; only the map tiles can be
// missing.

import { useState } from 'react';
import type { SessionRoute } from '../../models/sessionRoute';
import type { RouteTarget } from '../../models/route';
import type { MapBase, MapPhoto } from '../../engine/route/routeMap';
import { BRIEFING_MAP_HEIGHT } from '../../engine/route/routeSheet';
import { footStartLine } from '../../engine/route/planner/proposalText';
import { ROUTE_STYLE_NAME, SAVED_ROUTE_TEXT, sessionRouteFacts } from '../../engine/route/sessionRoute';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { RouteMap } from './RouteMap';
import { RunLoopButton } from './guide/RunLoopButton';
import { SheetHeader } from '../core/SheetHeader';
import { TextButton } from '../core/TextButton';
import { Card, Eyebrow, SheetGrip } from '../core/ui';


// A tap on the Briefing map shows just the loop, large; "Start hier" belongs to searching.
const NO_START_HERE = 'Kies Andere route om ergens anders te beginnen.';

export function SavedRouteBlock({ route, target, title, base, photo, onOther, onRemove, noRun = false }: {
  // The screen's own main button already runs the route.
  noRun?: boolean;
  route: SessionRoute;
  // What the training asks of a loop, for the words about the climb.
  target?: RouteTarget;
  // The name of the training, for the header of the large map.
  title: string;
  base: MapBase;
  photo: MapPhoto;
  onOther: () => void;
  onRemove: () => Promise<boolean>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState(false);
  const mapRoutes = [{ style: route.style, points: route.points }];

  async function remove() {
    setBusy(true);
    setFailed(false);
    const ok = await onRemove();
    setBusy(false);
    if (!ok) {
      setFailed(true);
      setAsking(false);
    }
  }

  return (
    <div className="flex flex-col gap-2" data-saved-route="">
      <RouteMap
        routes={mapRoutes}
        chosen={route.style}
        start={route.points[0]}
        base={base}
        photo={photo}
        onChoose={() => undefined}
        onStart={async () => ({ ok: false, line: NO_START_HERE })}
        height={BRIEFING_MAP_HEIGHT}
        onOpen={() => setBig(true)}
      />
      <div className="min-h-[44px]">
        <Eyebrow tone="var(--color-ink-dim)">{ROUTE_STYLE_NAME[route.style]}</Eyebrow>
        <p className="text-sm tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{sessionRouteFacts(route, target)}</p>
        {/* Where the loop starts and how you get there, as for a new loop. */}
        {footStartLine(route) && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{footStartLine(route)}</p>}
      </div>
      {!noRun && <RunLoopButton points={route.points} />}
      {asking ? (
        <div className="flex flex-col items-start">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{SAVED_ROUTE_TEXT.ask}</p>
          <div className="flex gap-4">
            <TextButton tone="danger" disabled={busy} onClick={() => void remove()}>{SAVED_ROUTE_TEXT.confirm}</TextButton>
            <TextButton tone="dim" disabled={busy} onClick={() => setAsking(false)}>Annuleren</TextButton>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-4">
          <TextButton tone="dim" icon="verder" onClick={onOther}>{SAVED_ROUTE_TEXT.other}</TextButton>
          <TextButton tone="danger" onClick={() => setAsking(true)}>{SAVED_ROUTE_TEXT.remove}</TextButton>
        </div>
      )}
      {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{SAVED_ROUTE_TEXT.removeFailed}</p>}
      {big && <SavedRouteMapSheet route={route} target={target} title={title} base={base} photo={photo} onClose={() => setBig(false)} />}
    </div>
  );
}

// The loop on the full map: drag and pinch, without search buttons.
function SavedRouteMapSheet({ route, target, title, base, photo, onClose }: { route: SessionRoute; target?: RouteTarget; title: string; base: MapBase; photo: MapPhoto; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex min-h-full flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={title} title="Je route" onClose={requestClose} /></div>
            <RouteMap
              routes={[{ style: route.style, points: route.points }]}
              chosen={route.style}
              start={route.points[0]}
              base={base}
              photo={photo}
              onChoose={() => undefined}
              onStart={async () => ({ ok: false, line: NO_START_HERE })}
              full
            />
            <p className="text-sm tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{sessionRouteFacts(route, target)}</p>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
