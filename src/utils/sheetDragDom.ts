import { canStartInContent, dragIntent, sheetFollow, sheetRelease, velocityOf, type DragSample } from '../components/core/sheetDrag';

// Dragging a sheet down to close it. The sheet scrolls, so there is no `touch-action: none`: touchmove is not passive
// and only calls preventDefault for a gesture the sheet has taken over, which is decided at the start. The sheet
// follows with `translate`, apart from the `transform` of its animation, and closes through useSheetClose.

export interface SheetDragOptions {
  requestClose: () => void;
  canClose: () => boolean;
  isClosing: () => boolean;
}

const SNAP_MS = 200;
const FAST_CLOSE_MS = 160;
// A fast swipe shortens the exit, so the gesture does not slow down.
const FAST_VELOCITY = 1;

interface El {
  parentElement: El | null;
  scrollTop?: number;
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/** What drags or types itself never starts the gesture of the sheet. */
export function ownsGesture(el: El): boolean {
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (el.getAttribute?.('data-no-sheet-drag') != null) return true;
  const role = el.getAttribute?.('role');
  return role === 'slider' || role === 'spinbutton';
}

export function attachSheetDrag(panel: HTMLElement, options: SheetDragOptions): () => void {
  let state: 'idle' | 'pending' | 'ignored' | 'dragging' = 'idle';
  let startX = 0;
  let startY = 0;
  let baseY = 0;
  let dy = 0;
  let samples: DragSample[] = [];
  let snapTimer: ReturnType<typeof setTimeout> | undefined;

  const touchOf = (e: TouchEvent) => e.touches[0] ?? e.changedTouches[0];

  function clearSnap() {
    if (!snapTimer) return;
    clearTimeout(snapTimer);
    snapTimer = undefined;
    panel.classList.remove('sheet-snap');
    panel.style.removeProperty('translate');
  }

  function reset() {
    state = 'idle';
    dy = 0;
    samples = [];
  }

  function onStart(e: TouchEvent) {
    if (e.touches.length !== 1 || options.isClosing() || !options.canClose()) {
      // A second finger, or a sheet that may not close: the running gesture is broken off.
      if (state === 'dragging') snapBack();
      state = 'ignored';
      return;
    }
    const target = e.target as unknown as El | null;
    // The whole chain up to the panel: inputs and sliders keep their gesture, and every scrolling ancestor must be at
    // its top.
    const chain: { scrollTop: number }[] = [];
    let owns = false;
    for (let el: El | null = target; el; el = el.parentElement) {
      if (ownsGesture(el)) owns = true;
      chain.push({ scrollTop: el.scrollTop ?? 0 });
      if (el === (panel as unknown as El)) break;
    }
    clearSnap();
    const t = touchOf(e);
    startX = t.clientX;
    startY = t.clientY;
    samples = [{ t: e.timeStamp, y: t.clientY }];
    dy = 0;
    state = owns || !canStartInContent(chain) ? 'ignored' : 'pending';
  }

  function onMove(e: TouchEvent) {
    if (state === 'idle' || state === 'ignored') return;
    if (e.touches.length !== 1) {
      if (state === 'dragging') snapBack();
      state = 'ignored';
      return;
    }
    const t = touchOf(e);
    const moveX = t.clientX - startX;
    const moveY = t.clientY - startY;
    if (state === 'pending') {
      if (Math.abs(moveX) < 8 && Math.abs(moveY) < 8) return;
      if (!dragIntent(moveX, moveY)) {
        // Up or sideways: the content keeps the gesture.
        state = 'ignored';
        return;
      }
      state = 'dragging';
      // Follow from the moment the sheet takes over, without a jump.
      baseY = t.clientY;
      clearSnap();
    }
    if (e.cancelable) e.preventDefault();
    dy = sheetFollow(t.clientY - baseY);
    samples.push({ t: e.timeStamp, y: t.clientY });
    if (samples.length > 8) samples.shift();
    panel.style.translate = `0 ${dy}px`;
  }

  function snapBack() {
    state = 'idle';
    if (dy <= 0) {
      panel.style.removeProperty('translate');
      reset();
      return;
    }
    panel.classList.add('sheet-snap');
    panel.style.translate = '0 0';
    snapTimer = setTimeout(() => {
      snapTimer = undefined;
      panel.classList.remove('sheet-snap');
      panel.style.removeProperty('translate');
    }, SNAP_MS + 20);
    reset();
  }

  function onEnd() {
    if (state !== 'dragging') {
      reset();
      return;
    }
    const velocity = velocityOf(samples);
    const height = panel.getBoundingClientRect().height;
    const verdict = options.canClose() ? sheetRelease({ dy, velocity, height }) : 'back';
    if (verdict === 'close') {
      // The translate stays: the exit runs over it from where your finger was.
      if (velocity > FAST_VELOCITY) panel.style.animationDuration = `${FAST_CLOSE_MS}ms`;
      reset();
      options.requestClose();
    } else {
      snapBack();
    }
  }

  function onCancel() {
    if (state === 'dragging') snapBack();
    else reset();
  }

  panel.addEventListener('touchstart', onStart, { passive: true });
  panel.addEventListener('touchmove', onMove, { passive: false });
  panel.addEventListener('touchend', onEnd, { passive: true });
  panel.addEventListener('touchcancel', onCancel, { passive: true });
  return () => {
    clearSnap();
    panel.removeEventListener('touchstart', onStart);
    panel.removeEventListener('touchmove', onMove);
    panel.removeEventListener('touchend', onEnd);
    panel.removeEventListener('touchcancel', onCancel);
  };
}
