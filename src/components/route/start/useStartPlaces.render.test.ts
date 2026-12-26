// @vitest-environment happy-dom
// Which start a tap on a card picks: each card goes its own way to the search.
import { act, createElement, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { RouteSearchModel } from '../search/routeSearchModel';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {} }) }));
vi.mock('../useGuideSpots', () => ({ useGuideSpots: () => ({ status: 'ready', spots: [], own: [] }) }));

import { useStartPlaces } from './useStartPlaces';

const here = { kind: 'here', label: 'Vanaf hier' };
const home = { kind: 'home', label: 'Thuis', placeId: 'h' };
const card = (over: Partial<StartPlaceCard>): StartPlaceCard => ({ key: 'k', name: 'Plek', origin: false, chosen: false, advised: false, point: { lat: 1, lon: 2 }, ...over });

function picking(over: Partial<RouteSearchModel> = {}) {
  const model = { startChips: [here, home], savedStarts: [], savedPlaces: [], startChip: 'here', mePoint: undefined, pickStart: vi.fn(), choosePlace: vi.fn(), retryHere: vi.fn(), ...over } as unknown as RouteSearchModel;
  let pick: (c: StartPlaceCard) => void = () => undefined;
  function Probe() {
    const places = useStartPlaces(model, 'tpl_easy_run', undefined);
    useEffect(() => { pick = places.pick; });
    return null;
  }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Probe)));
  return { model, pick: (c: StartPlaceCard) => pick(c) };
}

describe('a tap on a card', () => {
  it('"Vanaf hier" picks your position, and Thuis when you stand there', () => {
    const away = picking();
    away.pick(card({ origin: true }));
    expect(away.model.pickStart).toHaveBeenCalledWith(here);
    const at = picking();
    at.pick(card({ origin: true, home: true }));
    expect(at.model.pickStart).toHaveBeenCalledWith(home);
  });
  it('Thuis stays Thuis and a kept place goes by its own chip', () => {
    const t = picking();
    t.pick(card({ home: true }));
    expect(t.model.pickStart).toHaveBeenCalledWith(home);
    t.pick(card({ placeId: 'p1', name: 'Bos' }));
    expect(t.model.pickStart).toHaveBeenLastCalledWith({ kind: 'place', label: 'Bos', placeId: 'p1' });
  });
  it('a suggested place is chosen by its point, a chosen card does nothing', () => {
    const t = picking();
    t.pick(card({ name: 'Top' }));
    expect(t.model.choosePlace).toHaveBeenCalledWith({ name: 'Top', lat: 1, lon: 2 });
    t.pick(card({ chosen: true, home: true }));
    expect(t.model.pickStart).not.toHaveBeenCalled();
  });
  it('a position that did not come is asked again', () => {
    const t = picking({ ask: { line: 'x', homeOffered: false, reason: 'denied' } } as Partial<RouteSearchModel>);
    t.pick(card({ origin: true, locate: true }));
    expect(t.model.retryHere).toHaveBeenCalledOnce();
  });
});
