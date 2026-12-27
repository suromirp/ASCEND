import { describe, expect, it } from 'vitest';
import search from './search/useRouteSearch.ts?raw';
import panel from './RoutePanel.tsx?raw';
import briefingMain from '../today/briefing/TrainingBriefing.tsx?raw';
import briefingMap from '../today/briefing/MapPlace.tsx?raw';
import searching from './RouteSearching.tsx?raw';
import map from './RouteMap.tsx?raw';

const briefing = briefingMain + briefingMap;
// The whole folder, for what may be nowhere.
const searchParts = Object.entries(import.meta.glob<string>('./search/*.ts', { query: '?raw', import: 'default', eager: true }));

// CSS comes in empty as ?raw in vitest, so it is read from disk.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../settings/settings.css', import.meta.url), 'utf8');

// What the engine cannot test because it sits in the control of the screen.
describe('Start bij in the direction and on the screen', () => {
  it('a location answer counts only for the attempt that asked it, and there is one question per attempt', () => {
    expect(search).toContain('locateAnswerCounts(askedFor.current, attempt)) setHere(');
    // One request per attempt (locateNow, tested in engine/route/noSilentHome.test.ts).
    expect(search).toContain('!locateNow(planKind, askedFor.current, attempt)) return;');
  });
  // No silent "Thuis": the logic is in startView and maySearch in engine/route/routeStart.ts;
  // here it is fixed that the hook uses them.
  it('the direction searches only via maySearch, with the question from startView, and Opnieuw is a new attempt', () => {
    expect(search).toContain('const start = startView(plan);');
    expect(search).toContain('const ready = start.ready;');
    expect(search).toContain('may: maySearch({ closing, enabled, asked, ready, searchNeeded,');
    expect(search).toContain('ask: start.ask !== undefined,');
    expect(search).toContain('ask: start.ask,');
    expect(search).toMatch(/retryHere: \(\) => \{[^}]*setStartPicked\('here'\);[^}]*setAttempt\(\(n\) => n \+ 1\);/);
    expect(search).toContain("searchFailLine(search.kind, running.step, !isOffline())");
    expect(searchParts.length).toBeGreaterThanOrEqual(5);
    for (const [file, text] of searchParts) expect(text, file).not.toMatch(/navigator\.onLine/);
  });
  it('closing also stops the question for your place; a new controller per mount', () => {
    expect(search).toContain('if (closing) locateStop.current.abort();');
    expect(search).toContain('locateStop.current = stop;');
  });
  it('Thuis not read is a state of its own: no Maak dit Thuis', () => {
    expect(search).toContain("() => 'unread' as const");
    expect(search).toContain('makeHome: homeUnread ? undefined : makeHome');
  });
  // The chip "Waar train je?" in the Briefing is quiet, so the button at the bottom is the only
  // mint.
  it('the row Start bij is neutral (one mint accent); Waar train je? is on the route screen and no longer has chips in the Briefing', () => {
    expect(panel).toContain('<Chip tone="quiet"');
    expect(briefing).not.toContain('<Chip tone="quiet" selected={p.key === view.place}');
    expect(css).toMatch(/\.st-chip\.quiet\[aria-pressed="true"\] \{ border-color: var\(--color-control-border\); background: var\(--color-track\); color: var\(--color-ink\); font-weight: 600; \}/);
  });
  it('during searching the advice line has a fixed height of two lines, and the fallback line stays under it', async () => {
    const line = (await import('./PlaceAdviceLine.tsx?raw')).default as string;
    expect(line).toContain("const TWO_LINES = '2.75rem';");
    expect(line).toContain('minHeight: TWO_LINES');
    expect(briefing).toContain('const startLine = model.startLine ? <p role="status" className="text-sm leading-snug" style={dim}>{model.startLine}</p> : null;');
  });
  it('the bar stops its frames after twice the limit', () => {
    expect(searching).toContain('BAR_STOP_FACTOR * limitMs) frame = requestAnimationFrame(tick)');
  });
  it('the attribution under the map has a hit area of 44 px', () => {
    expect(map).toContain('inline-flex min-h-[44px] min-w-[44px] max-w-[85%] items-end justify-end');
  });
});

describe('the route screen at large letters', () => {
  it('keeps every way button 44 wide and "Over deze route" on one line', () => {
    expect(css).toContain('[data-ways] .st-seg { grid-auto-columns: minmax(44px, auto); }');
    expect(css).toContain('[data-ways] .st-seg button { min-width: 44px;');
    const block = nodeFs.readFileSync(new URL('./start/RouteBlock.tsx', import.meta.url), 'utf8');
    expect(block).toContain('className="whitespace-nowrap" flipped={open}');
  });
});

it('the three first choices wrap at large letters instead of spilling over their edge', () => {
  const src = nodeFs.readFileSync(new URL('./start/FirstQuestion.tsx', import.meta.url), 'utf8');
  expect(src).toContain('flex flex-wrap gap-2');
  expect(src).toContain('flex-1 whitespace-nowrap');
});

describe('the buttons of a tapped spot', () => {
  it('let their label wrap inside the button, so nothing runs out at large letters', () => {
    const menu = map.slice(map.indexOf('Two real buttons for a tapped point'), map.indexOf('{keepable && saving'));
    expect(menu).toContain('routeWayText.map.keep}');
    expect(menu).toContain('a.label}');
    expect(menu).not.toContain('whitespace-nowrap');
  });
});
