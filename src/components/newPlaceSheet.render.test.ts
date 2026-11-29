// Het blad Andere plek (besluit 2026-11-12-route-blok.md): je bewaarde plekken met Thuis bovenaan, plus
// zoeken. Nagemaakte namen.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NewPlaceSheet } from './NewPlaceSheet';
import { NEARBY_CONSENT_HINT, NearbyConsentHint } from './NearbyPlaces';
import type { StartChip } from '../engine/places';

vi.mock('./Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));

const saved: StartChip[] = [
  { kind: 'home', label: 'Thuis', placeId: 'place_home' },
  { kind: 'place', label: 'Bosrand West', placeId: 'p1' },
];
const render = (over: Partial<Parameters<typeof NewPlaceSheet>[0]> = {}) =>
  renderToStaticMarkup(createElement(NewPlaceSheet, { onPick: () => undefined, onClose: () => undefined, ...over }));

describe('het blad Andere plek', () => {
  it('heet Andere plek, met het zoekveld bovenaan en je plekken eronder, Thuis eerst', () => {
    const html = render({ saved, chosen: 'here', onPickSaved: () => undefined });
    expect(html).toContain('>Andere plek<');
    expect(html.indexOf('aria-label="Plaatsnaam"')).toBeLessThan(html.indexOf('aria-label="Je plekken"'));
    expect(html.indexOf('>Thuis<')).toBeLessThan(html.indexOf('>Bosrand West<'));
  });
  it('de plek die nu geldt staat gekozen', () => {
    const html = render({ saved, chosen: 'p1', onPickSaved: () => undefined });
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*Bosrand West/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>.*Thuis/);
  });
  it('geen thuisplek en geen plekken: alleen zoeken, geen lege lijst', () => {
    const html = render({ saved: [], onPickSaved: () => undefined });
    expect(html).toContain('aria-label="Plaatsnaam"');
    expect(html).not.toContain('aria-label="Je plekken"');
  });
  it('elk blad hier gaat door useSheetClose, met het greepje: de terugknop sluit alleen dit blad', async () => {
    const src = (await import('./NewPlaceSheet.tsx?raw')).default as string;
    expect(src).toContain('useSheetClose(onClose)');
    expect(src).toContain('ref={sheetRef}');
    expect(src).toContain('<SheetGrip />');
  });
  it('zonder toestemming voor de kaart een korte hint in plaats van een lege plek (I-222)', async () => {
    const html = renderToStaticMarkup(createElement(NearbyConsentHint));
    expect(html).toContain(NEARBY_CONSENT_HINT);
    expect(NEARBY_CONSENT_HINT.length).toBeLessThan(90);
    const src = (await import('./NearbyPlaces.tsx?raw')).default as string;
    expect(src).toContain('noConsent ? <NearbyConsentHint /> : null');
  });
  it('elke weg naar Andere plek geeft In de buurt mee, ook via Anders kiezen (I-222, Lookout)', async () => {
    for (const src of [(await import('./RoutePanel.tsx?raw')).default, (await import('./AnotherChoiceSheet.tsx?raw')).default] as string[]) {
      const sheets = src.match(/<NewPlaceSheet[\s\S]*?\/>/g) ?? [];
      expect(sheets.length).toBeGreaterThan(0);
      for (const sheet of sheets) expect(sheet).toContain('nearby={');
    }
  });
});
