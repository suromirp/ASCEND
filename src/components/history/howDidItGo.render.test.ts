import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import { draftKey, saveDraft } from '../../utils/loggerDraft';
import { briefingEntry } from '../../engine/today/briefing/briefing';
import { durationNeedsCheck } from '../../engine/forge/session/inputLimits';
import { alreadyLogged, clearsDraft, footState, HOW_TEXT, SAVE_LIMIT_MS, saveButton, saveWithLimit, submitLog } from './logForm/howDidItGo';
import { asksPain } from './logForm/formRules';
import { useLogForm } from './logForm/useLogForm';
import sheetSrc from './HowDidItGoSheet.tsx?raw';
import frameSrc from '../core/SheetFrame.tsx?raw';
import partsSrc from './logForm/LogFormParts.tsx?raw';
import rulesSrc from './logForm/howDidItGo.ts?raw';
import loggerSrc from '../forge/exercises/ExerciseLogger.tsx?raw';
import missionSrc from '../today/TodayMissionCard.tsx?raw';
import actionSrc from '../today/SessionActionSheet.tsx?raw';

// Rendered without a DOM. `node:fs` is put together from two strings because the project has no Node types.
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
const app = vi.hoisted(() => ({ logs: [] as unknown[] }));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ logSession: async () => true, settings: {}, weather: {}, sessionLogs: app.logs, strengthExternal: false, templates: [], plannedSessions: [] }),
}));

const { HowDidItGoSheet, StepTwo, SheetFoot } = await import('./HowDidItGoSheet');
const { ExerciseLogger } = await import('../forge/exercises/ExerciseLogger');

const { templates, program } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const TODAY = '2026-11-12';

// sessionStorage as in the app: it survives a reload.
const store = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00`));
  store.clear();
  app.logs = [];
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sheet = (id: string, date = TODAY, planned: string | null = 'ps1') =>
  renderToStaticMarkup(createElement(HowDidItGoSheet, { template: tpl(id), plannedSessionId: planned ?? undefined, scheduledDate: date, program, onClose: () => undefined }));

function StepTwoOf({ id, date, planned }: { id: string; date: string; planned?: string }) {
  const form = useLogForm({ template: tpl(id), plannedSessionId: planned, scheduledDate: date, program, startAtForm: true });
  return createElement(StepTwo, { form, template: tpl(id), scheduledDate: date, otherOpen: false, onToggleOther: () => undefined });
}
const stepTwo = (id: string, date = TODAY, planned: string | null = 'ps1') => renderToStaticMarkup(createElement(StepTwoOf, { id, date, planned: planned ?? undefined }));

describe('step 1 of Hoe ging het?', () => {
  it('the day itself: duration, Beter/Normaal/Slechter, pain, heaviness, the row to step 2 and one mint button Opslaan', () => {
    const html = sheet('tpl_long_run');
    expect(html).toContain(HOW_TEXT.title);
    expect(html).toContain('Vandaag');
    for (const text of ['Duur', 'Normaal', 'Slechter', 'Pijn op een plek?', 'Zwaarte, 1 tot 10', HOW_TEXT.more, '>Opslaan<', '>Annuleren<']) expect(html).toContain(text);
    expect(html.match(/mx-primary/g)).toHaveLength(1);
    // Without the help above it, and without the fields of step 2.
    for (const text of ['Zo doe je het', 'Stop of schakel terug', 'Eten onderweg', 'Gedaan op', 'Notities']) expect(html).not.toContain(text);
    // Two steps, like the sheet of a training in Week: the grip, the heading and the cross.
    expect(html).toContain('animate-sheet-in');
    expect(html).toContain('aria-label="Sluiten"');
  });

  it('a day in the past: the day is in the header and Gedaan op is in step 2, with that day chosen', () => {
    const html = sheet('tpl_easy_run', '2026-11-10');
    expect(html).not.toContain('>Vandaag<');
    expect(html).toMatch(/di 10 nov/i);
    const two = stepTwo('tpl_easy_run', '2026-11-10');
    expect(two).toContain('Gedaan op');
    expect(two).toContain('>vandaag<');
    expect(two).toMatch(/aria-pressed="true"[^>]*>di 10 nov/i);
    expect(two).toMatch(/aria-pressed="false"[^>]*>vandaag</);
  });

  it('the chosen place stays still in the header of step 1, without an extra tap', () => {
    expect(sheet('tpl_easy_run')).toContain('Vandaag · Buiten');
    // A race has one place, so there is no place in the heading.
    expect(sheet('tpl_race')).not.toContain('Vandaag ·');
  });

  it('short questions in the sheet, the help for the heaviness behind the i, and nowhere (optioneel)', () => {
    const one = sheet('tpl_easy_run');
    expect(one).toContain('Ten opzichte van normaal');
    expect(one).toContain('aria-label="Wat is zwaarte?"');
    expect(one).not.toContain('hoe zwaar voelde de hele training?');
    const two = stepTwo('tpl_intervals');
    expect(two).toContain('Benen bij het inlopen');
    for (const html of [one, two]) expect(html).not.toContain('optioneel');
  });

  it('the day itself: no Gedaan op for a planned training', () => {
    expect(stepTwo('tpl_easy_run')).not.toContain('Gedaan op');
    expect(sheet('tpl_easy_run')).not.toContain('Gedaan op');
  });

  it('a separate training: Gedaan op is in step 1, the day is the first question', () => {
    const html = sheet('tpl_long_run', TODAY, null);
    expect(html).toContain('Gedaan op');
    expect(html).toContain('type="date"');
    expect(stepTwo('tpl_long_run', TODAY, null)).not.toContain('Gedaan op');
  });

  it('one mint: chosen chips and segments are quiet in the sheet, input fields 44 px', () => {
    saveDraft(draftKey('tpl_easy_run', 'ps1', TODAY), { rpe: 4, subjectiveFeel: 'normal' });
    const html = sheet('tpl_easy_run');
    expect(html).toContain('quiet-form');
    expect(html).toMatch(/class="st-chip quiet"[^>]*>4</);
    expect(html).not.toContain('var(--color-action-muted)');
    expect(html).toContain('min-h-[44px]');
  });

  it('step 2: the other fields of the old form', () => {
    const two = stepTwo('tpl_easy_run');
    for (const text of ['Waar train je?', 'Afstand', 'Stijging', 'Gem. hartslag', 'Iets anders gedaan?', 'Notities']) expect(two).toContain(text);
    const hike = stepTwo('tpl_mountain_hike');
    for (const text of ['Daling', 'Met stokken', 'Rugzak', 'Terrein']) expect(hike).toContain(text);
  });

  it('test run and race: always fill in yourself, in the same sheet', () => {
    for (const id of ['tpl_test_run', 'tpl_race']) {
      const html = renderToStaticMarkup(createElement(ExerciseLogger, { template: tpl(id), plannedSessionId: 'ps1', scheduledDate: TODAY, program, startAtForm: true, onClose: () => undefined }));
      expect(html).toContain(HOW_TEXT.more);
      expect(html).toContain('Pijn op een plek?');
      expect(html).not.toContain('animate-fade-in');
    }
  });

  it('the rest day keeps the old screen', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ExerciseLogger, { template: tpl('tpl_herstel'), plannedSessionId: 'ps1', scheduledDate: TODAY, program, startAtForm: true, onClose: () => undefined })));
    expect(html).toContain('animate-fade-in');
    expect(html).not.toContain(HOW_TEXT.more);
  });

  it('a draft comes back after closing and reopening the app, also from the old screen', () => {
    saveDraft(draftKey('tpl_easy_run', 'ps1', TODAY), { duration: 55, notes: 'Halverwege ingevuld', reachedForm: true });
    expect(sheet('tpl_easy_run')).toContain('value="55"');
    expect(stepTwo('tpl_easy_run')).toContain('Halverwege ingevuld');
  });

  it('a training already done: no form and no Opslaan, only the line and Sluiten', () => {
    app.logs = [{ id: 'l1', plannedSessionId: 'ps1' } as SessionLog];
    const html = sheet('tpl_easy_run');
    for (const text of ['Duur', 'Pijn op een plek?', 'Zwaarte', HOW_TEXT.more]) expect(html).not.toContain(text);
    expect(html).toContain(HOW_TEXT.already);
    expect(html).toContain('>Sluiten<');
    expect(html).not.toContain('>Opslaan<');
    expect(html).not.toContain('mx-primary');
  });
});

describe('saving in the sheet', () => {
  it('already done only recognizes a log of the same planned training', () => {
    expect(alreadyLogged('ps1', [{ plannedSessionId: 'ps1' }])).toBe(true);
    expect(alreadyLogged('ps1', [{ plannedSessionId: 'ps2' }])).toBe(false);
    expect(alreadyLogged(undefined, [{ plannedSessionId: undefined }])).toBe(false);
  });

  it('the long duration confirmation still comes: Klopt dit? with Aanpassen and Ja, opslaan', () => {
    expect(durationNeedsCheck(900)).toBe(true);
    expect(footState({ alreadyDone: false, confirmLong: true })).toBe('confirm');
    const html = renderToStaticMarkup(createElement(SheetFoot, { state: 'confirm', saving: false, slow: false, failed: false, rest: false, minutes: 900, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(html).toContain('Klopt dit?');
    expect(html).toContain('>Aanpassen<');
    expect(html).toContain('>Ja, opslaan<');
    // The sheet asks before it saves, with the minutes that are saved.
    expect(sheetSrc).toMatch(/if \(!confirmed && durationNeedsCheck\(input\.durationMinutes\)\) \{\s*setConfirmLong\(true\);\s*return;/);
    // Aanpassen returns you to the duration field in step 1.
    expect(sheetSrc).toContain('onAdjust={() => { setConfirmLong(false); setStep(1); }}');
  });

  it('an error on saving: the sheet stays open with the notice, the draft stays, Opslaan works again', async () => {
    for (const save of [async () => false, async () => { throw new Error('schijf vol'); }]) {
      const busy = { current: false };
      const onSaved = vi.fn();
      const onFailed = vi.fn();
      expect(await submitLog({ busy, save, onSlow: () => undefined, onSaved, onFailed })).toBe('failed');
      expect(onSaved).not.toHaveBeenCalled();
      expect(onFailed).toHaveBeenCalledOnce();
      expect(busy.current).toBe(false);
    }
    const html = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: false, slow: false, failed: true, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(html).toContain(HOW_TEXT.failed);
    expect(html).not.toMatch(/disabled=""[^>]*>Opslaan</);
    // A loose training: look in your logbook first, because a second tap can give a second log.
    const loose = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: false, slow: false, failed: true, loose: true, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(loose).toContain(HOW_TEXT.failedLoose);
  });

  it('was there already: the sentence of already done and only Sluiten, no sentence for failed', async () => {
    const onAlready = vi.fn();
    const onFailed = vi.fn();
    expect(await submitLog({ busy: { current: false }, save: async () => 'already' as const, onSlow: () => undefined, onSaved: () => undefined, onAlready, onFailed })).toBe('already');
    expect(onAlready).toHaveBeenCalledOnce();
    expect(onFailed).not.toHaveBeenCalled();
    // The sheet then shows already done, also before the logbook is read again.
    expect(footState({ alreadyDone: true, confirmLong: false })).toBe('already');
    const html = renderToStaticMarkup(createElement(SheetFoot, { state: 'already', saving: false, slow: false, failed: false, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(html).toContain(HOW_TEXT.already);
    expect(html).not.toContain(HOW_TEXT.failed);
    // The connection in the sheet itself: an existing log leads to already done.
    expect(sheetSrc).toContain('save: () => logOrAlready(logSession, input, ');
    expect(sheetSrc).toContain('onAlready: () => setAlreadyNow(true),');
    expect(sheetSrc).toContain('const alreadyDone = !saving && (alreadyNow || alreadyLogged(plannedSessionId, sessionLogs));');
  });

  it('succeeded: one call with the whole log, then draft gone and sheet closed; a second tap while saving does nothing', async () => {
    const busy = { current: false };
    let resolve: (ok: boolean) => void = () => undefined;
    const save = vi.fn(() => new Promise<boolean>((r) => { resolve = r; }));
    const onSaved = vi.fn();
    const first = submitLog({ busy, save, onSlow: () => undefined, onSaved, onFailed: () => undefined });
    expect(await submitLog({ busy, save, onSlow: () => undefined, onSaved, onFailed: () => undefined })).toBe('busy');
    resolve(true);
    expect(await first).toBe('saved');
    expect(save).toHaveBeenCalledOnce();
    expect(onSaved).toHaveBeenCalledOnce();
    expect(sheetSrc).toContain('onSaved: () => { form.clearDraft(); onSaved?.(); finish(); }');
  });

  it('a time limit: after the limit the sheet says that it takes long, the outcome stays that of the saving', async () => {
    vi.useFakeTimers();
    let resolve: (ok: boolean) => void = () => undefined;
    const slow = vi.fn();
    const result = saveWithLimit(() => new Promise<boolean>((r) => { resolve = r; }), slow);
    vi.advanceTimersByTime(SAVE_LIMIT_MS + 1);
    expect(slow).toHaveBeenCalledOnce();
    resolve(true);
    expect(await result).toBe(true);
    const quick = vi.fn();
    expect(await saveWithLimit(async () => true, quick)).toBe(true);
    vi.advanceTimersByTime(SAVE_LIMIT_MS + 1);
    expect(quick).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: true, slow: true, failed: false, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(html).toContain(HOW_TEXT.slow);
    // A planned training: after the limit Opslaan is on again, as in Forge.
    expect(html).not.toContain('Opslaan…');
    expect(html).not.toMatch(/disabled=""[^>]*>Opslaan</);
    // A loose training: Opslaan stays off until the save is done.
    const looseSlow = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: true, slow: true, failed: false, loose: true, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(looseSlow).toContain('Opslaan…');
    expect(looseSlow).toMatch(/disabled=""[^>]*>Opslaan…</);
    // After the limit you may leave: the button says Sluiten, it is on, and the draft stays.
    expect(html).not.toMatch(/disabled=""[^>]*>Sluiten</);
    expect(html).not.toContain('>Annuleren<');
    const still = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: false, slow: false, failed: false, still: true, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(still).toContain(HOW_TEXT.stillWaiting);
    expect(still).not.toContain('sluit de app');
    expect(still).toContain('>Sluiten<');
    expect(still).toMatch(/disabled=""[^>]*>Opslaan</);
    // After the wait Opslaan is on again. Sluiten stays the way out as long as the earlier attempt can still land.
    const waited = renderToStaticMarkup(createElement(SheetFoot, { state: 'save', saving: false, slow: false, failed: false, waited: true, rest: false, minutes: 40, onClose: () => undefined, onAdjust: () => undefined, onSave: () => undefined }));
    expect(waited).toContain(HOW_TEXT.waited);
    expect(waited).toContain('>Sluiten<');
    expect(waited).not.toMatch(/disabled=""[^>]*>Opslaan</);
    expect(sheetSrc).toContain('void waitForEarlierSave({ plannedSessionId: id })');
    expect(sheetSrc).toContain('const canClose = () => !savingRef.current || slowRef.current;');
    expect(sheetSrc).toContain('if (!savingRef.current && clearsDraft(wayRef.current, form.filled())) form.clearDraft();');
  });

  it('Opslaan after the limit: for a planned training on again and a tap waits for the first attempt, like Forge', () => {
    const base = { saving: false, slow: false, still: false, loose: false, blocked: false };
    expect(saveButton(base)).toEqual({ on: true, busyLabel: false });
    expect(saveButton({ ...base, saving: true })).toEqual({ on: false, busyLabel: true });
    expect(saveButton({ ...base, saving: true, slow: true })).toEqual({ on: true, busyLabel: false });
    // The second tap waits for the earlier attempt: Opslaan is off, without "Opslaan…".
    expect(saveButton({ ...base, saving: true, slow: true, still: true })).toEqual({ on: false, busyLabel: false });
    expect(saveButton({ ...base, still: true })).toEqual({ on: false, busyLabel: false });
    expect(saveButton({ ...base, saving: true, slow: true, loose: true })).toEqual({ on: false, busyLabel: true });
    expect(saveButton({ ...base, blocked: true })).toEqual({ on: false, busyLabel: false });
    // The tap after the limit goes to the waiting, not to a second save.
    expect(sheetSrc).toMatch(/if \(savingRef\.current && slowRef\.current && plannedSessionId && !still\) \{\s*waitForEarlier\(plannedSessionId\);\s*return;/);
  });

  it('closing: only Annuleren clears a filled draft, every other way leaves it; empty may always go', () => {
    for (const way of ['backdrop', 'drag', 'back', 'cross'] as const) {
      expect(clearsDraft(way, true), way).toBe(false);
      expect(clearsDraft(way, false), way).toBe(true);
    }
    expect(clearsDraft('cancel', true)).toBe(true);
    expect(clearsDraft('already', true)).toBe(true);
    // Every way out goes through useSheetClose and chooses with clearsDraft; Annuleren and Sluiten say who they are.
    expect(sheetSrc).toContain('if (!savingRef.current && clearsDraft(wayRef.current, form.filled())) form.clearDraft();');
    expect(sheetSrc).toContain("const wayRef = useRef<CloseWay>('backdrop');");
    expect(sheetSrc).toContain("const close = closeAs('cross');");
    expect(sheetSrc).toContain("onClose={closeAs(foot === 'already' ? 'already' : slow || still || waited ? 'cross' : 'cancel')}");
  });

  it('filled in: a reread draft or another value than the start; the place from storage does not count', () => {
    const Filled = ({ id }: { id: string }) => createElement('i', null, String(useLogForm({ template: tpl(id), plannedSessionId: 'ps1', scheduledDate: TODAY, program }).filled()));
    expect(renderToStaticMarkup(createElement(Filled, { id: 'tpl_easy_run' }))).toBe('<i>false</i>');
    saveDraft(draftKey('tpl_easy_run', 'ps1', TODAY), { notes: 'iets' });
    expect(renderToStaticMarkup(createElement(Filled, { id: 'tpl_easy_run' }))).toBe('<i>true</i>');
  });

  it('back closes layer by layer: in step 2 first back to step 1', () => {
    expect(sheetSrc).toContain('useBackToClose(step === 2, () => setStep(1));');
  });
});

describe('where the sheet opens', () => {
  it('Gedaan and Zelf invullen for a training on foot open the sheet, strength and the rest day do not', () => {
    expect(loggerSrc).toContain("if (briefingEntry(props.template) && !props.preview) return <HowDidItGoSheet {...props} />;");
    expect(briefingEntry(tpl('tpl_long_run'))).toBe(true);
    expect(briefingEntry(tpl('tpl_mountain_hike'))).toBe(true);
    expect(briefingEntry(tpl('tpl_herstel'))).toBe(false);
    expect(briefingEntry(tpl('tpl_upper_a'))).toBe(false);
  });
  it('Zelf invullen in the Briefing puts the sheet over the Briefing, on Vandaag and in Week', () => {
    for (const src of [missionSrc, actionSrc]) {
      expect(src).toContain('onManual={() => setShowManual(true)}');
      expect(src).toMatch(/showBriefing && showManual && \(\s*<HowDidItGoSheet/);
    }
  });
  it('the pain question is there for every run and walk', () => {
    const onFoot = templates.filter((t) => briefingEntry(t));
    expect(onFoot.length).toBeGreaterThan(10);
    for (const t of onFoot) expect(asksPain(t), t.id).toBe(true);
  });
});

describe('design rules of the sheet', () => {
  const files = { sheetSrc, frameSrc, partsSrc, rulesSrc };
  it('no hex or rgba, nothing under 12 px, no uppercase, no dashes', () => {
    for (const [name, src] of Object.entries(files)) {
      expect(src, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(src, name).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
      expect(src, name).not.toMatch(/\buppercase\b/);
      expect(src, name).not.toMatch(/[\u2013\u2014]/);
    }
  });
  it('Rustig and Uit: only the shared movement of a sheet, which in Uit is at the end state', () => {
    for (const src of [sheetSrc, frameSrc]) {
      expect(src).not.toMatch(/animation:|transition-|@keyframes/);
    }
    expect(frameSrc).toContain("closing ? 'animate-sheet-out' : 'animate-sheet-in'");
    expect(css).toMatch(/html\[data-motion='off'\] \*,/);
    expect(css).toMatch(/prefers-reduced-motion: reduce/);
  });
});
