// Behind the "i" on the map: where the map, the route and the heights come from, their licences, and what a new search
// sends.

import { MAPTERHORN_ATTRIBUTION } from '../../../integrations/elevationTiles';
import { OSM_COPYRIGHT } from '../../../integrations/overpass';
import { otherLoopSourcesLine } from '../../../engine/route/routeOtherLoop';
import { routeStartText as text } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { Card, SheetGrip } from '../../core/ui';
import type { RouteSearchModel } from '../search/routeSearchModel';

const dim = { color: 'var(--color-ink-dim)' };

export function SourcesSheet({ model, onClose }: { model: RouteSearchModel; onClose: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const link = 'inline-flex min-h-[44px] items-center text-sm underline underline-offset-2';
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[90vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-2 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),32px)]">
            <div className="-mt-2"><SheetHeader eyebrow={model.sources.join(routeWayText.panel.and) || 'OpenStreetMap'} title={text.sourcesTitle} onClose={requestClose} /></div>
            <p className="text-sm leading-snug" style={dim}>{routeWayText.panel.osm(model.sources.join(routeWayText.panel.and), !!model.heightFromTiles)}</p>
            <p className="text-sm leading-snug" style={dim}>{otherLoopSourcesLine(model.other.startKind)}</p>
            <div className="flex flex-wrap gap-x-4">
              <a href={OSM_COPYRIGHT} target="_blank" rel="noopener noreferrer" className={link} style={dim}>{routeWayText.panel.licence}</a>
              {model.heightFromTiles && <a href={MAPTERHORN_ATTRIBUTION} target="_blank" rel="noopener noreferrer" className={link} style={dim}>© Mapterhorn</a>}
            </div>
          </Card>
        </div>
      </div>
    </Portal>
  );
}
