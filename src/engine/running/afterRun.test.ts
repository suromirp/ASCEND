import { describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { AutoLogged } from '../core/autoTick';
import { arrangeYourDay, type YourDayItem } from '../today/yourDay';
import {
  AFTER_RUN_QUESTIONS_DEFAULT,
  afterRunFacts,
  afterRunHas,
  afterRunMoreLine,
  afterRunSaveLabel,
  afterRunSteps,
  afterRunTitle,
  attemptWithin,
  availableFields,
  openAfterRunQuestion,
  resolveAfterRunQuestions,
  withoutAskedTraining,
} from './afterRun';

// All made up.
const DAY = '2026-11-14';
const day = (iso: string) => (iso === DAY ? 'vandaag' : `dag ${iso}`);
function log(id: string, extra: Partial<SessionLog> = {}): SessionLog {
  return { id, templateId: 'tpl_long_run', type: 'cardio', completedDate: DAY, completedAt: `${DAY}T08:10:00.000Z`, variant: 'custom', durationMinutes: 76, source: 'garmin', externalId: `test:${id}`, plannedSessionId: 'p1', ...extra };
}
const asked = (id: string, at = `${DAY}T09:00:00.000Z`): AutoLogged => ({ externalId: `test:${id}`, logId: id, at, status: 'asking' });
const NOW = new Date(`${DAY}T10:00:00.000Z`);
const allHas = afterRunHas({ templateType: 'cardio', pain: true, sweat: true, trim: true, strava: true });

describe('the setting Vragen na je loop', () => {
  it('Kort is the advice; an unknown value from a backup reads as Kort', () => {
    expect(AFTER_RUN_QUESTIONS_DEFAULT).toBe('short');
    expect(resolveAfterRunQuestions(undefined)).toBe('short');
    expect(resolveAfterRunQuestions('alles')).toBe('short');
    expect(resolveAfterRunQuestions('all')).toBe('all');
  });

  it('Kort: feel, pain and effort up front, the rest behind Meer (the effort stays, see decision question 2)', () => {
    expect(afterRunSteps('short')).toEqual({ first: ['feel', 'pain', 'rpe'], more: ['sweat', 'trim', 'strava'] });
  });

  it('Alles: everything in one step, no Meer', () => {
    expect(afterRunSteps('all')).toEqual({ first: ['feel', 'pain', 'rpe', 'sweat', 'trim', 'strava'], more: [] });
  });

  it('the order is that of filling in yourself (rule 7): feel, pain, effort', () => {
    const first = afterRunSteps('short').first;
    expect(first.indexOf('feel')).toBeLessThan(first.indexOf('pain'));
    expect(first.indexOf('pain')).toBeLessThan(first.indexOf('rpe'));
  });
});

describe('what there is to ask per training', () => {
  it('run outdoors: everything', () => {
    expect(availableFields(afterRunSteps('all').first, allHas)).toEqual(['feel', 'pain', 'rpe', 'sweat', 'trim', 'strava']);
  });

  it('bike indoors without weighing and without shortening: Meer names only Strava', () => {
    const has = afterRunHas({ templateType: 'cardio', pain: true, sweat: false, trim: false, strava: true });
    const more = availableFields(afterRunSteps('short').more, has);
    expect(more).toEqual(['strava']);
    expect(afterRunMoreLine(more)).toBe('Tekst voor Strava');
  });

  it('rest day: no feel, pain or effort, as with filling in yourself', () => {
    const has = afterRunHas({ templateType: 'recovery', pain: true, sweat: false, trim: false, strava: false });
    expect(availableFields(afterRunSteps('short').first, has)).toEqual([]);
    expect(availableFields(afterRunSteps('short').more, has)).toEqual([]);
  });

  it('strength that is not heavy for the legs: no pain question', () => {
    const has = afterRunHas({ templateType: 'strength', pain: false, sweat: false, trim: false, strava: true });
    expect(availableFields(afterRunSteps('short').first, has)).toEqual(['feel', 'rpe']);
  });

  it('the line under Meer names only what there is, in the fixed order', () => {
    expect(afterRunMoreLine(['sweat', 'trim', 'strava'])).toBe('Gewicht na, inkorten, tekst voor Strava');
    expect(afterRunMoreLine(['trim'])).toBe('Inkorten');
  });
});

describe('the line with facts', () => {
  it('run outdoors: minutes, km to one decimal, metres of climb whole', () => {
    expect(afterRunFacts(log('a', { outdoorData: { source: 'garmin', distanceKm: 11.437, elevationGainM: 309.6 } as SessionLog['outdoorData'] }), day)).toBe('76 min, 11,4 km, +310 m, vandaag');
  });

  it('treadmill: distance without metres of climb', () => {
    expect(afterRunFacts(log('a', { durationMinutes: 40, cardioData: { distanceKm: 8 } as SessionLog['cardioData'] }), day)).toBe('40 min, 8 km, vandaag');
  });

  it('bike indoors without distance: only the minutes and the day', () => {
    expect(afterRunFacts(log('a', { durationMinutes: 45, templateId: 'tpl_bike' }), day)).toBe('45 min, vandaag');
  });

  it('a log keeps minutes: no seconds or decimals in the line', () => {
    expect(afterRunFacts(log('a', { durationMinutes: 52 }), day)).toBe('52 min, vandaag');
    expect(afterRunFacts(log('a', { durationMinutes: 52.4 }), day)).toBe('52 min, vandaag');
  });

  it('less than 1 m of climb is not there; a day earlier is called by name', () => {
    expect(afterRunFacts(log('a', { completedDate: '2026-11-13', outdoorData: { source: 'garmin', elevationGainM: 0.4 } as SessionLog['outdoorData'] }), day)).toBe('76 min, dag 2026-11-13');
  });
});

describe('the row in Je dag', () => {
  it('the title says that the app ticked it off', () => {
    expect(afterRunTitle('Lange duurloop')).toBe('Lange duurloop is afgevinkt');
    expect(afterRunTitle(undefined)).toBe('Training afgevinkt');
  });

  it('Opslaan with an answer, Klaar without', () => {
    expect(afterRunSaveLabel(true)).toBe('Opslaan');
    expect(afterRunSaveLabel(false)).toBe('Klaar');
  });

  it('the training of the question is not shown again as done; a second training stays', () => {
    const sessions = [{ id: 'p1' }, { id: 'p2' }];
    expect(withoutAskedTraining(sessions, 'p1')).toEqual([{ id: 'p2' }]);
    expect(withoutAskedTraining(sessions, undefined)).toEqual(sessions);
  });

  it('at the top of Je dag, and never behind Nog, also with a pain spot question and four other rows', () => {
    const item = (kind: YourDayItem['kind'], word: string, extra: Partial<YourDayItem> = {}): YourDayItem => ({ key: word, kind, word, done: false, ...extra });
    const { shown, more } = arrangeYourDay([
      item('training', 'mobiliteit'), item('stretch', 'rekken'), item('weight', 'gewicht'), item('journey', 'reis'),
      item('checkin', 'pijnplek', { pain: true }), item('watch', 'hoe ging het'),
    ]);
    expect(shown[0].kind).toBe('watch');
    expect(shown.map((i) => i.word)).toContain('pijnplek');
    expect(more.map((i) => i.kind)).not.toContain('watch');
    expect(shown).toHaveLength(3);
  });
});

describe('which question is open', () => {
  const state = (autoLogged: AutoLogged[], activities = true) => ({ use: { activities }, autoLogged });

  it('without a watch connection: no question, no row', () => {
    expect(openAfterRunQuestion(null, [log('a')], NOW)).toBeUndefined();
    expect(openAfterRunQuestion(state([]), [log('a')], NOW)).toBeUndefined();
  });

  it('trainings from your watch turned off: no question', () => {
    expect(openAfterRunQuestion(state([asked('a')], false), [log('a')], NOW)).toBeUndefined();
  });

  it('the newest open question; older than 72 hours no longer', () => {
    const logs = [log('a'), log('b', { completedDate: '2026-11-10' })];
    expect(openAfterRunQuestion(state([asked('b', '2026-11-10T09:00:00.000Z'), asked('a')]), logs, NOW)?.log.id).toBe('a');
    expect(openAfterRunQuestion(state([asked('b', '2026-11-10T09:00:00.000Z')]), logs, NOW)).toBeUndefined();
  });

  it('an answered question or a log that is gone: no row', () => {
    expect(openAfterRunQuestion(state([{ ...asked('a'), status: 'done' }]), [log('a')], NOW)).toBeUndefined();
    expect(openAfterRunQuestion(state([asked('a')]), [], NOW)).toBeUndefined();
  });
});

describe('saving with a time limit', () => {
  it('succeeded: yes, and no notice that it is taking long', async () => {
    const slow = vi.fn();
    expect(await attemptWithin(async () => undefined, slow, 50)).toBe(true);
    expect(slow).not.toHaveBeenCalled();
  });

  it('offline or storage refuses: no, the sheet stays open with your answer', async () => {
    expect(await attemptWithin(async () => { throw new Error('opslag weigert'); }, () => undefined, 50)).toBe(false);
  });

  it('after the limit it reports that it is taking long, and the outcome stays that of the saving itself', async () => {
    vi.useFakeTimers();
    try {
      const slow = vi.fn();
      let finish!: () => void;
      const done = attemptWithin(() => new Promise<void>((r) => { finish = r; }), slow, 10_000);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(slow).toHaveBeenCalledOnce();
      finish();
      expect(await done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the help of Vragen na je loop', () => {
  it('names how long the row stays, equal to QUESTION_HOURS', async () => {
    const { TODAY_HELP } = await import('../settings/settingsDefs/help/today');
    const { QUESTION_HOURS } = await import('../core/autoTick');
    const points = TODAY_HELP['vragen-na-loop'].points?.map((p) => p.text).join(' ') ?? '';
    expect(points).toContain(`${QUESTION_HOURS} uur`);
  });
});
