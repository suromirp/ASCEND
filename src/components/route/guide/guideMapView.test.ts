import { expect, it, vi } from 'vitest';
import { GUIDE_SOURCES, guideColors } from '../../../engine/route/turns/guideMap';
import { createGuideMapView, type GuideMapLib } from './guideMapView';

// A made-up line due north and then east, a hundred metres each.
const M = 1 / 111_195;
const LINE = [{ lat: 52, lon: 5 }, { lat: 52 + 100 * M, lon: 5 }, { lat: 52 + 100 * M, lon: 5 + (100 * M) / Math.cos((52 * Math.PI) / 180) }];

function setup(still = false, size?: number) {
  const hand = { zoom: 16 };
  const onSize = vi.fn();
  vi.stubGlobal('document', { createElement: () => ({ style: {} }) });
  const eases: Record<string, unknown>[] = [];
  const data: Record<string, { features: { geometry: { coordinates: number[][] } }[] }> = {};
  const on: Record<string, (e?: object) => void> = {};
  const shown = new Set<object>();
  class Map {
    on(type: string, listener: (e?: object) => void) { on[type] = listener; }
    getSource(id: string) { return { setData: (d: never) => { data[id] = d; } }; }
    easeTo(o: Record<string, unknown>) { eases.push(o); }
    getZoom() { return hand.zoom; }
    jumpTo() {}
    remove() {}
  }
  class Marker {
    setLngLat() { return this; }
    setRotation() { return this; }
    addTo() { shown.add(this); return this; }
    remove() { shown.delete(this); return this; }
  }
  const onFree = vi.fn();
  const onTiles = vi.fn();
  const view = createGuideMapView({ clientHeight: 800, clientWidth: 400 } as HTMLElement, LINE, { Map, Marker } as unknown as GuideMapLib, { colors: guideColors(false, () => ''), still: () => still, size, onSize, onFree, onReady: () => undefined, onTiles });
  return { view, hand, onSize, eases, data, on, shown, onFree, onTiles, coordinates: (id: string) => data[id].features[0]?.geometry.coordinates };
}

it('splits the line where you are, draws the turn and looks the way you run', () => {
  const { view, eases, coordinates } = setup();
  view.camera('follow');
  view.show({ alongM: 40, off: false, found: true, turnM: 100 });
  expect(coordinates(GUIDE_SOURCES.done)).toHaveLength(2);
  expect(coordinates(GUIDE_SOURCES.ahead)).toHaveLength(3);
  expect(coordinates(GUIDE_SOURCES.turn)[1]).toEqual([5, 52 + 100 * M]);
  expect(eases.at(-1)).toMatchObject({ pitch: 0, duration: 400 });
  expect(Math.abs(eases.at(-1)!.bearing as number)).toBeLessThan(1);
});

it('stands still after you move the map, until you ask for your place again', () => {
  const { view, eases, on, onFree } = setup();
  view.camera('follow');
  on.dragstart({});
  expect(onFree).not.toHaveBeenCalled();
  on.dragstart({ originalEvent: { touches: { length: 1 } } });
  expect(onFree).toHaveBeenCalledOnce();
  const before = eases.length;
  view.show({ alongM: 60, off: false, found: true });
  expect(eases).toHaveLength(before);
  view.camera('follow');
  expect(eases.length).toBeGreaterThan(before);
});

it('says when the map gets no tiles, and not any more once one came', () => {
  const { on, onTiles } = setup();
  on.error({});
  expect(onTiles).toHaveBeenLastCalledWith(false);
  on.sourcedata({ sourceId: 'openmaptiles', tile: {} });
  expect(onTiles).toHaveBeenLastCalledWith(true);
  on.error({});
  expect(onTiles).toHaveBeenCalledTimes(2);
});

it('off the route a line shows the way back, and the turn is gone', () => {
  const { view, coordinates } = setup();
  view.camera('follow');
  view.show({ alongM: 40, me: { lat: 52, lon: 5.001 }, off: true, found: true, turnM: 100 });
  expect(coordinates(GUIDE_SOURCES.gap)[0]).toEqual([5.001, 52]);
  expect(coordinates(GUIDE_SOURCES.turn)).toBeUndefined();
});

it('marks the start and not you as long as you are not found', () => {
  const { view, shown } = setup();
  view.show({ alongM: 0, off: false, found: false });
  expect(shown.size).toBe(1);
  view.show({ alongM: 0, me: LINE[0], off: false, found: false });
  expect(shown.size).toBe(2);
});

it('jumps without motion in Rustig and Uit', () => {
  const { view, eases } = setup(true);
  view.camera('whole');
  expect(eases.at(-1)).toMatchObject({ duration: 0, bearing: 0 });
});

it('puts another line under the same map, and shows the other ways with a button each', () => {
  const { view, coordinates, data, shown } = setup();
  const buttons: { click?: () => void; attrs: Record<string, string> }[] = [];
  vi.stubGlobal('document', { createElement: () => {
    const el = { style: {}, attrs: {} as Record<string, string>, click: undefined as (() => void) | undefined, setAttribute(k: string, v: string) { el.attrs[k] = v; }, removeAttribute(k: string) { delete el.attrs[k]; }, append() {}, addEventListener(_: string, l: () => void) { el.click = l; } };
    buttons.push(el);
    return el;
  } });
  view.camera('follow');
  view.show({ alongM: 40, off: false, found: true, turnM: 100 });
  const before = shown.size;
  const onTake = vi.fn(async () => undefined);
  const way = [LINE[1], { lat: LINE[1].lat + 100 * M, lon: 5 }];
  view.ways([{ way, text: '+1 min', label: 'Neem deze weg' }], onTake);
  expect(data[GUIDE_SOURCES.ways].features).toHaveLength(1);
  expect(shown.size).toBe(before + 1);
  buttons.find((b) => b.click)!.click!();
  expect(onTake).toHaveBeenCalledWith(0);
  // Over the whole loop only the line.
  view.camera('whole');
  expect(shown.size).toBeLessThan(before + 1);
  view.route([LINE[0], LINE[1], ...way.slice(1)]);
  expect(coordinates(GUIDE_SOURCES.ahead).at(-1)).toEqual([5, way[1].lat]);
});

it('keeps the size you choose: near a turn, off the route, and for the next run', () => {
  const { view, eases, onSize } = setup();
  view.camera('follow');
  view.show({ alongM: 0, off: false, found: true });
  const own = eases.at(-1)!.zoom as number;
  view.resize(-1);
  const chosen = eases.at(-1)!.zoom as number;
  expect(chosen).toBeLessThan(own - 0.5);
  expect(onSize).toHaveBeenLastCalledWith(chosen);
  for (const place of [{ alongM: 60, off: false, turnM: 100 }, { alongM: 60, off: true, me: { lat: 52, lon: 5.004 } }, { alongM: 95, off: false, turnM: 100 }]) {
    view.show({ found: true, ...place });
    expect(eases.at(-1)).toMatchObject({ zoom: chosen });
  }
  view.camera('whole');
  view.camera('follow');
  expect(eases.at(-1)).toMatchObject({ zoom: chosen });
  const next = setup(false, chosen);
  next.view.camera('follow');
  expect(next.eases.at(-1)).toMatchObject({ zoom: chosen });
});

it('takes the size of two fingers and goes on following you, without pulling against them', () => {
  const { view, eases, on, hand, onSize, onFree } = setup();
  view.camera('follow');
  view.show({ alongM: 40, off: false, found: true });
  on.zoomstart({ originalEvent: { touches: { length: 2 } } });
  on.dragstart({ originalEvent: { touches: { length: 2 } } });
  const before = eases.length;
  view.show({ alongM: 45, off: false, found: true });
  expect(eases).toHaveLength(before);
  hand.zoom = 14.4;
  on.zoomend({});
  expect(onSize).toHaveBeenCalledWith(14.4);
  expect(onFree).not.toHaveBeenCalled();
  view.show({ alongM: 50, off: false, found: true });
  expect(eases.at(-1)).toMatchObject({ zoom: 14.4 });
  // Its own movements are no choice.
  on.zoomstart({});
  on.zoomend({});
  expect(onSize).toHaveBeenCalledOnce();
});

it('changes the size where you look, and stops at the ends', () => {
  const { view, eases, on, hand } = setup();
  view.camera('follow');
  on.dragstart({ originalEvent: {} });
  view.resize(1);
  expect(eases.at(-1)).toEqual({ zoom: 16.7, duration: 400 });
  hand.zoom = 18.4;
  view.resize(1);
  expect(eases.at(-1)).toMatchObject({ zoom: 18.5 });
  hand.zoom = 13.1;
  view.resize(-1);
  expect(eases.at(-1)).toMatchObject({ zoom: 13 });
});

it('off the route minus shows more than you saw, never less', () => {
  const { view, eases } = setup();
  view.camera('follow');
  view.show({ alongM: 60, off: true, found: true, me: { lat: 52, lon: 5.006 } });
  const seen = eases.at(-1)!.zoom as number;
  view.resize(-1);
  expect(eases.at(-1)!.zoom).toBeCloseTo(seen - 0.7, 5);
});

it('does not draw the straight piece of a new route that nobody runs', () => {
  const { view, data } = setup();
  view.camera('follow');
  view.route(LINE.slice(), [{ fromM: 60, toM: 100 }]);
  view.show({ alongM: 40, off: false, found: true });
  const ahead = data[GUIDE_SOURCES.ahead].features.map((f) => f.geometry.coordinates);
  expect(ahead).toHaveLength(2);
  expect(ahead[0].at(-1)![1]).toBeCloseTo(52 + 60 * M, 7);
  expect(ahead[1][0][1]).toBeCloseTo(52 + 100 * M, 7);
  view.show({ alongM: 150, off: false, found: true });
  expect(data[GUIDE_SOURCES.done].features).toHaveLength(2);
  expect(data[GUIDE_SOURCES.ahead].features).toHaveLength(1);
});

it('lets the dot go with you when you are clearly beside the route, and back onto the line after', () => {
  const { view, eases } = setup();
  view.camera('follow');
  const east = (m: number) => 5 + (m * M) / Math.cos((52 * Math.PI) / 180);
  const run = (m: number, beside: number) => {
    view.show({ alongM: m, me: { lat: 52 + m * M, lon: east(beside) }, accuracyM: 5, heading: 0, off: false, found: true });
    return (eases.at(-1)!.center as number[])[0];
  };
  expect(run(20, 8)).toBeCloseTo(5, 6);
  run(25, 28);
  run(30, 28);
  expect(run(35, 28)).toBeCloseTo(east(28), 6);
  run(40, 3);
  run(45, 3);
  expect(run(50, 3)).toBeCloseTo(5, 6);
});
