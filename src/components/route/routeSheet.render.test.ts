import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { ChosenLoop, LoopFallback, LoopRow, RouteFailure } from './RoutePanel';
import { BriefingMark } from './LoopMark';
import { OFFLINE_LINE, ROUTE_MAP_HEIGHT, TIMEOUT_LINE } from '../../engine/route/routeSheet';

vi.mock('../integrations/useWatchBrand', () => ({ useWatchBrand: () => 'garmin' }));

// The Route sheet rendered without DOM: the first render, as a server would make it.
const target: RouteTarget = { distanceKm: 10, ascentM: 200 };
const loop = (over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 10_000, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const chosen = (p: RouteProposal, sender = false) => renderToStaticMarkup(createElement(ChosenLoop, { style: p.style, proposal: p, date: '2026-11-12', target, sender: sender ? ({ send: async () => ({ kind: 'offered' }) } as never) : null }));
const amber = (html: string) => [...html.matchAll(/<(?:p|span)[^>]*color:var\(--color-warning\)[^>]*>([^<]*)<\/(?:p|span)>/g)].map((m) => m[1]);
const row = (p: RouteProposal, picked = false, motion: 'full' | 'calm' | 'off' = 'full') => renderToStaticMarkup(createElement(LoopRow, { style: p.style, outcome: { ok: true, proposal: p }, picked, onMap: true, target, motion, onChoose: () => undefined }));

describe('the sheet Route, rendered', () => {
  it('under the rows only the main button: no title or facts again, and before a tap no help', () => {
    const html = chosen(loop());
    expect(html).toMatch(/mx-primary[^>]*>GPX downloaden</);
    expect(html).not.toContain('hoogtemeters');
    expect(html).not.toContain('Eén lus');
    expect(html).not.toContain('Garmin Connect en sla');
  });
  it('with a way to share that is the main button, naming no app because the phone shows several, and GPX downloaden a text button', () => {
    const html = chosen(loop(), true);
    expect(html).toMatch(/mx-primary[^>]*>Route delen</);
    expect(html).toContain('>GPX downloaden<');
  });
  it('the row: kind, title and facts once, chosen with a check; without a notice no amber', () => {
    const html = row(loop(), true);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('10 km · 210 hoogtemeters');
    expect(html.match(/hoogtemeters/g)?.length).toBe(1);
    expect(amber(html)).toEqual([]);
  });
  it('a loop that is too short: the notice in amber, on its own line in the row (Heen en weer)', () => {
    expect(amber(row(loop({ style: 'simple', distanceM: 8_500 })))).toEqual(['8,5 km, korter dan de 10 km van je training.']);
  });
  it('a Rondje outside the length band: the difference as a number in amber next to the distance, no sentence', () => {
    expect(amber(row(loop({ distanceM: 8_500 })))).toEqual(['\u22121,5 km']);
    expect(amber(row(loop({ distanceM: 9_500 })))).toEqual([]);
  });
  it('no clean loop: the line and the button Heen en weer, at least 44 px; a clean loop without button', () => {
    const fallback = (p: RouteProposal) => renderToStaticMarkup(createElement(LoopFallback, { proposal: p, target, simpleOk: true, onSimple: () => undefined }));
    const far = fallback(loop({ distanceM: 6_000 }));
    expect(far).toContain('Hier ligt geen rondje van 10 km.');
    expect(far).toMatch(/<button[^>]*min-h-\[44px\][^>]*>[\s\S]*Heen en weer/);
    expect(fallback(loop({ deadEnds: 1 }))).not.toContain('Hier ligt geen rondje');
    expect(fallback(loop({ deadEnds: 1 }))).toContain('Heen en weer');
    expect(fallback(loop())).toBe('');
  });
  it('the map in the Briefing: Zonder kaart is a pictogram in ice blue of 44 px, no sentence; otherwise the drop-off number', () => {
    // A square of 2 km around a made-up point, a point every 100 m.
    const sq: RouteProposal['points'] = [];
    for (let i = 0; i < 5; i++) sq.push({ lat: 50 + i * 0.0009, lon: 5 });
    for (let i = 1; i < 5; i++) sq.push({ lat: 50.0036, lon: 5 + i * 0.0014 });
    for (let i = 1; i < 5; i++) sq.push({ lat: 50.0036 - i * 0.0009, lon: 5.0056 });
    for (let i = 1; i <= 4; i++) sq.push({ lat: 50, lon: 5.0056 - i * 0.0014 });
    const p = loop({ points: sq, distanceM: 1_600 });
    const mark = (noMap: boolean) => renderToStaticMarkup(createElement(BriefingMark, { proposal: p, noMap, onNoMap: () => undefined }));
    const off = mark(true);
    expect(off).toMatch(/<button[^>]*aria-label="Zonder kaart"/);
    expect(off).toContain('min-h-[44px]');
    expect(off).toContain('min-w-[44px]');
    expect(off).toContain('color:var(--color-status)');
    expect(off).not.toMatch(/seconden|opgehaald|actuele kaart/);
    const on = mark(false);
    expect(on).toMatch(/\d+,\d km/);
    // Ring and number stay together, also on 360 px.
    expect(on).toMatch(/class="inline-flex[^"]*whitespace-nowrap/);
    expect(on).not.toContain('afhaken:');
  });
  it('too little elevation gain: the notice of the loop in amber in the row', () => {
    const notice = 'Deze lus stijgt 60 m; de training vraagt 200 m.';
    expect(amber(row(loop({ ascentM: 60, notice })))).toEqual([notice]);
  });
  it('Rustig and Uit: no transition on choosing', () => {
    expect(row(loop(), false, 'off')).toContain('transition:none');
    expect(row(loop(), false, 'calm')).toContain('transition:none');
  });
  it('no network and planner too late: the line and Opnieuw zoeken in the place of the map, with the fixed height', () => {
    for (const [kind, line] of [['offline', OFFLINE_LINE], ['timeout', TIMEOUT_LINE]] as const) {
      const html = renderToStaticMarkup(createElement(RouteFailure, { kind, onRetry: () => undefined }));
      expect(html).toContain(line);
      expect(html).toContain('>Opnieuw zoeken<');
      expect(html).toContain(`height:${ROUTE_MAP_HEIGHT}`);
    }
  });
  it('with a time limit Andere plek is next to Opnieuw zoeken too, not without a connection', () => {
    const model = {} as never;
    const slow = renderToStaticMarkup(createElement(RouteFailure, { kind: 'timeout', onRetry: () => undefined, model }));
    expect(slow).toContain('>Opnieuw zoeken<');
    expect(slow).toContain('>Andere plek<');
    const offline = renderToStaticMarkup(createElement(RouteFailure, { kind: 'offline', onRetry: () => undefined, model }));
    expect(offline).not.toContain('Andere plek');
  });
});
