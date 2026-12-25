import { expect, it, vi } from 'vitest';
import { GUIDE_SOURCES, guideColors } from '../../../engine/route/turns/guideMap';
import { createGuideMapView, type GuideMapLib } from './guideMapView';

// A made-up line due north and then east, a hundred metres each.
const M = 1 / 111_195;
const LINE = [{ lat: 52, lon: 5 }, { lat: 52 + 100 * M, lon: 5 }, { lat: 52 + 100 * M, lon: 5 + (100 * M) / Math.cos((52 * Math.PI) / 180) }];

function setup(still = false) {
  vi.stubGlobal('document', { createElement: () => ({ style: {} }) });
  const eases: Record<string, unknown>[] = [];
  const data: Record<string, { features: { geometry: { coordinates: number[][] } }[] }> = {};
  const on: Record<string, (e?: object) => void> = {};
  const shown = new Set<object>();
  class Map {
    on(type: string, listener: (e?: object) => void) { on[type] = listener; }
    getSource(id: string) { return { setData: (d: never) => { data[id] = d; } }; }
    easeTo(o: Record<string, unknown>) { eases.push(o); }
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
  const view = createGuideMapView({ clientHeight: 800, clientWidth: 400 } as HTMLElement, LINE, { Map, Marker } as unknown as GuideMapLib, { colors: guideColors(false, () => ''), still: () => still, onFree, onReady: () => undefined, onTiles });
  return { view, eases, data, on, shown, onFree, onTiles, coordinates: (id: string) => data[id].features[0]?.geometry.coordinates };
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
  on.zoomstart({});
  expect(onFree).not.toHaveBeenCalled();
  on.zoomstart({ originalEvent: {} });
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
