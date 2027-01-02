// @vitest-environment happy-dom
// The sheet "Zonder internet" in the states you can meet: nothing kept, half in, ready with a newer version, no wifi,
// an app that is too old, and opened from the map.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapsState, RoutesState } from '../../state/offline';

const now = vi.hoisted(() => ({ routes: {} as unknown, maps: {} as unknown, metered: false }));
const did = vi.hoisted(() => ({ startRoutes: vi.fn(), stopRoutes: vi.fn(), dropRoutes: vi.fn(async () => undefined), chooseOnline: vi.fn(), startMap: vi.fn(), stopMap: vi.fn(), dropMap: vi.fn(async () => undefined) }));
vi.mock('../../state/offline', () => ({ useOffline: () => ({ routes: now.routes, maps: now.maps }), onMobileData: () => now.metered, ...did }));
vi.mock('../route/usePlaceStore', () => ({ usePlaceStore: () => ({ places: [] }) }));
vi.mock('../route/NewPlaceSheet', () => ({ NewPlaceSheet: () => createElement('div', null, 'kies een plek') }));
vi.mock('../../utils/useSheetClose', () => ({ useSheetClose: (close: () => void) => ({ closing: false, requestClose: close, sheetRef: { current: null } }) }));

vi.stubGlobal('__RELEASES_URL__', '');

import { OfflineSheet } from './OfflineSheet';

const list = (made: string) => ({ made, bytes: 107_000_000, squares: [] });
const PLACE = { name: 'Ootmarsum', lat: 52.41, lon: 6.9 };
const area = { id: 'a', ...PLACE, at: '2026-11-01T08:00:00.000Z', bytes: 20_000_000, whole: true };
let root: Root;
let box: HTMLElement;

function show(routes: Partial<RoutesState>, maps: Partial<MapsState> = {}, place?: typeof PLACE) {
  now.routes = { phase: 'none', have: 0, busy: false, metered: false, online: false, ...routes };
  now.maps = { areas: [], ...maps };
  act(() => root.render(createElement(OfflineSheet, { onClose: () => undefined, ...(place ? { place } : {}) })));
}
const said = () => document.body.textContent ?? '';
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === label);
const tap = (label: string) => act(() => button(label)!.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  now.metered = false;
  Object.values(did).forEach((f) => f.mockClear());
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

describe('the sheet for without internet', () => {
  it('nothing kept: the size stands there before you tap, and nothing starts by itself', () => {
    show({ offer: list('2026-12-30') });
    expect(said()).toContain('107 MB');
    expect(did.startRoutes).not.toHaveBeenCalled();
    tap('Ophalen');
    expect(did.startRoutes).toHaveBeenCalledWith(false);
  });

  it('without wifi it asks first, and only a yes uses your data', () => {
    now.metered = true;
    show({ offer: list('2026-12-30') });
    tap('Ophalen');
    expect(did.startRoutes).not.toHaveBeenCalled();
    expect(said()).toContain('Je zit niet op wifi');
    tap('Niet nu');
    expect(did.startRoutes).not.toHaveBeenCalled();
    tap('Ophalen');
    tap('Toch ophalen');
    expect(did.startRoutes).toHaveBeenCalledWith(true);
  });

  it('half in: how far it is, and going on', () => {
    show({ offer: list('2026-12-30'), have: 48_000_000 });
    expect(said()).toContain('48 van 107 MB');
    expect(button('Verder ophalen')).toBeDefined();
  });

  it('coming in: only stopping', () => {
    show({ offer: list('2026-12-30'), have: 48_000_000, busy: true });
    expect(button('Verwijderen')).toBeUndefined();
    tap('Stoppen');
    expect(did.stopRoutes).toHaveBeenCalled();
  });

  it('ready with a newer version: the choice where to search, and renewing', () => {
    show({ phase: 'ready', ready: list('2026-12-01'), offer: list('2026-12-30') });
    expect(said()).toContain('Klaar voor gebruik');
    expect(button('Vernieuwen')).toBeDefined();
    tap('Online');
    expect(did.chooseOnline).toHaveBeenCalledWith(true);
  });

  it('removing asks once more', () => {
    show({ phase: 'ready', ready: list('2026-12-30') });
    tap('Verwijderen');
    expect(did.dropRoutes).not.toHaveBeenCalled();
    tap('Verwijderen');
    expect(did.dropRoutes).toHaveBeenCalled();
  });

  it('an app that is too old says so', () => {
    show({ phase: 'missing' });
    expect(said()).toContain('de nieuwste Android-app');
    expect(button('Ophalen')).toBeUndefined();
  });

  it('from the map it knows the place, and does not offer it twice', () => {
    show({}, {}, PLACE);
    tap('Bewaar kaart van Ootmarsum');
    expect(did.startMap).toHaveBeenCalledWith(PLACE, false);
    show({}, { areas: [area] }, PLACE);
    expect(button('Bewaar kaart van Ootmarsum')).toBeUndefined();
    // The list already names it; only under another name does it need saying.
    expect(said()).not.toContain('staat al op je telefoon');
    show({}, { areas: [{ ...area, name: 'Thuis' }] }, PLACE);
    expect(said()).toContain('staat al op je telefoon');
  });

  it('from the settings you choose a place', () => {
    show({});
    tap('Plek kiezen');
    expect(said()).toContain('kies een plek');
  });
});
