import { describe, expect, it } from 'vitest';
import briefingScreenMain from './briefing/TrainingBriefing.tsx?raw';
import briefingScreenMap from './briefing/MapPlace.tsx?raw';
import briefingScreenRows from './briefing/BriefingRows.tsx?raw';
import actionSheet from './SessionActionSheet.tsx?raw';
import missionCard from './TodayMissionCard.tsx?raw';

const briefingScreen = briefingScreenMain + briefingScreenMap + briefingScreenRows;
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
  it('track 2: the heart card with the key numbers and the zone bar or the profile; no box Wat je loopt', () => {
    expect(briefingScreen).toContain('<KeyNumbers facts={heart.facts} />');
    expect(briefingScreen).toContain('<ZoneBar active={heart.zone}');
    expect(briefingScreen).toContain('<IntervalProfile plan={plan} />');
    expect(briefingScreen).not.toContain('RunDetail');
    // "Zone 2." is in normal ink, semi-bold: no mint word inside a sentence.
    expect(briefingScreen).toContain('<span className="font-semibold">Zone {heart.zone}{heart.zones?.todayBpm');
  });
  it('track 7: the zone bar grows once and opens the sheet Zones; Vandaag stays without a tap', () => {
    expect(briefingScreen).toContain('<ZoneBar active={heart.zone} label={`Zone ${heart.zone}`} grow />');
    expect(briefingScreen).toContain("onClick={() => setSheet('zones')}");
    expect(briefingScreen).toContain('<ZonesSheet ');
    expect(css).toMatch(/\.mx-zonebar \{\n  animation: mx-zonebar 0\.3s ease-out backwards;/);
    expect(css).toContain("html[data-motion='calm'] .mx-zonebar,");
    expect(missionCard).not.toContain('ZonesSheet');
    expect(missionCard).not.toMatch(/<ZoneBar[^>]*grow/);
  });
  it('track 3: one list without heading, the bottom bar with at most one button and no button Horloge', () => {
    expect(briefingScreen).toContain('<BriefingRows rows={rows} onOpen={openRow} />');
    expect(briefingScreen).not.toContain('SecondaryButton');
    expect(briefingScreen).not.toContain('StretchRow');
    expect(briefingScreen).not.toContain('grid-cols-2');
    expect(briefingScreen).toMatch(/\{footer && \(\s*<div className="fixed inset-x-0 bottom-0/);
  });
  it('track 3: every row is at least 44 px high; warm-up and stretching are in a sheet', () => {
    expect(briefingScreen).toContain("const cls = 'flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left';");
    expect(briefingScreen).toContain("{sheet === 'stretch' && (");
  });
  it('track 4: the stop rules without card and without amber header; amber is only the dot', () => {
    expect(briefingScreen).not.toContain('<Eyebrow tone="var(--color-warning)"');
    expect(briefingScreen).toContain('<Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.stop}</Eyebrow>');
    expect(briefingScreen).toContain('<StopSignals signals={view.stopSignals} quiet />');
  });
  it('track 4: the line under the chips is only there if the engine gives it', () => {
    expect(briefingScreen).toContain('{view.placeLine && <p');
  });
  it('every new sheet goes through TodaySheet (useSheetClose, grip): back closes layer by layer', () => {
    for (const s of ["sheet === 'steps'", "sheet === 'fuel'", "sheet === 'stretch'"]) {
      const at = briefingScreen.indexOf(s);
      expect(at).toBeGreaterThan(0);
      expect(briefingScreen.slice(at, at + 200)).toContain('<TodaySheet');
    }
  });
});
