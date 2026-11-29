import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SavedRouteChoice } from './SavedRouteChoice';
import type { SavedRoute } from '../models/place';

// De tikrij met de bewaarde route bij de voorgestelde plek (Briefing), zonder DOM. Nagemaakte punten.
const route: SavedRoute = {
  id: 'r1', placeId: 'p1', name: 'Rondje 8,2 km', source: 'proposal', style: 'adventure', routeSource: 'brouter', distanceM: 8200, ascentM: 237,
  points: [{ lat: 51.9, lon: 5.9 }, { lat: 51.91, lon: 5.9 }, { lat: 51.91, lon: 5.92 }, { lat: 51.9, lon: 5.9 }], createdAt: '2026-11-20',
};

describe('SavedRouteChoice', () => {
  it('toont lijnvorm, naam en hoogte in één tikrij van minstens 44 px', () => {
    const out = renderToStaticMarkup(createElement(SavedRouteChoice, { route, onChoose: () => undefined }));
    expect(out).toContain('Rondje 8,2 km');
    expect(out).toContain('240 m omhoog');
    expect(out).toContain('<path d="M');
    expect(out).toContain('min-h-11');
    expect(out).toContain('aria-label="Rondje 8,2 km kiezen voor deze training"');
    expect(out).not.toContain('uppercase');
    expect(out).not.toMatch(/#[0-9a-f]{3,6}\b|rgba?\(/i);
  });
});
