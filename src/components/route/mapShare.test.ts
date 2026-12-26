// @vitest-environment happy-dom
// One map for the quiet map and the screen over it: who holds it, and what the other keeps. Made-up points.
import { describe, expect, it, vi } from 'vitest';
import { createMapShare, type ShareUser } from './mapShare';
import type { MapViewEvents, RouteMapView } from './routeMapView';

const A = { lat: 51.0548, lon: 5.0207 };

function fakeView() {
  return {
    update: vi.fn(), setPhoto: vi.fn(), setCover: vi.fn(), fitAll: vi.fn(), resize: vi.fn(), goTo: vi.fn(), tapAt: vi.fn(),
    project: vi.fn(), otherAt: vi.fn(), adopt: vi.fn(), redraw: vi.fn(), look: vi.fn(), place: vi.fn(), fitted: vi.fn(), hold: vi.fn(), release: vi.fn(), destroy: vi.fn(),
  } satisfies RouteMapView;
}

function setup() {
  const share = createMapShare();
  const view = fakeView();
  let router: MapViewEvents | undefined;
  const create = vi.fn((_host: HTMLElement, events: MapViewEvents) => {
    router = events;
    return view;
  });
  const user = (level: 0 | 1, over: Partial<ShareUser> = {}) => {
    const box = document.body.appendChild(document.createElement('div'));
    const events = { onState: vi.fn(), onRouteTap: vi.fn(), onMapTap: vi.fn(), onMove: vi.fn() };
    return { box, level, base: 'dark' as const, data: { routes: [], chosen: undefined, dots: { start: A } }, photo: false, events, ...over };
  };
  return { share, view, create, user, events: () => router! };
}

describe('the shared map', () => {
  it('is made once and moves to the screen and back, with the margins and loops of who holds it', () => {
    const s = setup();
    const quiet = s.user(0, { padding: { top: 1, bottom: 2, left: 3, right: 4 } });
    const lease = s.share.join(quiet, s.create);
    s.events().onState({ kind: 'ready', stage: 'vector', attribution: 'x' });
    const screen = s.user(1);
    const over = s.share.join(screen, s.create);
    expect(s.create).toHaveBeenCalledOnce();
    expect(screen.box.childElementCount).toBe(1);
    expect(quiet.box.childElementCount).toBe(0);
    // The screen hears at once that the map is there.
    expect(screen.events.onState).toHaveBeenCalledWith({ kind: 'ready', stage: 'vector', attribution: 'x' });
    over.leave();
    expect(quiet.box.childElementCount).toBe(1);
    expect(s.view.adopt).toHaveBeenLastCalledWith(quiet.padding);
    expect(s.view.fitAll).toHaveBeenLastCalledWith(false);
    expect(s.view.destroy).not.toHaveBeenCalled();
    expect(lease.view).toBeDefined();
  });

  it('keeps what the one below says and gives it to the map when it is back; taps go to the holder', () => {
    const s = setup();
    const quiet = s.user(0);
    const below = s.share.join(quiet, s.create).view;
    const screen = s.user(1);
    const over = s.share.join(screen, s.create);
    s.view.update.mockClear();
    const data = { routes: [], chosen: 'simple' as const, dots: {} };
    below.update(data);
    below.fitAll();
    expect(s.view.update).not.toHaveBeenCalled();
    expect(s.view.fitAll).not.toHaveBeenCalled();
    expect(below.project(A)).toBeUndefined();
    s.events().onRouteTap('simple');
    expect(screen.events.onRouteTap).toHaveBeenCalledWith('simple');
    expect(quiet.events.onRouteTap).not.toHaveBeenCalled();
    over.leave();
    expect(s.view.update).toHaveBeenLastCalledWith(data);
  });

  it('stays with the screen when the quiet map is made again behind it', () => {
    const s = setup();
    const first = s.share.join(s.user(0), s.create);
    const screen = s.user(1);
    s.share.join(screen, s.create);
    first.leave();
    const again = s.user(0);
    s.share.join(again, s.create);
    expect(screen.box.childElementCount).toBe(1);
    expect(again.box.childElementCount).toBe(0);
    expect(s.create).toHaveBeenCalledOnce();
  });

  it('goes away when nobody is left, and a failed map is not passed on', () => {
    vi.useFakeTimers();
    const s = setup();
    s.share.join(s.user(0), s.create).leave();
    vi.runAllTimers();
    expect(s.view.destroy).toHaveBeenCalledOnce();
    s.share.join(s.user(0), s.create);
    s.events().onState({ kind: 'failed' });
    s.share.join(s.user(1), s.create);
    expect(s.create).toHaveBeenCalledTimes(3);
    vi.useRealTimers();
  });

  it('takes the quiet view over where it was and gives it back, or a new fit when the loops changed', () => {
    const s = setup();
    const look = { lon: 5.02, lat: 51.05, zoom: 12 };
    const fit = { lon: 5.03, lat: 51.05, zoom: 12 };
    s.view.look.mockReturnValue(look);
    s.view.fitted.mockReturnValue(fit);
    const quiet = s.user(0);
    quiet.box.getBoundingClientRect = () => ({ left: 17, top: 300, width: 378, height: 210 }) as DOMRect;
    s.share.join(quiet, s.create);
    const over = s.share.join(s.user(1), s.create);
    // The middle of the quiet map, in pixels of the map in the screen.
    expect(s.view.place).toHaveBeenLastCalledWith(look, { x: 206, y: 405 });
    over.leave();
    expect(s.view.place).toHaveBeenLastCalledWith(look);
    const next = s.share.join(s.user(1), s.create);
    const other = { lon: 5.1, lat: 51.1, zoom: 11 };
    s.view.fitted.mockReturnValue(other);
    next.leave();
    expect(s.view.place).toHaveBeenLastCalledWith(other);
  });

  it('gives the quiet map to grow from only when it is ready and in view', () => {
    const s = setup();
    const quiet = s.user(0);
    quiet.box.getBoundingClientRect = () => ({ left: 17, top: 300, width: 378, height: 210 }) as DOMRect;
    s.share.join(quiet, s.create);
    const viewport = { width: 412, height: 800 };
    expect(s.share.origin(viewport)).toBeUndefined();
    s.events().onState({ kind: 'ready', stage: 'vector', attribution: 'x' });
    expect(s.share.origin(viewport)).toEqual({ left: 17, top: 300, width: 378, height: 210 });
    expect(s.share.origin({ width: 412, height: 310 })).toBeUndefined();
    expect(s.share.origin(viewport, 480)).toBeUndefined();
  });
});

describe('the way of the camera between the quiet map and the screen', () => {
  const look = { lon: 5.02, lat: 51.05, zoom: 12 };
  const own = { lon: 5.06, lat: 51.07, zoom: 13 };
  const spot = { left: 17, top: 300, width: 378, height: 210 };

  function open() {
    const s = setup();
    s.view.look.mockReturnValue(look);
    s.view.fitted.mockReturnValue(look);
    const quiet = s.user(0);
    quiet.box.getBoundingClientRect = () => spot as DOMRect;
    const below = s.share.join(quiet, s.create);
    s.events().onState({ kind: 'ready', stage: 'vector', attribution: 'x' });
    const screen = s.user(1);
    const over = s.share.join(screen, s.create);
    s.view.place.mockClear();
    return { ...s, quiet, below, screen, over };
  }

  it('opens from the place and zoom of the quiet map to the fit of the screen', () => {
    const s = open();
    const step = s.share.opening();
    expect(s.view.hold).toHaveBeenCalled();
    s.view.fitted.mockReturnValue(own);
    step(0);
    expect(s.view.place).toHaveBeenLastCalledWith(look, { x: 206, y: 405 });
    step(1);
    expect(s.view.place).toHaveBeenLastCalledWith(own, { x: 0, y: 0 });
  });

  it('closes to the quiet view at its spot and gives the map back at the last step, before the screen leaves', () => {
    const s = open();
    s.view.look.mockReturnValue(own);
    const step = s.share.closing(spot);
    step(0);
    expect(s.view.place).toHaveBeenLastCalledWith(own, { x: 0, y: 0 });
    expect(s.screen.box.childElementCount).toBe(1);
    step(1);
    // The quiet map holds it now, in its own middle.
    expect(s.quiet.box.childElementCount).toBe(1);
    expect(s.view.place).toHaveBeenLastCalledWith(look);
    expect(s.quiet.events.onMove).toHaveBeenCalled();
    s.view.place.mockClear();
    step(1);
    s.over.leave();
    expect(s.view.place).not.toHaveBeenCalled();
    expect(s.view.destroy).not.toHaveBeenCalled();
  });

  it('hands the map back without a way when asked, once', () => {
    const s = open();
    s.share.handBack();
    expect(s.quiet.box.childElementCount).toBe(1);
    s.view.place.mockClear();
    s.share.handBack();
    s.over.leave();
    expect(s.view.place).not.toHaveBeenCalled();
    expect(s.view.destroy).not.toHaveBeenCalled();
  });

  it('moves nothing once the screen is gone', () => {
    const s = open();
    const opening = s.share.opening();
    const closing = s.share.closing(spot);
    s.over.leave();
    s.view.place.mockClear();
    opening(0.5);
    closing(0.5);
    closing(1);
    expect(s.view.place).not.toHaveBeenCalled();
  });
});
