import { describe, expect, it } from 'vitest';
import line from './RouteProposalLine.tsx?raw';
import panel from './RoutePanel.tsx?raw';
import map from './RouteMap.tsx?raw';
import searching from './RouteSearching.tsx?raw';
// The control of the sheet lives in a hook that the Briefing shares.
import search from './search/useRouteSearch.ts?raw';

// The Route sheet with the map on top, one tap from the entry and nothing that folds open.
describe('the sheet Route', () => {
  it('nowhere a fold-out: no aria-expanded and no arrow that flips', () => {
    for (const src of [line, panel, map]) {
      expect(src).not.toContain('aria-expanded');
      expect(src).not.toContain('flipped');
    }
  });
  it('every entry opens the sheet with one tap, also on the training screen and in the sheet behind the i', () => {
    expect(line).not.toMatch(/mode === 'inline'/);
    expect(line).not.toContain("mode: 'sheet' | 'inline'");
    expect((line.match(/setOpen\(true\)/g) ?? []).length).toBe(2);
    expect(line).toContain('<RouteSheet');
  });
  it('Route voorstellen off: no entry', () => {
    expect(line).toContain('if (settings.routeProposal === false) return null;');
  });
  it('the sheet and the sheet behind the i go through useSheetClose, with ref and grip', () => {
    expect((line.match(/useSheetClose\(/g) ?? []).length).toBe(2);
    expect((line.match(/ref=\{sheetRef\}/g) ?? []).length).toBe(2);
    expect((line.match(/<SheetGrip \/>/g) ?? []).length).toBe(2);
    expect(line).toContain('--edge-bottom');
  });
  it('the parts follow the order of the engine; the map and the search state have the same fixed height', () => {
    expect(search).toContain('routeSheetParts(');
    expect(panel).toContain('{parts.map(part)}');
    expect(map).toContain('height: ROUTE_MAP_HEIGHT');
    expect(searching).toContain('height: ROUTE_MAP_HEIGHT');
    expect(map).not.toContain('aspectRatio');
    expect(searching).not.toContain('aspectRatio');
  });
  it('the long help is behind the i, not gone', () => {
    expect(line).toContain('{MAP_HINT}');
    expect(line).toContain('{PICK_HINT}');
    expect(line).toContain('watchSteps(sender !== null).map');
    expect(line).not.toContain('SAVE_HINT}');
    expect(map).not.toContain('De ring is de start.');
  });
  it('map cannot draw: the loops as text, without solid or dashed', () => {
    expect(map).toContain('mapFallbackLine(state.kind');
    expect(search).toContain('markNoMap: () => setNoMapKey(key)');
    expect(panel).toContain('onNoMap={model.markNoMap}');
    expect(panel).toContain('onMap={!noMap && okStyles.length > 1}');
  });
  it('the sheet has a fixed height: it does not jump when the loops arrive', () => {
    expect(line).toContain('relative h-[90vh] w-full');
  });
  it('your place as start is the chip Waar je nu bent: the row Zet mijn plek als start is gone', () => {
    expect(map).not.toContain('>Zet mijn plek als start<');
    expect(map).not.toContain('>Gebruik waar ik nu ben<');
    expect(map).toContain('>{routeWayText.map.startHere}<');
    expect(map).toContain('>{routeWayText.map.keep}<');
    expect(map).toContain('>{routeWayText.map.makeHome}<');
  });
  it('a tapped point has two real buttons, not loose text', () => {
    expect(map).toContain("<SecondaryButton tone=\"ink\" className=\"!px-1\" disabled={busy !== undefined} onClick={() => void startAt({ tap: pick })}>");
    expect(map).toContain("<SecondaryButton tone=\"ink\" className=\"!px-1\" disabled={busy !== undefined} onClick={() => { setLine(''); setSaving(true); }}>");
  });
  it('the help after the button is behind the i, not under the button', () => {
    expect(panel).toContain('routeOutcomeLine(');
    expect(panel).not.toContain('routeActionLine(');
    expect(line).toContain('watchSteps(sender !== null).map');
  });
  it('choosing another loop follows Beweging', () => {
    expect(panel).toContain('transition: pickTransition(motion)');
  });
  it('tokens only and nothing under 12 px', () => {
    for (const src of [line, panel, map]) {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba?\(/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
    }
  });
});
