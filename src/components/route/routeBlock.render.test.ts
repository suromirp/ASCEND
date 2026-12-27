// The route block of the Briefing: two chips, a quiet map with one line that opens the large
// one, and enough room above the fixed button. Made-up loop.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteProposal, RouteTarget } from '../../models/route';
import type { RouteSearchModel } from './search/routeSearchModel';
import { AskStart } from './RoutePanel';
import { ASK_MAP_HINT, askStartLine } from '../../engine/route/routeStart';
import briefingSource from '../today/briefing/BriefingGround.tsx?raw';

const motion = vi.hoisted(() => ({ mode: 'full' as 'full' | 'calm' | 'off' }));
vi.mock('../core/motion', () => ({ useMotionMode: () => motion.mode }));

const target: RouteTarget = { distanceKm: 7, ascentM: 40 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 50, repeatedShare: 0, hills: 1, ...over });
const a = loop();
const s = loop({ style: 'simple', distanceM: 7_000, ascentM: 0, hills: 0 });

function model(over: Partial<RouteSearchModel> = {}): RouteSearchModel {
  return {
    stage: 'plans', lat: 52, lon: 5, target, startLine: '', choose: async () => undefined,
    startChips: [{ kind: 'here', label: 'Vanaf hier' }, { kind: 'home', label: 'Thuis', placeId: 'h' }, { kind: 'other', label: 'Andere plek' }], startChip: 'here', savedStarts: [], pickStart: () => undefined,
    mePoint: { lat: 0.002, lon: 0.001 }, hasHome: true, makeHome: async () => false, tapPoint: undefined,
    order: ['adventure', 'simple'], plans: { adventure: { ok: true, proposal: a }, simple: { ok: true, proposal: s } }, okStyles: ['adventure', 'simple'], picked: 'adventure', pickedOutcome: { ok: true, proposal: a },
    setChosen: () => undefined, mapRoutes: [{ style: 'adventure', points: a.points }, { style: 'simple', points: s.points }], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', setPhoto: () => undefined, hereMode: false, noMap: false, markNoMap: () => undefined,
    startOnMap: async () => ({ ok: false, line: '' }), steps: ['terrain', 'routes'], currentStep: 'terrain', limitLine: '', limitMs: 30_000, searchKey: 'k',
    foundLines: [], mapLine: '', sources: [], parts: [], retry: () => undefined, sender: null, other: { available: false, busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined }, ...over,
  } as RouteSearchModel;
}

describe('the block with the route in the Briefing', () => {
  it('on the quiet map a tap on the short mention of the aerial photo opens Groter, never the full mention over the loop', async () => {
    const src = (await import('./RouteMap.tsx?raw')).default as string;
    expect(src).toContain('onClick={() => (quiet ? onOpen?.() : setFullCredit(true))}');
  });
  it('in the sheet: the same quiet map, with Hele kaart to drag and pinch', () => {
    const m = model({ stage: 'ask', ask: { line: askStartLine('denied', false), homeOffered: false }, askCenter: { kind: 'town', point: { lat: 52.09, lon: 5.12 }, line: ASK_MAP_HINT }, plans: undefined, okStyles: [], picked: undefined, pickedOutcome: undefined, mapRoutes: [] });
    const html = renderToStaticMarkup(createElement(AskStart, { model: m, onFull: () => undefined }));
    expect(html).toContain('touch-action:pan-y');
    expect(html).toContain('aria-label="Hele kaart"');
    expect(html).toContain(ASK_MAP_HINT);
  });
  it('Groter is a sheet through useSheetClose with the grip: the back button closes only that sheet', async () => {
    const big = (await import('../today/briefing/BigRouteSheet.tsx?raw')).default as string;
    expect(big).toContain('useSheetClose(');
    expect(big).toContain('ref={sheetRef}');
    expect(big).toContain('<SheetGrip />');
  });
  it('Groter in the Briefing turns off choosing a via point on closing', async () => {
    const big = (await import('../today/briefing/BigRouteSheet.tsx?raw')).default as string;
    expect(big).toContain('model.other.cancelVia()');
  });
  it('choosing a via point belongs to one search key: a new search clears it', async () => {
    const src = (await import('./search/useRouteSearch.ts?raw')).default as string;
    expect(src).toContain('choosing: viaChoosingKey === key');
    expect(src).toContain('beginVia: () => setViaChoosingKey(key)');
    expect(src).not.toContain('useState(false);\n  const [otherBusy');
  });
  it('the Briefing gives the slope for repeats as a marked piece to the map (routes form)', () => {
    expect(briefingSource).toContain('(proposal ? climbStretch(proposal) : undefined)');
    expect(briefingSource).toContain('piece={piece}');
  });
});
