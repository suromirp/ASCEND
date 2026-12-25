import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteProposal, RouteTarget } from '../../models/route';
import type { BriefingView } from '../../engine/today/briefing/briefingModel';
import type { RouteSearchModel } from '../route/search/routeSearchModel';
import { CHOOSE_PLACE, MapPlace, NO_PLACE_BRIEFING } from './briefing/MapPlace';
import { BRIEFING_MAP_HEIGHT, NO_PLACE_LINE, OFFLINE_LINE } from '../../engine/route/routeSheet';

// The motion mode reads the settings of the app; here it is fixed at "Vol".
vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));

// The loop and the training are made up.
const target: RouteTarget = { distanceKm: 7, ascentM: 40 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 50, repeatedShare: 0, hills: 1, ...over });

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'searching', lat: 52, lon: 5, target, startLine: '', choose: async () => undefined,
    startChips: [{ kind: 'here', label: 'Waar je nu bent' }], startChip: 'here', savedStarts: [], placeStart: undefined, homePoint: undefined, pickStart: () => undefined, mePoint: undefined, hasHome: false, makeHome: async () => false, tapPoint: undefined,
    order: ['adventure', 'simple'], plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined,
    setChosen: () => undefined, mapRoutes: [], mapStartPoint: undefined, base: 'none', photo: 'map', setPhoto: () => undefined, hereMode: false, noMap: false, markNoMap: () => undefined,
    startOnMap: async () => ({ ok: false, line: '' }), steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: 'Hoogstens een halve minuut.', limitMs: 30_000, searchKey: 'k',
    foundLines: [], mapLine: '', sources: [], parts: [], retry: () => undefined, sender: null,
    trainingTarget: target, adjust: { deltaKm: 0, avoid: [], reversed: [] }, adjustLine: '', adjustFail: '', canReverse: false, reverse: () => undefined, stepLength: () => undefined, avoidStretch: () => undefined, resetAdjust: () => undefined, other: { available: false, startKind: 'here', windLine: '', busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined, choosing: false, beginVia: () => undefined, cancelVia: () => undefined, applyVia: () => undefined, viaActive: false, clearVia: () => undefined }, pieces: [], ask: undefined, retryHere: () => undefined, failLine: '', ...over,
  };
}

const routeView = (search: 'open' | 'tap' = 'open'): BriefingView => ({
  head: { eyebrow: 'HARDLOPEN', purpose: 'Rustig.', dayLine: 'Zo 15 november' },
  heart: { facts: [{ value: '40 min', label: 'totaal' }], zone: 2, steps: false },
  state: { kind: 'watch', line: 'Afvinken gaat vanzelf', manualLabel: 'Zelf invullen' },
  places: [], place: 'run_outdoor', map: { kind: 'route', target, line: '7 km, 40 m stijgen', search }, rows: [], hills: false, stopSignals: [], footer: { kind: 'route', label: 'Route delen', fallback: { kind: 'none' } },
});

const render = (view: BriefingView, m: RouteSearchModel, { searchOn = true, declined = false } = {}) =>
  renderToStaticMarkup(createElement(MapPlace, { view, model: m, searchOn, declined, onTap: () => undefined, onDecline: () => undefined, onBigger: () => undefined }));

describe('the place of the map in the Briefing', () => {
  it('searching: the search state at the lower fixed height, with your training below it', () => {
    const html = render(routeView(), model());
    expect(html).toContain('Lussen zoeken');
    expect(html).toContain(`height:${BRIEFING_MAP_HEIGHT}`);
    expect(html).toContain('Je training: 7 km, 40 m stijgen.');
  });
  it('no network: the line and Opnieuw zoeken in the place of the map, at the lower height', () => {
    const html = render(routeView(), model({ stage: 'offline' }));
    expect(html).toContain(OFFLINE_LINE);
    expect(html).toContain('>Opnieuw zoeken<');
    expect(html).toContain(`height:${BRIEFING_MAP_HEIGHT}`);
  });
  it('Lus zoeken on Na een tik (or later than tomorrow): no search state yet, but Zoek een lus', () => {
    const html = render(routeView('tap'), model(), { searchOn: false });
    expect(html).toContain('Zoek een lus');
    expect(html).not.toContain('Lussen zoeken');
  });
  it('Na een tik and no yes yet: first Zoek een lus, not the first question yet', () => {
    const html = render(routeView('tap'), model({ stage: 'first-question' }), { searchOn: false });
    expect(html).toContain('Zoek een lus');
    expect(html).not.toContain('Liever niet');
  });
  it('the first time: the first question unchanged; after Liever niet one row Zoek een lus', () => {
    expect(render(routeView(), model({ stage: 'first-question' }))).toContain('>Liever niet<');
    const declined = render(routeView(), model({ stage: 'first-question' }), { declined: true });
    expect(declined).toContain('Zoek een lus');
    expect(declined).not.toContain('Liever niet');
  });
  it('no place: no dead-end sentence, but the way to the place choice', () => {
    const html = renderToStaticMarkup(createElement(MapPlace, { view: routeView(), model: model({ stage: 'no-place' }), searchOn: true, declined: false, onTap: () => undefined, onDecline: () => undefined, onBigger: () => undefined, onPlace: () => undefined }));
    expect(html).toContain(NO_PLACE_BRIEFING);
    expect(html).toContain(`>${CHOOSE_PLACE}`);
    expect(html).not.toContain(NO_PLACE_LINE);
  });
  it('one loop: one loop with its name, title and facts; the other loop, Kies and Groter are not there', () => {
    const a = loop();
    const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 0, hills: 0, repeats: undefined });
    const html = render(routeView(), model({ stage: 'plans', plans: { adventure: { ok: true, proposal: a }, simple: { ok: true, proposal: s } }, okStyles: ['adventure', 'simple'], picked: 'adventure', pickedOutcome: { ok: true, proposal: a } }));
    expect(html).toContain('>Rondje<');
    expect(html).toContain('Eén lus langs een helling · 7,2 km · 50 hoogtemeters');
    expect(html).not.toContain('Heen en weer');
    expect(html).not.toContain('>Kies<');
    expect(html).not.toContain('>Groter<');
    expect(html).not.toMatch(/Simpel|Avontuurlijk/);
  });
  // What to set on the treadmill is in the line below, not on a card of its own.
  it('Loopband or indoors: nothing in the place of the map, no search', () => {
    const view: BriefingView = { ...routeView(), place: 'run_treadmill', map: { kind: 'place' } };
    const html = render(view, model());
    expect(html).toBe('');
  });
  it('Route voorstellen off: nothing in the place of the map', () => {
    expect(render({ ...routeView(), map: { kind: 'none' } }, model())).toBe('');
  });
});
