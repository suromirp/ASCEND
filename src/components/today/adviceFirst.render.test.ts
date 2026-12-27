// The loop, place and training are made up; no real place names.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup as renderStatic } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { RouteProposal, RouteTarget } from '../../models/route';
import type { SessionTemplate } from '../../models/training';
import type { PlaceAdvice } from '../../engine/route/placeAdvice';
import { adviceLineView, ADVICE_TEXT } from '../../engine/route/placeAdviceUi';
import type { RouteSearchModel } from '../route/search/routeSearchModel';
import { AnotherChoiceSheet } from '../planning/AnotherChoiceSheet';
import { PlaceAdviceLine } from '../route/PlaceAdviceLine';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [], templates: [], weather: {} }) }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));

const renderToStaticMarkup = (el: ReactNode) => renderStatic(createElement(MemoryRouter, null, el));

const target: RouteTarget = { distanceKm: 7, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const a = loop();
const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 150, hills: 1 });
const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive: PlaceAdvice = { kind: 'advice', state: 'drive', rule: '0', spot, reason: 'Reden achter de i.' } as PlaceAdvice;

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'plans', lat: 52, lon: 5, target, startLine: '', choose: async () => undefined,
    startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'home', label: 'Thuis', placeId: 'h' }, { kind: 'other', label: 'Andere plek' }], startChip: 'here', savedStarts: [], placeStart: undefined, homePoint: undefined, pickStart: () => undefined, mePoint: undefined, hasHome: true, makeHome: async () => false, tapPoint: undefined,
    order: ['adventure', 'simple'], plans: { adventure: { ok: true, proposal: a }, simple: { ok: true, proposal: s } }, okStyles: ['adventure', 'simple'], picked: 'adventure', pickedOutcome: { ok: true, proposal: a },
    setChosen: () => undefined, mapRoutes: [{ style: 'adventure', points: a.points }], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', setPhoto: () => undefined, hereMode: false, noMap: false, markNoMap: () => undefined,
    startOnMap: async () => ({ ok: false, line: '' }), steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: 'Hoogstens een halve minuut.', limitMs: 30_000, searchKey: 'k',
    foundLines: [], mapLine: '', sources: [], parts: [], retry: () => undefined, sender: null,
    trainingTarget: target, adjust: { deltaKm: 0, avoid: [], reversed: [] }, adjustLine: '', adjustFail: '', canReverse: false, reverse: () => undefined, stepLength: () => undefined, avoidStretch: () => undefined, resetAdjust: () => undefined,
    other: { available: false, windLine: '', busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined, choosing: false, beginVia: () => undefined, cancelVia: () => undefined, applyVia: () => undefined, viaActive: false, clearVia: () => undefined },
    pieces: [], ask: undefined, retryHere: () => undefined, failLine: '', ...over,
  } as unknown as RouteSearchModel;
}

describe('the advice line', () => {
  it('an own choice: the line says that you chose yourself, without i', () => {
    const html = renderToStaticMarkup(createElement(PlaceAdviceLine, { view: adviceLineView(drive, { label: 'Hardlopen, buiten op een heuvel' })!, onWhy: () => undefined }));
    expect(html).toContain('Je doet het deze keer zo: Hardlopen, buiten op een heuvel.');
    expect(html).not.toContain(`aria-label="${ADVICE_TEXT.why}"`);
  });
  it('the line itself carries the i that opens the sheet Waarom dit advies', () => {
    const html = renderToStaticMarkup(createElement(PlaceAdviceLine, { view: adviceLineView(drive)!, onWhy: () => undefined }));
    expect(html).toContain('data-advice-line');
    expect(html).toContain(ADVICE_TEXT.why);
  });
});

const template = { id: 't1', name: 'Heuvelloop', type: 'run' } as unknown as SessionTemplate;
const places = [
  { key: 'run_outdoor_hill', label: 'Hardlopen, buiten op een heuvel', roleLabel: 'Beste keuze', environment: 'outdoor', locked: false },
  { key: 'run_treadmill_incline', label: 'Loopband op helling', roleLabel: 'Ook goed', environment: 'indoor', locked: false },
] as unknown as Parameters<typeof AnotherChoiceSheet>[0]['places'];
const sheet = (over: Partial<Parameters<typeof AnotherChoiceSheet>[0]> = {}, m: RouteSearchModel = model()) =>
  renderToStaticMarkup(createElement(AnotherChoiceSheet, { template, model: m, places, chosenPlace: 'run_outdoor_hill', advisedPlace: 'run_outdoor_hill', onPickPlace: () => undefined, deviates: false, onBack: () => undefined, startShown: true, onFull: () => undefined, onClose: () => undefined, ...over }));
const rowsOf = (html: string) => (/data-another-rows="([^"]*)"/.exec(html)?.[1] ?? '').split(' ').filter(Boolean);

describe('the sheet Anders kiezen', () => {
  it('the rows are in a fixed order from large to small, with Terug naar het advies at the bottom', () => {
    const m = model({
      loopChoice: { rows: [{ id: 'climb', label: 'Hoogtemeters halen', line: '', chosen: true }, { id: 'distance', label: 'Afstand houden', line: '', chosen: false }], pick: () => undefined },
      plus: { line: 'Plus.' },
      other: { ...model().other, available: true },
    } as unknown as Partial<RouteSearchModel>);
    const html = sheet({ deviates: true, gpx: { busy: false, onDownload: () => undefined } }, m);
    expect(rowsOf(html)).toEqual(['place', 'start', 'loopForm', 'priority', 'plus', 'otherLoop', 'adjust', 'gpx', 'back']);
    expect(html).toContain(ADVICE_TEXT.back);
    expect(html).toContain('GPX downloaden');
  });
  it('the way that the advice chooses carries the word Advies', () => {
    const html = sheet();
    expect(html).toContain('Hardlopen, buiten op een heuvel');
    expect(html).toContain(ADVICE_TEXT.tag);
    expect(html).toContain('Loopband op helling');
  });
  it('a training without several ways: no row Waar train je?; without loop no Start bij either', () => {
    const html = sheet({ places: [places[0]], startShown: false }, model({ plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined }));
    for (const row of ['place', 'start', 'loopForm', 'back']) expect(rowsOf(html)).not.toContain(row);
  });
  it('the loops are called Rondje and Heen en weer, never Simpel or Avontuurlijk', () => {
    const html = sheet();
    expect(html).toContain('Rondje');
    expect(html).toContain('Heen en weer');
    expect(html).not.toMatch(/Simpel|Avontuurlijk/);
  });
  it('the title is Anders kiezen', () => {
    expect(sheet()).toContain(ADVICE_TEXT.another);
  });
  it('the place from the advice is at Start bij with the minutes of driving', () => {
    const html = sheet({ spot: { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive', lat: 52, lon: 5 } }, model({ choosePlace: async () => undefined } as unknown as Partial<RouteSearchModel>));
    expect(html).toContain('Heuveltop Zandrug, 20 minuten rijden');
  });
});

describe('Anders kiezen with an indoor way chosen', () => {
  const m = () => model({
    loopChoice: { rows: [{ priority: 'ascent', label: 'Hoogtemeters halen', sum: '', picked: true, advised: true }], pick: () => undefined },
    foundLines: ['Een zin over de kaart.'],
    other: { ...model().other, available: true },
  } as unknown as Partial<RouteSearchModel>);
  const props = { gpx: { busy: false, onDownload: () => undefined } };

  it('shows nothing about an outdoor loop, although the last search is still there', () => {
    const html = sheet({ ...props, chosenPlace: 'run_treadmill', template: { ...template, id: 'tpl_easy_run' } }, m());
    expect(rowsOf(html)).toEqual(['place']);
    for (const word of ['>Rondje<', 'Andere route', 'Bijsturen', 'GPX downloaden', 'Een zin over de kaart.']) expect(html).not.toContain(word);
  });
  it('brings the rows back when you choose outside again', () => {
    const html = sheet({ ...props, template: { ...template, id: 'tpl_easy_run' } }, m());
    expect(rowsOf(html)).toEqual(['place', 'start', 'loopForm', 'priority', 'otherLoop', 'adjust', 'gpx']);
  });
});
