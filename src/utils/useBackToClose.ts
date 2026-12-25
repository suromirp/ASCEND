import { useEffect, useRef } from 'react';
import { openBackLayer } from './backLayers';

/**
 * While `active` is true the back button calls `close` instead of leaving the page. `canClose` may say no, for
 * example during an import; then the layer stays open. When the layer closes in another way its history step goes by
 * itself.
 */
export function useBackToClose(active: boolean, close: () => void, canClose?: () => boolean): void {
  // Always the latest functions, without registering the layer again at every render.
  const latest = useRef({ close, canClose });
  useEffect(() => {
    latest.current = { close, canClose };
  });

  useEffect(() => {
    if (!active) return;
    return openBackLayer({
      close: () => latest.current.close(),
      canClose: () => latest.current.canClose?.() ?? true,
    });
  }, [active]);
}
