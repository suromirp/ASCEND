import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PlannedSessionsRepo, SessionLogsRepo, wipeAllData } from '../storage/core/database';
import { runLogSession, LogNotSaved, type LogSessionDeps, type LogSessionOpts } from './logSession';
import { autoTickLog, cardAfterSave, closeClearsDraft, failedNote, formAfterSave, logOrAlready, reportIfGone, resetFailedNotes, saveLogThenChoice, saveLogWithin, saveOnCard, saveOnLogger, formNoteText, loggerNote, loggerShowsClose, tickOff, STILL_RUNNING_HELP, type TickOffNotice, settleWithOwnNotice, thrownSaveNote, ChoiceNotSaved, CHOICE_NOT_SAVED, ALREADY_LOGGED_NOTE, FORM_SAVE_NOTE, LOG_SAVE_NOTE, LOG_STILL_RUNNING_NOTE, STILL_WAITED_NOTE, type CardSaveUi, type LoggerSaveUi, type LogSaveResult, type ShownSaveNote, waitForEarlierSave } from './logSave';
import { forgeAfterEarlier, forgeExitLabel, forgeFinishNote } from '../components/forge/session/forgeFinishLog';
import { afterEarlierSave, HOW_TEXT } from '../components/history/logForm/howDidItGo';
import { TimeoutError } from '../utils/withTimeout';
import { describeWriteError, TICK_OFF_STILL_RUNNING } from '../storage/core/storageError';
import type { LogSessionInput } from './appDataTypes';

const loggerSrc = Object.values(import.meta.glob('../components/forge/exercises/ExerciseLogger.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;
const watchSrc = Object.values(import.meta.glob('../components/integrations/WatchActivityCard.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;
const howSrc = Object.values(import.meta.glob('../components/history/HowDidItGoSheet.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;
const actionSrc = Object.values(import.meta.glob('../components/today/SessionActionSheet.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;
const finishSrc = Object.values(import.meta.glob('../components/forge/session/FinishSheet.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;
const sportSrc = Object.values(import.meta.glob('../components/history/sports/SportAskLine.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;

// All made up.
const planned = { id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-11-10', weekStartDate: '2026-11-09', status: 'planned' as const, order: 0 };
const forPlanned: LogSessionInput = { templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 40, plannedSessionId: 'p1' };
const fromWatch: LogSessionInput = { templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 40, externalId: 'x1', source: 'garmin' };

// What would reach the top of the app (reportStorageError), empty at the start of each test.
let general: unknown[] = [];

function makeLogSession() {
  const deps: LogSessionDeps = {
    settings: {} as LogSessionDeps['settings'],
    loggingInFlight: { current: new Set<string>() },
    reportStorageError: (err) => general.push(err),
    refresh: async () => undefined,
    announceSaved: () => undefined,
  };
  return (input: LogSessionInput, opts?: LogSessionOpts) => runLogSession(input, opts, deps);
}

// A logSession that answers only when the test says so.
function gated() {
  let open!: (saved: boolean) => void;
  const gate = new Promise<boolean>((resolve) => (open = resolve));
  return { logSession: () => gate, open };
}

beforeEach(async () => {
  await wipeAllData();
  general = [];
  resetFailedNotes();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('saveLogWithin: the old training screen and the card Van je horloge', () => {
  it('a trail run stays a trail run', async () => {
    expect(await saveLogWithin(makeLogSession(), { ...fromWatch, trailRun: true })).toBe('saved');
    expect((await SessionLogsRepo.getAll())[0].trailRun).toBe(true);
  });

  it('yes goes through: saved, one log', async () => {
    await PlannedSessionsRepo.put(planned);
    expect(await saveLogWithin(makeLogSession(), forPlanned)).toBe('saved');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('no because of a write error: failed, no log, and trying again is possible', async () => {
    await PlannedSessionsRepo.put(planned);
    const put = vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    const logSession = makeLogSession();
    expect(await saveLogWithin(logSession, forPlanned)).toBe('failed');
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
    put.mockRestore();
    expect(await saveLogWithin(logSession, forPlanned)).toBe('saved');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('no because it is already there: already, no second log', async () => {
    const logSession = makeLogSession();
    expect(await saveLogWithin(logSession, fromWatch)).toBe('saved');
    expect(await saveLogWithin(logSession, fromWatch)).toBe('already');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a loose training with a write error: failed, never already', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    expect(await saveLogWithin(makeLogSession(), { ...forPlanned, plannedSessionId: undefined })).toBe('failed');
  });

  it('logSession itself throws: failed, nothing is thrown', async () => {
    expect(await saveLogWithin(() => Promise.reject(new Error('kapot')), forPlanned)).toBe('failed');
  });

  it('time-out: slow at the limit and not earlier, and the late answer comes separately (yes)', async () => {
    vi.useFakeTimers();
    const { logSession, open } = gated();
    const late: LogSaveResult[] = [];
    let outcome: string | undefined;
    const run = saveLogWithin(logSession, forPlanned, { limitMs: 8000, onLate: (r) => late.push(r) });
    void run.then((o) => (outcome = o));
    await vi.advanceTimersByTimeAsync(7999);
    expect(outcome).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(await run).toBe('slow');
    expect(late).toEqual([]);
    open(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toEqual(['saved']);
  });

  it('time-out and then no without a log: the late answer is failed', async () => {
    vi.useFakeTimers();
    const { logSession, open } = gated();
    const late: LogSaveResult[] = [];
    const run = saveLogWithin(logSession, forPlanned, { limitMs: 8000, onLate: (r) => late.push(r) });
    await vi.advanceTimersByTimeAsync(8000);
    expect(await run).toBe('slow');
    open(false);
    await vi.advanceTimersByTimeAsync(50);
    expect(late).toEqual(['failed']);
  });

  it('a second tap while the first still hangs: failed, and only one log when the first lands', async () => {
    let release!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const realPut = SessionLogsRepo.add.bind(SessionLogsRepo);
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => {
      await hold;
      return realPut(log);
    });
    const logSession = makeLogSession();
    const first = saveLogWithin(logSession, fromWatch);
    expect(await saveLogWithin(logSession, fromWatch)).toBe('failed');
    release();
    expect(await first).toBe('saved');
    expect(await saveLogWithin(logSession, fromWatch)).toBe('already');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('the sentences exist for every outcome that is not yes', () => {
    for (const key of ['failed', 'slow', 'already'] as const) expect(LOG_SAVE_NOTE[key].length).toBeGreaterThan(10);
  });
});

describe('autoTickLog: ticking off from the watch by itself', () => {
  it('yes: the log is there and is noted as ticked off by itself', async () => {
    let noted = 0;
    expect(await autoTickLog(makeLogSession(), fromWatch, async () => void noted++)).toBe('saved');
    expect(noted).toBe(1);
  });

  it('no because of a write error: nothing noted, no log', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    let noted = 0;
    expect(await autoTickLog(makeLogSession(), fromWatch, async () => void noted++)).toBe('failed');
    expect(noted).toBe(0);
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
  });

  it('no because it was already there: not noted as ticked off by itself (you saved it yourself)', async () => {
    const logSession = makeLogSession();
    await logSession(fromWatch);
    let noted = 0;
    expect(await autoTickLog(logSession, fromWatch, async () => void noted++)).toBe('already');
    expect(noted).toBe(0);
  });

  it('time-out: the queue goes on, and if the log lands later it is still noted', async () => {
    vi.useFakeTimers();
    const { logSession, open } = gated();
    let noted = 0;
    const late: LogSaveResult[] = [];
    const run = autoTickLog(logSession, fromWatch, async () => void noted++, { limitMs: 8000, onLate: (r) => late.push(r) });
    await vi.advanceTimersByTimeAsync(8000);
    expect(await run).toBe('slow');
    expect(noted).toBe(0);
    expect(late).toEqual([]);
    open(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(noted).toBe(1);
    expect(late).toEqual(['saved']);
  });

  it('time-out and then a late no: the caller hears it (the attempt is no longer running), nothing is noted', async () => {
    vi.useFakeTimers();
    const { logSession, open } = gated();
    let noted = 0;
    const late: LogSaveResult[] = [];
    const run = autoTickLog(logSession, fromWatch, async () => void noted++, { limitMs: 8000, onLate: (r) => late.push(r) });
    await vi.advanceTimersByTimeAsync(8000);
    expect(await run).toBe('slow');
    open(false);
    await vi.advanceTimersByTimeAsync(50);
    expect(late).toEqual(['failed']);
    expect(noted).toBe(0);
  });

  it('noting fails: the log is there, nothing is thrown', async () => {
    expect(await autoTickLog(makeLogSession(), fromWatch, () => Promise.reject(new Error('kapot')))).toBe('saved');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });
});

describe('saveLogThenChoice: the sport question', () => {
  it('yes: first the log, then the choice', async () => {
    const order: string[] = [];
    const logSession = makeLogSession();
    await saveLogThenChoice(async (input) => { order.push('log'); return logSession(input); }, fromWatch, async () => void order.push('keuze'), 8000);
    expect(order).toEqual(['log', 'keuze']);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('the log was already there: the choice is set, no second log', async () => {
    const logSession = makeLogSession();
    await logSession(fromWatch);
    let chosen = 0;
    await saveLogThenChoice(logSession, fromWatch, async () => void chosen++, 8000);
    expect(chosen).toBe(1);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('no because of a write error: throws LogNotSaved, the choice is not set', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    let chosen = 0;
    await expect(saveLogThenChoice(makeLogSession(), fromWatch, async () => void chosen++, 8000)).rejects.toBeInstanceOf(LogNotSaved);
    expect(chosen).toBe(0);
  });

  it('without a log (Negeren): only the choice', async () => {
    let chosen = 0;
    await saveLogThenChoice(() => Promise.reject(new Error('hoort niet')), undefined, async () => void chosen++, 8000);
    expect(chosen).toBe(1);
  });

  it('time-out: throws after the limit, and the choice is not set when the log still lands afterwards', async () => {
    vi.useFakeTimers();
    const { logSession, open } = gated();
    let chosen = 0;
    const caught = saveLogThenChoice(logSession, fromWatch, async () => void chosen++, 8000).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await caught).toBeInstanceOf(TimeoutError);
    open(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(chosen).toBe(0);
  });

  it('the choice itself fails: throws, the log stays', async () => {
    const caught = await saveLogThenChoice(makeLogSession(), fromWatch, () => Promise.reject(new Error('kapot')), 8000).catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ChoiceNotSaved);
    // The log is there: the sentence says so, not "Opslaan lukte niet".
    expect(thrownSaveNote(caught)).toEqual({ kind: 'choice', text: CHOICE_NOT_SAVED.withLog });
    const alone = await saveLogThenChoice(makeLogSession(), undefined, () => Promise.reject(new Error('kapot')), 8000).catch((e: unknown) => e);
    expect(thrownSaveNote(alone)).toEqual({ kind: 'choice', text: CHOICE_NOT_SAVED.alone });
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });
});

describe('no notice at the top when the screen shows the outcome itself', () => {
  const full = () => Object.assign(new Error('vol'), { name: 'QuotaExceededError' });
  // A screen that shows the outcome itself.
  const own = { onWriteError: () => undefined };

  it('without the option: a write error goes to the notice at the top (the old way stays)', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    expect(await makeLogSession()(fromWatch)).toBe(false);
    expect(general).toHaveLength(1);
  });

  it('saveLogWithin, autoTickLog, saveLogThenChoice and logOrAlready: failed, and nothing appears at the top', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const logSession = makeLogSession();
    expect(await saveLogWithin(logSession, fromWatch, own)).toBe('failed');
    expect(await autoTickLog(logSession, fromWatch, async () => undefined)).toBe('failed');
    await expect(saveLogThenChoice(logSession, fromWatch, async () => undefined, 8000, () => undefined)).rejects.toBeInstanceOf(LogNotSaved);
    expect(await logOrAlready(logSession, fromWatch, () => undefined)).toBe(false);
    expect(general).toEqual([]);
  });

  it('logOrAlready without onWriteError does not hold back the notice at the top: a forgetful screen is never silent', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    expect(await logOrAlready(makeLogSession(), fromWatch)).toBe(false);
    expect(general).toHaveLength(1);
    // With onWriteError the screen gets the error and nothing reaches the top.
    general = [];
    const got: unknown[] = [];
    expect(await logOrAlready(makeLogSession(), fromWatch, (err) => got.push(err))).toBe(false);
    expect(general).toEqual([]);
    expect(got).toHaveLength(1);
  });

  // A write that hangs until the test lets it fail.
  function hangingPut() {
    let fail!: (err: Error) => void;
    const hold = new Promise<boolean>((_, reject) => (fail = reject));
    hold.catch(() => undefined);
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(() => hold);
    return () => fail(new Error('kapot'));
  }

  it('a late failure after a hang: as long as the screen is in view nothing at the top', async () => {
    const fail = hangingPut();
    const report = (err: unknown) => general.push(err);
    let writeError: unknown;
    const late: LogSaveResult[] = [];
    const inView = true;
    const run = saveLogWithin(makeLogSession(), fromWatch, { limitMs: 20, onWriteError: (err) => { writeError = err; }, onLate: (r) => { late.push(r); if (r === 'failed') reportIfGone(inView, writeError, report); } });
    expect(await run).toBe('slow');
    fail();
    await vi.waitFor(() => expect(late).toEqual(['failed']));
    expect(writeError).toBeInstanceOf(Error);
    expect(general).toEqual([]);
  });

  it('the old training screen: slow, gone, late no gives exactly one notice at the top', async () => {
    const fail = hangingPut();
    const report = (err: unknown) => general.push(err);
    let writeError: unknown;
    let inView = true;
    const late: LogSaveResult[] = [];
    const run = saveLogWithin(makeLogSession(), forPlanned, { limitMs: 20, onWriteError: (err) => { writeError = err; }, onLate: (r) => { late.push(r); if (r === 'failed') reportIfGone(inView, writeError, report); } });
    expect(await run).toBe('slow');
    // After the limit, leaving is the way out.
    inView = false;
    fail();
    await vi.waitFor(() => expect(late).toEqual(['failed']));
    expect(general).toHaveLength(1);
    expect((general[0] as Error).message).toBe('kapot');
  });

  it('the sheet Hoe ging het?: slow, closed, late no gives exactly one notice at the top; open it stays silent', async () => {
    for (const closed of [true, false]) {
      general = [];
      const fail = hangingPut();
      let writeError: unknown;
      const run = logOrAlready(makeLogSession(), { ...fromWatch, externalId: `x-${closed}` }, (err) => { writeError = err; });
      fail();
      expect(await run).toBe(false);
      // onFailed of the sheet.
      reportIfGone(!closed, writeError, (err) => general.push(err));
      expect(general).toHaveLength(closed ? 1 : 0);
      vi.restoreAllMocks();
    }
  });

  it('a screen that forgets onWriteError is never silent: the write error goes to the top', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const logSession = makeLogSession();
    expect(await saveLogWithin(logSession, fromWatch)).toBe('failed');
    expect(general).toHaveLength(1);
    await expect(saveLogThenChoice(logSession, fromWatch, async () => undefined, 8000)).rejects.toBeInstanceOf(LogNotSaved);
    expect(general).toHaveLength(2);
  });

  it('the card Van je horloge: Opslaan, switched tabs, writing fails gives exactly one notice at the top; in view none', async () => {
    for (const inView of [false, true]) {
      general = [];
      const put = vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
      let writeError: unknown;
      const outcome = await saveLogWithin(makeLogSession(), fromWatch, { onWriteError: (err) => { writeError = err; } });
      // show() of the card.
      if (outcome === 'failed') reportIfGone(inView, writeError, (err) => general.push(err));
      expect(outcome).toBe('failed');
      expect(general).toHaveLength(inView ? 0 : 1);
      put.mockRestore();
    }
  });

  it('the sport question: sheet closed while busy and then no gives exactly one notice at the top; in view none', async () => {
    for (const alive of [false, true]) {
      general = [];
      const put = vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
      let chosen = 0;
      await expect(saveLogThenChoice(makeLogSession(), fromWatch, async () => void chosen++, 8000, (err, late) => reportIfGone(!late && alive, err, (e) => general.push(e)))).rejects.toBeInstanceOf(LogNotSaved);
      expect(general).toHaveLength(alive ? 0 : 1);
      expect(chosen).toBe(0);
      put.mockRestore();
    }
  });

  it('the sport question: a late no after the limit always goes to the top, also when the sheet is still there', async () => {
    const fail = hangingPut();
    const alive = true;
    const lates: boolean[] = [];
    const caught = await saveLogThenChoice(makeLogSession(), fromWatch, async () => undefined, 20, (err, late) => { lates.push(late); reportIfGone(!late && alive, err, (e) => general.push(e)); }).catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(TimeoutError);
    expect(general).toEqual([]);
    fail();
    await vi.waitFor(() => expect(lates).toEqual([true]));
    expect(general).toHaveLength(1);
  });

  it('ticking off by itself is deliberately silent, also on a late no', async () => {
    const fail = hangingPut();
    const late: LogSaveResult[] = [];
    expect(await autoTickLog(makeLogSession(), fromWatch, async () => undefined, { limitMs: 20, onLate: (r) => late.push(r) })).toBe('slow');
    fail();
    await vi.waitFor(() => expect(late).toEqual(['failed']));
    expect(general).toEqual([]);
  });

  it('no without a write error (an earlier attempt is still running) while the screen is gone: no notice', () => {
    reportIfGone(false, undefined, (err) => general.push(err));
    expect(general).toEqual([]);
  });

  it('an error after writing does still go to the top: the log is there, the screen says saved', async () => {
    const deps: LogSessionDeps = { settings: {} as LogSessionDeps['settings'], loggingInFlight: { current: new Set<string>() }, reportStorageError: (err) => general.push(err), refresh: () => Promise.reject(new Error('kapot')), announceSaved: () => undefined };
    expect(await saveLogWithin((input, opts) => runLogSession(input, opts, deps), fromWatch)).toBe('saved');
    expect(general).toHaveLength(1);
    expect((general[0] as Error).name).toBe('LogStoredFollowUpFailed');
  });

  it('the back-up tip does not get lost: first the normal sentence, on a second write error in a row the same sentence with the reason after it', async () => {
    const put = vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const logSession = makeLogSession();
    expect(await saveLogWithin(logSession, fromWatch, own)).toBe('failed');
    expect(failedNote(FORM_SAVE_NOTE.failedLoose)).toBe(FORM_SAVE_NOTE.failedLoose);
    expect(await saveLogWithin(logSession, fromWatch, own)).toBe('failed');
    // The own sentence stays and the tip follows it.
    expect(failedNote(FORM_SAVE_NOTE.failedLoose).startsWith(`${FORM_SAVE_NOTE.failedLoose} `)).toBe(true);
    expect(failedNote(FORM_SAVE_NOTE.failedLoose)).toContain('back-up via Instellingen, De app');
    expect(general).toEqual([]);
    put.mockRestore();
  });

  it('"in a row": error, success, error gives the normal sentence again, also across screens', async () => {
    const logSession = makeLogSession();
    const fails = () => vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    let put = fails();
    expect(await saveLogWithin(logSession, fromWatch, own)).toBe('failed');
    put.mockRestore();
    expect(await saveLogWithin(logSession, fromWatch, own)).toBe('saved');
    put = fails();
    expect(await saveLogWithin(logSession, { ...fromWatch, externalId: 'x2' }, own)).toBe('failed');
    expect(failedNote(LOG_SAVE_NOTE.failed)).toBe(LOG_SAVE_NOTE.failed);
    // The counter belongs to the app, not a screen: the next failure on another screen is the second.
    expect(await logOrAlready(logSession, { ...fromWatch, externalId: 'x3' }, () => undefined)).toBe(false);
    expect(failedNote(FORM_SAVE_NOTE.failed)).not.toBe(FORM_SAVE_NOTE.failed);
    put.mockRestore();
  });

  it('storage is full: the second time the screen adds that', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(full());
    const logSession = makeLogSession();
    await saveLogWithin(logSession, fromWatch, own);
    await saveLogWithin(logSession, fromWatch, own);
    expect(failedNote(FORM_SAVE_NOTE.failed)).toBe(`${FORM_SAVE_NOTE.failed} De opslag op deze telefoon is vol. Maak een back-up en ruim ruimte op.`);
  });

  it('twice no without a write error (an earlier attempt is still running): the normal sentence stays', async () => {
    const never = () => Promise.resolve(false);
    expect(await saveLogWithin(never, fromWatch)).toBe('failed');
    expect(await saveLogWithin(never, fromWatch)).toBe('failed');
    expect(failedNote(LOG_SAVE_NOTE.failed)).toBe(LOG_SAVE_NOTE.failed);
  });

  it('the sport question: only a write error is failed (amber); too long or an earlier attempt still running is the sentence of the limit', async () => {
    expect(thrownSaveNote(new TimeoutError())).toEqual({ kind: 'slow', text: LOG_SAVE_NOTE.slow });
    // No because the first attempt still runs: not a write error.
    const running = await saveLogThenChoice(() => Promise.resolve(false), fromWatch, async () => undefined, 8000).catch((e: unknown) => e);
    expect(running).toBeInstanceOf(LogNotSaved);
    // Tapping again does not help then: the sentence says what does, and is not amber.
    expect(thrownSaveNote(running)).toEqual({ kind: 'slow', text: LOG_STILL_RUNNING_NOTE });
    // A real write error.
    resetFailedNotes();
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const failed = await saveLogThenChoice(makeLogSession(), fromWatch, async () => undefined, 8000, () => undefined).catch((e: unknown) => e);
    expect(thrownSaveNote(failed)).toEqual({ kind: 'failed', text: LOG_SAVE_NOTE.failed });
  });

  it('one set of words: failed and slow start the same everywhere, and slow with the button off does not say "probeer"', () => {
    for (const text of [LOG_SAVE_NOTE.failed, FORM_SAVE_NOTE.failed, FORM_SAVE_NOTE.failedLoose]) expect(text.startsWith('Opslaan lukte niet.')).toBe(true);
    for (const text of [LOG_SAVE_NOTE.slow, FORM_SAVE_NOTE.slow]) expect(text.startsWith('Opslaan duurt langer dan verwacht.')).toBe(true);
    expect(FORM_SAVE_NOTE.slow).not.toMatch(/probeer/i);
    // A loose training: what you can do, without advice that costs your input (the draft survives closing), with the
    // way out and short enough for two lines at 360 px.
    expect(FORM_SAVE_NOTE.slowLoose.startsWith('Opslaan duurt langer dan verwacht.')).toBe(true);
    expect(FORM_SAVE_NOTE.slowLoose).toMatch(/logboek/);
    expect(FORM_SAVE_NOTE.slowLoose).toMatch(/Sluit en probeer opnieuw/);
    expect(FORM_SAVE_NOTE.slowLoose).toMatch(/je invulling blijft bewaard/);
    expect(FORM_SAVE_NOTE.slowLoose).not.toMatch(/ASCEND|de app/);
    expect(FORM_SAVE_NOTE.slowLoose.length).toBeLessThanOrEqual(110);
    expect(HOW_TEXT.slowLoose).toBe(FORM_SAVE_NOTE.slowLoose);
    // After waiting for an earlier attempt: same form, also two lines at 360 px.
    expect(STILL_WAITED_NOTE).toMatch(/^Opslaan duurt langer dan verwacht\. Niet in je logboek\? /);
    expect(STILL_WAITED_NOTE.length).toBeLessThanOrEqual(110);
    expect(howSrc).toMatch(/: still \? HOW_TEXT\.stillWaiting : waited \? HOW_TEXT\.waited : loose \? HOW_TEXT\.slowLoose : HOW_TEXT\.slow\}/);
    // An earlier attempt still runs: same opening, no advice to close the app, short enough at 360 px.
    for (const text of [HOW_TEXT.stillWaiting, HOW_TEXT.waited]) {
      expect(text.startsWith('Opslaan duurt langer dan verwacht.')).toBe(true);
      expect(text).not.toMatch(/ASCEND|de app/);
      expect(text).toMatch(/je invulling blijft bewaard/i);
    }
    expect(HOW_TEXT.stillWaiting.length).toBeLessThanOrEqual(110);
    expect(HOW_TEXT.slow).toBe(FORM_SAVE_NOTE.slow);
    expect(HOW_TEXT.failed).toBe(FORM_SAVE_NOTE.failed);
    expect(HOW_TEXT.failedLoose).toBe(FORM_SAVE_NOTE.failedLoose);
  });

  it('the screens: the sport question and the sheet Hoe ging het? show the sentence from the set, no longer "Dit lukte niet"', () => {
    expect(sportSrc).not.toContain('Dit lukte niet');
    expect(sportSrc.match(/setError\(thrownSaveNote\(err\)\)/g)).toHaveLength(2);
    expect(sportSrc.match(/error\.kind === 'failed' \? 'st-hint warn' : 'st-hint'/g)).toHaveLength(2);
    expect(howSrc).toMatch(/save: \(\) => logOrAlready\(logSession, input, /);
    // The sentence is fixed at the outcome, not read in render, and a sheet already closing (onLeave of
    // useSheetClose) reports at the top.
    expect(howSrc).toMatch(/reportIfGone\(!leavingRef\.current && !closedRef\.current && !goneRef\.current, writeError, reportStorageError\);[\s\S]*?setFailedText\(failedNote\(/);
    expect(howSrc).toMatch(/\}, 200, canClose, \(\) => \{ leavingRef\.current = true; \}\);/);
    // Twice: on failing to save, and on failing after waiting for an earlier attempt.
    expect(howSrc.match(/failedNote\(/g)).toHaveLength(2);
    // The sport question: not in view from the moment closing starts.
    expect(sportSrc.match(/SAVE_TIMEOUT_MS, \(err, late\) => reportIfGone\(!late && alive\.current && !leaving\.current, err, reportStorageError\)\);/g)).toHaveLength(2);
    expect(sportSrc.match(/onLeave=\{\(\) => \{ leaving\.current = true; \}\}/g)).toHaveLength(2);
    expect(sportSrc.match(/const alive = useAlive\(\);/g)).toHaveLength(2);
    expect(howSrc).toMatch(/goneRef\.current = true;/);
    // Automatic ticking: the late answer removes the activity from the outstanding list.
    expect(watchSrc).toMatch(/\{ onLate: \(\) => lateOutstanding\.current\.delete\(activity\.externalId\) \}/);
  });
});

describe('formAfterSave and closeClearsDraft: what the old training screen does', () => {
  it('saved: draft gone, screen closed', () => {
    expect(formAfterSave('saved')).toMatchObject({ clearDraft: true, close: true });
    expect(formAfterSave('saved').note).toBeUndefined();
  });

  it('no keeps the input: on failed and already the draft stays, the screen open, the button on again, with a sentence', () => {
    expect(formAfterSave('failed')).toEqual({ clearDraft: false, close: false, buttonOff: false, note: 'failed' });
    expect(formAfterSave('already')).toEqual({ clearDraft: false, close: false, buttonOff: false, note: 'already' });
  });

  it('after the limit: the sentence, the draft stays, and the button stays off until saving is done', () => {
    expect(formAfterSave('slow')).toEqual({ clearDraft: false, close: false, buttonOff: true, note: 'slow' });
  });

  it('Terug or Annuleren clears the draft, except while saving is going on', () => {
    expect(closeClearsDraft(false)).toBe(true);
    expect(closeClearsDraft(true)).toBe(false);
  });

  it('leaving after the limit and then a late no: the draft is never cleared; a late yes clears it itself', () => {
    // The button is off while saving, the same state in which leaving keeps the draft.
    expect(closeClearsDraft(formAfterSave('slow').buttonOff)).toBe(false);
    expect(formAfterSave('failed').clearDraft).toBe(false);
    expect(formAfterSave('saved').clearDraft).toBe(true);
    // After a no already on screen, Annuleren discards again.
    expect(closeClearsDraft(formAfterSave('failed').buttonOff)).toBe(true);
  });

  it('the screen has words for every sentence, and "stond er al" comes from one source', () => {
    for (const kind of ['slow', 'failed', 'already'] as const) expect(HOW_TEXT[kind].length).toBeGreaterThan(10);
    expect(HOW_TEXT.already).toBe(ALREADY_LOGGED_NOTE);
    expect(LOG_SAVE_NOTE.already).toBe(ALREADY_LOGGED_NOTE);
  });
});

describe('cardAfterSave: what the card Van je horloge does', () => {
  it('saved: sheet closed, the profile is fetched, no sentence', () => {
    expect(cardAfterSave('saved')).toEqual({ closeSheet: true, addDetail: true, refresh: false });
  });

  it('no without a log: the sheet Andere training stays open, with the error sentence', () => {
    expect(cardAfterSave('failed')).toEqual({ closeSheet: false, addDetail: false, refresh: false, note: 'failed' });
  });

  it('after the limit: the sheet stays open, with the sentence of the limit', () => {
    expect(cardAfterSave('slow')).toEqual({ closeSheet: false, addDetail: false, refresh: false, note: 'slow' });
  });

  it('a second tap while the first still runs after the limit: not "lukte niet" and not "probeer het nog eens" again', () => {
    expect(cardAfterSave('failed', true).note).toBe('stillRunning');
    expect(cardAfterSave('slow', true).note).toBe('slow');
    expect(LOG_STILL_RUNNING_NOTE.startsWith('Opslaan duurt langer dan verwacht.')).toBe(true);
    expect(LOG_STILL_RUNNING_NOTE).not.toMatch(/probeer/i);
    expect(LOG_STILL_RUNNING_NOTE).toMatch(/open hem opnieuw/);
    expect(cardAfterSave('failed', true).closeSheet).toBe(false);
  });

  it('was already there: sheet closed, log reread, no profile fetch', () => {
    expect(cardAfterSave('already')).toEqual({ closeSheet: true, addDetail: false, refresh: true, note: 'already' });
    expect(cardAfterSave('already', true).note).toBe('already');
  });
});

describe('the screens read the answer of logSession via state/logSave.ts', () => {
  it('the old training screen: only via saveOnLogger; the behaviour is below in saveOnLogger', () => {
    // The only tie to the screen: how it saves, and that leaving clears the draft only outside saving.
    expect(loggerSrc).not.toMatch(/await logSession\(/);
    expect(loggerSrc).toMatch(/await saveOnLogger\(logSession, input, \{/);
    expect(loggerSrc).toMatch(/busy: \(on\) => \{ savingRef\.current = on;/);
    expect(loggerSrc).toContain('const slow = loggerShowsClose(saving, saveNote);');
    expect(loggerSrc).toMatch(/\{slow \? \(\s*(?:\/\/[^\n]*\n\s*)?<SecondaryButton onClick=\{requestClose\}[^>]*>Sluiten</);
    expect(loggerSrc).toMatch(/if \(closeClearsDraft\(savingRef\.current\)\) form\.clearDraft\(\);/);
  });

  it('the card Van je horloge and the sheet of a training (MacroFactor): save via saveOnCard, never bare', () => {
    expect(watchSrc).not.toMatch(/await logSession\(/);
    expect(watchSrc).toMatch(/autoTickLog\(logSession,/);
    expect(watchSrc).toMatch(/await saveOnCard\(logSession,/);
    // In view means the card still shows this activity as a proposal.
    expect(watchSrc).toMatch(/showing: \(\) => shownRef\.current === id,/);
    expect(watchSrc).toMatch(/shownRef\.current = proposal\?\.activity\.externalId;/);
    // Otherwise the sheet only closes through its own Annuleren (onClose).
    expect(watchSrc.match(/setChoosing\(false\)/g)).toHaveLength(2);
    // The sentence sits fixed at the bottom of the sheet, in view with a long list.
    expect(watchSrc).toMatch(/sticky bottom-0[^\n]*\n\s*\{saving \? <SaveNoteLine/);
    expect(actionSrc).not.toMatch(/[^.\w]logSession\(workoutToDraft/);
    expect(actionSrc).toMatch(/void saveOnCard\(logSession, workoutToDraft\(/);
    expect(actionSrc).toMatch(/showing: \(\) => !leavingRef\.current,/);
    expect(actionSrc).toMatch(/useSheetClose\(onClose, 200, undefined, \(\) => \{ leavingRef\.current = true; \}\);/);
    // Forge: the sheet is no longer in view once it starts closing or has said it takes longer.
    expect(finishSrc).toMatch(/onLeave=\{\(\) => \{ away\.current = true; \}\}/);
    expect(finishSrc).toMatch(/return !late && !away\.current;/);
  });

  it('the sport question: both sheets via saveLogThenChoice', () => {
    expect(sportSrc.match(/saveLogThenChoice\(logSession,/g)).toHaveLength(2);
    expect(sportSrc).not.toMatch(/await logSession\(/);
  });
});

// Saving on the watch card and the training sheet, without a screen: they only pass their state (CardSaveUi).
// What the user sees, per path.
describe('saveOnCard: per path what you see', () => {
  function screen(over: Partial<CardSaveUi> = {}) {
    const seen = { notes: [] as (ShownSaveNote | undefined)[], closed: 0, refreshed: 0, stored: 0, mounted: true, showing: true };
    const ui: CardSaveUi = {
      outstanding: new Set<string>(),
      mounted: () => seen.mounted,
      showing: () => seen.showing,
      report: (err) => general.push(err),
      onStored: () => { seen.stored += 1; },
      apply: (next) => { seen.notes.push(next.note); if (next.closeSheet) seen.closed += 1; if (next.refresh) seen.refreshed += 1; },
      limitMs: 20,
      ...over,
    };
    return { ui, seen };
  }
  // A write that hangs until the test lets it succeed or fail.
  function heldPut() {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: (fail?: Error) => void;
    const hold = new Promise<Error | undefined>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => {
      const fail = await hold;
      if (fail) throw fail;
      return real(log);
    });
    return go;
  }

  it('in view, succeeded: sheet closed, no sentence, the profile is fetched, one log', async () => {
    const { ui, seen } = screen();
    expect(await saveOnCard(makeLogSession(), fromWatch, 'x1', ui)).toBe('saved');
    expect(seen).toMatchObject({ notes: [undefined], closed: 1, stored: 1 });
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(general).toEqual([]);
  });

  it('in view, an error halfway: the amber sentence, the sheet stays open, nothing at the top, no half log', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const { ui, seen } = screen();
    expect(await saveOnCard(makeLogSession(), fromWatch, 'x1', ui)).toBe('failed');
    expect(seen.notes).toEqual([{ text: LOG_SAVE_NOTE.failed, warn: true }]);
    expect(seen.closed).toBe(0);
    expect(general).toEqual([]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
  });

  it('the card meanwhile shows another proposal: the error goes to the top, and no sentence stays behind to pop up later', async () => {
    const fail = heldPut();
    const { ui, seen } = screen();
    expect(await saveOnCard(makeLogSession(), fromWatch, 'x1', ui)).toBe('slow');
    expect(seen.notes).toEqual([{ text: LOG_SAVE_NOTE.slow, warn: false }]);
    seen.showing = false;
    fail(new Error('kapot'));
    await vi.waitFor(() => expect(general).toHaveLength(1));
    expect(seen.notes).toEqual([{ text: LOG_SAVE_NOTE.slow, warn: false }, undefined]);
    expect(ui.outstanding.size).toBe(0);
  });

  it('gone (switched tabs) and then a late no: at the top, and the screen is not touched again', async () => {
    const fail = heldPut();
    const { ui, seen } = screen();
    await saveOnCard(makeLogSession(), fromWatch, 'x1', ui);
    seen.mounted = false;
    fail(new Error('kapot'));
    await vi.waitFor(() => expect(general).toHaveLength(1));
    expect(seen.notes).toHaveLength(1);
  });

  it('late answer in view: first the sentence of the limit, then yes (sheet closed) or no (amber), never at the top', async () => {
    let go = heldPut();
    let s = screen();
    await saveOnCard(makeLogSession(), fromWatch, 'x1', s.ui);
    go();
    await vi.waitFor(() => expect(s.seen.closed).toBe(1));
    expect(s.seen.notes).toEqual([{ text: LOG_SAVE_NOTE.slow, warn: false }, undefined]);
    expect(s.seen.stored).toBe(1);
    vi.restoreAllMocks();
    go = heldPut();
    s = screen();
    await saveOnCard(makeLogSession(), { ...fromWatch, externalId: 'x2' }, 'x2', s.ui);
    go(new Error('kapot'));
    await vi.waitFor(() => expect(s.seen.notes).toHaveLength(2));
    expect(s.seen.notes[1]).toEqual({ text: LOG_SAVE_NOTE.failed, warn: true });
    expect(general).toEqual([]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('second attempt while the first still runs after the limit: "loopt nog" with what helps, and when the first lands one log', async () => {
    const go = heldPut();
    const { ui, seen } = screen();
    const logSession = makeLogSession();
    expect(await saveOnCard(logSession, fromWatch, 'x1', ui)).toBe('slow');
    // Tapping again, also with another choice (on a planned training): no second log, no failure sentence.
    await PlannedSessionsRepo.put(planned);
    expect(await saveOnCard(logSession, { ...fromWatch, plannedSessionId: 'p1' }, 'x1', ui)).toBe('failed');
    expect(await saveOnCard(logSession, fromWatch, 'x1', ui)).toBe('failed');
    expect(seen.notes).toEqual([{ text: LOG_SAVE_NOTE.slow, warn: false }, { text: LOG_STILL_RUNNING_NOTE, warn: false }, { text: LOG_STILL_RUNNING_NOTE, warn: false }]);
    expect(general).toEqual([]);
    expect(ui.outstanding.has('x1')).toBe(true);
    go();
    await vi.waitFor(() => expect(seen.closed).toBe(1));
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(ui.outstanding.size).toBe(0);
  });

  it('automatic: a tick-off by itself still running, then a tap on Opslaan gives "loopt nog"', async () => {
    const go = heldPut();
    const { ui, seen } = screen();
    const logSession = makeLogSession();
    // Like the card: after the limit the activity is outstanding, the late answer removes it.
    expect(await autoTickLog(logSession, { ...fromWatch, quiet: true }, async () => undefined, { limitMs: 20, onLate: () => ui.outstanding.delete('x1') })).toBe('slow');
    ui.outstanding.add('x1');
    expect(await saveOnCard(logSession, fromWatch, 'x1', ui)).toBe('failed');
    expect(seen.notes).toEqual([{ text: LOG_STILL_RUNNING_NOTE, warn: false }]);
    go();
    await vi.waitFor(() => expect(ui.outstanding.size).toBe(0));
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(general).toEqual([]);
  });

  it('was already there: the sentence, reread the log, no second log', async () => {
    const logSession = makeLogSession();
    await logSession(fromWatch);
    const { ui, seen } = screen();
    expect(await saveOnCard(logSession, fromWatch, 'x1', ui)).toBe('already');
    expect(seen).toMatchObject({ notes: [{ text: ALREADY_LOGGED_NOTE, warn: false }], closed: 1, refreshed: 1, stored: 0 });
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });
});

describe('finishing Forge: one of the two, the sheet or the notice at the top', () => {
  // Like Forge: settleWithOwnNotice with reportIfGone on the `seen` of the sheet.
  const forgeSave = (seen: () => boolean) => settleWithOwnNotice(makeLogSession(), forPlanned, (err) => reportIfGone(seen(), err, (e) => general.push(e)));

  it('in view: the own sentence about your sets, nothing at the top; on the second error in a row the reason with it', async () => {
    await PlannedSessionsRepo.put(planned);
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    await expect(forgeSave(() => true)).rejects.toBeInstanceOf(LogNotSaved);
    expect(general).toEqual([]);
    expect(forgeFinishNote('failed')).toEqual({ text: 'Opslaan lukte niet. Je sets blijven bewaard. Probeer het zo nog eens.', warn: true });
    await expect(forgeSave(() => true)).rejects.toBeInstanceOf(LogNotSaved);
    expect(forgeFinishNote('failed').text).toContain('back-up via Instellingen, De app');
    expect(general).toEqual([]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
  });

  it('sheet gone, closing or after the limit: the error goes to the top', async () => {
    await PlannedSessionsRepo.put(planned);
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    await expect(forgeSave(() => false)).rejects.toBeInstanceOf(LogNotSaved);
    expect(general).toHaveLength(1);
  });

  it('succeeded and "stond er al": yes and no without an error, one log', async () => {
    await PlannedSessionsRepo.put(planned);
    expect(await forgeSave(() => true)).toBe(true);
    expect(await forgeSave(() => true)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(general).toEqual([]);
  });

  it('the sentences: only failed is amber, and the start is that of every screen', () => {
    expect(forgeFinishNote('slow')).toEqual({ text: 'Opslaan duurt langer dan verwacht. Je sets blijven bewaard. Probeer het zo nog eens.', warn: false });
    // The same words as "Hoe ging het?" for a running attempt, without telling you to close the app.
    expect(forgeFinishNote('stillRunning')).toEqual({ text: HOW_TEXT.stillWaiting, warn: false });
    expect(forgeFinishNote('waited')).toEqual({ text: HOW_TEXT.waited, warn: false });
    expect(forgeFinishNote('stillRunning').text).not.toMatch(/sluit de app/i);
    expect(forgeFinishNote('already').warn).toBe(false);
  });
});

describe('a loose training with different details while the first hangs', () => {
  const looseA: LogSessionInput = { templateId: 'tpl_hang', type: 'cardio', variant: 'full', durationMinutes: 40, completedDate: '2026-11-09' };

  it('the first never answers within the limit: the second also says "duurt langer", writes nothing, and after the answer one log', async () => {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: () => void;
    const hold = new Promise<void>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => { await hold; return real(log); });
    const logSession = makeLogSession();
    const late: LogSaveResult[] = [];
    expect(await saveLogWithin(logSession, looseA, { limitMs: 20, onLate: (r) => late.push(r) })).toBe('slow');
    expect(formAfterSave('slow').note).toBe('slow');
    expect(await saveLogWithin(logSession, { ...looseA, durationMinutes: 55 }, { limitMs: 20, onLate: (r) => late.push(r), onWriteError: (err) => general.push(err) })).toBe('slow');
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
    go();
    // The first lands, the second gets no without a write error: "kijk eerst in je logboek", its input stays.
    await vi.waitFor(() => expect(late).toEqual(['saved', 'failed']));
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].durationMinutes).toBe(40);
    expect(general).toEqual([]);
    expect(formAfterSave('failed')).toMatchObject({ clearDraft: false, close: false, note: 'failed' });
    expect(failedNote(FORM_SAVE_NOTE.failedLoose)).toBe(FORM_SAVE_NOTE.failedLoose);
  });
});

// Saving on the old training screen, without a screen: it only passes its state (LoggerSaveUi). Per path, what
// you see.
describe('saveOnLogger: the old training screen, per path what you see', () => {
  const loose: LogSessionInput = { templateId: 'tpl_cycling', type: 'cardio', variant: 'full', durationMinutes: 45 };
  function screen(over: Partial<LoggerSaveUi> = {}) {
    const seen = { notes: [] as (ShownSaveNote | null)[], closed: 0, drafts: 0, busy: [] as boolean[], mounted: true, showing: true };
    const ui: LoggerSaveUi = {
      loose: false,
      mounted: () => seen.mounted,
      showing: () => seen.showing,
      busy: (on) => { seen.busy.push(on); },
      clearDraft: () => { seen.drafts += 1; },
      report: (err) => general.push(err),
      apply: (next) => { if (next.close) seen.closed += 1; else seen.notes.push(next.note); },
      limitMs: 20,
      ...over,
    };
    return { ui, seen };
  }
  function heldPut() {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: (fail?: Error) => void;
    const hold = new Promise<Error | undefined>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => {
      const fail = await hold;
      if (fail) throw fail;
      return real(log);
    });
    return go;
  }
  const settle = () => new Promise((r) => setTimeout(r, 60));

  it('busy is on before logSession starts: Annuleren during saving then does not clear the draft', async () => {
    const order: string[] = [];
    const { ui } = screen({ busy: (on) => order.push(`busy ${on}`) });
    await saveOnLogger(async () => { order.push('logSession'); return true; }, forPlanned, ui);
    expect(order[0]).toBe('busy true');
    expect(order.indexOf('busy true')).toBeLessThan(order.indexOf('logSession'));
    expect(closeClearsDraft(true)).toBe(false);
  });

  it('succeeded: draft gone, screen closed, no sentence, one log', async () => {
    await PlannedSessionsRepo.put(planned);
    const { ui, seen } = screen();
    expect(await saveOnLogger(makeLogSession(), forPlanned, ui)).toBe('saved');
    expect(seen).toMatchObject({ closed: 1, drafts: 1, notes: [] });
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(general).toEqual([]);
  });

  it('failed in view: the amber sentence, draft stays, button on again, nothing at the top', async () => {
    await PlannedSessionsRepo.put(planned);
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const { ui, seen } = screen();
    expect(await saveOnLogger(makeLogSession(), forPlanned, ui)).toBe('failed');
    expect(seen.notes).toEqual([{ text: FORM_SAVE_NOTE.failed, warn: true }]);
    expect(seen).toMatchObject({ closed: 0, drafts: 0 });
    expect(seen.busy.at(-1)).toBe(false);
    expect(general).toEqual([]);
  });

  it('a loose training that fails: look in your log first', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const { ui, seen } = screen({ loose: true });
    expect(await saveOnLogger(makeLogSession(), loose, ui)).toBe('failed');
    expect(seen.notes).toEqual([{ text: FORM_SAVE_NOTE.failedLoose, warn: true }]);
  });

  it('was already there: the sentence, not amber, button on again, draft stays', async () => {
    await PlannedSessionsRepo.put(planned);
    const logSession = makeLogSession();
    await logSession(forPlanned);
    const { ui, seen } = screen();
    expect(await saveOnLogger(logSession, forPlanned, ui)).toBe('already');
    expect(seen.notes).toEqual([{ text: ALREADY_LOGGED_NOTE, warn: false }]);
    expect(seen).toMatchObject({ closed: 0, drafts: 0 });
    expect(seen.busy.at(-1)).toBe(false);
  });

  it('a loose training after the limit: a waiting sentence with a way out, button off; if it lands later, then close and draft gone', async () => {
    const go = heldPut();
    const { ui, seen } = screen({ loose: true });
    expect(await saveOnLogger(makeLogSession(), loose, ui)).toBe('slow');
    expect(seen.notes).toEqual([{ text: FORM_SAVE_NOTE.slowLoose, warn: false }]);
    expect(FORM_SAVE_NOTE.slowLoose).toMatch(/Sluit en probeer opnieuw/);
    expect(seen.busy.at(-1)).toBe(true);
    expect(seen.drafts).toBe(0);
    go();
    await settle();
    expect(seen).toMatchObject({ closed: 1, drafts: 1 });
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a planned training after the limit: the short waiting sentence', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldPut();
    const { ui, seen } = screen();
    expect(await saveOnLogger(makeLogSession(), forPlanned, ui)).toBe('slow');
    expect(seen.notes).toEqual([{ text: FORM_SAVE_NOTE.slow, warn: false }]);
    go();
    await settle();
  });

  it('gone after the limit and then failed: the error at the top, the draft stays, no sentence on a screen that is not there', async () => {
    const go = heldPut();
    const { ui, seen } = screen({ loose: true });
    await saveOnLogger(makeLogSession(), loose, ui);
    seen.mounted = false;
    go(new Error('kapot'));
    await settle();
    expect(general).toHaveLength(1);
    expect(seen.notes).toHaveLength(1);
    expect(seen.drafts).toBe(0);
  });

  it('closing and then failed: counts as gone, the error goes to the top', async () => {
    const go = heldPut();
    const { ui, seen } = screen({ loose: true });
    await saveOnLogger(makeLogSession(), loose, ui);
    seen.showing = false;
    go(new Error('kapot'));
    await settle();
    expect(general).toHaveLength(1);
  });

  it('formNoteText: without an outcome no sentence; only failed is amber', () => {
    expect(formNoteText(undefined, true)).toBeNull();
    expect(formNoteText('slow', false)).toEqual({ text: FORM_SAVE_NOTE.slow, warn: false });
    expect(formNoteText('failed', false)?.warn).toBe(true);
    // Old screen, second tap while the first runs: never "sluit de app" (input is in sessionStorage).
    const still = formNoteText('stillRunning', false);
    expect(still).toEqual({ text: FORM_SAVE_NOTE.slowLoose, warn: false });
    expect(still?.text).not.toMatch(/app/);
  });
});

describe('logOrAlready: the sheet Hoe ging het? tells was already there apart from failed', () => {
  it('yes, was already there, or failed', async () => {
    await PlannedSessionsRepo.put(planned);
    const logSession = makeLogSession();
    expect(await logOrAlready(logSession, forPlanned)).toBe(true);
    expect(await logOrAlready(logSession, forPlanned)).toBe('already');
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    expect(await logOrAlready(logSession, { ...forPlanned, plannedSessionId: undefined, templateId: 'tpl_bike' }, () => undefined)).toBe(false);
  });

  it('no without a log is failed, never was already there', async () => {
    expect(await logOrAlready(async () => false, forPlanned, () => undefined)).toBe(false);
  });
});

describe('tickOff: ticking off with one tap on Vandaag and Week', () => {
  function notice() {
    const seen = { reported: [] as unknown[], withdrawn: [] as unknown[], refreshed: 0 };
    const n: TickOffNotice = { report: (e) => seen.reported.push(e), withdraw: (e) => seen.withdrawn.push(e), refresh: () => { seen.refreshed += 1; } };
    return { n, seen };
  }
  function heldPut() {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: (fail?: Error) => void;
    const hold = new Promise<Error | undefined>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => { const fail = await hold; if (fail) throw fail; return real(log); });
    return go;
  }
  const settle = () => new Promise((r) => setTimeout(r, 60));

  it('succeeded: one log, nothing at the top', async () => {
    await PlannedSessionsRepo.put(planned);
    const { n, seen } = notice();
    expect(await tickOff(makeLogSession(), forPlanned, n)).toBe('saved');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(seen.reported).toEqual([]);
    expect(general).toEqual([]);
  });

  it('was already there: no second log, no notice, the log is reread', async () => {
    await PlannedSessionsRepo.put(planned);
    const logSession = makeLogSession();
    await logSession(forPlanned);
    const { n, seen } = notice();
    expect(await tickOff(logSession, forPlanned, n)).toBe('already');
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(seen).toMatchObject({ reported: [], refreshed: 1 });
  });

  it('failed: exactly one notice at the top, with the sentence of the write error', async () => {
    await PlannedSessionsRepo.put(planned);
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('kapot'));
    const { n, seen } = notice();
    expect(await tickOff(makeLogSession(), forPlanned, n)).toBe('failed');
    expect(seen.reported).toHaveLength(1);
    expect(general).toEqual([]);
    expect(describeWriteError(seen.reported[0])).not.toBe(TICK_OFF_STILL_RUNNING);
  });

  it('after the limit: longer than expected; if it lands anyway, that notice is withdrawn', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldPut();
    const { n, seen } = notice();
    expect(await tickOff(makeLogSession(), forPlanned, n, 10)).toBe('slow');
    expect(seen.reported.map(describeWriteError)).toEqual([TICK_OFF_STILL_RUNNING]);
    go();
    await settle();
    expect(seen.withdrawn.map(describeWriteError)).toEqual([TICK_OFF_STILL_RUNNING]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('after the limit, late no: the write error appears at the top, nothing withdrawn', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldPut();
    const { n, seen } = notice();
    await tickOff(makeLogSession(), forPlanned, n, 10);
    go(new Error('kapot'));
    await settle();
    expect(seen.reported).toHaveLength(2);
    expect(describeWriteError(seen.reported[1])).not.toBe(TICK_OFF_STILL_RUNNING);
    expect(seen.withdrawn).toEqual([]);
  });

  it('a second tap while the first runs: never silent, the sentence that it is running', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldPut();
    const logSession = makeLogSession();
    const first = notice();
    expect(await tickOff(logSession, forPlanned, first.n, 10)).toBe('slow');
    const second = notice();
    expect(await tickOff(logSession, forPlanned, second.n, 10)).toBe('failed');
    expect(second.seen.reported.map(describeWriteError)).toEqual([TICK_OFF_STILL_RUNNING]);
    expect(general).toEqual([]);
    go();
    await settle();
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('the sentence does not advise ticking off again: the same way out as STILL_RUNNING_HELP', () => {
    expect(TICK_OFF_STILL_RUNNING.endsWith(STILL_RUNNING_HELP)).toBe(true);
    expect(TICK_OFF_STILL_RUNNING).not.toMatch(/nog eens af/);
  });
});

describe('saveOnLogger: a second attempt while the first hangs', () => {
  function heldPut() {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: (fail?: Error) => void;
    const hold = new Promise<Error | undefined>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => { const fail = await hold; if (fail) throw fail; return real(log); });
    return go;
  }
  const ui = (notes: (ShownSaveNote | null)[], over: Partial<LoggerSaveUi> = {}): LoggerSaveUi => ({
    loose: false, mounted: () => true, showing: () => true, busy: () => undefined, clearDraft: () => undefined,
    report: (e) => general.push(e), apply: (next) => { if (!next.close) notes.push(next.note); }, limitMs: 20, ...over,
  });

  it('planned, screen reopened: the sentence that it is still running, not amber failed; one log', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldPut();
    const logSession = makeLogSession();
    expect(await saveOnLogger(logSession, forPlanned, ui([], { mounted: () => false }))).toBe('slow');
    const notes: (ShownSaveNote | null)[] = [];
    expect(await saveOnLogger(logSession, { ...forPlanned, durationMinutes: 50 }, ui(notes))).toBe('failed');
    expect(notes).toEqual([{ text: FORM_SAVE_NOTE.slowLoose, warn: false }]);
    go();
    await new Promise((r) => setTimeout(r, 60));
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(general).toEqual([]);
  });

  it('loggerNote: only a planned training without a write error is "loopt nog"', () => {
    expect(loggerNote('failed', false, undefined)).toBe('stillRunning');
    expect(loggerNote('failed', false, new Error('kapot'))).toBe('failed');
    expect(loggerNote('failed', true, undefined)).toBe('failed');
    expect(loggerNote('slow', false, undefined)).toBe('slow');
    expect(loggerNote('saved', false, undefined)).toBeUndefined();
  });
});

describe('loggerShowsClose: Sluiten at the bottom of the old training screen', () => {
  it('only after the limit, with the waiting sentence', () => {
    expect(loggerShowsClose(true, formNoteText('slow', true))).toBe(true);
    expect(loggerShowsClose(true, formNoteText('slow', false))).toBe(true);
    // Before the limit: no sentence yet. After a late no: button on again, amber.
    expect(loggerShowsClose(true, null)).toBe(false);
    expect(loggerShowsClose(false, formNoteText('failed', true))).toBe(false);
    expect(loggerShowsClose(false, formNoteText('already', false))).toBe(false);
  });

  it('closing and then succeeded: the draft is removed, but the screen does not close again', async () => {
    await PlannedSessionsRepo.put(planned);
    const closes: boolean[] = [];
    let drafts = 0;
    await saveOnLogger(makeLogSession(), forPlanned, {
      loose: false, mounted: () => true, showing: () => false, busy: () => undefined,
      clearDraft: () => { drafts += 1; }, report: () => undefined, apply: (next) => closes.push(next.close), limitMs: 1000,
    });
    expect(drafts).toBe(1);
    expect(closes).toEqual([false]);
  });
});

describe('waitForEarlierSave: Opslaan on again as soon as the earlier attempt is done or fails', () => {
  function heldAdd() {
    const real = SessionLogsRepo.add.bind(SessionLogsRepo);
    let go!: (fail?: Error) => void;
    const hold = new Promise<Error | undefined>((resolve) => (go = resolve));
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => { const fail = await hold; if (fail) throw fail; return real(log); });
    return go;
  }

  it('the earlier attempt succeeds: stored, and the sheet shows the sentence of already done', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldAdd();
    const logSession = makeLogSession();
    const first = logSession(forPlanned, { onWriteError: () => undefined });
    expect(await logSession({ ...forPlanned, durationMinutes: 50 }, { onWriteError: () => undefined })).toBe(false);
    const waiting = waitForEarlierSave(forPlanned, 1000);
    go();
    expect(await waiting).toBe('stored');
    expect(await first).toBe(true);
    expect(afterEarlierSave('stored')).toBe('already');
    expect(forgeAfterEarlier('stored')).toBe('already');
  });

  it('the earlier attempt fails: free, Opslaan on again with the sentence of failed', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldAdd();
    const logSession = makeLogSession();
    const first = logSession(forPlanned, { onWriteError: () => undefined });
    const waiting = waitForEarlierSave(forPlanned, 1000);
    go(new Error('kapot'));
    expect(await waiting).toBe('free');
    expect(await first).toBe(false);
    expect(afterEarlierSave('free')).toBe('failed');
    expect(forgeAfterEarlier('free')).toBe('failed');
    vi.restoreAllMocks();
    expect(await logSession(forPlanned, { onWriteError: () => undefined })).toBe(true);
  });

  it('the earlier attempt does not answer within the limit: slow, Opslaan on again with Sluiten as way out', async () => {
    await PlannedSessionsRepo.put(planned);
    const go = heldAdd();
    const logSession = makeLogSession();
    const first = logSession(forPlanned, { onWriteError: () => undefined });
    expect(await waitForEarlierSave(forPlanned, 20)).toBe('slow');
    expect(afterEarlierSave('slow')).toBe('waited');
    expect(forgeAfterEarlier('slow')).toBe('waited');
    expect(forgeExitLabel('waited')).toBe('Sluiten');
    go();
    expect(await first).toBe(true);
  });

  it('nothing under way anymore: look in storage at once; a loose training is unknown', async () => {
    await PlannedSessionsRepo.put(planned);
    expect(await waitForEarlierSave(forPlanned, 1000)).toBe('free');
    expect(await waitForEarlierSave({}, 1000)).toBe('unknown');
    expect(forgeAfterEarlier('unknown')).toBe('waited');
  });

  it('Forge has one way out with the words of Hoe ging het?', () => {
    expect(forgeExitLabel('stillRunning')).toBe(HOW_TEXT.close);
    expect(forgeExitLabel('slow')).toBe(HOW_TEXT.close);
    expect(forgeExitLabel('failed')).toBe(HOW_TEXT.cancel);
    expect(forgeExitLabel(undefined)).toBe(HOW_TEXT.cancel);
    expect(finishSrc).toContain('{forgeExitLabel(outcomeKind)}');
    expect(finishSrc).toContain('disabled={saving || waiting || tooShort || painWhere}');
    expect(finishSrc).not.toContain('>Annuleren<');
  });
});
