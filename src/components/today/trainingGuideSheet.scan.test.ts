import { describe, expect, it } from 'vitest';
import guideSheet from './TrainingGuideSheet.tsx?raw';
import guideRow from '../core/GuideRow.tsx?raw';
import watchSheet from '../integrations/WatchSheet.tsx?raw';
import logger from '../forge/exercises/ExerciseLogger.tsx?raw';
import weekSheet from './SessionActionSheet.tsx?raw';
import missionCard from './TodayMissionCard.tsx?raw';
import forgeSheets from '../forge/session/ForgeSheets.tsx?raw';
import forgeMenus from '../forge/session/ForgeMenus.tsx?raw';
import briefingMain from './briefing/TrainingBriefing.tsx?raw';
import briefingGround from './briefing/BriefingGround.tsx?raw';

const briefingScreen = briefingMain + briefingGround;

// Every sub-sheet goes through Sheet, so that the back button of the phone closes the sub-sheet first and then the
// sheet. A Fold has no layer for the back button, so it has no place here.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

describe('help sheet of a training', () => {
  it('no longer folds anything open in the sheet', () => {
    expect(guideSheet).not.toContain('Fold');
    expect(guideSheet).not.toContain('aria-expanded');
  });

  // Four: the steps for the watch are in the sheet of the watch, and the steps of the training are on the training
  // screen and in the Briefing.
  it('every bottom sheet is a Sheet with the eyebrow Waarom deze training', () => {
    expect((guideSheet.match(/<Sheet /g) ?? []).length).toBe(4);
    expect((guideSheet.match(/<Sheet eyebrow="Waarom deze training"/g) ?? []).length).toBe(4);
  });

  // Nothing twice: these are on the training screen.
  it('only what you want to understand: nothing of the training screen', () => {
    for (const gone of ['WeatherLine', 'HillsNearbyLine', 'RouteProposalLine', 'ClothingAdvice', 'paceLine', 'Zo voelt elk tempo', 'WorkoutSteps', '/plekken', 'useNavigate']) {
      expect(guideSheet, gone).not.toContain(gone);
    }
    expect(guideRow).not.toContain('Eyebrow');
  });

  it('weather, clothing, hills, pace and places are on the training screen', () => {
    for (const part of ['<WeatherLine', '<ClothingAdvice', '<HillsNearbyLine', '{myPace}', 'spotsPageFor(template.id)']) expect(logger, part).toContain(part);
    // The row to the places is a page: first close the screen (the draft is kept), then navigate.
    expect(logger).toMatch(/closeSheet\(\); navigate\(spotsPageFor/);
    // Through the shared row, without markup of its own.
    expect(logger).toContain("<GuideRow row={{ id: 'plekken'");
  });

  it('every entry to the help is called Waarom deze training', () => {
    for (const src of [logger, weekSheet, missionCard, forgeMenus, briefingScreen]) {
      expect(src).not.toContain('Uitleg bij deze training');
      expect(src).not.toContain('Meer over deze training');
    }
    expect(logger).toContain('label="Waarom deze training"');
    expect(forgeMenus).toContain('title="Waarom deze training"');
  });

  // Without an id the sheet looks for the row by template and day, and `find` takes the first: with two of the same
  // template on one day that can be the wrong one. So a caller that knows the row passes the id.
  it('every caller that knows the planned row passes plannedSessionId', () => {
    const call = (src: string) => src.slice(src.indexOf('<TrainingGuideSheet'), src.indexOf('/>', src.indexOf('<TrainingGuideSheet')));
    expect(call(weekSheet)).toContain('plannedSessionId={session.id}');
    expect(call(logger)).toContain('plannedSessionId');
    expect(call(forgeSheets)).toContain('plannedSessionId');
    expect(call(missionCard)).toContain('plannedSessionId: session.id');
    // The sheet uses the id before searching by template and day.
    expect(guideSheet).toContain('plannedSessionId ?? plannedSessions.find(');
  });

  it('the help sheet itself goes through useSheetClose with grip and ref', () => {
    expect(guideSheet).toContain('useSheetClose(onClose)');
    expect(guideSheet).toContain('ref={sheetRef}');
    expect(guideSheet).toContain('<SheetGrip />');
  });

  it('a row that opens a sheet lets the sheet grow out of itself, a page row does not', () => {
    expect(guideRow).toContain("data-sheet-from={row.page ? undefined : ''}");
  });

  it('no own colours in the row', () => {
    expect(guideRow).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

});

describe('sheet Je horloge', () => {
  it('goes through Sheet (useSheetClose, sheetRef, SheetGrip), also the bottom sheet Zelf nabouwen with the eyebrow Je horloge', () => {
    expect((watchSheet.match(/<Sheet /g) ?? []).length).toBe(2);
    expect(watchSheet).toContain('<Sheet eyebrow={WATCH_SHEET_TEXT.title}');
    expect(watchSheet).toContain("from '../settings/Sheet'");
  });

  it('the state comes from WatchStatusRow, with its time limit and visible outcome', () => {
    expect(watchSheet).toContain('<WatchStatusRow');
  });

  it('only renders: what the sheet shows comes from engine/integrations/watchSheet', () => {
    expect(watchSheet).toContain("from '../../engine/integrations/watchSheet'");
    expect(watchSheet).not.toMatch(/watchAdvice\(|watchKindOf\(/);
  });

  it('a row to a page first closes all layers and then navigates', () => {
    const body = watchSheet.slice(watchSheet.indexOf('function toPage'));
    const fn = body.slice(0, body.indexOf('}'));
    expect(fn.indexOf('onLeave()')).toBeGreaterThan(-1);
    expect(fn.indexOf('onLeave()')).toBeLessThan(fn.indexOf('navigate('));
  });

  it('Beweging: no own animation, so the rules of Sheet; Uit puts everything at the end state at once', () => {
    expect(watchSheet).not.toMatch(/animate-|mx-|transition/);
    expect(css).toContain("html[data-motion='off'] *");
    // Growing out of the row (data-grow) is only for the normal mode; in "Rustig" the sheet just slides in.
    expect(css).toMatch(/\.animate-sheet-in\[data-grow\]/);
  });

  it('no own colours', () => {
    expect(watchSheet).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });

  // The watch button, the i and growing out of the button are tested rendered in exerciseLogger.render.test.ts.
  it('the training screen: to a page it closes without throwing away the draft', () => {
    expect(logger).toContain('onLeave={closeSheet}');
    expect(logger).not.toContain('onLeave={requestClose}');
  });

  it('Week: the row Je horloge in Andere keuzes, only for a training still to come', () => {
    expect(weekSheet).toContain('<WatchSheet');
    expect(weekSheet).toContain('title={WATCH_SHEET_TEXT.row} sub={watchView.rowSub} sheetFrom');
    expect(weekSheet).toContain('watchView.hasWatchSheet && !skipped && session.scheduledDate >= today');
  });

  it('Vandaag: the row Je horloge in the menu, the sheet only when the menu is closed', () => {
    expect(missionCard).toContain('<WatchSheet');
    expect(missionCard).toContain('pick(() => setShowWatch(true))');
  });
});
