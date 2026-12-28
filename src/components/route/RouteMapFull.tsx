// The route map at full height with a back button, for looking and choosing a loop; adjusting
// happens in the sheet. It shares useRouteSearch, so a loop chosen here applies everywhere. Only
// here may the phone lie flat (deviceShell.freeRotation).

import { useFreeRotation } from '../forge/session/useFreeRotation';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { Icon } from '../core/icons';
import { Eyebrow } from '../core/ui';
import { RouteMap } from './RouteMap';
import type { RouteSearchModel } from './search/routeSearchModel';
import type { RoutePoint } from '../../models/route';

export function RouteMapFull({ model, piece, onClose }: { model: RouteSearchModel; piece?: RoutePoint[]; onClose: () => void }) {
  // No sheetRef: a map is dragged, so this screen does not close on a swipe down. The back
  // button works.
  const { closing, requestClose } = useSheetClose(onClose);
  useFreeRotation();
  const start = model.mapStartPoint;
  // Your position failed: the map without a loop, with only a centre; a tap sets the ring.
  const askCenter = model.stage === 'ask' ? model.askCenter : undefined;
  return (
    <Portal>
      <div
        role="dialog"
        aria-label="Hele kaart: de kaart met je route"
        className={`fixed inset-0 z-[60] flex flex-col bg-bg ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        // In landscape the notch or rounded corner is left or right, so the map keeps clear of
        // it.
        style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'max(var(--edge-bottom), 8px)', paddingLeft: 'max(env(safe-area-inset-left, 0px), 8px)', paddingRight: 'max(env(safe-area-inset-right, 0px), 8px)' }}
      >
        <div className="flex h-11 shrink-0 items-center">
          <button type="button" onClick={requestClose} aria-label="Terug" className="flex h-11 min-w-[44px] items-center gap-1 pr-2 text-sm font-medium" style={{ color: 'var(--color-ink)' }}>
            <Icon name="terug" size={20} />
            Terug
          </button>
          <div className="min-w-0 flex-1 truncate text-right"><Eyebrow tone="var(--color-ink-dim)">Route voorstellen</Eyebrow></div>
        </div>
        <div className="min-h-0 flex-1">
          {/* During a new search the large map stays open with one line. */}
          {!askCenter && (!start || model.stage !== 'plans') && <p role="status" className="py-2 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{model.stage === 'searching' ? 'Routes zoeken…' : 'Er is nu geen route om te tonen.'}</p>}
          {askCenter && (
            <RouteMap
              full
              routes={[]}
              chosen={undefined}
              center={askCenter.kind === 'overview' ? undefined : askCenter.point}
              base={model.base}
              onChoose={() => undefined}
              onStart={model.startOnMap}
              onNoMap={model.markNoMap}
              photo={model.photo}
              onPhoto={model.setPhoto}
              me={model.mePoint}
              tapped={model.tapPoint}
              hasHome={model.hasHome}
              onMakeHome={model.makeHome}
            />
          )}
          {start && model.stage === 'plans' && (
            <RouteMap
              full
              routes={model.mapRoutes}
              chosen={model.picked}
              start={start}
              base={model.base}
              onChoose={model.setChosen}
              onStart={model.startOnMap}
              onNoMap={model.markNoMap}
              photo={model.photo}
              onPhoto={model.setPhoto}
              me={model.mePoint}
              tapped={model.tapPoint}
              hasHome={model.hasHome}
              onMakeHome={model.makeHome}
              keepName={model.keepName}
              onKeep={model.keepPlace}
              piece={piece}
              {...(model.other.choosing ? { viaPick: { onApply: (point: RoutePoint) => { model.other.applyVia(point); onClose(); }, onCancel: () => { model.other.cancelVia(); onClose(); } } } : {})}
            />
          )}
        </div>
      </div>
    </Portal>
  );
}
