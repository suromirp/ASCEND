import { describe, expect, it } from 'vitest';
import search from './useRouteSearch.ts?raw';
import panel from './RoutePanel.tsx?raw';
import briefing from './TrainingBriefing.tsx?raw';
import searching from './RouteSearching.tsx?raw';
import map from './RouteMap.tsx?raw';

// CSS komt als ?raw leeg binnen in vitest; daarom van schijf.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('./settings/settings.css', import.meta.url), 'utf8');

// Start bij (besluit docs/beslissingen/2026-11-11-route-start.md): wat de engine niet kan toetsen omdat het in de regie zit.
describe('Start bij in de regie en op het scherm', () => {
  it('een locatie-antwoord telt alleen voor de poging die hem stelde, en er is één vraag per poging', () => {
    expect(search).toContain('locateAnswerCounts(askedFor.current, attempt)) setHere(');
    // Eén vraag per poging: engine/routeStart.ts#locateNow (getest in engine/geenStilleThuis.test.ts).
    expect(search).toContain('!locateNow(planKind, askedFor.current, attempt)) return;');
  });
  // Geen stille Thuis (Warden 14 november: deze regels overleefden eerst elke test). De logica zelf staat in
  // engine/routeStart.ts#startView en #maySearch (getest in engine/geenStilleThuis.test.ts); hier staat vast
  // dat de regie ze gebruikt.
  it('de regie zoekt alleen via maySearch, met de vraag uit startView, en Opnieuw is een nieuwe poging', () => {
    expect(search).toContain('const start = startView(plan);');
    expect(search).toContain('const ready = start.ready;');
    expect(search).toContain('if (!maySearch({ closing, enabled, asked, ready, searchNeeded,');
    expect(search).toContain('ask: start.ask !== undefined,');
    expect(search).toContain('ask: start.ask,');
    expect(search).toMatch(/retryHere: \(\) => \{[^}]*setStartPicked\('here'\);[^}]*setAttempt\(\(n\) => n \+ 1\);/);
    expect(search).toContain("searchFailLine(search.kind, step?.key === key ? step.step : undefined, !isOffline())");
    expect(search).not.toMatch(/navigator\.onLine/);
  });
  it('sluiten stopt ook de vraag om je plek; een nieuwe controller per mount', () => {
    expect(search).toContain('if (closing) locateStop.current.abort();');
    expect(search).toContain('locateStop.current = stop;');
  });
  it('Thuis niet gelezen is een eigen stand: geen Maak dit Thuis', () => {
    expect(search).toContain("() => 'unread' as const");
    expect(search).toContain('makeHome: homeUnread ? undefined : makeHome');
  });
  // Besluit 2026-11-12-trainingsscherm-sporen-1-4.md: ook Waar train je? in de Briefing is nu stil, zodat de
  // knop onderaan het enige mint is (eerder hield die chip de mint).
  it('de rij Start bij is neutraal (één mint accent); Waar train je? staat in Anders kiezen en heeft geen chips meer in de Briefing', () => {
    expect(panel).toContain('<Chip tone="quiet"');
    expect(briefing).not.toContain('<Chip tone="quiet" selected={p.key === view.place}');
    expect(css).toMatch(/\.st-chip\.quiet\[aria-pressed="true"\] \{ border-color: var\(--color-control-border\); background: var\(--color-track\); color: var\(--color-ink\); font-weight: 600; \}/);
  });
  it('tijdens het zoeken heeft de adviesregel een vaste hoogte van twee regels, en de terugvalregel staat bij de chips', async () => {
    const line = (await import('./PlaceAdviceLine.tsx?raw')).default as string;
    expect(line).toContain("const TWO_LINES = '2.75rem';");
    expect(line).toContain('minHeight: TWO_LINES');
    expect(briefing).toContain('{model.startLine ? <p role="status" className="text-sm leading-snug" style={dim}>{model.startLine}</p> : null}');
  });
  it('de balk stopt zijn frames na twee keer de grens', () => {
    expect(searching).toContain('BAR_STOP_FACTOR * limitMs) frame = requestAnimationFrame(tick)');
  });
  it('de naamsvermelding onder de kaart heeft een raakvlak van 44 px', () => {
    expect(map).toContain('inline-flex min-h-[44px] min-w-[44px] max-w-[85%] items-end justify-end');
  });
});
