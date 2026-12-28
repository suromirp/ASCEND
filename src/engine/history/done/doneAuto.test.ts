import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import { applyFeedback, withAutoFlags, type AutoLogged } from '../../core/autoTick';
import { openAfterRunQuestion } from '../../running/afterRun';
import { asksFeel, doneQueue, mayOpenDoneScreen, waitingDoneScreens, type CalmScreen } from './doneAuto';

const TODAY = '2026-03-10';
const NOW = new Date('2026-03-10T18:00:00');

function log(id: string, over: Partial<SessionLog> = {}): SessionLog {
  return {
    id, templateId: 'tpl_run', type: 'run', variant: 'full', completedDate: TODAY, completedAt: `${TODAY}T08:00:00.000Z`,
    durationMinutes: 40, source: 'intervals', externalId: `ext_${id}`, ...over,
  } as SessionLog;
}
const entry = (id: string, over: Partial<AutoLogged> = {}): AutoLogged => ({ externalId: `ext_${id}`, logId: id, at: `${TODAY}T09:00:00.000Z`, status: 'asking', ...over });
const state = (autoLogged: AutoLogged[], activities = true) => ({ use: { activities }, autoLogged });
const waiting = (entries: AutoLogged[], logs: SessionLog[], over: { on?: boolean; activities?: boolean } = {}) =>
  waitingDoneScreens({ state: state(entries, over.activities ?? true), logs, today: TODAY, on: over.on ?? true });

describe('which watch-ticked trainings open the screen by themselves', () => {
  it('takes a training of today and of yesterday, not an older or a later one', () => {
    const logs = [log('today'), log('yesterday', { completedDate: '2026-03-09', completedAt: '2026-03-09T08:00:00.000Z' }), log('older', { completedDate: '2026-03-08' }), log('later', { completedDate: '2026-03-11' })];
    expect(waiting(logs.map((l) => entry(l.id)), logs)).toEqual(['yesterday', 'today']);
  });

  it('puts the oldest training first, whatever the order of the tick-offs', () => {
    const logs = [log('evening', { completedAt: `${TODAY}T18:00:00.000Z` }), log('morning', { completedAt: `${TODAY}T06:00:00.000Z` })];
    expect(waiting([entry('evening'), entry('morning')], logs)).toEqual(['morning', 'evening']);
  });

  it('leaves out what was shown, answered or refused, also after a restart reads the stored state again', () => {
    const logs = [log('a'), log('b'), log('c'), log('d')];
    const stored: AutoLogged[] = JSON.parse(JSON.stringify(withAutoFlags([entry('a'), entry('b', { status: 'done' }), entry('c', { status: 'rejected' }), entry('d')], 'ext_a', { shown: true })));
    expect(waiting(stored, logs)).toEqual(['d']);
  });

  it('is silent with the setting off or the trainings of the watch off', () => {
    const logs = [log('a')];
    expect(waiting([entry('a')], logs, { on: false })).toEqual([]);
    expect(waiting([entry('a')], logs, { activities: false })).toEqual([]);
    expect(waitingDoneScreens({ state: null, logs, today: TODAY, on: true })).toEqual([]);
  });

  it('leaves a recovery session to the card, and skips a log that is gone or is not the one of the entry', () => {
    const logs = [log('rest', { type: 'recovery', templateId: 'tpl_stretch' }), log('other', { externalId: 'ext_elsewhere' })];
    expect(waiting([entry('rest'), entry('other'), entry('gone')], logs)).toEqual([]);
  });
});

describe('the queue of the open screen', () => {
  it('keeps the order it started with, adds a late arrival and drops a log that was taken away', () => {
    expect(doneQueue(['a'], ['b'], [log('a'), log('b')])).toEqual(['a', 'b']);
    expect(doneQueue(['a', 'b'], ['b'], [log('b')])).toEqual(['b']);
  });
});

describe('opening by itself', () => {
  const calm: CalmScreen = { ready: true, onToday: true, visible: true, layers: 0, sheets: 0, moment: false, training: false };
  it('only on a quiet Vandaag', () => {
    expect(mayOpenDoneScreen(calm)).toBe(true);
    const busy: Partial<CalmScreen>[] = [{ ready: false }, { onToday: false }, { visible: false }, { layers: 1 }, { sheets: 1 }, { moment: true }, { training: true }];
    for (const b of busy) expect(mayOpenDoneScreen({ ...calm, ...b })).toBe(false);
  });
});

describe('the question how it felt, and the card on Vandaag', () => {
  it('asks while the log has no answer, and keeps the answer given on the screen in view', () => {
    expect(asksFeel(entry('a'), log('a'))).toBe(true);
    expect(asksFeel(entry('a'), log('a', { subjectiveFeel: 'normal' }))).toBe(false);
    expect(asksFeel(entry('a', { felt: true }), log('a', { subjectiveFeel: 'normal' }))).toBe(true);
    expect(asksFeel(entry('a', { status: 'done' }), log('a'))).toBe(false);
    // Answered in the sheet with the other questions: the tile keeps showing it.
    expect(asksFeel(entry('a', { status: 'done', felt: true }), log('a', { subjectiveFeel: 'worse' }))).toBe(true);
    expect(asksFeel(undefined, log('a'))).toBe(false);
  });

  it('writes the log as the sheet writes it with only the feel picked', () => {
    const before = log('a', { rpe: 6 });
    const fromSheet = applyFeedback(before, { rpe: before.rpe, subjectiveFeel: 'worse', painReports: [] });
    expect(applyFeedback(before, { subjectiveFeel: 'worse' })).toEqual(fromSheet);
  });

  it('the card asks no more after an answer on the screen', () => {
    expect(openAfterRunQuestion(state([entry('a', { shown: true, felt: true })]), [log('a', { subjectiveFeel: 'better' })], NOW)).toBeUndefined();
  });

  it('the card still asks after the screen was closed without an answer', () => {
    expect(openAfterRunQuestion(state([entry('a', { shown: true })]), [log('a')], NOW)?.log.id).toBe('a');
  });
});
