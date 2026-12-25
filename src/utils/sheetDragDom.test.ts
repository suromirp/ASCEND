import { describe, expect, it, vi } from 'vitest';
import { attachSheetDrag, ownsGesture } from './sheetDragDom';

// A made-up panel with just enough DOM for the gesture.
type Handler = (e: unknown) => void;
function fakePanel(height = 400) {
  const handlers = new Map<string, Handler>();
  const classes = new Set<string>();
  const style: Record<string, unknown> = {
    translate: '',
    animationDuration: '',
    removeProperty(k: string) {
      style[k] = '';
    },
  };
  const panel = {
    parentElement: null as unknown,
    scrollTop: 0,
    style,
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) },
    getBoundingClientRect: () => ({ height }),
    addEventListener: (type: string, h: Handler) => handlers.set(type, h),
    removeEventListener: (type: string) => handlers.delete(type),
  };
  return { panel, handlers, classes };
}
const touch = (y: number, x = 0) => ({ clientX: x, clientY: y });
const ev = (target: unknown, y: number, t: number, x = 0, touches = 1) => ({
  target,
  timeStamp: t,
  cancelable: true,
  preventDefault: vi.fn(),
  touches: Array.from({ length: touches }, () => touch(y, x)),
  changedTouches: [touch(y, x)],
});

function setup(opts: { canClose?: boolean; height?: number } = {}) {
  const f = fakePanel(opts.height);
  const requestClose = vi.fn();
  let canClose = opts.canClose ?? true;
  const detach = attachSheetDrag(f.panel as unknown as HTMLElement, { requestClose, canClose: () => canClose, isClosing: () => false });
  const fire = (type: string, e: unknown) => f.handlers.get(type)!(e);
  return { ...f, requestClose, fire, detach, setCanClose: (v: boolean) => { canClose = v; } };
}

describe('attachSheetDrag', () => {
  it('follows your finger down, 1 to 1 from the takeover, and closes past 30 percent', () => {
    const s = setup({ height: 400 });
    s.fire('touchstart', ev(s.panel, 100, 0));
    const move = ev(s.panel, 112, 20);
    s.fire('touchmove', move);
    expect(move.preventDefault).toHaveBeenCalled();
    s.fire('touchmove', ev(s.panel, 262, 200));
    expect(s.panel.style.translate).toBe('0 150px');
    s.fire('touchend', ev(s.panel, 262, 210));
    expect(s.requestClose).toHaveBeenCalledTimes(1);
    expect(s.panel.style.translate).toBe('0 150px');
  });

  it('springs back under the threshold and does not close', () => {
    const s = setup({ height: 400 });
    s.fire('touchstart', ev(s.panel, 100, 0));
    s.fire('touchmove', ev(s.panel, 110, 100));
    s.fire('touchmove', ev(s.panel, 150, 600));
    s.fire('touchend', ev(s.panel, 150, 700));
    expect(s.requestClose).not.toHaveBeenCalled();
    expect(s.classes.has('sheet-snap')).toBe(true);
    expect(s.panel.style.translate).toBe('0 0');
  });

  it('content that is scrolled simply scrolls', () => {
    const s = setup();
    const inner = { parentElement: s.panel, scrollTop: 1 };
    s.fire('touchstart', ev(inner, 100, 0));
    const move = ev(inner, 200, 50);
    s.fire('touchmove', move);
    expect(move.preventDefault).not.toHaveBeenCalled();
    s.fire('touchend', ev(inner, 200, 60));
    expect(s.requestClose).not.toHaveBeenCalled();
  });

  it('if the finger starts upwards, the sheet does not take over anymore', () => {
    const s = setup();
    s.fire('touchstart', ev(s.panel, 300, 0));
    s.fire('touchmove', ev(s.panel, 280, 20));
    const down = ev(s.panel, 380, 60);
    s.fire('touchmove', down);
    expect(down.preventDefault).not.toHaveBeenCalled();
  });

  it('a horizontal gesture stays with the content', () => {
    const s = setup();
    s.fire('touchstart', ev(s.panel, 100, 0));
    const move = ev(s.panel, 112, 20, 60);
    s.fire('touchmove', move);
    expect(move.preventDefault).not.toHaveBeenCalled();
  });

  it('text fields, sliders and data-no-sheet-drag never start a gesture', () => {
    const s = setup();
    for (const el of [
      { parentElement: s.panel, tagName: 'INPUT' },
      { parentElement: s.panel, tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'slider' : null) },
      { parentElement: s.panel, tagName: 'DIV', getAttribute: (n: string) => (n === 'data-no-sheet-drag' ? '' : null) },
    ]) {
      s.fire('touchstart', ev(el, 100, 0));
      const move = ev(el, 220, 50);
      s.fire('touchmove', move);
      expect(move.preventDefault).not.toHaveBeenCalled();
    }
    expect(ownsGesture({ parentElement: null, tagName: 'DIV' })).toBe(false);
  });

  it('picks up nothing if the sheet may not close', () => {
    const s = setup({ canClose: false });
    s.fire('touchstart', ev(s.panel, 100, 0));
    const move = ev(s.panel, 300, 50);
    s.fire('touchmove', move);
    expect(move.preventDefault).not.toHaveBeenCalled();
    expect(s.panel.style.translate).toBe('');
  });

  it('a gesture that may no longer close halfway springs back', () => {
    const s = setup({ height: 400 });
    s.fire('touchstart', ev(s.panel, 100, 0));
    s.fire('touchmove', ev(s.panel, 110, 20));
    s.fire('touchmove', ev(s.panel, 400, 100));
    s.setCanClose(false);
    s.fire('touchend', ev(s.panel, 400, 110));
    expect(s.requestClose).not.toHaveBeenCalled();
    expect(s.panel.style.translate).toBe('0 0');
  });

  it('touchcancel springs back like a swipe that is too short', () => {
    const s = setup();
    s.fire('touchstart', ev(s.panel, 100, 0));
    s.fire('touchmove', ev(s.panel, 110, 20));
    s.fire('touchmove', ev(s.panel, 160, 50));
    s.fire('touchcancel', ev(s.panel, 160, 60));
    expect(s.requestClose).not.toHaveBeenCalled();
    expect(s.panel.style.translate).toBe('0 0');
  });

  it('a second finger breaks off the gesture', () => {
    const s = setup();
    s.fire('touchstart', ev(s.panel, 100, 0));
    s.fire('touchmove', ev(s.panel, 110, 20));
    s.fire('touchmove', ev(s.panel, 150, 40));
    s.fire('touchmove', ev(s.panel, 160, 60, 0, 2));
    s.fire('touchend', ev(s.panel, 160, 70));
    expect(s.requestClose).not.toHaveBeenCalled();
  });

  it('a fast short swipe closes', () => {
    const s = setup({ height: 1000 });
    s.fire('touchstart', ev(s.panel, 100, 0));
    s.fire('touchmove', ev(s.panel, 112, 10));
    s.fire('touchmove', ev(s.panel, 150, 40));
    s.fire('touchend', ev(s.panel, 150, 45));
    expect(s.requestClose).toHaveBeenCalledTimes(1);
  });

  it('removes the listeners again', () => {
    const s = setup();
    s.detach();
    expect(s.handlers.size).toBe(0);
  });
});
