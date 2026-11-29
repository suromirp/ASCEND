// Advies eerst in de Briefing en het blad Anders kiezen (I-174), echt gerenderd zonder DOM. Nagemaakte lus,
// plek en training; geen echte plaatsnamen.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup as renderStatic } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { RouteProposal, RouteTarget } from '../models/route';
import type { SessionTemplate } from '../models/training';
import type { BriefingView } from '../engine/briefing';
import type { PlaceAdvice } from '../engine/placeAdvice';
import { adviceLineView, ADVICE_TEXT } from '../engine/placeAdviceUi';
import type { RouteSearchModel } from './useRouteSearch';
import { MapPlace } from './TrainingBriefing';
import { AnotherChoiceSheet } from './AnotherChoiceSheet';
import { PlaceAdviceLine } from './PlaceAdviceLine';

vi.mock('./motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [], templates: [], weather: {} }) }));
vi.mock('./Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));

const renderToStaticMarkup = (el: ReactNode) => renderStatic(createElement(MemoryRouter, null, el));

const target: RouteTarget = { distanceKm: 7, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const a = loop();
const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 150, hills: 1 });
const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive: PlaceAdvice = { kind: 'advice', stand: 'drive', rule: '0', spot, reason: 'Reden achter de i.' } as PlaceAdvice;
const nearer: PlaceAdvice = { kind: 'advice', stand: 'nearer', rule: '0', spot: { ...spot, minutes: 8, travel: 'walk' }, reason: 'Reden achter de i.' } as PlaceAdvice;
const home: PlaceAdvice = { kind: 'advice', stand: 'home', rule: 'A', indoor: { main: 'treadmill', alternative: 'stairmaster', mainKey: 'run_treadmill_incline' }, miss: 'Je mist hoogtemeters.', reason: 'Reden achter de i.' } as PlaceAdvice;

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

const view: BriefingView = {
  head: { eyebrow: 'HARDLOPEN', purpose: 'Rustig.', dayLine: 'Zo 15 november' },
  heart: { facts: [{ value: '40 min', label: 'totaal' }], zone: 2, steps: false },
  stand: { kind: 'watch', line: 'Vinkt zelf af', manualLabel: 'Zelf invullen' },
  places: [], place: 'run_outdoor_hill', map: { kind: 'route', target, line: '7 km, 200 m stijgen', search: 'open' }, rows: [], hills: false, stopSignals: [], footer: { kind: 'route', label: 'Route naar Garmin Connect', fallback: { kind: 'none' } },
} as unknown as BriefingView;

const render = (advice: PlaceAdvice | undefined, m: RouteSearchModel = model(), own?: { label: string }) => {
  const line = adviceLineView(advice, own);
  return renderToStaticMarkup(createElement(MapPlace, { view, model: m, searchOn: true, declined: false, onTap: () => undefined, onDecline: () => undefined, onBigger: () => undefined, date: '2026-11-29', advice: { line, onWhy: () => undefined, showLoop: own ? true : !(advice?.kind === 'advice' && advice.stand === 'home'), covered: !!line?.coversGoal } }));
};
const buttons = (html: string) => (html.match(/<button/g) ?? []).length;

describe('de Briefing bij een heuveltraining: de adviesregel boven één stille kaart', () => {
  it('rijden: de regel met de plek, de i, één kaart en één lus; geen chips Start bij, geen Groter, geen Kies', () => {
    const html = render(drive);
    expect(html).toContain('Heuveltop Zandrug');
    expect(html).toContain(`aria-label="${ADVICE_TEXT.why}"`);
    expect(html).toContain('aria-label="Groter: de kaart met je lus"');
    expect(html).toContain('>Rondje<');
    expect(html).not.toContain('Heen en weer');
    for (const word of ['aria-label="Start bij"', '>Groter<', '>Kies<', 'Waar train je?']) expect(html).not.toContain(word);
  });
  it('een heuvel dichterbij: dezelfde indeling met de lopende plek', () => {
    const html = render(nearer);
    expect(html).toContain('Heuveltop Zandrug');
    expect(html).toContain('aria-label="Groter: de kaart met je lus"');
  });
  it('binnen: de regel met het gemis, de lus staat er niet (Anders kiezen heeft hem)', () => {
    const html = render(home);
    expect(html).toContain('Je mist hoogtemeters.');
    expect(html).not.toContain('>Rondje<');
    expect(html).not.toContain('Groter: de kaart met je lus');
  });
  it('doe het hier: de getallen in de regel', () => {
    const html = render({ kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 });
    expect(html).toContain('Doe het hier: je lus haalt 280 m, je training vraagt 300.');
    expect(html).toContain('>Rondje<');
  });
  it('zoeken: de regel op een vaste hoogte van twee regels, daaronder de zoekstand', () => {
    const html = render({ kind: 'none', cause: 'searching' }, model({ stage: 'searching', plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined }));
    expect(html).toContain('min-height:2.75rem');
    expect(html).toContain('Lussen zoeken');
  });
  it('zonder advies (vlak, geen startpunt, geen kaart of hoogte): de bestaande indeling met Start bij, nooit een leeg scherm', () => {
    const html = render(undefined);
    expect(html).toContain('aria-label="Start bij"');
    expect(html).toContain('>Rondje<');
  });
  it('je plek lukte niet: de chips Start bij en de vraag blijven op de hoofdpagina, nooit een stille Thuis', () => {
    const html = render(undefined, model({ stage: 'ask', ask: { line: 'Je plek lukte niet.', homeOffered: true }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(html).toContain('aria-label="Start bij"');
    expect(html).toContain('Je plek lukte niet.');
  });
  it('een eigen keuze: de regel zegt dat je zelf koos, zonder i', () => {
    const html = render(drive, model(), { label: 'Hardlopen, buiten op een heuvel' });
    expect(html).toContain('Je koos zelf: Hardlopen, buiten op een heuvel.');
    expect(html).not.toContain(`aria-label="${ADVICE_TEXT.why}"`);
  });
  it('de lange plaatsnaam: de hoofdzin loopt over hoogstens twee regels en niets heeft een vaste breedte', () => {
    const html = render({ ...drive, spot: { ...spot, name: 'Heuveltop Zandrug bij de Oude Zandweg' } } as PlaceAdvice);
    expect(html).toContain('line-clamp-2');
    expect(html).toContain('min-w-0');
    expect(html).not.toMatch(/w-\[\d{3,}px\]/);
  });
  it('hoogstens drie tikdoelen in het stuk plek en route zelf (de i en de kaart); de rij knoppen en de hoofdknop komen uit de Briefing, samen vijf', () => {
    expect(buttons(render(drive))).toBeLessThanOrEqual(3);
  });
  it('viel Heen en weer weg bij een heuveltraining, dan zegt de regel dat het een Rondje is', () => {
    const m = model({ order: ['simple', 'adventure'], plans: { simple: { ok: false, reason: 'nothing' }, adventure: { ok: true, proposal: a } } as unknown as RouteSearchModel['plans'], okStyles: ['adventure'] });
    expect(render(drive, m)).toContain('Heen en weer lukte niet, dit is een Rondje.');
    expect(render(drive)).not.toContain('lukte niet');
  });
  it('geen antwoord van de routeplanner: één foutregel voor de zoektocht, niet per lus een uitkomst', () => {
    const m = model({ plans: { adventure: { ok: false, reason: 'network' }, simple: { ok: false, reason: 'nothing' } } as unknown as RouteSearchModel['plans'], okStyles: [], picked: undefined, pickedOutcome: undefined });
    const html = render(undefined, m);
    expect(html).toContain('De routeplanner antwoordde niet.');
    expect(html).not.toContain('Geen helling gevonden');
    expect(html).not.toContain('Rondje:');
  });
  it('de regel zelf draagt de i die het blad Waarom dit advies opent', () => {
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

describe('het blad Anders kiezen', () => {
  it('de rijen staan in een vaste volgorde van groot naar klein, met Terug naar het advies onderaan', () => {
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
  it('de manier die het advies kiest draagt het woord Advies', () => {
    const html = sheet();
    expect(html).toContain('Hardlopen, buiten op een heuvel');
    expect(html).toContain(ADVICE_TEXT.tag);
    expect(html).toContain('Loopband op helling');
  });
  it('een training zonder meerdere manieren: geen rij Waar train je?; zonder lus ook geen Start bij', () => {
    const html = sheet({ places: [places[0]], startShown: false }, model({ plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined }));
    for (const row of ['place', 'start', 'loopForm', 'back']) expect(rowsOf(html)).not.toContain(row);
  });
  it('de lussen heten Rondje en Heen en weer, nooit Simpel of Avontuurlijk', () => {
    const html = sheet();
    expect(html).toContain('Rondje');
    expect(html).toContain('Heen en weer');
    expect(html).not.toMatch(/Simpel|Avontuurlijk/);
  });
  it('de titel is Anders kiezen', () => {
    expect(sheet()).toContain(ADVICE_TEXT.another);
  });
  it('de plek uit het advies staat bij Start bij met de minuten rijden', () => {
    const html = sheet({ spot: { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive', lat: 52, lon: 5 } }, model({ choosePlace: async () => undefined } as unknown as Partial<RouteSearchModel>));
    expect(html).toContain('Heuveltop Zandrug, 20 minuten rijden');
  });
});
