import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteSearchModel } from './search/routeSearchModel';
import { RouteAdjust } from './RouteAdjust';
import { loopPieces } from '../../engine/route/routeAdjust';
import { offsetPoint } from '../../engine/route/routeGeometry';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));

// Made up: a straight line of 3.2 km with 30 m of climb in the middle of the second piece.
const START = { lat: 52.1, lon: 5.9 };
const eleAt = (m: number) => (m <= 1100 ? 20 : m >= 1850 ? 50 : 20 + (m - 1100) * 0.04);
const line = Array.from({ length: 65 }, (_, i) => ({ ...offsetPoint(START, 0, i * 50), ele: eleAt(i * 50) }));

const model = (over: Partial<RouteSearchModel> = {}) => ({
  canReverse: true, adjustLine: '', adjustFail: '', pieces: loopPieces(line),
  reverse: () => undefined, stepLength: () => undefined, avoidStretch: () => undefined, resetAdjust: () => undefined, other: { available: false, busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined }, ...over,
}) as unknown as RouteSearchModel;

const render = (m: RouteSearchModel, selected?: number, piecesOpen = true) => renderToStaticMarkup(createElement(RouteAdjust, { model: m, selected, onSelect: () => undefined, motion: 'full', piecesOpen }));

describe('Bijsturen and Per stuk in the sheet Route', () => {
  it('three buttons in sentence case, and the pieces with distance at 0,1 km and whole metres', () => {
    const html = render(model());
    expect(html).toContain('>Andere kant op<');
    expect(html).toContain('>Langer<');
    expect(html).toContain('>Korter<');
    expect(html).not.toContain('Terug naar het voorstel');
    expect(html).toContain('Km 0 tot 1 · 1 km · 0 m omhoog');
    expect(html).toContain('Km 1 tot 2 · 1 km · 30 m omhoog');
    expect(html).toContain('Km 2 tot 3,2 · 1,2 km · 0 m omhoog');
  });
  it('Simpel: no Andere kant op; adjusted: the line and Terug naar het voorstel', () => {
    const html = render(model({ canReverse: false, adjustLine: 'Bijgestuurd: korter, gezocht op 9 km.' }));
    expect(html).not.toContain('Andere kant op');
    expect(html).toContain('Bijgestuurd: korter, gezocht op 9 km.');
    expect(html).toContain('>Terug naar het voorstel<');
  });
  it('a chosen piece: Vermijd dit stuk and Annuleren below it', () => {
    const html = render(model(), 1);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('>Vermijd dit stuk<');
    expect(html).toContain('>Annuleren<');
  });
  it('adjusting failed: one line why, in ink', () => {
    const html = render(model({ adjustFail: 'Om dit stuk ligt geen andere weg. De route blijft zoals hij was.' }));
    expect(html).toContain('role="status"');
    expect(html).toContain('Om dit stuk ligt geen andere weg.');
  });
  it('Per stuk is closed by default behind one tap line', () => {
    const html = render(model(), undefined, false);
    expect(html).toContain('Per stuk: 3 stukken');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Km 0 tot 1');
  });
});

describe('Korter and Langer while a search runs', () => {
  it('are inert', () => {
    const html = renderToStaticMarkup(createElement(RouteAdjust, { model: { more: true, adjustLine: '', adjustFail: '', canReverse: true, pieces: [], other: { busy: false } } as never, selected: undefined, onSelect: () => undefined, motion: 'off' }));
    expect(html.match(/<button[^>]*disabled=""/g)).toHaveLength(3);
  });
  it('Korter and Langer are inert while an "Andere route" search runs', () => {
    const html = render(model({ canReverse: false, other: { busy: true } as never }));
    expect(html.match(/<button[^>]*disabled=""[^>]*>(?:Langer|Korter)</g)).toHaveLength(2);
  });
});
