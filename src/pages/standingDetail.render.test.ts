import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

// The screens under /stand, rendered without a DOM (first render): frame, sky, back button, title and unknown
// address. The cards have their own tests.
vi.mock('../components/goals/standing/useStandingData', () => ({ useStandingData: () => ({
  rhythm: { enough: false, fact: 'nog niets', weeks: [] }, mainPast: false, today: '2026-10-31', curve: [], weeks: [], mix: {},
  calendar: [{ level: 0 }, { level: 3 }, { level: 1 }, { level: 0 }, { level: 0 }, { level: 0 }, { level: 0 }], checks: [],
  descent: [{ metres: 0 }], routeDescent: undefined, goalDay: undefined, goalPack: undefined, inputs: { bodyKg: 80 },
}) }));
vi.mock('../state/AppDataContext', () => ({ useAppData: () => ({ trainingGoals: [], goalMilestones: [], settings: {} }) }));
// The cards have their own tests; here they are markers.
vi.mock('../components/body/LegFatigueCard', () => ({ LegFatigueCard: () => createElement('p', null, 'HART-BENEN') }));
vi.mock('../components/goals/standing/FreshnessChart', () => ({ FreshnessChart: () => createElement('p', null, 'GRAFIEK-FRISHEID') }));
vi.mock('../components/goals/standing/WeeklyLoadChart', () => ({ WeeklyLoadChart: () => createElement('p', null, 'GRAFIEK-BELASTING') }));
vi.mock('../components/goals/standing/IntensityMixCard', () => ({ IntensityMixCard: () => createElement('p', null, 'INTENSITEIT') }));
// "Klimtempo" off: no row.
vi.mock('../components/goals/standing/useClimbPace', () => ({ useClimbPace: () => undefined }));
vi.mock('../components/goals/standing/useLegLearning', () => ({ useLegLearning: () => ({ status: 'te-weinig', current: 1, weight: 0, needed: 20 }) }));
vi.mock('../components/core/SkyBand', () => ({ SkyBand: ({ children }: { children: unknown }) => createElement('div', { 'data-sky': 'low' }, children as never) }));

const { StandingDetailPage } = await import('./StandingDetail');
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };

const at = (path: string, state?: unknown) => renderToStaticMarkup(
  createElement(MemoryRouter, { initialEntries: [state ? { pathname: path, state } : path] },
    createElement(Routes, null,
      createElement(Route, { path: '/stand', element: createElement('p', null, 'STANDPAGINA') }),
      createElement(Route, { path: '/stand/:scherm', element: createElement(StandingDetailPage) }))),
);

describe('the screens under /stand', () => {
  it('Ritme: the low sky with the back button to Je stand, the small heading Je stand and the name', () => {
    const html = at('/stand/ritme');
    expect(html).toContain('aria-label="Terug naar Je stand"');
    expect(html).toContain('>Je stand<');
    expect(html).toMatch(/<h1[^>]*>Ritme<\/h1>/);
    expect(html).toContain('data-standing-screen="ritme"');
  });

  const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  it('Benen: the name once, in the sky with the i; below it the heart, Frisheid and the row Beendagen', () => {
    const html = at('/stand/benen');
    expect(html.match(/>Benen</g)).toHaveLength(1);
    expect(html).toMatch(/<h1[^>]*>Benen<\/h1>/);
    expect(html).toContain('aria-label="Hoe de beenindex werkt"');
    const t = text(html);
    expect(t.indexOf('HART-BENEN')).toBeLessThan(t.indexOf('GRAFIEK-FRISHEID'));
    expect(t).toContain('Beendagen 1 zware dag in één week');
    // Without a measurement no row "Index en je benen".
    expect(t).not.toContain('Index en je benen');
  });

  it('Belasting: the i in the sky, the chart as heart, Intensiteit and the rows; Klimtempo off is no row, nor Bergaf without a goal', () => {
    const html = at('/stand/belasting');
    expect(html).toContain('aria-label="Wat Belasting telt"');
    const t = text(html);
    expect(t.indexOf('GRAFIEK-BELASTING')).toBeLessThan(t.indexOf('INTENSITEIT'));
    expect(t).toContain('Soorten Kracht, lopen en bergwerk');
    expect(t).not.toContain('Klimtempo');
    expect(t).not.toContain('Bergaf');
    expect(t).not.toContain('Belasting per week');
  });

  it('Ritme in the empty state: the name once and one sentence, not the same thing three times', () => {
    const html = at('/stand/ritme');
    expect(html.match(/>Ritme</g)).toHaveLength(1);
    expect(text(html).match(/Na twee volle weken/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Wat Ritme telt"');
  });

  it('from Vandaag the back button goes back to Vandaag, not to Je stand', () => {
    expect(at('/stand/benen', { from: 'vandaag' })).toContain('aria-label="Terug naar Vandaag"');
    expect(at('/stand/benen', { from: 'stand' })).toContain('aria-label="Terug naar Je stand"');
  });

  it('an address that does not exist opens Je stand, never an empty screen', () => {
    // Navigate acts after the first render; the page itself shows no screen.
    expect(at('/stand/bestaat-niet')).not.toContain('data-standing-screen');
  });
});

describe('Rustig and Uit at Beweging', () => {
  const sources = import.meta.glob<string>(['./Standing.tsx', './StandingDetail.tsx', '../components/goals/standing/StandingSummary.tsx', '../components/goals/standing/StandingList.tsx'], { query: '?raw', import: 'default', eager: true });
  const css = nodeFs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

  it('Stand and its screens move only with the page transition, no own animation or loop', () => {
    for (const [file, src] of Object.entries(sources)) {
      const anims = [...src.matchAll(/\b(animate-[\w-]+|mx-[\w-]+-in|transition-[\w-]+)\b/g)].map((m) => m[1]);
      expect(anims.filter((a) => a !== 'animate-page-in'), file).toEqual([]);
    }
  });

  it('in Uit everything is on the final state at once', () => {
    expect(css).toMatch(/html\[data-motion='off'\] \*,/);
  });

  it('the label that moves along slides 150 ms ease-out and in Rustig and Uit is in place at once', () => {
    expect(css).toMatch(/\.standing-chart-label \{\s*transition: left 0\.15s ease-out, top 0\.15s ease-out;/);
    expect(css).toMatch(/html\[data-motion='calm'\] \.standing-chart-label,\s*html\[data-motion='off'\] \.standing-chart-label \{\s*transition: none;/);
  });
});
