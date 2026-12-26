// The route block of the Briefing: two chips, a quiet map with one line that opens the large
// one, and enough room above the fixed button. Made-up loop.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteProposal, RouteTarget } from '../../models/route';
import type { BriefingView } from '../../engine/today/briefing/briefingModel';
import type { RouteSearchModel } from './search/routeSearchModel';
import { MapPlace } from '../today/briefing/MapPlace';
import { AskStart } from './RoutePanel';
import { footerRoom } from '../../engine/route/routeSheet';
import { ASK_MAP_HINT, askStartLine, planStart, START_LINE_EXACT } from '../../engine/route/routeStart';
import { START_LOCATE_LIMIT_MS } from '../../storage/route/routeStart';
import briefingSourceMain from '../today/briefing/TrainingBriefing.tsx?raw';
import briefingSourceMap from '../today/briefing/MapPlace.tsx?raw';

const briefingSource = briefingSourceMain + briefingSourceMap;

const motion = vi.hoisted(() => ({ mode: 'full' as 'full' | 'calm' | 'off' }));
vi.mock('../core/motion', () => ({ useMotionMode: () => motion.mode }));

const target: RouteTarget = { distanceKm: 7, ascentM: 40 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 50, repeatedShare: 0, hills: 1, ...over });
const a = loop();
const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 0, hills: 0 });

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'plans', lat: 52, lon: 5, target, startLine: '', choose: async () => undefined,
    startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'home', label: 'Thuis', placeId: 'h' }, { kind: 'other', label: 'Andere plek' }], startChip: 'here', savedStarts: [], pickStart: () => undefined,
    mePoint: { lat: 0.002, lon: 0.001 }, hasHome: true, makeHome: async () => false, tapPoint: undefined,
    order: ['adventure', 'simple'], plans: { adventure: { ok: true, proposal: a }, simple: { ok: true, proposal: s } }, okStyles: ['adventure', 'simple'], picked: 'adventure', pickedOutcome: { ok: true, proposal: a },
    setChosen: () => undefined, mapRoutes: [{ style: 'adventure', points: a.points }, { style: 'simple', points: s.points }], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', setPhoto: () => undefined, hereMode: false, noMap: false, markNoMap: () => undefined,
    startOnMap: async () => ({ ok: false, line: '' }), steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: '', limitMs: 30_000, searchKey: 'k',
    foundLines: [], mapLine: '', sources: [], parts: [], retry: () => undefined, sender: null, other: { available: false, busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined }, ...over,
  } as RouteSearchModel;
}

const view: BriefingView = {
  head: { eyebrow: 'HARDLOPEN', purpose: 'Rustig.', dayLine: 'Zo 15 november' },
  heart: { facts: [{ value: '40 min', label: 'totaal' }], zone: 2, steps: false },
  state: { kind: 'watch', line: 'Afvinken gaat vanzelf', manualLabel: 'Zelf invullen' },
  places: [], place: 'run_outdoor', map: { kind: 'route', target, line: '7 km, 40 m stijgen', search: 'open' }, rows: [], hills: false, stopSignals: [], footer: { kind: 'route', label: 'Route delen', fallback: { kind: 'none' } },
};

const render = (m: RouteSearchModel, v: BriefingView = view) =>
  renderToStaticMarkup(createElement(MapPlace, { view: v, model: m, searchOn: true, declined: false, onTap: () => undefined, onDecline: () => undefined, onBigger: () => undefined }));

describe('the block with the route in the Briefing', () => {
  it('the card is quiet: no Kaart or Luchtfoto, no round buttons, no Bewaar als plek; the whole map opens Groter', () => {
    const html = render(model());
    for (const word of ['>Kaart<', '>Luchtfoto<', 'Naar mijn plek', 'Alles in beeld', 'Bewaar als plek', 'Start hier']) expect(html).not.toContain(word);
    expect(html).toContain('aria-label="Groter: de kaart met je lus"');
    expect(html).toContain('touch-action:pan-y');
    // No "Groter" button: the map itself opens the sheet.
    expect(html).not.toContain('>Groter<');
  });
  it('fixed chips at Start bij: Waar je nu bent, Thuis (if it is there) and Andere plek, with fixed names', () => {
    const chipsIn = (html: string) => {
      const group = html.slice(html.indexOf('aria-label="Start bij"'));
      return group.slice(0, group.indexOf('</div>'));
    };
    // With a loop on the screen the start is chosen behind the map; the chips are only there as the question.
    expect(render(model())).not.toContain('Start bij');
    const asking = { stage: 'ask' as const, ask: { line: 'Je plek lukte niet.', homeOffered: true }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] };
    const withHome = chipsIn(render(model(asking)));
    expect((withHome.match(/<button/g) ?? []).length).toBe(3);
    expect(withHome.indexOf('Waar je nu bent')).toBeLessThan(withHome.indexOf('>Thuis<'));
    expect(withHome.indexOf('>Thuis<')).toBeLessThan(withHome.indexOf('Andere plek'));
    // With "Thuis" chosen the names stay, only the choice moves.
    const homeChosen = chipsIn(render(model({ ...asking, startChip: 'home' })));
    expect(homeChosen.replace(/aria-pressed="[a-z]+"/g, '')).toBe(withHome.replace(/aria-pressed="[a-z]+"/g, ''));
    // Without "Thuis": two chips, "Andere plek" still last.
    const noHome = chipsIn(render(model({ ...asking, startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'other', label: 'Andere plek' }] })));
    expect((noHome.match(/<button/g) ?? []).length).toBe(2);
  });
  it('the other loop is no longer on the main page (it is in Anders kiezen)', () => {
    const html = render(model({ picked: 'simple', pickedOutcome: { ok: true, proposal: s } }));
    expect(html).not.toContain('Rondje, één lus langs een helling');
    expect(html).not.toContain('>Kies<');
  });
  it('on the quiet map a tap on the short mention of the aerial photo opens Groter, never the full mention over the loop', async () => {
    const src = (await import('./RouteMap.tsx?raw')).default as string;
    expect(src).toContain('onClick={() => (quiet ? onOpen?.() : setFullCredit(true))}');
  });
  it('the page scrolls so far that the last line is above the fixed button: button plus 16 px', () => {
    expect(footerRoom(77)).toBe('93px');
    expect(footerRoom(110.4)).toBe('127px');
    expect(footerRoom(undefined)).toBe('128px');
  });
  it('no route found: per kind the reason and Opnieuw zoeken, no map', () => {
    const fail = { ok: false as const, reason: 'nothing' as const };
    const html = render(model({ plans: { adventure: fail, simple: fail } , okStyles: [], picked: undefined, pickedOutcome: undefined }));
    expect(html).toContain('>Opnieuw zoeken<');
    expect(html).not.toContain('Groter: de kaart met je lus');
  });
  it('no permission for your location: the question in the place of the map (Opnieuw, Thuis, Andere plek), no loop and no silent Thuis', () => {
    const plan = planStart({ mode: 'here', home: { lat: 51.5, lon: 4.5 }, found: { ok: false, reason: 'denied' } });
    expect(plan.kind).toBe('ask');
    const html = render(model({ stage: 'ask', ask: { line: askStartLine('denied', true), homeOffered: true }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(html).toContain(askStartLine('denied', true));
    expect(html).toContain('>Opnieuw<');
    // "Thuis" and "Andere plek" appear once, as chips above the question and not again in the
    // box.
    expect(html.split('>Thuis<').length - 1).toBe(1);
    expect(html.split('Andere plek<').length - 1).toBe(1);
    expect(html).not.toContain(START_LINE_EXACT);
    expect(html).not.toContain('Groter: de kaart met je lus');
    // Without "Thuis": no "Thuis" button.
    expect(render(model({ stage: 'ask', startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'other', label: 'Andere plek' }], ask: { line: askStartLine('timeout', false), homeOffered: false }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] }))).not.toContain('>Thuis<');
    expect(START_LOCATE_LIMIT_MS).toBeLessThanOrEqual(15_000);
  });
  it('your place failed: still the map, without loop and without Groter; the line says that you can tap', () => {
    const html = render(model({ stage: 'ask', ask: { line: askStartLine('coarse', true), homeOffered: true }, askCenter: { kind: 'home', point: { lat: 51.5, lon: 4.5 }, line: ASK_MAP_HINT }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] }));
    expect(html).toContain(askStartLine('coarse', true));
    expect(html).toContain('>Opnieuw<');
    expect(html).toContain(ASK_MAP_HINT);
    // The map itself (loads in the browser) with buttons, not a quiet map that opens the large
    // one.
    expect(html).toContain('De kaart wordt geladen.');
    expect(html).toContain('aria-label="Naar mijn plek"');
    expect(html).not.toContain('Groter: de kaart met je lus');
    expect(html).not.toContain('aria-label="Hele kaart"');
    // A swipe over the map scrolls the page (touch-action pan-y); dragging and pinching go
    // through "Groter".
    expect(html).toContain('touch-action:pan-y');
    expect(html).not.toContain('touch-action:none');
    expect(html).toContain('>Groter<');
  });
  it('in the sheet: the same quiet map, with Hele kaart to drag and pinch', () => {
    const m = model({ stage: 'ask', ask: { line: askStartLine('denied', false), homeOffered: false }, askCenter: { kind: 'town', point: { lat: 52.09, lon: 5.12 }, line: ASK_MAP_HINT }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] });
    const html = renderToStaticMarkup(createElement(AskStart, { model: m, onFull: () => undefined }));
    expect(html).toContain('touch-action:pan-y');
    expect(html).toContain('aria-label="Hele kaart"');
    expect(html).toContain(ASK_MAP_HINT);
  });
  it('Loopband or Afwisselen: no map and no Start bij', () => {
    expect(render(model(), { ...view, place: 'run_treadmill', map: { kind: 'place' } })).toBe('');
  });
  it('Rustig and Uit: the block is at the end state right away, same layout as in Vol', () => {
    motion.mode = 'full';
    const full = render(model());
    for (const m of ['calm', 'off'] as const) {
      motion.mode = m;
      expect(render(model())).toBe(full);
    }
    motion.mode = 'full';
    expect(full).not.toMatch(/animation:|animate-/);
  });
  it('Groter is a sheet through useSheetClose with the grip: the back button closes only that sheet', async () => {
    const src = (await import('../today/briefing/TrainingBriefing.tsx?raw')).default as string;
    const big = src.slice(src.indexOf('function BigRouteSheet'), src.indexOf('function FuelDetail'));
    expect(big).toContain('useSheetClose(');
    expect(big).toContain('ref={sheetRef}');
    expect(big).toContain('<SheetGrip />');
  });
  it('Groter in the Briefing turns off choosing a via point on closing', async () => {
    const src = (await import('../today/briefing/TrainingBriefing.tsx?raw')).default as string;
    const big = src.slice(src.indexOf('function BigRouteSheet'), src.indexOf('function FuelDetail'));
    expect(big).toContain('model.other.cancelVia()');
  });
  it('choosing a via point belongs to one search key: a new search clears it', async () => {
    const src = (await import('./search/useRouteSearch.ts?raw')).default as string;
    expect(src).toContain('choosing: viaChoosingKey === key');
    expect(src).toContain('beginVia: () => setViaChoosingKey(key)');
    expect(src).not.toContain('useState(false);\n  const [otherBusy');
  });
  it('a goal not reached is once in amber at the chosen loop; the other loop does not count', () => {
    const short = loop({ style: 'simple', distanceM: 5_000, ascentM: 0, hills: 0 });
    const warn = '5 km, korter dan de 7 km van je training.';
    const plans = { adventure: { ok: true as const, proposal: a }, simple: { ok: true as const, proposal: short } };
    // The other loop is too short: the main page says nothing about it.
    expect(render(model({ plans }))).not.toContain('korter dan de 7 km');
    // The chosen loop is too short: said once, in amber.
    const html = render(model({ plans, picked: 'simple', pickedOutcome: { ok: true, proposal: short } }));
    expect(html.split(warn).length - 1).toBe(1);
    expect(html).toContain(`color:var(--color-warning)">${warn}`);
    expect(render(model())).not.toContain('korter dan de 7 km');
  });
  it('the Briefing gives the slope for repeats as a marked piece to the map (routes form)', () => {
    expect(briefingSource).toContain('piece={proposal ? climbStretch(proposal) : undefined}');
  });
});
