import { describe, expect, it, vi, type Mock } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import type { AfterRunQuestions } from '../../engine/running/afterRun';
import sheetSrc from './WatchAskSheet.tsx?raw';
import watchSrc from './WatchActivityCard.tsx?raw';
import todaySrcMain from '../../pages/Today.tsx?raw';
import todaySrcSheets from '../../pages/TodaySheets.tsx?raw';

const todaySrc = todaySrcMain + todaySrcSheets;

const app = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: app.settings, saveSweat: async () => undefined, plannedSessions: [], program: null, trainingGoals: [], goalMilestones: [], trimWatchActivity: async () => undefined }),
}));

const { WatchAskSheet } = await import('./WatchAskSheet');
const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const TODAY = '2026-11-14';
// A fixed clock: "vandaag" in the line of facts depends on the real date.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(`${TODAY}T12:00:00`));

function log(extra: Partial<SessionLog> = {}): SessionLog {
  return { id: 'l1', templateId: 'tpl_long_run', type: 'cardio', completedDate: TODAY, completedAt: `${TODAY}T08:10:00.000Z`, variant: 'custom', durationMinutes: 76, source: 'garmin', externalId: 'test:1', plannedSessionId: 'p1', ...extra };
}
const render = (opts: { log?: SessionLog; templateId?: string; mode?: AfterRunQuestions; canReject?: boolean; settings?: Record<string, unknown> } = {}) => {
  app.settings = opts.settings ?? {};
  const l = opts.log ?? log();
  return renderToStaticMarkup(createElement(WatchAskSheet, {
    log: l, template: tpl(opts.templateId ?? l.templateId), mode: opts.mode ?? 'short', canReject: opts.canReject ?? true,
    onAnswer: (async () => undefined) as Mock & (() => Promise<void>), onReject: async () => undefined, onClose: () => undefined,
  }));
};
const count = (html: string, re: RegExp) => [...html.matchAll(re)].length;
// The row "Meer" has a title with a line under it (SheetRow). SweatAfterRow has a text button "Meer" of its own.
const MORE_ROW = />Meer<\/span><span[^>]*>[^<]+</;

describe('the sheet Hoe ging het? after your watch', () => {
  it('run outside, Kort: title, one line of facts, the three questions, Meer, Opslaan and the two text buttons', () => {
    const html = render({ log: log({ outdoorData: { source: 'garmin', distanceKm: 11.4, elevationGainM: 310 } as SessionLog['outdoorData'] }) });
    expect(html).toContain('Lange duurloop is afgevinkt');
    expect(html).toContain('76 min, 11,4 km, +310 m, vandaag');
    expect(html).toContain('Ten opzichte van normaal');
    expect(html).toContain('Pijn op een plek?');
    expect(html).toContain('Zwaarte, 1 tot 10');
    expect(html.indexOf('Ten opzichte van normaal')).toBeLessThan(html.indexOf('Pijn op een plek?'));
    expect(html.indexOf('Pijn op een plek?')).toBeLessThan(html.indexOf('Zwaarte, 1 tot 10'));
    expect(html).toMatch(MORE_ROW);
    expect(html).toContain('Klopt niet');
    expect(html).toContain('Niet nu');
    // Without an answer the button says "Klaar".
    expect(html).toContain('>Klaar<');
    // Behind "Meer", not in step 1.
    expect(html).not.toContain('Gewicht na (kg)');
  });

  it('the help is behind the i, not on the sheet', () => {
    const html = render();
    expect(html).not.toContain('Dit deed ASCEND zelf');
    expect(html).toContain('aria-label="Waarom afgevinkt?"');
  });

  it('one filled mint button: Klopt niet and Niet nu are muted text buttons', () => {
    const html = render();
    expect(count(html, /btn-primary|data-primary/g) <= 1).toBe(true);
    expect(sheetSrc.match(/<PrimaryButton/g)).toHaveLength(1);
    expect(sheetSrc).toMatch(/<TextButton tone="dim" onClick=\{\(\) => void reject\(\)\} disabled=\{busy\}>\{AFTER_RUN_TEXT\.reject\}/);
    expect(sheetSrc).toMatch(/<TextButton tone="dim" onClick=\{requestClose\} disabled=\{busy && !slow\}>\{AFTER_RUN_TEXT\.later\}/);
    expect(sheetSrc).not.toMatch(/<TextButton(?! tone="dim")/);
  });

  it('the heaviness from your watch is filled in beforehand, with the line where it comes from', () => {
    const html = render({ log: log({ rpe: 4 }) });
    expect(html).toMatch(/aria-checked="true"[^>]*>4</);
    expect(html).toContain('Zo stond het op je horloge.');
    expect(html).toContain('>Opslaan<');
  });

  it('Alles: no Meer; the weighing is in step 1 if it is asked', () => {
    const html = render({ mode: 'all', settings: { askSweat: true } });
    expect(html).not.toMatch(MORE_ROW);
    expect(html).toContain('Gewicht na (kg)');
    expect(render({ settings: { askSweat: true } })).not.toContain('Gewicht na (kg)');
  });

  it('treadmill: distance without elevation gain', () => {
    const html = render({ log: log({ durationMinutes: 40, cardioData: { distanceKm: 8 } as SessionLog['cardioData'] }) });
    expect(html).toContain('40 min, 8 km, vandaag');
  });

  it('bike indoors without distance and without Strava text: only minutes, and no empty row Meer', () => {
    const html = render({ log: log({ templateId: 'tpl_bike', durationMinutes: 45 }), settings: { stravaText: false, askSweat: false } });
    expect(html).toContain('45 min, vandaag');
    expect(html).toContain('Pijn op een plek?');
    expect(html).not.toMatch(MORE_ROW);
  });

  it('rest day: no questions, only Klaar', () => {
    const html = render({ log: log({ templateId: 'tpl_herstel', type: 'recovery', durationMinutes: 30 }) });
    expect(html).not.toContain('Ten opzichte van normaal');
    expect(html).not.toContain('Zwaarte, 1 tot 10');
    expect(html).toContain('>Klaar<');
  });

  it('Klopt niet is no longer allowed: the button is not there', () => {
    expect(render({ canReject: false })).not.toContain('Klopt niet');
  });

  it('every tap target 44 px: the choices of feeling, pain and heaviness', () => {
    const html = render();
    expect(html).toContain('min-h-[44px]');
  });

  it('the sheet goes through useSheetClose with SheetGrip (via SheetFrame), and waits to close during saving until the limit', () => {
    expect(sheetSrc).toMatch(/useSheetClose\(onClose, 200, \(\) => !busyRef\.current \|\| slowRef\.current\)/);
    expect(sheetSrc).toMatch(/<SheetFrame closing=\{closing\} sheetRef=\{sheetRef\}/);
    expect(sheetSrc).toMatch(/attemptWithin\(action,/);
    expect(sheetSrc).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgba?\(/);
  });
});

describe('the place: a row in Je dag, no card on Vandaag', () => {
  it('Vandaag puts the row in Je dag and opens the sheet; the card no longer asks it', () => {
    expect(todaySrc).toMatch(/kind: 'watch'/);
    expect(todaySrc).toMatch(/<WatchAskSheet/);
    expect(todaySrc).not.toMatch(/WatchAskCard/);
    expect(watchSrc).not.toMatch(/WatchAskCard|pendingQuestions|setLogFeedback|undoLog/);
  });

  it('the training of the question is not there again as done in Je dag', () => {
    expect(todaySrc).toMatch(/withoutAskedTraining\(/);
  });
});
