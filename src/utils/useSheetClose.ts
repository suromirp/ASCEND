import { useCallback, useEffect, useRef, useState } from 'react';
import { useBackToClose } from './useBackToClose';
import { attachSheetDrag } from './sheetDragDom';
import { startSheetGrow, type SheetGrow } from './sheetGrowDom';

/**
 * A sheet is mounted only while it is open, so it must play its own exit: `requestClose` starts the animation and
 * calls `onClose` when it is done. The back button does the same; `canClose` keeps a busy sheet open.
 * `sheetRef` goes on the panel: it lets you drag the sheet down, and lets it grow out of the row it came from
 * (utils/sheetGrowDom.ts). A sheet that must not close by dragging leaves it off and is named in
 * components/core/sheetDrag.scan.test.ts.
 * `onLeave` fires before the exit animation: from then on nobody reads the sheet, so a late "saving failed" must go
 * to the notice at the top (`reportIfGone`).
 */
export function useSheetClose(onClose: () => void, durationMs = 200, canClose?: () => boolean, onLeave?: () => void) {
  const [closing, setClosing] = useState(false);
  // A tap and the back button in the same frame must not close it twice.
  const closingRef = useRef(false);
  const grow = useRef<SheetGrow | null>(null);

  function requestClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    onLeave?.();
    const shrink = grow.current?.close() ?? 0;
    setClosing(true);
    setTimeout(onClose, shrink ? Math.max(durationMs, shrink + 10) : durationMs);
  }

  useBackToClose(true, requestClose, canClose);

  // The gesture always reads the latest functions.
  const latest = useRef({ requestClose, canClose });
  useEffect(() => {
    latest.current = { requestClose, canClose };
  });
  const detach = useRef<(() => void) | null>(null);
  const sheetRef = useCallback((node: HTMLElement | null) => {
    detach.current?.();
    grow.current?.dispose();
    grow.current = node ? startSheetGrow(node) : null;
    detach.current = node
      ? attachSheetDrag(node, {
          requestClose: () => latest.current.requestClose(),
          canClose: () => latest.current.canClose?.() ?? true,
          isClosing: () => closingRef.current,
        })
      : null;
  }, []);

  return { closing, requestClose, sheetRef };
}
