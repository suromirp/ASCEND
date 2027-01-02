// The sheet "Andere plek": your saved places with "Thuis" on top, plus search. Made-up names.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewPlaceSheet } from './NewPlaceSheet';
import { NEARBY_CONSENT_HINT, NearbyConsentHint } from './NearbyPlaces';
import type { StartChip } from '../../engine/route/places';

vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, updateSettings: async () => undefined }) }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));

const saved: StartChip[] = [
  { kind: 'home', label: 'Thuis', placeId: 'place_home' },
  { kind: 'place', label: 'Bosrand West', placeId: 'p1' },
];
const render = (over: Partial<Parameters<typeof NewPlaceSheet>[0]> = {}) =>
  renderToStaticMarkup(createElement(NewPlaceSheet, { onPick: () => undefined, onClose: () => undefined, ...over }));

describe('the sheet Andere plek', () => {
  it('is called Andere plek, with the search field at the top and your places below, Thuis first', () => {
    const html = render({ saved, chosen: 'here', onPickSaved: () => undefined });
    expect(html).toContain('>Andere plek<');
    expect(html.indexOf('aria-label="Zoek een adres of plaats"')).toBeLessThan(html.indexOf('aria-label="Je plekken"'));
    expect(html.indexOf('>Thuis<')).toBeLessThan(html.indexOf('>Bosrand West<'));
  });
  it('the place that applies now is selected', () => {
    const html = render({ saved, chosen: 'p1', onPickSaved: () => undefined });
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*Bosrand West/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>.*Thuis/);
  });
  it('a start you searched and did not keep has the check', () => {
    for (const places of [saved, []]) {
      const html = render({ saved: places, chosen: 'other', onPickSaved: () => undefined, loose: 'Bergweg 1' });
      expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(html).toMatch(/aria-pressed="true"[^>]*>.*Bergweg 1/);
    }
  });
  it('who gets the address stands behind the i, not on the screen', () => {
    const html = render();
    expect(html).not.toContain('PDOK');
    expect(html).toContain('aria-label="Waar gaat je adres heen?"');
  });
  it('no home place and no places: only search, no empty list', () => {
    const html = render({ saved: [], onPickSaved: () => undefined });
    expect(html).toContain('aria-label="Zoek een adres of plaats"');
    expect(html).not.toContain('aria-label="Je plekken"');
  });
  it('every sheet here goes through useSheetClose, with the grip: the back button closes only this sheet', async () => {
    const src = (await import('./NewPlaceSheet.tsx?raw')).default as string;
    expect(src).toContain('useSheetClose(onClose)');
    expect(src).toContain('ref={sheetRef}');
    expect(src).toContain('<SheetGrip />');
  });
  it('without permission for the map a short hint instead of an empty place', async () => {
    const html = renderToStaticMarkup(createElement(NearbyConsentHint));
    expect(html).toContain(NEARBY_CONSENT_HINT);
    expect(NEARBY_CONSENT_HINT.length).toBeLessThan(90);
    const src = (await import('./NearbyPlaces.tsx?raw')).default as string;
    expect(src).toContain('noConsent ? <NearbyConsentHint /> : null');
  });
  it('every way to Andere plek passes In de buurt along, also from the start screen', async () => {
    for (const src of [(await import('./RoutePanel.tsx?raw')).default, (await import('./start/RouteStartScreen.tsx?raw')).default] as string[]) {
      const sheets = src.match(/<NewPlaceSheet[\s\S]*?\/>/g) ?? [];
      expect(sheets.length).toBeGreaterThan(0);
      for (const sheet of sheets) expect(sheet).toContain('nearby={');
    }
  });
});
