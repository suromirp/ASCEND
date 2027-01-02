// @vitest-environment happy-dom
// The route start screen with a made-up search: what it shows after a failed search, while it searches, when your
// position does not come, and which card a tap moves the start to.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../../models/route';
import type { RouteSearchModel } from '../search/routeSearchModel';
import type { SessionTemplate } from '../../../models/training';

const app = vi.hoisted(() => ({ settings: { routeStart: 'exact' as const }, sessionLogs: [] as unknown[] }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));
const guide = vi.hoisted(() => ({ spots: [] as unknown[] }));
vi.mock('../useGuideSpots', () => ({ useGuideSpots: () => ({ status: 'ready', spots: guide.spots, own: [] }) }));
vi.mock('../../integrations/useWatchBrand', () => ({ useWatchBrand: () => 'garmin' }));
vi.mock('../../forge/session/useFreeRotation', () => ({ useFreeRotation: () => undefined }));
vi.mock('../../../utils/useSheetClose', () => ({ useSheetClose: (close: () => void) => ({ closing: false, requestClose: close }) }));
vi.mock('../../../integrations/routeCues', () => ({ routeCues: () => null }));
vi.mock('./useMapGrow', () => ({ useMapGrow: () => ({ closeMs: 0, shrink: () => undefined, fade: () => '' }) }));
vi.mock('../../../storage/route/routeSend', () => ({ sendRouteGpx: vi.fn() }));
// The map draws on a canvas; here only what it gets.
const mapProps = vi.hoisted(() => ({ last: undefined as Record<string, unknown> | undefined }));
vi.mock('../RouteMap', () => ({ RouteMap: (p: Record<string, unknown>) => { mapProps.last = p; return createElement('div', { 'data-map': '' }); } }));

import { RouteStartScreen } from './RouteStartScreen';
import { sendRouteGpx } from '../../../storage/route/routeSend';
import { findModalityByKey } from '../../../data/modalities';
import { todayISO } from '../../../utils/dates';

const target: RouteTarget = { distanceKm: 7, ascentM: 0 };
const HERE = { lat: 50, lon: 5 };
const AWAY = { lat: 50.1, lon: 5.1 };
const loop: RouteProposal = { style: 'adventure', source: 'brouter', points: [HERE, { lat: 50.01, lon: 5 }, HERE], distanceM: 7_000, ascentM: 0, repeatedShare: 0 };

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'plans', more: false, lat: 50, lon: 5, target, trainingTarget: target, startLine: '', failLine: 'De routeplanner antwoordde niet op tijd.', adjustFail: '', adjustLine: '', canReverse: false,
    startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'home', label: 'Thuis', placeId: 'h' }, { kind: 'other', label: 'Andere plek' }], startChip: 'here', savedStarts: [], savedPlaces: [], pickStart: vi.fn(), choosePlace: vi.fn(), retry: vi.fn(), retryHere: vi.fn(),
    mePoint: HERE, homePoint: { lat: 50.2, lon: 5.2 }, hasHome: true, searchAt: HERE, mapStartPoint: HERE, mapRoutes: [{ style: 'adventure', points: loop.points }], base: 'dark', photo: 'map', setPhoto: vi.fn(), markNoMap: vi.fn(), startOnMap: vi.fn(),
    order: ['adventure', 'simple'], okStyles: ['adventure'], picked: 'adventure', pickedOutcome: { ok: true, proposal: loop }, setChosen: vi.fn(), resetAdjust: vi.fn(), stepLength: vi.fn(),
    steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: '', limitMs: 30_000, searchKey: 'k', sender: null, foundLines: [], mapLine: '', sources: [],
    other: { available: false, busy: false, failLine: '', note: '', pick: vi.fn(), retry: undefined, choosing: false, cancelVia: vi.fn() },
    ...over,
  } as unknown as RouteSearchModel;
}

const template = { id: 'tpl_easy_run', name: 'Rustige duurloop' } as SessionTemplate;
let root: Root;
const base = { template, date: '2026-12-28', onClose: () => undefined, onDecline: () => undefined };
function show(m: RouteSearchModel, extra: Record<string, unknown> = {}) {
  act(() => root.render(createElement(MemoryRouter, null, createElement(RouteStartScreen, { ...base, ...extra, model: m }))));
}
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name);
const said = () => document.body.textContent ?? '';

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

const failed = { stage: 'timeout' as const, picked: undefined, pickedOutcome: undefined, mapRoutes: [] };

describe('after a failed search', () => {
  it('a loop from elsewhere is not handed back: no run button, "Opnieuw" and the way back', () => {
    const pickStart = vi.fn();
    show(model());
    expect(button('GPX downloaden')).toBeDefined();
    show(model({ ...failed, searchAt: AWAY, mapStartPoint: AWAY, pickStart }));
    expect(said()).toContain('Er kwam niet op tijd een route.');
    expect(button('GPX downloaden')).toBeUndefined();
    expect(button('Opnieuw')).toBeDefined();
    expect(mapProps.last?.routes).toEqual([]);
    expect(mapProps.last?.start).toEqual(AWAY);
  });
  it('the loop of this start comes back with its button', () => {
    const retry = vi.fn();
    show(model());
    show(model({ ...failed, retry }));
    expect(button('GPX downloaden')).toBeDefined();
    act(() => button('Opnieuw')!.click());
    expect(retry).toHaveBeenCalledOnce();
  });
});

describe('a loop given back after a failure', () => {
  const old = { show: () => { show(model({ heightFromTiles: true, target: { ...target, run: { paceSecKm: 360 } } })); show(model({ ...failed, heightFromTiles: false, target: { ...target, run: { paceSecKm: 360 } } })); } };
  it('keeps the licence of its heights', () => {
    old.show();
    expect(mapProps.last?.heights).toBe(true);
  });
  it('keeps the line about the dark', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 28, 17, 30));
    old.show();
    expect(said()).toMatch(/de zon g(aat|ing) om \d\d:\d\d onder/);
    vi.useRealTimers();
  });
  it('says in the strip that the search failed, with "Opnieuw"', () => {
    const retry = vi.fn();
    show(model());
    show(model({ ...failed, retry }));
    const grip = document.querySelector('[data-tray-size] > button') as HTMLButtonElement;
    act(() => grip.click());
    act(() => grip.click());
    expect(document.querySelector('[data-tray-size]')!.getAttribute('data-tray-size')).toBe('strip');
    expect(said()).toContain('Er kwam niet op tijd een route.');
    act(() => button('Opnieuw')!.click());
    expect(retry).toHaveBeenCalledOnce();
  });
  it('keeps the way there for a place you travel to', () => {
    const at = { lat: 50.3, lon: 5.3 };
    const own = [{ id: 'p1', name: 'Hut', lat: at.lat, lon: at.lon }] as never;
    const there = { startChip: 'place', searchAt: at, mapStartPoint: at, savedPlaces: own, placeStart: { name: 'Hut', point: at } };
    show(model(there));
    expect(document.querySelector('a[href*="google"]')).not.toBeNull();
    show(model({ ...there, ...failed }));
    expect(document.querySelector('a[href*="google"]')).not.toBeNull();
  });
});

describe('your position did not come', () => {
  it('has "Andere plek" beside "Opnieuw", in sight without scrolling the places', () => {
    show(model({ stage: 'ask', ask: { line: 'Geen toegang.', homeOffered: true }, mePoint: undefined, picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    const again = button('Opnieuw')!;
    expect([...again.parentElement!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Opnieuw', 'Andere plek']);
  });
  it('keeps the map and the panel: the line and "Opnieuw" in the route card, the places to tap', () => {
    const retryHere = vi.fn();
    const pickStart = vi.fn();
    show(model({ stage: 'ask', ask: { line: 'Geen toegang tot je locatie.', homeOffered: true }, mePoint: undefined, picked: undefined, pickedOutcome: undefined, mapRoutes: [], retryHere, pickStart }));
    expect(document.querySelector('[data-map]')).not.toBeNull();
    expect(document.querySelector('[data-tray-size]')).not.toBeNull();
    expect(mapProps.last?.start).toBeUndefined();
    expect(said().match(/Geen toegang tot je locatie\./g)).toHaveLength(1);
    act(() => button('Opnieuw')!.click());
    expect(retryHere).toHaveBeenCalledOnce();
    act(() => button('Thuis')!.click());
    expect(pickStart).toHaveBeenCalled();
  });
});

describe('an answer to a wish', () => {
  const answering = { available: true, busy: false, failLine: '', note: 'Binnen 1,4 km ligt geen bos of park.', pick: vi.fn(), retry: undefined, choosing: false, cancelVia: vi.fn() };
  const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  it('stands in the route card under the numbers, above Korter and Langer', () => {
    show(model({ other: answering as never, takeBetter: vi.fn() }));
    const card = document.querySelector('[data-route-card]')!;
    const said = card.querySelector('[data-said]')!;
    expect(said.textContent).toContain('geen bos of park');
    // One message only: the offer of a better loop waits for the answer to go.
    expect(said.textContent).not.toContain('Bekijk');
    expect(before(said, button('Korter')!)).toBe(true);
    show(model({ takeBetter: vi.fn() }));
    expect(document.querySelector('[data-said]')!.textContent).toContain('Bekijk');
  });
  it('puts safety in amber right under the numbers, above the message', () => {
    show(model({ other: answering as never, mapRetry: { line: 'De kaart van het gebied ontbreekt.', calm: false, busy: false, run: vi.fn() } }));
    const safety = document.querySelector('[data-route-card] [data-safety]')!;
    expect(safety.textContent).toContain('ontbreekt');
    expect(before(safety, document.querySelector('[data-said]')!)).toBe(true);
  });
  it('comes into sight', () => {
    const into = vi.fn();
    HTMLElement.prototype.scrollIntoView = into;
    show(model());
    expect(into).not.toHaveBeenCalled();
    show(model({ other: answering as never }));
    expect(into).toHaveBeenCalledOnce();
  });
});

describe('the row of places', () => {
  // Two whole cards and the padding of the third: 16 + 2 * (w + 8) + 12 = the width of the row (measured in the walk).
  it('gives every card, "Andere plek" too, the same width from the row, so no word is cut', () => {
    show(model());
    const cards = [...document.querySelectorAll('[aria-label="Waar doe je deze training"] button')];
    expect(cards.length).toBeGreaterThan(1);
    expect(cards.every((c) => c.className.includes('w-[calc((100%-12px)/2)]'))).toBe(true);
  });
});

describe('the panel', () => {
  const ways = { routeKey: 'out', indoor: false, onPick: vi.fn(), programme: null, all: [{ key: 'out', name: 'Buiten', label: 'Buiten', chosen: true, advised: false }, { key: 'band', name: 'Loopband', label: 'Loopband', chosen: false, advised: false }] };
  const height = () => document.querySelector('[data-tray-size] > div:last-child')!.className.match(/h-\[[^\]]+\]/)?.[0];
  it('has one height outdoors, searching, failed and indoors, so the ways switch stays at its place', () => {
    show(model(), { ways });
    const half = height();
    expect(half).toBeDefined();
    show(model({ stage: 'searching', picked: undefined, pickedOutcome: undefined, mapRoutes: [] }), { ways });
    expect(height()).toBe(half);
    show(model({ ...failed, searchAt: AWAY, mapStartPoint: AWAY }), { ways });
    expect(height()).toBe(half);
    show(model(), { ways: { ...ways, indoor: true } });
    expect(height()).toBe(half);
  });
});

describe('the switches', () => {
  it('"Rondje" or "Heen en weer" is as quiet as the ways: no mint', () => {
    show(model({ okStyles: ['adventure', 'simple'] }));
    expect(document.querySelector('[data-route-card] .st-seg')!.closest('.quiet-form')).not.toBeNull();
  });
});

describe('Korter and Langer', () => {
  it('are buttons in ink, inert while the search runs on', () => {
    show(model({ more: true }));
    const korter = button('Korter') as HTMLButtonElement;
    expect(korter.disabled).toBe(true);
    expect(korter.getAttribute('style')).toContain('var(--color-control-border)');
    expect((button('Langer') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the main button while a search runs', () => {
  it('stands there inert with the word it keeps', () => {
    show(model({ stage: 'searching', picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    const waiting = button('GPX downloaden') as HTMLButtonElement;
    expect(waiting.disabled).toBe(true);
    show(model());
    expect((button('GPX downloaden') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('"Andere route" that answers with the kept one', () => {
  const kept = { route: { style: 'adventure', points: loop.points, distanceM: loop.distanceM, ascentM: 0 }, changing: true, onOther: () => undefined, onStay: () => undefined, onRemove: async () => true };
  it('says so and searches nothing without a tap', () => {
    const m = model({ other: { available: true, busy: false, failLine: '', note: '', pick: vi.fn(), retry: undefined, choosing: false, cancelVia: vi.fn() } as never });
    show(m, { kept });
    expect(said()).toContain('Dit is de route die je al bewaarde.');
    expect(m.other.pick).not.toHaveBeenCalled();
  });
  it('shows the other kind when it is there already', () => {
    const setChosen = vi.fn();
    show(model({ okStyles: ['adventure', 'simple'], setChosen }), { kept });
    expect(setChosen).toHaveBeenCalledWith('simple');
  });
});

describe('a kept route', () => {
  const route = { style: 'adventure', points: loop.points, distanceM: loop.distanceM, ascentM: 0 };
  it('"Route verwijderen" asks first', async () => {
    const onRemove = vi.fn(async () => true);
    show(model(), { kept: { route, changing: false, onOther: () => undefined, onStay: () => undefined, onRemove } });
    act(() => button('Route verwijderen')!.click());
    expect(onRemove).not.toHaveBeenCalled();
    expect(said()).toContain('Route verwijderen? De training blijft staan.');
    await act(async () => button('Verwijderen')!.click());
    expect(onRemove).toHaveBeenCalledOnce();
  });
});

describe('safety on the screen itself', () => {
  it('says that you are back after dark, amber, in the route card', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 28, 17, 30));
    show(model({ target: { ...target, run: { paceSecKm: 360 } } }));
    expect(said()).toMatch(/Je bent rond \d\d:\d\d terug; de zon g(aat|ing) om \d\d:\d\d onder\./);
    vi.useRealTimers();
  });
  it('a missing map of the area with its retry, and the licence of the heights', () => {
    const run = vi.fn();
    show(model({ mapRetry: { line: 'De kaart van het gebied ontbreekt.', calm: false, busy: false, run }, heightFromTiles: true }));
    expect(said()).toContain('De kaart van het gebied ontbreekt.');
    act(() => button('Opnieuw')!.click());
    expect(run).toHaveBeenCalledOnce();
    expect(mapProps.last?.heights).toBe(true);
  });
});

describe('one thing once', () => {
  it('no line about how the search was steered', () => {
    show(model({ adjustLine: 'Bijgestuurd: gezocht op 45 minuten.' }));
    expect(said()).not.toContain('Bijgestuurd');
  });
  it('the pin button goes when the card "Vanaf hier" is there, and no second "Bewaar als plek" beside the bookmark', () => {
    show(model({ keepPoint: vi.fn() }), { keep: { busy: false, onKeep: () => undefined } });
    expect(mapProps.last?.noPin).toBe(true);
    expect(mapProps.last?.spot).toBeUndefined();
    show(model({ keepPoint: vi.fn() }));
    expect(mapProps.last?.spot).toEqual(HERE);
  });
  it('a hill from the list needs no "Bewaar als plek" over the loop, another found place keeps it', () => {
    guide.spots = [{ id: 'Zandrug', name: 'Zandrug', place: '', province: '', lat: 50.1, lon: 5.1, coordType: 'gebied', kind: 'Stuwwal', example: '', uses: ['duurloop'], access: '', sources: [] }];
    show(model({ placeStart: { name: 'Zandrug', point: AWAY }, keepName: 'Zandrug', keepPlace: vi.fn() }));
    expect(mapProps.last?.keepName).toBeUndefined();
    show(model({ placeStart: { name: 'Elders', point: { lat: 50.4, lon: 5.4 } }, keepName: 'Elders', keepPlace: vi.fn() }));
    expect(mapProps.last?.keepName).toBe('Elders');
    guide.spots = [];
  });
  it('after "Andere route" one line and one button', () => {
    const onStay = vi.fn();
    const kept = { route: { style: 'adventure', points: [{ lat: 1, lon: 1 }, { lat: 1.1, lon: 1 }], distanceM: 3000, ascentM: 0 }, changing: true, onOther: () => undefined, onStay, onRemove: async () => true };
    show(model({ other: { available: false, busy: false, failLine: '', note: 'Een andere route.', pick: vi.fn() } as never }), { kept });
    expect(said()).not.toContain('Een andere route.');
    expect(said()).toContain('Je bewaarde route blijft staan');
    act(() => button('Annuleren')!.click());
    expect(onStay).toHaveBeenCalledOnce();
  });
});

describe('run and walk by turns', () => {
  const ways = { routeKey: 'run_outdoor', indoor: false, onPick: vi.fn(), programme: null, all: [{ key: 'run_outdoor', name: 'Buiten', label: 'Buiten', chosen: false, advised: false }, { key: 'run_walk', name: 'Afwisselen', label: 'Afwisselen', chosen: true, advised: false }] };
  it('says its rhythm in the open panel, with the minutes of the way itself', () => {
    const how = findModalityByKey('run_walk')!.how;
    expect(how).toContain('4 min rustig lopen, 1 min wandelen');
    show(model(), { ways });
    expect(said()).not.toContain('Je loopt bijvoorbeeld');
    act(() => (document.querySelector('[data-tray-size] > button') as HTMLButtonElement).click());
    expect(document.querySelector('[data-tray-size]')!.textContent).toContain('Je loopt bijvoorbeeld steeds 4 minuten rustig en wandelt dan 1 minuut.');
  });
});

describe('indoors', () => {
  const ways = { routeKey: 'out', indoor: true, onPick: vi.fn(), programme: null, all: [{ key: 'out', name: 'Buiten', label: 'Hardlopen, buiten', chosen: false, advised: false }, { key: 'band', name: 'Loopband', label: 'Hardlopen, loopband', chosen: true, advised: false }] };
  it('has the switch and no row of places, and "Klaar" is no second accent', () => {
    show(model(), { ways });
    expect(document.querySelector('[data-ways]')).not.toBeNull();
    expect(button('Andere plek')).toBeUndefined();
    expect(button('Klaar')!.getAttribute('style')).not.toContain('action');
    act(() => button('Buiten')!.click());
    expect(ways.onPick).toHaveBeenCalledWith('out');
  });
  it('puts how you do it under the switch, where the route card stands outdoors', () => {
    show(model(), { ways: { ...ways, programme: createElement('p', null, 'cijfers'), how: createElement('p', { 'data-how': '' }, 'zo') } });
    const panel = document.querySelector('[data-tray-size]')!;
    expect(panel.querySelector('[data-how]')).not.toBeNull();
    expect(panel.textContent).not.toContain('cijfers');
  });
  it('outdoors the ways stand above the places, with the search fixed before the row and not in it', () => {
    show(model(), { ways: { ...ways, indoor: false } });
    const group = document.querySelector('[data-ways]')!;
    const places = document.querySelector('[aria-label="Waar doe je deze training"]')!;
    expect(group.compareDocumentPosition(places) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const search = document.querySelector('button[aria-label="Zoek een adres of plaats"]')!;
    expect(places.contains(search)).toBe(false);
    expect(search.compareDocumentPosition(places) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

const hilly: RouteTarget = { distanceKm: 7, ascentM: 200 };
const withHeights = loop.points.map((p, i) => ({ ...p, ele: [10, 60, 10][i] }));
const flatLoop: RouteProposal = { ...loop, points: withHeights, ascentM: 100 };
const enough: RouteProposal = { ...flatLoop, ascentM: 220 };
const short = (over: Partial<RouteSearchModel> = {}) => ({ target: hilly, trainingTarget: hilly, picked: 'adventure' as const, pickedOutcome: { ok: true as const, proposal: flatLoop }, ...over });
const rows = [{ priority: 'ascent' as const, label: 'Hoogtemeters halen', sum: '220 m omhoog', advised: true, picked: true }, { priority: 'distance' as const, label: 'Afstand houden', sum: '7 km', advised: false, picked: false }];
const openPanel = () => act(() => (document.querySelector('[data-tray-size] > button') as HTMLButtonElement).click());
const tile = (title: string) => [...document.querySelectorAll('[data-climb-tile]')].find((b) => b.textContent?.startsWith(title)) as HTMLButtonElement | undefined;
const spots = (...list: [string, number, number][]) => list.map(([id, km, climbM]) => ({ id, name: id, place: '', province: '', lat: 50, lon: 5 + km / 71, coordType: 'gebied', kind: 'Stuwwal', example: '', uses: ['duurloop', 'lange tocht'], access: '', sources: [], climbM, climbs: [{ name: '', lengthM: 500, gainM: climbM, gradePct: 8, surface: 'onverhard' }] }));

describe('the climb the loop cannot give', () => {
  const offer = { view: { kind: 'offer' as const, from: 200, to: 100, question: 'q', ways: ['Ernaartoe gaan.'] }, accept: vi.fn(), later: vi.fn(), undo: vi.fn() };
  it('says that no hill was found when the route climbs nothing', () => {
    show(model(short({ ascent: offer, pickedOutcome: { ok: true as const, proposal: { ...flatLoop, ascentM: 0 } } })));
    const card = document.querySelector('[data-route-card] [data-said]')!;
    expect(card.textContent).toContain('Hier is geen helling gevonden voor de 200\u00a0m.');
    expect(card.textContent).not.toContain('klimt 0 van');
  });
  it('is one line and the tiles under the numbers, and nothing changes without a tap', () => {
    const m = model(short({ ascent: offer }));
    show(m);
    const card = document.querySelector('[data-route-card] [data-said]')!;
    expect(card.textContent).toContain('Deze route klimt 100 van de 200\u00a0m.');
    expect(card.textContent).toContain('Hier, met minder klimmenDan 100\u00a0m klimmen');
    expect(said()).not.toContain('Ernaartoe gaan.');
    expect([offer.accept, offer.later, offer.undo, m.pickStart].every((f) => (f as ReturnType<typeof vi.fn>).mock.calls.length === 0)).toBe(true);
    act(() => button('Niet nu')!.click());
    expect(offer.later).toHaveBeenCalledOnce();
    expect(offer.accept).not.toHaveBeenCalled();
    act(() => tile('Hier, met minder klimmen')!.click());
    expect(offer.accept).toHaveBeenCalledOnce();
  });
  it('after Akkoord the same tile is chosen and "Terugzetten" stands on it', () => {
    const undo = vi.fn();
    const lowered = { ...target, distanceKm: 7, ascentM: 100 };
    show(model({ ...short({ ascent: { view: { kind: 'lowered', from: 200, to: 100, line: 'l' }, accept: vi.fn(), later: vi.fn(), undo } }), target: lowered }));
    expect(document.querySelector('[data-climb-ask]')!.textContent).toContain('De training vraagt voor nu 100\u00a0m in plaats van 200\u00a0m.');
    const here = tile('Hier, met minder klimmen')!;
    expect(here.getAttribute('aria-pressed')).toBe('true');
    expect(here.textContent).toContain('Terugzetten');
    expect(button('Niet nu')).toBeUndefined();
    act(() => here.click());
    expect(undo).toHaveBeenCalledOnce();
  });
  it('over the hill you start at nothing is amber: a bar with what fits, both routes, and a tap takes the other', () => {
    const pick = vi.fn();
    const asked: RouteTarget = { ...hilly, ascentM: 300, hillRepeats: false, run: { paceSecKm: 467, flatKm: 9, minutes: 70 } };
    const over: RouteProposal = { ...flatLoop, style: 'simple', ascentM: 180, distanceM: 7_900, repeats: 5, hill: { kind: 'varied', most: 231, lapM: 900, top: HERE, sides: [] } };
    const choice = { rows: [{ kind: 'varied' as const, times: 5, ascentM: 180, picked: true }, { kind: 'steepest' as const, times: 9, ascentM: 230, picked: false }], pick };
    show(model({ target: asked, trainingTarget: asked, picked: 'simple', order: ['simple'], okStyles: ['simple'], pickedOutcome: { ok: true, proposal: over }, hillChoice: choice }));
    const card = document.querySelector('[data-route-card]')!;
    expect(card.textContent).toContain('Over de heuvel');
    expect(card.querySelector('[data-hill-bar]')!.textContent).toBe('In 70\u00a0min past hier hooguit 230\u00a0mTraining 300\u00a0m');
    expect(card.innerHTML).not.toContain('--color-warning');
    expect(document.querySelector('[data-climb-ask]')).toBeNull();
    expect(tile('Afwisselend')!.getAttribute('aria-pressed')).toBe('true');
    expect(tile('Meeste hoogte')!.textContent).toContain('9\u00a0keer omhoog, 230\u00a0m');
    act(() => tile('Meeste hoogte')!.click());
    expect(pick).toHaveBeenCalledWith('steepest');
  });
  it('offers a hill of the row with how often you go up, also after "Niet nu", and none with leg pain', () => {
    guide.spots = spots(['Zandrug', 12, 40]);
    const choosePlace = vi.fn();
    show(model(short({ choosePlace })));
    expect(tile('Zandrug')!.textContent).toContain('5\u00a0keer omhoog');
    expect(said()).not.toContain('wel haalt');
    act(() => tile('Zandrug')!.click());
    expect(choosePlace).toHaveBeenCalledWith(expect.objectContaining({ name: 'Zandrug' }));
    app.sessionLogs = [{ completedDate: todayISO(), painReports: [{ area: 'Knie', score: 7 }] }];
    show(model(short({ choosePlace })));
    expect(tile('Zandrug')).toBeUndefined();
    app.sessionLogs = [];
    guide.spots = [];
  });
  it('in the half panel one row of two with "Niet nu" on the line above; a second hill waits in the open panel', () => {
    guide.spots = spots(['Zandrug', 12, 40], ['Keienberg', 20, 40]);
    const offer = { view: { kind: 'offer', question: 'q', from: 200, to: 100 }, accept: vi.fn(), later: vi.fn(), undo: vi.fn() };
    show(model(short({ choosePlace: vi.fn(), ascent: offer as never })));
    const grid = () => document.querySelector('[data-climb-ask] .grid')!;
    expect(grid().querySelectorAll('[data-climb-tile]')).toHaveLength(2);
    expect(button('Niet nu')!.closest('.grid')).toBeNull();
    openPanel();
    expect(grid().querySelectorAll('[data-climb-tile]')).toHaveLength(3);
    guide.spots = [];
  });
  it('stays in the card after an answer to a tap, never loose under it', () => {
    show(model(short({ adjustFail: 'Geen kortere route gevonden. De route blijft zoals hij was.', ascent: { view: { kind: 'offer', question: 'q', from: 200, to: 100 }, accept: vi.fn(), later: vi.fn(), undo: vi.fn() } as never })));
    openPanel();
    const asks = [...document.querySelectorAll('[data-climb-ask]')];
    expect(asks).toHaveLength(1);
    expect(asks[0].closest('[data-route-card]')).not.toBeNull();
  });
  it('keeps climbing or distance on screen after the choice solved it, in the open panel with what each gives', () => {
    const pick = vi.fn();
    const setChosen = vi.fn();
    const chosen = rows.map((r) => ({ ...r, picked: r.priority === 'distance' }));
    show(model({ ...short(), pickedOutcome: { ok: true, proposal: enough }, loopChoice: { rows: chosen, pick }, setChosen }));
    openPanel();
    expect(tile('Hoogtemeters halen')!.textContent).toContain('220 m omhoog');
    act(() => tile('Hoogtemeters halen')!.click());
    expect(pick).toHaveBeenCalledWith('ascent');
    expect(setChosen).toHaveBeenCalledWith('simple');
    expect(button('Terug naar het voorstel')).toBeDefined();
  });
  it('"Over deze route" says nothing of what is not around you once a place is offered, and holds no card in a card', () => {
    guide.spots = spots(['Zandrug', 12, 40]);
    show(model(short({ foundLines: ['Geen heuvels op loopafstand, binnen 3 km.'], plus: { kind: 'treadmill', title: 'T', brief: 'F.', facts: 'F.', sum: 'S', noSpotLine: 'N', info: 'i', href: '/plekken' } as never })));
    act(() => (document.querySelector('[data-route-card] button[aria-label^="Over deze route"]') as HTMLButtonElement ?? button('Over deze route')!).click());
    const details = document.querySelector('[data-route-details]')!;
    expect(details.textContent).not.toContain('Geen heuvels');
    expect(details.querySelector('[data-plus]')!.className).not.toContain('border');
    guide.spots = [];
  });
  it('with a watch link the file still downloads straight from "Over deze route"', () => {
    show(model(short({ sender: {} as never })));
    act(() => (document.querySelector('[data-route-card] button[aria-label^="Over deze route"]') as HTMLButtonElement ?? button('Over deze route')!).click());
    expect([...document.querySelector('[data-route-details]')!.querySelectorAll('button')].map((b) => b.textContent)).toContain('GPX downloaden');
  });
  it('after sharing to a watch app "GPX downloaden" stands once, with the details open too', async () => {
    vi.mocked(sendRouteGpx).mockResolvedValue({ kind: 'offered' } as never);
    show(model(short({ sender: {} as never })));
    await act(async () => { (document.querySelector('button[aria-label="Route naar je horloge of als bestand"]') as HTMLButtonElement ?? button('Route delen')!).click(); });
    act(() => (document.querySelector('[data-route-card] button[aria-label^="Over deze route"]') as HTMLButtonElement ?? button('Over deze route')!).click());
    expect([...document.querySelectorAll('button')].filter((b) => b.textContent === 'GPX downloaden')).toHaveLength(1);
  });
  it('the climbing you can add elsewhere waits behind "Over deze route"', () => {
    const extra = { plus: { kind: 'treadmill', title: 'Buiten plus de loopband', brief: 'Feiten.', facts: 'Feiten.', sum: 'Samen.', noSpotLine: 'Geen trap.', info: 'i', href: '/plekken' } } as unknown as Partial<RouteSearchModel>;
    show(model(short(extra)));
    expect(said()).not.toContain('Buiten plus de loopband');
    act(() => (document.querySelector('[data-route-card] button[aria-label^="Over deze route"]') as HTMLButtonElement ?? button('Over deze route')!).click());
    expect(document.querySelector('[data-route-details]')!.textContent).toContain('Feiten.');
  });
});

describe('the details behind the height line', () => {
  it('a loop with a drawing still says what the button opens, without amber', () => {
    const hill = { ...loop, points: loop.points.map((p, i) => ({ ...p, ele: i === 1 ? 60 : 20 })), ascentM: 40 };
    show(model({ pickedOutcome: { ok: true, proposal: hill } }));
    const about = document.querySelector('[data-route-card] button[aria-label^="Over deze route"]')!;
    expect(about.textContent).toContain('Over deze route');
    expect(about.innerHTML).not.toContain('--color-warning');
  });
  it('a tap opens the panel fully and shows them; the line with more wishes is there too', () => {
    show(model({ foundLines: ['Twee hellingen.', 'Ook een trap.'], other: { available: true, busy: false, failLine: '', note: '', windLine: 'Wind.', pick: vi.fn(), viaActive: true, clearVia: vi.fn() } as never }));
    expect(document.querySelector('[data-route-details]')).toBeNull();
    act(() => button('Over deze route')!.click());
    expect(document.querySelector('[data-tray-size]')!.getAttribute('data-tray-size')).toBe('open');
    expect(document.querySelector('[data-route-details]')!.textContent).toContain('Twee hellingen.');
    for (const wish of ['Langs water', 'Meer groen', 'Meer onverhard', 'Richting', 'Zonder punt']) expect(button(wish)).toBeDefined();
    // The four directions fold behind one chip; "Andersom" only where the loop can be turned.
    for (const gone of ['Noord', 'Zuid', 'Andersom']) expect(button(gone)).toBeUndefined();
    // Past your own point, the way back takes the place of the hint and is no third row of chips.
    const wishes = document.querySelector('[role="group"][aria-label="Wat wil je anders"]')!;
    expect(wishes.textContent).not.toContain('Zonder punt');
    // The order and the slim chips that keep them in two rows (measured in the browser).
    expect([...wishes.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Langs water', 'Meer groen', 'Richting', 'Meer onverhard']);
    expect(wishes.className).toContain('[&_.st-chip]:!px-3');
    expect(document.querySelector('[data-tray-size]')!.textContent).not.toContain('Je kunt ook op de kaart tikken');
    act(() => button('Richting')!.click());
    for (const wish of ['Noord', 'Oost', 'Zuid', 'West']) expect(button(wish)).toBeDefined();
    expect(button('Langs water')).toBeUndefined();
    expect(button('Alle opties')).toBeUndefined();
  });
  it('without a point of your own the open panel says you can tap the map', () => {
    show(model());
    act(() => button('Over deze route')!.click());
    expect(document.querySelector('[data-tray-size]')!.textContent).toContain('Je kunt ook op de kaart tikken voor een punt of een stuk.');
    expect(button('Zonder punt')).toBeUndefined();
  });
});

describe('turning the loop and another loop', () => {
  it('"Andersom" turns this loop without a search, "Andere route" asks for another one', () => {
    const reverse = vi.fn();
    const pick = vi.fn();
    show(model({ canReverse: true, reverse, other: { available: true, busy: false, failLine: '', note: '', pick, retry: undefined, choosing: false, cancelVia: vi.fn() } as never }));
    act(() => (document.querySelector('[data-tray-size] > button') as HTMLButtonElement).click());
    act(() => button('Andersom')!.click());
    expect(reverse).toHaveBeenCalledOnce();
    expect(pick).not.toHaveBeenCalled();
    act(() => button('Andere route')!.click());
    expect(pick).toHaveBeenCalledWith('otherSide');
    expect(button('Andere route')!.textContent).toBe('Andere route');
  });
});

describe('a tap on the map', () => {
  const other = { available: true, busy: false, failLine: '', note: '', pick: vi.fn(), applyVia: vi.fn(), choosing: false };
  const actions = () => mapProps.last?.tapActions as ((p: { lat: number; lon: number }) => { label: string; run: () => void }[]) | undefined;
  it('gives "Hierlangs", and on the loop "Vermijd dit stuk": one search by a tap, none without', () => {
    const avoidStretch = vi.fn();
    show(model({ other: other as never, avoidStretch }));
    const on = actions()!({ lat: 50.005, lon: 5 });
    expect(on.map((a) => a.label)).toEqual(['Hierlangs', 'Vermijd dit stuk']);
    expect(other.applyVia).not.toHaveBeenCalled();
    expect(avoidStretch).not.toHaveBeenCalled();
    on[0].run();
    expect(other.applyVia).toHaveBeenCalledOnce();
    on[1].run();
    expect(avoidStretch).toHaveBeenCalledOnce();
    expect(actions()!({ lat: 50.005, lon: 5.2 }).map((a) => a.label)).toEqual(['Hierlangs']);
  });
  it('shows the avoided stretch on the map and says it with a way back', () => {
    const avoidStretch = vi.fn();
    const resetAdjust = vi.fn();
    show(model({ other: other as never, avoidStretch }));
    act(() => actions()!({ lat: 50.005, lon: 5 })[1].run());
    show(model({ other: other as never, avoidStretch, resetAdjust, adjust: { deltaKm: 0, avoid: [{ lat: 50.005, lon: 5, radiusM: 150 }], reversed: [] }, adjustLine: 'Bijgestuurd: 1 stuk vermeden.' }));
    expect(mapProps.last?.piece).toBeDefined();
    expect(mapProps.last?.pieceAvoided).toBe(true);
    expect(document.querySelector('[data-route-card] [data-said]')!.textContent).toContain('Deze route gaat om het stuk heen dat je koos.');
    act(() => button('Terug naar het voorstel')!.click());
    expect(resetAdjust).toHaveBeenCalled();
  });
  it('says why "Hierlangs" did not work, also after "Andere route"', () => {
    const kept = { route: { style: 'adventure', points: [{ lat: 1, lon: 1 }, { lat: 1.1, lon: 1 }], distanceM: 3000, ascentM: 0 }, changing: true, onOther: () => undefined, onStay: () => undefined, onRemove: async () => true };
    show(model({ other: { ...other, failLine: 'Daar ligt geen pad.' } as never }), { kept });
    expect(document.querySelector('[data-route-card] [data-said]')!.textContent).toContain('Daar ligt geen pad.');
  });
  it('gives neither on a kept route or while a search runs', () => {
    show(model({ stage: 'searching', picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(actions()).toBeUndefined();
    show(model({ more: true }));
    expect(actions()).toBeUndefined();
  });
});

describe('no map to look at yet', () => {
  it('the first question stands in the route card over a plain ground, with no map asked for', () => {
    const choose = vi.fn(async () => undefined);
    show(model({ stage: 'first-question', choose, mapStartPoint: HERE, picked: undefined, pickedOutcome: undefined }));
    expect(document.querySelector('[data-map]')).toBeNull();
    expect(document.querySelector('[data-map-ground]')).not.toBeNull();
    const card = document.querySelector('[data-route-card]')!;
    // One sentence, then the choices; where it goes is behind the "i".
    expect([...card.querySelectorAll('p')].map((x) => x.textContent)).toHaveLength(1);
    expect([...card.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['', 'Vanaf hier', 'Thuis', 'Ongeveer', 'Liever niet']);
    expect(said()).not.toContain('BRouter');
    act(() => button('Wat er meegaat')!.click());
    expect(said()).toContain('BRouter');
    expect(choose).not.toHaveBeenCalled();
    act(() => button('Vanaf hier')!.click());
    expect(choose).toHaveBeenCalledWith('here');
    // Three short blocks and one list, with every service and what goes to it.
    for (const service of ['BRouter', 'Valhalla van FOSSGIS', 'OpenStreetMap', 'Open-Meteo', 'Mapterhorn', 'PDOK', 'OpenFreeMap', 'swisstopo', 'EOX']) expect(said()).toContain(service);
    for (const promise of ['niet als startpunt bewaard', 'ongeveer 100 m', 'in je back-up', 'afgerond op ongeveer een kilometer', '700 m', 'zonder je spoor']) expect(said()).toContain(promise);
    expect(document.querySelectorAll('li')).toHaveLength(7);
  });
  it('without a place the card has a button that sets it here', () => {
    show(model({ stage: 'no-place', lat: undefined, lon: undefined, mapStartPoint: undefined, searchAt: undefined, mePoint: undefined, homePoint: undefined, picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    act(() => button('Kies je plaats')!.click());
    expect(document.querySelector('input')).not.toBeNull();
  });
  it('without a map the sources and licences are still reached from the card', () => {
    show(model({ noMap: true }));
    act(() => button('Bronnen en licenties')!.click());
    expect(said()).toContain('Licentie van OpenStreetMap');
  });
  it('without a place the card says so', () => {
    show(model({ stage: 'no-place', lat: undefined, lon: undefined, mapStartPoint: undefined, searchAt: undefined, mePoint: undefined, homePoint: undefined, picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(document.querySelector('[data-route-card]')!.textContent).toContain('Kies eerst een plaats');
    expect(document.querySelector('[data-map]')).toBeNull();
  });
});

describe('no loop, or one kind of loop', () => {
  const plans = { adventure: { ok: true, proposal: loop }, simple: { ok: false, reason: 'nothing' } } as never;
  it('says why one kind is missing in one line', () => {
    show(model({ plans }));
    expect(document.querySelector('[data-route-card]')!.textContent).toContain('Heen en weer kan hier niet.');
  });
  it('says by the wishes why one kind is missing, when the card says something else', () => {
    show(model({ plans, startLine: 'De route begint bij de brug.' }));
    act(() => (document.querySelector('[data-tray-size] > button') as HTMLButtonElement).click());
    expect(document.querySelector('[data-tray-size]')!.textContent).toContain('Heen en weer kan hier niet.');
  });
  it('says why there is none, with another try', () => {
    show(model({ plans: { adventure: { ok: false, reason: 'nothing' }, simple: { ok: false, reason: 'nothing' } } as never, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(said()).toContain('Rondje kan hier niet.');
    expect(button('Opnieuw zoeken')).toBeDefined();
  });
});

describe('more below the fold of the panel', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('shows a soft edge only while the end of the panel is out of sight', () => {
    let seen: (e: { isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class { constructor(fn: typeof seen) { seen = fn; } observe() {} disconnect() {} });
    show(model());
    const edge = () => document.querySelector('[data-more-below]')!.getAttribute('data-more-below');
    expect(edge()).toBe('false');
    act(() => seen([{ isIntersecting: false }]));
    expect(edge()).toBe('true');
    act(() => seen([{ isIntersecting: true }]));
    expect(edge()).toBe('false');
  });
});
