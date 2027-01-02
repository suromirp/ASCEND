// @vitest-environment happy-dom
// The route in the Briefing, rendered: what lies behind the panel, what the panel says about it and the bar. The loops,
// the places and the training are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RouteProposal, RouteTarget } from '../../../models/route';
import type { PlannedSession } from '../../../models/training';
import type { PlaceAdvice } from '../../../engine/route/placeAdvice';
import { TEST_PAIN } from '../../../data/sessionStyle';
import { BRIEFING_TEXT } from '../../../engine/today/briefing/briefingText';
import { buildSessionBrief } from '../../../engine/today/sessionBrief';
import { ADVICE_TEXT } from '../../../engine/route/placeAdviceUi';
import { askStartLine, planStart, START_LINE_EXACT } from '../../../engine/route/routeStart';
import { START_LOCATE_LIMIT_MS } from '../../../storage/route/routeStart';
import { NO_PLACE_LINE, OFFLINE_LINE } from '../../../engine/route/routeSheet';
import { briefingText } from '../../../text/briefing';
import { routeStartText } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { addDays, todayISO } from '../../../utils/dates';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { TrainingBriefing } from './TrainingBriefing';

const { templates, program } = buildDefaultProgramData();
const HILLS = templates.find((t) => t.id === 'tpl_hill_intervals')!;
const EASY = templates.find((t) => t.id === 'tpl_easy_run')!;
const TODAY = todayISO();
const row = (templateId: string, date = TODAY): PlannedSession => ({ id: 'p1', templateId, scheduledDate: date, weekStartDate: date, status: 'planned', order: 0 });

const target: RouteTarget = { distanceKm: 7, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0, ele: 10 }, { lat: 0.01, lon: 0, ele: 60 }], distanceM: 7_200, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const a = loop();
const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 190, hills: 1 });
const spot = { name: 'Heuveltop Zandrug', minutes: 20, travel: 'drive' as const, point: { lat: 52, lon: 5 }, spotId: 'x' };
const drive = { kind: 'advice', state: 'drive', rule: '0', spot, reason: 'Reden achter de i.' } as PlaceAdvice;
const nearer = { kind: 'advice', state: 'nearer', rule: '0', spot: { ...spot, minutes: 8, travel: 'walk' }, reason: 'Reden achter de i.' } as PlaceAdvice;
const home = { kind: 'advice', state: 'home', rule: 'A', indoor: { main: 'treadmill', mainKey: 'incline_treadmill_intervals' }, miss: 'Je mist hoogtemeters.', reason: 'Reden achter de i.' } as PlaceAdvice;

interface ScreenProps { kept?: { onRemove: () => unknown }; keep?: { onKeep: () => void }; onTake?: () => void; onWithout?: () => void; onClose: () => void; onDecline: () => void; ways: { onPick: (key: string) => void } }
const fake = vi.hoisted(() => ({ place: undefined as string | undefined, model: {} as unknown, advice: undefined as unknown, motion: 'full', settings: {} as object, none: [], planned: [] as unknown[], enabled: undefined as boolean | undefined, weather: undefined as unknown, routes: [] as unknown[], screen: undefined as ScreenProps | undefined, update: vi.fn(async () => undefined as void) }));
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: fake.settings, sessionLogs: fake.none, plannedSessions: fake.planned, templates, program, weather: {}, leavePeriods: fake.none, injuryNotes: fake.none, updateSettings: fake.update, goals: fake.none, trainingGoals: fake.none, goalMilestones: fake.none, strengthExternal: fake.none, strengthProgramStrategies: fake.none }),
}));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => fake.motion }));
vi.mock('../../../storage/route/trainingPlace', () => ({ peekTrainingPlaces: () => (fake.place ? { p1: fake.place } : {}), getTrainingPlace: async () => fake.place, getTrainingPlaces: async () => (fake.place ? { p1: fake.place } : {}), onTrainingPlaceChange: () => () => undefined, saveTrainingPlace: async () => true, clearTrainingPlace: async () => true }));
vi.mock('../../weather/usePlaceWeather', () => ({ usePlaceWeather: (target: unknown) => { fake.weather = target; return undefined; } }));
vi.mock('../../../state/useSessionRoutes', () => ({ useSessionRoutes: () => fake.routes }));
vi.mock('../../route/HillsNearbyLine', () => ({ HillsNearbyLine: () => 'HILLS-LINE' }));
vi.mock('../../route/start/RouteStartScreen', () => ({ RouteStartScreen: (props: ScreenProps) => { fake.screen = props; return null; } }));
vi.mock('../../route/usePlaceAdvice', () => ({ usePlaceAdvice: () => fake.advice }));
vi.mock('../../route/search/useRouteSearch', () => ({ useRouteSearch: (o: { enabled?: boolean }) => { fake.enabled = o.enabled; return fake.model; } }));

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'plans', lat: 52, lon: 5, target, trainingTarget: target, startLine: '',
    startChips: [{ kind: 'here', label: 'Vanaf hier' }, { kind: 'home', label: 'Thuis', placeId: 'h' }, { kind: 'other', label: 'Andere plek' }], startChip: 'here', savedStarts: [], hasHome: true,
    order: ['adventure', 'simple'], plans: { adventure: { ok: true, proposal: a }, simple: { ok: true, proposal: s } }, okStyles: ['adventure', 'simple'], picked: 'adventure', pickedOutcome: { ok: true, proposal: a },
    mapRoutes: [{ style: 'adventure', points: a.points }], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: 'Hoogstens een halve minuut.', limitMs: 30_000, searchKey: 'k',
    foundLines: [], mapLine: '', sources: [], parts: [], sender: null, adjust: { deltaKm: 0, avoid: [], reversed: [] }, adjustLine: '', adjustFail: '',
    other: { available: false, windLine: '', busy: false, failLine: '', note: '' }, pieces: [], failLine: '', ...over,
  } as unknown as RouteSearchModel;
}
const NO_LOOP = { plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] };

const render = (m: RouteSearchModel = model(), { advice, template = HILLS, date = TODAY, byHand = true }: { advice?: PlaceAdvice; template?: typeof HILLS; date?: string; byHand?: boolean } = {}) => {
  fake.model = m;
  fake.advice = advice;
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template, session: row(template.id, date), date, program, onClose: () => undefined, ...(byHand ? { onManual: () => undefined } : {}) })));
};
const LOOP_MAP = `aria-label="${routeWayText.map.bigger}"`;
const kindOfMap = (html: string) => /data-briefing-map="(\w+)"/.exec(html)?.[1];
const bar = (html: string) => html.split('data-briefing-bar')[1] ?? '';

beforeEach(() => {
  fake.motion = 'full';
  fake.settings = {};
  fake.planned = [];
  fake.place = undefined;
  fake.routes = [];
  fake.screen = undefined;
  fake.update.mockReset().mockResolvedValue(undefined);
});

describe('the map behind the panel', () => {
  it('is quiet: no Kaart or Luchtfoto and no round buttons; the whole map opens the route screen', () => {
    const html = render();
    expect(kindOfMap(html)).toBe('route');
    expect(html).toContain(LOOP_MAP);
    expect(html).toContain('touch-action:pan-y');
    for (const word of ['>Kaart<', '>Luchtfoto<', 'Naar mijn plek', 'Alles in beeld', 'Bewaar als plek', 'Start hier', '>Groter<', '>Kies<', 'aria-label="Start bij"']) expect(html).not.toContain(word);
  });
  it('lies under a panel at rest, with the figures first and the stop rules one tap away', () => {
    const html = render();
    expect(html).toContain('data-map-panel="rest"');
    expect(html).toContain(briefingText.stopRules);
    const panel = html.split('data-map-panel')[1];
    expect(panel.indexOf('data-figures')).toBeLessThan(panel.indexOf('data-panel-block="stop"'));
  });
  it('shows the numbers of the chosen loop and says nothing about the other one', () => {
    const html = render();
    expect(html).toContain('7,2');
    expect(html).toContain('210');
    expect(html).not.toMatch(/Heen en weer|Simpel|Avontuurlijk/);
  });
  it('searching: the area on the map without a loop, and the step with its bar in the panel', () => {
    const html = render(model({ stage: 'searching', ...NO_LOOP }));
    expect(kindOfMap(html)).toBe('around');
    expect(html).not.toContain(LOOP_MAP);
    expect(html).toContain(`aria-label="${briefingText.openMap}"`);
    expect(html.split('data-briefing-map')[1].split('Je training')[0]).toContain('data-bar=');
    // On the map, so nothing in the panel moves when the search ends.
    expect(html.split(`aria-label="${briefingText.panel}"`)[1]).not.toContain('data-bar=');
  });
  it('while your position is being read no map is asked around your exact home', () => {
    const html = render(model({ stage: 'searching', locating: true, homePoint: { lat: 51.51234, lon: 4.51234 }, mapStartPoint: undefined, ...NO_LOOP }));
    expect(kindOfMap(html)).toBe('none');
  });
  it('is at its end state right away in Rustig and Uit, with the same layout', () => {
    const full = render();
    for (const mode of ['calm', 'off']) {
      fake.motion = mode;
      expect(render()).toBe(full);
    }
  });
});

describe('before there is a loop', () => {
  it('the first question: three ways to say where, nothing on the map yet, and Liever niet', () => {
    const html = render(model({ stage: 'first-question', ...NO_LOOP }));
    expect(html).toContain(briefingText.start.title);
    for (const word of [routeWayText.panel.here, routeWayText.panel.home, routeWayText.panel.approx]) expect(html).toContain(`>${word}<`);
    expect(html).toContain(briefingText.start.line);
    expect(html).toContain(`>${routeWayText.panel.notNow}<`);
    expect(kindOfMap(html)).toBe('none');
  });
  it('the setting Na een tik: today too only the button, and no map', () => {
    fake.settings = { routeSearch: 'tap' };
    const html = render(model({ stage: 'searching', ...NO_LOOP }));
    expect(html).toContain(`>${routeWayText.briefing.search}<`);
    expect(kindOfMap(html)).toBe('none');
  });
  it('after Liever niet: one button to search after all, no question and no map', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    fake.model = model({ stage: 'first-question', ...NO_LOOP });
    fake.advice = undefined;
    const box = document.body.appendChild(document.createElement('div'));
    const root = createRoot(box);
    await act(async () => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template: HILLS, session: row(HILLS.id), date: TODAY, program, onClose: () => undefined }))));
    const button = (word: string) => [...box.querySelectorAll('button')].find((b) => b.textContent === word);
    await act(async () => button(routeWayText.panel.notNow)!.click());
    expect(button(routeWayText.panel.notNow)).toBeUndefined();
    expect(button(routeWayText.briefing.search)).toBeDefined();
    expect(kindOfMap(box.innerHTML)).toBe('none');
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });
  it('later than tomorrow: no search by itself, but Zoek een route, also when the first question was never answered', () => {
    for (const stage of ['searching', 'first-question'] as const) {
      const html = render(model({ stage, ...NO_LOOP }), { date: addDays(TODAY, 4) });
      expect(html).toContain(`>${routeWayText.briefing.search}<`);
      expect(html).not.toContain(briefingText.start.title);
      expect(html).not.toContain('data-bar=');
      expect(kindOfMap(html)).toBe('none');
    }
  });
  it('no network: the line and Opnieuw, and nothing asks for a map', () => {
    const html = render(model({ stage: 'offline', failLine: OFFLINE_LINE, ...NO_LOOP }));
    expect(html).toContain(OFFLINE_LINE);
    expect(html).toContain(`>${routeWayText.panel.again}<`);
    expect(kindOfMap(html)).toBe('none');
  });
  it('no place: no dead-end sentence, but the way to the place choice', () => {
    const html = render(model({ stage: 'no-place', ...NO_LOOP }));
    expect(html).toContain(routeWayText.briefing.noPlace);
    expect(html).toContain(`>${routeWayText.briefing.choosePlace}<`);
    expect(html).not.toContain(NO_PLACE_LINE);
  });
  it('no permission for your location: the question with Opnieuw and Andere plek, no loop and no silent Thuis', () => {
    expect(planStart({ mode: 'here', home: { lat: 51.5, lon: 4.5 }, found: { ok: false, reason: 'denied' } }).kind).toBe('ask');
    const html = render(model({ stage: 'ask', ask: { line: askStartLine('denied', true), homeOffered: true }, askCenter: { kind: 'town', point: { lat: 52.09, lon: 5.12 }, line: '' }, ...NO_LOOP }));
    expect(html).toContain(askStartLine('denied', true));
    expect(html).toContain(`>${routeWayText.panel.again}<`);
    expect(html).toContain(`>${routeStartText.otherPlace}<`);
    expect(html).not.toContain(START_LINE_EXACT);
    expect(START_LOCATE_LIMIT_MS).toBeLessThanOrEqual(15_000);
    expect(kindOfMap(html)).toBe('around');
    expect(html).not.toContain(LOOP_MAP);
  });
  it('no route found: per kind the reason and Opnieuw zoeken, no loop on the map', () => {
    const fail = { ok: false as const, reason: 'nothing' as const };
    const html = render(model({ ...NO_LOOP, plans: { adventure: fail, simple: fail } }));
    expect(html).toContain(`>${routeWayText.briefing.retry}<`);
    expect(html).toContain('Rondje: ');
    expect(html).not.toContain(LOOP_MAP);
  });
  it('no answer from the route planner: one error line for the search, not an outcome per loop', () => {
    const html = render(model({ ...NO_LOOP, plans: { adventure: { ok: false, reason: 'network' }, simple: { ok: false, reason: 'nothing' } } as unknown as RouteSearchModel['plans'] }));
    expect(html).toContain('De routeplanner antwoordde niet.');
    expect(html).not.toContain('Geen helling gevonden');
    expect(html).not.toContain('Rondje:');
  });
});

describe('the advice for a training with climb', () => {
  it('driving: the place with its i, and the loop on the map', () => {
    const html = render(model(), { advice: drive });
    expect(html).toContain('Heuveltop Zandrug');
    expect(html).toContain(`aria-label="${ADVICE_TEXT.why}"`);
    expect(html).toContain(LOOP_MAP);
    expect(html).not.toContain('Waar train je?');
  });
  it('a hill closer by: the same layout with the current place', () => {
    const html = render(model(), { advice: nearer });
    expect(html).toContain('Heuveltop Zandrug');
    expect(html).toContain(LOOP_MAP);
  });
  it('stay in: what you miss, and the programme indoors in place of the map', () => {
    const html = render(model(), { advice: home });
    expect(html).toContain('Je mist hoogtemeters.');
    expect(html).toContain('data-indoor');
    expect(kindOfMap(html)).toBeUndefined();
  });
  it('do it here: the numbers in the line', () => {
    const html = render(model(), { advice: { kind: 'none', cause: 'fits', ascentM: 280, askedM: 300 } as PlaceAdvice });
    expect(html).toContain('Doe het hier: je route haalt 280 m, je training vraagt 300.');
    expect(html).toContain(LOOP_MAP);
  });
  it('while searching the advice line keeps its place, and the bar says what happens', () => {
    const html = render(model({ stage: 'searching', ...NO_LOOP }), { advice: { kind: 'none', cause: 'searching' } as PlaceAdvice });
    expect(html).toContain('data-bar=');
  });
  it('a long place name runs over at most two lines and nothing has a fixed width', () => {
    const html = render(model(), { advice: { ...drive, spot: { ...spot, name: 'Heuveltop Zandrug bij de Oude Zandweg' } } as PlaceAdvice });
    expect(html).toContain('line-clamp-2');
    expect(html).not.toMatch(/ w-\[\d{3,}px\]/);
  });
  it('if Heen en weer was dropped, the panel says that it is a Rondje', () => {
    const m = model({ order: ['simple', 'adventure'], plans: { simple: { ok: false, reason: 'nothing' }, adventure: { ok: true, proposal: a } } as unknown as RouteSearchModel['plans'], okStyles: ['adventure'] });
    expect(render(m, { advice: drive })).toContain('Heen en weer lukte niet, dit is een Rondje.');
    expect(render(model(), { advice: drive })).not.toContain('lukte niet');
  });
});

describe('what the route misses', () => {
  const short = loop({ style: 'simple', distanceM: 5_000, ascentM: 0, hills: 0 });
  const plans = { adventure: { ok: true as const, proposal: a }, simple: { ok: true as const, proposal: short } };
  const amberIn = (html: string) => (html.split('data-figures')[1]?.split('data-briefing-row')[0].match(/color:var\(--color-warning\)/g) ?? []).length;
  it('is amber in the figures of the chosen loop; the other loop does not count', () => {
    expect(amberIn(render(model({ plans }), { template: EASY }))).toBe(0);
    expect(amberIn(render(model({ plans, picked: 'simple', pickedOutcome: { ok: true, proposal: short } }), { template: EASY }))).toBeGreaterThan(0);
  });
});

describe('while a search runs nothing you can tap moves', () => {
  const offer = { ascent: { view: { kind: 'offer', from: 110, to: 50 }, accept: () => undefined, later: () => undefined, undo: () => undefined } } as unknown as Partial<RouteSearchModel>;
  const taps = (html: string) => [...html.split(`aria-label="${briefingText.panel}"`)[1].split('data-briefing-bar')[0].matchAll(/<(?:button|a) [^>]*?(?:aria-label="([^"]*)")?[^>]*>([^<]*)/g)].map((m) => m[1] ?? m[2]);
  it('the question about the climb comes under the tiles, and only when the search is done', () => {
    const busy = render(model({ ...offer, more: true }));
    const done = render(model(offer));
    expect(busy).not.toContain('data-offer="hoogtemeters"');
    expect(done.indexOf('data-offer="hoogtemeters"')).toBeGreaterThan(done.lastIndexOf('data-briefing-row'));
    expect(done.indexOf('data-offer="hoogtemeters"')).toBeLessThan(done.indexOf('data-panel-block="stop"'));
  });
  it('what you could tap while it ran stands in the same order when it is done', () => {
    const before = taps(render(model({ stage: 'searching', ...NO_LOOP })));
    const after = taps(render(model(offer))).filter((name) => name !== briefingText.toQuestion);
    expect(before.length).toBeGreaterThan(3);
    expect(after.slice(0, before.length)).toEqual(before);
  });
  it('the numbers lead to the question, and only when there is one', () => {
    expect(render(model(offer))).toContain(`aria-label="${briefingText.toQuestion}"`);
    expect(render(model())).not.toContain(`aria-label="${briefingText.toQuestion}"`);
  });
  it('when the search itself puts the programme indoors there, a tap on its way does nothing', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let now = 1000;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 0.01));
    fake.model = model();
    fake.advice = undefined;
    const manual = vi.fn();
    const box = document.body.appendChild(document.createElement('div'));
    const root = createRoot(box);
    const draw = () => act(async () => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template: HILLS, session: row(HILLS.id), date: TODAY, program, onClose: () => undefined, onManual: manual }))));
    const done = () => act(async () => [...box.querySelectorAll('button')].find((b) => b.textContent === 'Gedaan')!.click());
    await draw();
    fake.advice = home;
    await draw();
    expect(box.innerHTML).toContain('data-indoor');
    await done();
    expect(manual).not.toHaveBeenCalled();
    now += 700;
    await done();
    expect(manual).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    fake.advice = undefined;
    clock.mockRestore();
    vi.unstubAllGlobals();
  });
  it('a failure that comes up by itself puts Opnieuw where the map was, so a tap on its way does nothing', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const retry = vi.fn();
    fake.model = model();
    fake.advice = undefined;
    const box = document.body.appendChild(document.createElement('div'));
    const root = createRoot(box);
    const draw = () => act(async () => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template: HILLS, session: row(HILLS.id), date: TODAY, program, onClose: () => undefined }))));
    const again = () => [...box.querySelectorAll('button')].find((b) => b.textContent === routeWayText.panel.again)!.click();
    await draw();
    let now = performance.now();
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 0.01));
    fake.model = model({ stage: 'offline', failLine: OFFLINE_LINE, retry, ...NO_LOOP });
    await draw();
    again();
    expect(retry).not.toHaveBeenCalled();
    now += 700;
    again();
    expect(retry).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    clock.mockRestore();
    vi.unstubAllGlobals();
  });
  it('without a loop Gedaan keeps its place beside the route button', () => {
    const fail = { ok: false as const, reason: 'nothing' as const };
    const html = bar(render(model({ ...NO_LOOP, plans: { adventure: fail, simple: fail } })));
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>GPX downloaden/);
    expect(html).toContain('Gedaan');
  });
});

describe('what the panel always keeps', () => {
  it('every stop rule, word for word', () => {
    const signals = buildSessionBrief(HILLS, TODAY, program, {}).stopSignals;
    expect(signals.length).toBeGreaterThan(0);
    const html = render(model(), { template: HILLS }).split('data-panel-block="stop"')[1];
    for (const signal of signals) expect(html).toContain(signal);
  });
  it('an easy run has them behind Wanneer stoppen? only', () => {
    const html = render(model(), { template: EASY });
    expect(html).not.toContain('data-panel-block="stop"');
    expect(html).toContain(briefingText.stopRules);
  });
  it('an easy run with the short test shows the sign of sharp pain, and only that one', () => {
    fake.settings = { shortTestSeries: { answer: 'accepted', paceSecKm: 320, date: TODAY } };
    fake.planned = [row(EASY.id)];
    const stop = render(model(), { template: EASY }).split('data-panel-block="stop"')[1];
    expect(stop).toContain(TEST_PAIN);
    for (const signal of buildSessionBrief(EASY, TODAY, program, {}).stopSignals) expect(stop).not.toContain(signal);
  });
  it('the flat version you chose, with its way back, also when no search runs', () => {
    fake.place = 'hill_blocks_flat';
    const html = render(model({ stage: 'searching', ...NO_LOOP }), { date: addDays(TODAY, 4) });
    fake.place = undefined;
    expect(html).toContain('data-flat-version="chosen"');
    expect(html).toContain('>Terugzetten<');
  });
});

describe('the bar', () => {
  it('without a route to send, Gedaan is a quiet button, so a search can still make the route the main one', () => {
    const html = bar(render(model({ stage: 'first-question', ...NO_LOOP })));
    expect(html).toContain('Gedaan');
    expect(html).not.toContain('--color-accent)');
  });
  it('the route button is there while searching, switched off, so nothing jumps under your thumb', () => {
    expect(bar(render(model({ stage: 'searching', ...NO_LOOP })))).toMatch(/<button[^>]*disabled=""[^>]*>GPX downloaden/);
    expect(bar(render())).toMatch(/<button(?![^>]*disabled="")[^>]*>GPX downloaden/);
  });
  it('never holds more than two buttons', () => {
    for (const byHand of [true, false]) expect((bar(render(model(), { byHand })).match(/<(button|a) /g) ?? []).length).toBeLessThanOrEqual(2);
  });
});

describe('without a route', () => {
  const own = { withoutRoute: [EASY.id] };
  const mount = async (template = EASY, m = model()) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    fake.model = m;
    fake.advice = undefined;
    const box = document.body.appendChild(document.createElement('div'));
    const root = createRoot(box);
    const redraw = () => act(async () => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template, session: row(template.id), date: TODAY, program, onClose: () => undefined, onManual: () => undefined }))));
    await redraw();
    const tap = async (word: string) => act(async () => { [...box.querySelectorAll('button')].find((b) => b.textContent?.includes(word))?.click(); });
    return { box, tap, redraw, done: async () => { await act(async () => root.unmount()); box.remove(); vi.unstubAllGlobals(); } };
  };

  it.each([['with a route', {}], ['without a route', own]])('a tap on the button for stopping opens the stop rules, %s', async (_, settings) => {
    fake.settings = settings;
    fake.model = model();
    const box = document.body.appendChild(document.createElement('div'));
    const root = createRoot(box);
    await act(async () => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template: EASY, session: row(EASY.id), date: TODAY, program, onClose: () => undefined }))));
    const rules = () => [...document.querySelectorAll('h2')].filter((h) => h.textContent === BRIEFING_TEXT.stop);
    expect(rules()).toHaveLength(0);
    await act(async () => [...box.querySelectorAll('button')].find((b) => b.textContent === briefingText.stopRules)!.click());
    expect(rules()).toHaveLength(1);
    await act(async () => root.unmount());
    box.remove();
  });
  it('no map and no search: the training stands there, with a way back and the stop rules', () => {
    fake.settings = own;
    const html = render(model(), { template: EASY });
    expect(fake.enabled).toBe(false);
    expect(html).toContain('data-without-route');
    expect(html).not.toContain('data-briefing-map');
    expect(html).toContain(briefingText.without.search);
    expect(html).toContain(briefingText.stopRules);
    // The numbers stand once, and none of them comes from a loop.
    expect(html).not.toContain('data-figures');
    expect(html).not.toContain('7,2');
    expect(bar(html)).toContain(briefingText.words.doneButton);
    expect(bar(html)).not.toContain(routeStartText.gpx);
  });
  it('holds for this kind of training only, and a hill training looks for a slope', () => {
    fake.settings = own;
    expect(kindOfMap(render())).toBe('route');
    fake.settings = { withoutRoute: [HILLS.id] };
    const html = render();
    expect(html).toContain(briefingText.without.searchHill);
    expect(html).toContain(`aria-label="${briefingText.stepsLabel}"`);
  });
  it('is chosen in the sheet behind the start, and remembered', async () => {
    const x = await mount();
    await x.tap(routeStartText.openWhere);
    expect(x.box.textContent).toContain(briefingText.without.title(true));
    await x.tap(briefingText.without.name);
    expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [EASY.id] });
    expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
    await x.done();
  });
  it('one tap looks for a route, and only taking one ends the choice', async () => {
    fake.settings = { withoutRoute: [HILLS.id, EASY.id] };
    const x = await mount();
    await x.tap(briefingText.without.search);
    expect(fake.enabled).toBe(true);
    expect(x.box.querySelector('[data-briefing-map]')).not.toBeNull();
    expect(fake.update).not.toHaveBeenCalled();
    await x.tap(routeStartText.gpx);
    expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [HILLS.id] });
    await x.done();
  });
  it('Liever niet after looking for a route gives your own way back', async () => {
    fake.settings = own;
    const x = await mount(EASY, model({ stage: 'first-question', ...NO_LOOP }));
    await x.tap(briefingText.without.search);
    expect(x.box.querySelector('[data-without-route]')).toBeNull();
    await x.tap(routeWayText.panel.notNow);
    expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
    expect(fake.enabled).toBe(false);
    expect(fake.update).not.toHaveBeenCalled();
    // And looking again still works.
    await x.tap(briefingText.without.search);
    expect(fake.enabled).toBe(true);
    await x.done();
  });
  it('when storing fails the choice holds here and a line says so', async () => {
    fake.settings = own;
    fake.update.mockRejectedValue(new Error('full'));
    const x = await mount();
    await x.tap(briefingText.without.search);
    await x.tap(routeStartText.gpx);
    expect(x.box.querySelector('[data-briefing-map]')).not.toBeNull();
    expect(x.box.textContent).toContain(briefingText.without.notKept);
    await x.done();
  });
  it('after a failed save one tap stores the same choice again', async () => {
    fake.update.mockRejectedValueOnce(new Error('full'));
    const x = await mount();
    await x.tap(routeStartText.openWhere);
    await x.tap(briefingText.without.name);
    expect(x.box.textContent).toContain(briefingText.without.notKept);
    await x.tap(routeWayText.panel.again);
    expect(fake.update).toHaveBeenCalledTimes(2);
    expect(fake.update).toHaveBeenLastCalledWith({ withoutRoute: [EASY.id] });
    expect(x.box.textContent).not.toContain(briefingText.without.notKept);
    expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
    await x.done();
  });
  it('is there at the first question too, before any place is given', async () => {
    const choose = vi.fn();
    const x = await mount(EASY, model({ stage: 'first-question', choose, ...NO_LOOP } as Partial<RouteSearchModel>));
    await x.tap(briefingText.without.name);
    expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [EASY.id] });
    expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
    expect(choose).not.toHaveBeenCalled();
    await x.done();
  });
  it('does not ask again where to start once you chose a place', async () => {
    const choose = vi.fn();
    const agree = vi.fn();
    const x = await mount(EASY, model({ stage: 'first-question', choose, agree, placeStart: { name: 'Werk', point: { lat: 52, lon: 5 } }, ...NO_LOOP } as Partial<RouteSearchModel>));
    expect(x.box.textContent).toContain(briefingText.start.from('Werk'));
    expect(x.box.textContent).not.toContain(briefingText.start.title);
    expect(x.box.textContent).toContain(briefingText.start.line);
    expect(agree).not.toHaveBeenCalled();
    await x.tap(routeWayText.briefing.search);
    expect(agree).toHaveBeenCalledTimes(1);
    // The setting of where you start is not answered again.
    expect(choose).not.toHaveBeenCalled();
    await x.done();
  });
  it('asks no weather of another place and offers no search for a hill', () => {
    const far = model({ placeStart: { name: 'Verzonnen heuvel', point: { lat: 50, lon: 6 } }, homePoint: { lat: 52, lon: 5 } });
    expect(render(far, { template: EASY })).toContain('HILLS-LINE');
    expect(fake.weather).toBeDefined();
    fake.settings = own;
    expect(render(far, { template: EASY })).not.toContain('HILLS-LINE');
    expect(fake.weather).toBeUndefined();
  });
  it('a route kept with this one training goes first', () => {
    fake.settings = own;
    fake.routes = [{ plannedSessionId: 'p1', style: 'simple', source: 'brouter', distanceM: 5_000, ascentM: 20, points: a.points, chosenAt: TODAY }];
    const html = render(model(), { template: EASY });
    expect(html).toContain('data-saved-route');
    expect(html).not.toContain('data-without-route');
  });
  it('a tap on Vanaf hier always reaches the search, also when it already holds and the position failed', async () => {
    const retryHere = vi.fn();
    const x = await mount(EASY, model({ stage: 'ask', ask: { line: '', homeOffered: false, reason: 'timeout' }, homePoint: { lat: 52, lon: 5 }, mapStartPoint: undefined, retryHere, ...NO_LOOP } as Partial<RouteSearchModel>));
    await x.tap(routeStartText.fromHere);
    expect(x.box.textContent).toContain(briefingText.without.title(true));
    await x.tap(briefingText.start.here);
    expect(retryHere).toHaveBeenCalledTimes(1);
    await x.done();
  });
  describe('and the map screen', () => {
    const openMap = async (x: Awaited<ReturnType<typeof mount>>) => {
      await act(async () => x.box.querySelector<HTMLButtonElement>(`button[aria-label="${briefingText.more}"]`)?.click());
      await x.tap(routeStartText.openWhere);
    };
    it('searches while it is open and what it found stays in view, but only taking a route ends the choice', async () => {
      fake.settings = own;
      const x = await mount();
      await openMap(x);
      expect(fake.enabled).toBe(true);
      expect(fake.update).not.toHaveBeenCalled();
      await act(async () => fake.screen?.onClose());
      expect(fake.update).not.toHaveBeenCalled();
      expect(x.box.querySelector('[data-briefing-map]')).not.toBeNull();
      await openMap(x);
      await act(async () => fake.screen?.onTake?.());
      expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [] });
      await x.done();
    });
    it('Niet nu at the first question keeps the choice', async () => {
      fake.settings = own;
      const x = await mount(EASY, model({ stage: 'first-question', ...NO_LOOP }));
      await openMap(x);
      await act(async () => { fake.screen?.onDecline(); fake.screen?.onClose(); });
      expect(fake.update).not.toHaveBeenCalled();
      expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
      await x.done();
    });
    it('keeping the route with the training ends the choice too', async () => {
      fake.settings = own;
      const x = await mount();
      await openMap(x);
      await act(async () => {
        fake.screen?.keep?.onKeep();
        await vi.waitFor(() => expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [] }));
      });
      await x.done();
    });
    it('removing a kept route there starts no search and keeps the choice', async () => {
      fake.settings = own;
      fake.routes = [{ plannedSessionId: 'p1', style: 'simple', source: 'brouter', distanceM: 5_000, ascentM: 20, points: a.points, chosenAt: TODAY }];
      const x = await mount();
      await openMap(x);
      await act(async () => { fake.routes = []; await Promise.resolve(fake.screen?.kept?.onRemove()).catch(() => undefined); });
      await x.redraw();
      expect(fake.enabled).toBe(false);
      await act(async () => fake.screen?.onClose());
      expect(fake.update).not.toHaveBeenCalled();
      expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
      await x.done();
    });
    it('without a place there is nothing to search, so the choice stays', async () => {
      fake.settings = own;
      const x = await mount(EASY, model({ stage: 'no-place', ...NO_LOOP }));
      await openMap(x);
      await act(async () => fake.screen?.onClose());
      expect(fake.update).not.toHaveBeenCalled();
      await x.done();
    });
    it('from indoors to outdoors on the Briefing itself your own way comes back, without a search', async () => {
      fake.settings = own;
      fake.place = 'run_treadmill';
      const x = await mount();
      await act(async () => x.box.querySelector<HTMLButtonElement>('[data-ways] button[aria-pressed="false"], [data-ways] [role="radio"][aria-checked="false"]')?.click());
      expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
      expect(fake.enabled).toBe(false);
      expect(fake.update).not.toHaveBeenCalled();
      await x.done();
    });
    it('Zonder route at the first question there closes on your own way', async () => {
      const x = await mount(EASY, model({ stage: 'first-question', ...NO_LOOP }));
      await openMap(x);
      await act(async () => { fake.screen?.onWithout?.(); fake.screen?.onClose(); });
      expect(fake.update).toHaveBeenCalledWith({ withoutRoute: [EASY.id] });
      expect(x.box.querySelector('[data-without-route]')).not.toBeNull();
      await x.done();
    });
    it('from indoors to outdoors on it searches, and staying indoors keeps the choice', async () => {
      fake.settings = own;
      fake.place = 'run_treadmill';
      const x = await mount();
      await openMap(x);
      expect(fake.enabled).toBe(false);
      await act(async () => fake.screen?.ways.onPick('run_outdoor'));
      expect(fake.enabled).toBe(true);
      await act(async () => fake.screen?.ways.onPick('run_treadmill'));
      await act(async () => fake.screen?.onClose());
      expect(fake.update).not.toHaveBeenCalled();
      await x.done();
    });
  });
});
