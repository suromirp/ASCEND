import { describe, expect, it } from 'vitest';
import briefingScreenMain from './briefing/TrainingBriefing.tsx?raw';
import panelParts from './briefing/PanelParts.tsx?raw';
import actionSheet from './SessionActionSheet.tsx?raw';
import missionCard from './TodayMissionCard.tsx?raw';

const briefingScreen = briefingScreenMain + panelParts;
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

// What the engine cannot test because it is in the screen. What is on it is tested in briefing.test.ts.
describe('the one screen beforehand', () => {
  it('track 1: the sheet in Week opens the Briefing instead of Hoe je het doet, also on a day that has passed', () => {
    expect(actionSheet).toContain('main: entryAction(planned.main, template), rows: planned.rows.map((a) => entryAction(a, template))');
    // "Vandaag al doen" for a training on foot goes straight to the form, not to the screen with the explanation.
    expect(actionSheet).toContain("else if (doTodayOpens(template) === 'log') (onLog ?? onStart)('full');");
  });
  it('Vandaag: the Briefing is reachable for every training on foot, also without a link (the name and Meer keuzes)', () => {
    expect(missionCard).toContain('const briefingReach = !quickComplete && briefingEntry(template);');
    expect(missionCard).toContain('{briefingReach ? (');
    expect(missionCard).toMatch(/briefingReach && !briefingButton && \([\s\S]*?pick\(\(\) => setShowBriefing\(true\)\)[\s\S]*?BRIEFING_TEXT\.title/);
    expect(missionCard).toContain('|| briefingButton || briefingReach;');
  });
  it('track 2: the key numbers first, and one card with the zone bar or the profile; no box Wat je loopt', () => {
    expect(briefingScreen).toContain('const figures = panelFigures(heart.facts);');
    expect(briefingScreen).toContain('<FiguresRow ');
    expect(briefingScreen).toContain('<ZoneBar active={zone}');
    expect(briefingScreen).toContain('<IntervalProfile plan={plan} />');
    expect(briefingScreen).not.toContain('RunDetail');
    // The zone is in normal ink: the only mint is the button in the bar.
    expect(briefingScreen).not.toContain('--color-accent)');
  });
  it('track 7: the zone bar grows once and opens the sheet Zones; Vandaag stays without a tap', () => {
    expect(briefingScreen).toContain('<ZoneBar active={zone} label={zoneName} bare grow />');
    expect(briefingScreen).toContain("onZones={() => setSheet('zones')}");
    expect(briefingScreen).toContain('<ZonesSheet ');
    expect(css).toMatch(/\.mx-zonebar \{\n  animation: mx-zonebar 0\.3s ease-out backwards;/);
    expect(css).toContain("html[data-motion='calm'] .mx-zonebar,");
    expect(missionCard).not.toContain('ZonesSheet');
    expect(missionCard).not.toMatch(/<ZoneBar[^>]*grow/);
  });
  it('track 3: the rest as tiles, and one bar at the bottom that never lies over the text', () => {
    expect(briefingScreen).toContain('<TileGrid tiles={tiles} onOpen={openRow} />');
    expect(briefingScreen).not.toContain('StretchRow');
    expect(briefingScreen).toMatch(/\{footer && \(\s*<div className="relative z-10 shrink-0 border-t" data-briefing-bar/);
  });
  it('track 3: every tile is at least 44 px high; warm-up and stretching are in a sheet', () => {
    expect(briefingScreen).toContain("${wide ? 'col-span-full min-h-[56px] items-center gap-3' : 'min-h-[88px] flex-col justify-between gap-2'}");
    expect(briefingScreen).toContain("{sheet === 'stretch' && (");
  });
  it('track 4: the stop rules whole, without an amber header; amber is only the dot', () => {
    expect(briefingScreen).not.toContain('<Eyebrow tone="var(--color-warning)"');
    expect(briefingScreen).toContain('<Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.stop}</Eyebrow>');
    expect(briefingScreen).toContain('<StopSignals signals={signals} quiet />');
  });
  it('track 4: the line under the chips is only there if the engine gives it', () => {
    expect(briefingScreen).toContain('{view.placeLine !== beltLine && say(view.placeLine)}');
  });
  it('every new sheet goes through TodaySheet (useSheetClose, grip): back closes layer by layer', () => {
    for (const s of ["sheet === 'steps'", "sheet === 'fuel'", "sheet === 'stretch'"]) {
      const at = briefingScreen.indexOf(s);
      expect(at).toBeGreaterThan(0);
      expect(briefingScreen.slice(at, at + 200)).toContain('<TodaySheet');
    }
  });
});
