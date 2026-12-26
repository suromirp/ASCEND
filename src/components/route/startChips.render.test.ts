// The fixed start chips "Waar je nu bent", "Thuis" (if any) and "Andere plek", always with the
// same name in the same place. No scrolling row, so nothing drops off. Made-up names.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StartChips } from './RoutePanel';
import type { RouteSearchModel } from './search/routeSearchModel';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));

const model = (over: Partial<RouteSearchModel>) => ({
  startChips: [
    { kind: 'here', label: 'Waar je nu bent' },
    { kind: 'home', label: 'Thuis', placeId: 'place_home' },
    { kind: 'place', label: 'Natuurgebied Noord', placeId: 'p1' },
    { kind: 'other', label: 'Andere plek' },
  ],
  startChip: 'here',
  savedStarts: [],
  pickStart: () => undefined,
  choosePlace: () => undefined,
  ...over,
}) as unknown as RouteSearchModel;

const buttons = (html: string) => html.match(/<button[^>]*>.*?<\/button>/g) ?? [];

describe('StartChips', () => {
  it('three fixed chips, no scroll row: Waar je nu bent, Thuis and Andere plek; your places are not chips', () => {
    const html = renderToStaticMarkup(createElement(StartChips, { model: model({}) }));
    expect(buttons(html)).toHaveLength(3);
    expect(html).not.toContain('overflow-x-auto');
    expect(buttons(html)[0]).toContain('>Waar je nu bent<');
    expect(buttons(html)[1]).toContain('>Thuis<');
    expect(buttons(html)[2]).toContain('Andere plek');
    expect(html).not.toContain('Natuurgebied Noord');
  });
  it('a chosen saved place: Andere plek selected, with its name in the label; the chips keep their name', () => {
    const html = renderToStaticMarkup(createElement(StartChips, { model: model({ startChip: 'p1' }) }));
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Andere plek: Natuurgebied Noord"/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Waar je nu bent</);
    expect(buttons(html)[1]).toContain('>Thuis<');
  });
  it('Andere plek has a small arrow: it opens a sheet', () => {
    const html = renderToStaticMarkup(createElement(StartChips, { model: model({}) }));
    const other = buttons(html)[2];
    expect(other).toContain('aria-hidden');
    expect(other).toContain('<svg');
  });
  it('a setting that starts at Thuis: the chip Thuis is selected', () => {
    const html = renderToStaticMarkup(createElement(StartChips, { model: model({ startChip: 'home' }) }));
    expect(buttons(html)[1]).toMatch(/aria-pressed="true"[^>]*>Thuis</);
  });
  it('a searched place: Andere plek selected with its name; without Thuis no chip Thuis', () => {
    const html = renderToStaticMarkup(createElement(StartChips, { model: model({ startChip: 'other', startChips: [{ kind: 'here', label: 'Waar je nu bent' }, { kind: 'other', label: 'Heuvelrug' }] }) }));
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Andere plek: Heuvelrug"/);
    expect(html).not.toContain('>Thuis<');
    expect(buttons(html)).toHaveLength(2);
  });
});
