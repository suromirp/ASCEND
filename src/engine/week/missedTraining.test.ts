import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { lapsedLine,
  askLine,
  autoSkipNotice,
  linkEyebrow,
  linkLine,
  linkCandidates,
  linkLog,
  planMissed,
  resolveMissedMemory,
  resolveMissedSettings,
  unlinkLog,
  validLinkedLater,
  MISSED_ADVICE,
  type MissedInput,
} from './missedTraining';
import { migrateLogLinkedLater } from '../../storage/core/migrations';

const { templates } = buildDefaultProgramData();

// A Wednesday.
const TODAY = '2026-10-28';
const planned = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate, weekStartDate: '2026-10-26', status: 'planned', order: 0, ...over,
});
const watchRun = (id: string, completedDate: string, over: Partial<SessionLog> = {}): SessionLog => ({
  id, templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate, completedAt: `${completedDate}T08:00:00Z`, variant: 'custom', durationMinutes: 42,
  externalId: `intervals.icu:i-${id}`, source: 'garmin', cardioData: { durationMinutes: 42, distanceKm: 7, source: 'garmin' },
  ...over,
} as SessionLog);
const mfStrength = (id: string, completedDate: string, over: Partial<SessionLog> = {}): SessionLog => ({
  id, templateId: 'tpl_upper_a', type: 'strength', completedDate, completedAt: `${completedDate}T18:00:00Z`, variant: 'custom', durationMinutes: 55,
  externalId: `macrofactor:w-${id}`, source: 'macrofactor', ...over,
} as SessionLog);

const input = (over: Partial<MissedInput> = {}): MissedInput => ({
  plannedSessions: [],
  logs: [],
  templates,
  today: TODAY,
  settings: MISSED_ADVICE,
  memory: {},
  ...over,
});

describe('setting: Training die niet doorging', () => {
  it('without anything stored the advice applies: ask, after 2 days, link to', () => {
    expect(resolveMissedSettings(undefined)).toEqual({ choice: 'ask', days: 2, link: true });
    expect(resolveMissedSettings({ missedTraining: 'auto', missedTrainingDays: 3, missedLink: false })).toEqual({ choice: 'auto', days: 3, link: false });
  });
  it('something that does not belong falls back to the advice', () => {
    expect(resolveMissedSettings({ missedTraining: 'altijd', missedTrainingDays: 9, missedLink: 'ja' })).toEqual({ choice: 'ask', days: 2, link: true });
  });
  it('the memory only reads lists with text and a date', () => {
    expect(resolveMissedMemory({ notNow: ['a', 3], notNowOn: '2026-10-28', auto: 'x', declined: ['l|s'] })).toEqual({ notNow: ['a'], notNowOn: '2026-10-28', auto: [], declined: ['l|s'] });
    expect(resolveMissedMemory(null)).toEqual({ notNow: [], auto: [], declined: [] });
    // The day of Liever niet: only a date stays, and an old memory without one stays without.
    expect(resolveMissedMemory({ declined: ['l|s', 'k|s'], declinedOn: { 'l|s': '2026-10-27', 'k|s': 'gisteren' } }).declinedOn).toEqual({ 'l|s': '2026-10-27' });
    expect(resolveMissedMemory({ declined: ['l|s'], declinedOn: ['x'] }).declinedOn).toBeUndefined();
  });
});

describe('the question "Niet gedaan?" on Vandaag', () => {
  it('asks after 2 days without a log', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')] }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'easy' } });
    expect(plan.autoSkip).toEqual([]);
  });

  it('does not ask yet after 1 day, but does when you choose 1 day', () => {
    const sessions = [planned('easy', 'tpl_easy_run', '2026-10-27')];
    expect(planMissed(input({ plannedSessions: sessions })).item).toBeUndefined();
    expect(planMissed(input({ plannedSessions: sessions, settings: { ...MISSED_ADVICE, days: 1 } })).item).toMatchObject({ kind: 'ask', session: { id: 'easy' } });
  });

  it('does not ask when there is a log with it', () => {
    const log = { ...watchRun('done', '2026-10-26'), plannedSessionId: 'easy' };
    expect(planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], logs: [log] })).item).toBeUndefined();
  });

  it('the question stays 2 days at most, after that the training just stays missed without a card', () => {
    const at = (date: string, today: string) => planMissed(input({ plannedSessions: [planned('e', 'tpl_easy_run', date)], today })).item;
    // Planned on Monday the 26th: the question comes on Wednesday, after 2 days, and Thursday, and no longer on
    // Friday.
    expect(at('2026-10-26', '2026-10-28')).toMatchObject({ kind: 'ask' });
    expect(at('2026-10-26', '2026-10-29')).toMatchObject({ kind: 'ask' });
    expect(at('2026-10-26', '2026-10-30')).toBeUndefined();
    expect(at('2026-10-20', TODAY)).toBeUndefined();
    // With 3 days chosen, the question still stands for two days.
    const three = (today: string) => planMissed(input({ plannedSessions: [planned('e', 'tpl_easy_run', '2026-10-24')], settings: { ...MISSED_ADVICE, days: 3 }, today })).item;
    expect(three('2026-10-27')).toMatchObject({ kind: 'ask' });
    expect(three('2026-10-28')).toMatchObject({ kind: 'ask' });
    expect(three('2026-10-29')).toBeUndefined();
  });

  it('when the same training comes up again, the question about the previous one disappears', () => {
    const sessions = [planned('old', 'tpl_easy_run', '2026-10-26'), planned('next', 'tpl_easy_run', '2026-10-28')];
    expect(planMissed(input({ plannedSessions: sessions })).item).toBeUndefined();
    // Another training is not the next one of that kind.
    expect(planMissed(input({ plannedSessions: [planned('old', 'tpl_easy_run', '2026-10-26'), planned('other', 'tpl_upper_a', '2026-10-28')] })).item).toMatchObject({ session: { id: 'old' } });
    // A next one that still has to come does not count.
    expect(planMissed(input({ plannedSessions: [planned('old', 'tpl_easy_run', '2026-10-26'), planned('later', 'tpl_easy_run', '2026-10-30')] })).item).toMatchObject({ session: { id: 'old' } });
  });

  it('a link proposal for a log of your watch stays for a week', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-22')], logs: [watchRun('w1', '2026-10-23')] }));
    expect(plan.item).toMatchObject({ kind: 'link' });
  });

  it('not on skipped, a rest day or a sick day', () => {
    const sessions = [
      planned('skip', 'tpl_easy_run', '2026-10-20', { status: 'skipped' }),
      planned('rest', 'tpl_herstel', '2026-10-21'),
      planned('ill', 'tpl_easy_run', '2026-10-22'),
    ];
    const illnessEpisodes = [{ id: 'ziek', kind: 'above_neck' as const, startDate: '2026-10-22', endDate: '2026-10-23' }];
    expect(planMissed(input({ plannedSessions: sessions, illnessEpisodes })).item).toBeUndefined();
  });

  it('not for a training that is already in another advice on Vandaag', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], busy: new Set(['easy']) }));
    expect(plan.item).toBeUndefined();
  });

  it('Niet nu: that training does not come back, and today no next one comes', () => {
    const sessions = [planned('a', 'tpl_easy_run', '2026-10-26'), planned('b', 'tpl_upper_a', '2026-10-27')];
    expect(planMissed(input({ plannedSessions: sessions, memory: { notNow: ['a'], notNowOn: TODAY } })).item).toBeUndefined();
    expect(planMissed(input({ plannedSessions: sessions, today: '2026-10-29', memory: { notNow: ['a'], notNowOn: TODAY } })).item).toMatchObject({ session: { id: 'b' } });
  });

  it('Niets doen: no question and nothing by itself', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], settings: { ...MISSED_ADVICE, choice: 'off' } }));
    expect(plan).toEqual({ item: undefined, autoSkip: [] });
  });

  it('the line says the training and the day', () => {
    const easy = templates.find((t) => t.id === 'tpl_easy_run')!;
    expect(askLine(planned('easy', 'tpl_easy_run', '2026-10-26'), easy)).toBe('Rustige duurloop van maandag 26 oktober');
  });
});

describe('reported sick: the questions wait', () => {
  // Ill since Monday the 26th and not better yet. The training of Sunday the 25th was before the illness.
  const ill = [{ id: 'ziek', kind: 'below_neck' as const, startDate: '2026-10-26' }];
  const before = planned('za', 'tpl_easy_run', '2026-10-25');

  it('no Niet gedaan? as long as you are sick; the line Vervallen names only what fell within the illness', () => {
    expect(planMissed(input({ plannedSessions: [before] })).item).toMatchObject({ kind: 'ask', session: { id: 'za' } });
    // From before the illness: no question and no line. It stays missed, as in Week.
    const plan = planMissed(input({ plannedSessions: [before], illnessEpisodes: ill }));
    expect(plan.item).toBeUndefined();
    expect(plan.autoSkip).toEqual([]);
    expect(plan.lapsed).toBeUndefined();
    // On the first day of the illness: lapsed, as in Week.
    const onIll = planned('ma', 'tpl_easy_run', '2026-10-26');
    const withIll = planMissed(input({ plannedSessions: [before, onIll], illnessEpisodes: ill }));
    expect(withIll.lapsed).toMatchObject({ kind: 'ill', sessions: [{ session: { id: 'ma' } }] });
    expect(lapsedLine(withIll.lapsed!.kind, withIll.lapsed!.sessions)).toBe('Rustige duurloop van maandag 26 oktober vervalt: je meldde ziekte. Inhalen hoeft niet.');
  });

  it('no link proposal as long as you are sick', () => {
    const logs = [watchRun('w1', '2026-10-25')];
    expect(planMissed(input({ plannedSessions: [before], logs })).item).toMatchObject({ kind: 'link' });
    expect(planMissed(input({ plannedSessions: [before], logs, illnessEpisodes: ill })).item).toBeUndefined();
  });

  it('Zelf overslaan waits too', () => {
    const auto = planMissed(input({ plannedSessions: [before], illnessEpisodes: ill, settings: { ...MISSED_ADVICE, choice: 'auto' } }));
    expect(auto.autoSkip).toEqual([]);
  });

  it('better again: the lapsed question does not come back, the link proposal does', () => {
    const better = [{ ...ill[0], endDate: '2026-10-27' }];
    const plan = planMissed(input({ plannedSessions: [before], illnessEpisodes: better }));
    expect(plan.item).toBeUndefined();
    // The pause is over and its line was already said, so nothing is said now.
    expect(plan.lapsed).toBeUndefined();
    const logs = [watchRun('w1', '2026-10-25')];
    expect(planMissed(input({ plannedSessions: [before], logs, illnessEpisodes: better })).item).toMatchObject({ kind: 'link', session: { id: 'za' } });
  });

  it('a training after the illness just gets the question, within a week from the training', () => {
    const sessions = [planned('voor', 'tpl_easy_run', '2026-10-22'), planned('na', 'tpl_upper_a', '2026-10-26')];
    const episodes = [{ id: 'ziek', kind: 'below_neck' as const, startDate: '2026-10-23', endDate: '2026-10-25' }];
    const plan = planMissed(input({ plannedSessions: sessions, illnessEpisodes: episodes }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'na' } });
    const later = planMissed(input({ plannedSessions: sessions, illnessEpisodes: episodes, today: '2026-11-03' }));
    expect(later.item).toBeUndefined();
  });
});

describe('Zelf overslaan', () => {
  const auto = { ...MISSED_ADVICE, choice: 'auto' as const };

  it('puts a free training on the list to skip after the chosen days, without a question', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26'), planned('young', 'tpl_upper_a', '2026-10-27')], settings: auto }));
    expect(plan.autoSkip.map((m) => m.session.id)).toEqual(['easy']);
    expect(plan.item).toBeUndefined();
  });

  it('a test or race never by itself: it gets the question', () => {
    const plan = planMissed(input({ plannedSessions: [planned('test', 'tpl_test_run', '2026-10-26'), planned('race', 'tpl_race', '2026-10-25')], settings: auto }));
    expect(plan.autoSkip).toEqual([]);
    // The test lies in the taper of the race on the next day and lapses, so the question is about the race. Without a
    // race the test gets the question.
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'race' } });
    const alone = planMissed(input({ plannedSessions: [planned('test', 'tpl_test_run', '2026-10-26')], settings: auto }));
    expect(alone.autoSkip).toEqual([]);
    expect(alone.item).toMatchObject({ kind: 'ask', session: { id: 'test' } });
  });

  it('a test recognised by the role, also under another id', () => {
    const own = { ...templates.find((t) => t.id === 'tpl_easy_run')!, id: 'tpl_eigen_test', name: 'Eigen test', roles: ['test' as const] };
    const plan = planMissed(input({ templates: [...templates, own], plannedSessions: [planned('own', 'tpl_eigen_test', '2026-10-26')], settings: auto }));
    expect(plan.autoSkip).toEqual([]);
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'own' } });
  });

  it('what you pinned yourself never by itself: it gets the question', () => {
    const plan = planMissed(input({ plannedSessions: [planned('mine', 'tpl_easy_run', '2026-10-26', { lock: { by: 'user', at: '2026-10-20T08:00:00Z' } })], settings: auto }));
    expect(plan.autoSkip).toEqual([]);
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'mine' } });
  });

  it('a row of a vacation or trek: nothing by itself and no question', () => {
    const leave = { periodId: 'vak', role: 'placed' } as unknown as PlannedSession['leave'];
    const plan = planMissed(input({ plannedSessions: [planned('trek', 'tpl_easy_run', '2026-10-24', { leave })], settings: auto }));
    expect(plan).toEqual({ item: undefined, autoSkip: [] });
    expect(planMissed(input({ plannedSessions: [planned('trek', 'tpl_easy_run', '2026-10-24', { leave })] })).item).toBeUndefined();
  });

  it('after Ongedaan maken not by itself again, and no question either', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], settings: auto, memory: { auto: ['easy'] } }));
    expect(plan.autoSkip).toEqual([]);
    expect(plan.item).toBeUndefined();
  });

  it('the notice says what happened and that no training was made up', () => {
    const easy = templates.find((t) => t.id === 'tpl_easy_run')!;
    const notice = autoSkipNotice([{ session: planned('easy', 'tpl_easy_run', '2026-10-26'), template: easy }], 2);
    expect(notice.title).toBe('Rustige duurloop overgeslagen');
    expect(notice.lines).toEqual(['Rustige duurloop van maandag 26 oktober overgeslagen']);
    expect(notice.why).toContain('Zelf overslaan');
    expect(notice.why).toContain('Ongedaan maken');
    const two = autoSkipNotice([
      { session: planned('easy', 'tpl_easy_run', '2026-10-25'), template: easy },
      { session: planned('easy2', 'tpl_easy_run', '2026-10-26'), template: easy },
    ], 2);
    expect(two.title).toBe('2 trainingen overgeslagen');
  });
});

describe('linking a log on another day', () => {
  it('a watch log a day later becomes a link proposal', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-27')], logs: [watchRun('w1', '2026-10-28')] }));
    expect(plan.item).toMatchObject({ kind: 'link', session: { id: 'easy' }, log: { id: 'w1' } });
  });

  it('goes before the question and before Zelf overslaan', () => {
    const sessions = [planned('easy', 'tpl_easy_run', '2026-10-25')];
    const logs = [watchRun('w1', '2026-10-26')];
    expect(planMissed(input({ plannedSessions: sessions, logs })).item).toMatchObject({ kind: 'link' });
    const auto = planMissed(input({ plannedSessions: sessions, logs, settings: { ...MISSED_ADVICE, choice: 'auto' } }));
    expect(auto.autoSkip).toEqual([]);
    expect(auto.item).toMatchObject({ kind: 'link' });
  });

  it('a MacroFactor log of the same kind too', () => {
    const plan = planMissed(input({ plannedSessions: [planned('up', 'tpl_upper_b', '2026-10-26')], logs: [mfStrength('m1', '2026-10-27')] }));
    expect(plan.item).toMatchObject({ kind: 'link', session: { id: 'up' }, log: { id: 'm1' } });
  });

  it('no link proposal with another kind', () => {
    const plan = planMissed(input({ plannedSessions: [planned('up', 'tpl_upper_a', '2026-10-26')], logs: [watchRun('w1', '2026-10-27')] }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'up' } });
  });

  it('no link proposal for a log that is already linked', () => {
    const other = planned('other', 'tpl_long_run', '2026-10-27');
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26'), other], logs: [{ ...watchRun('w1', '2026-10-27'), plannedSessionId: 'other' }] }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'easy' } });
  });

  it('no link proposal for a log you filled in yourself, or too far away', () => {
    const sessions = [planned('easy', 'tpl_easy_run', '2026-10-25')];
    const hand = { ...watchRun('h1', '2026-10-26'), externalId: undefined, source: 'manual' as const };
    expect(planMissed(input({ plannedSessions: sessions, logs: [hand] })).item).toMatchObject({ kind: 'ask' });
    expect(planMissed(input({ plannedSessions: sessions, logs: [watchRun('w1', '2026-10-28')] })).item).toMatchObject({ kind: 'ask' });
  });

  it('a log belongs to the nearest training of the same kind', () => {
    // A run on Tuesday, with trainings planned on Monday and Tuesday: it belongs to Tuesday, and Monday gets the
    // question.
    const sessions = [planned('mon', 'tpl_easy_run', '2026-10-26'), planned('tue', 'tpl_long_run', '2026-10-27')];
    const plan = planMissed(input({ plannedSessions: sessions, logs: [watchRun('w1', '2026-10-27')] }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'mon' } });
    const later = planMissed(input({ plannedSessions: sessions, logs: [watchRun('w1', '2026-10-27')], memory: { notNow: ['mon'] } }));
    expect(later.item).toMatchObject({ kind: 'link', session: { id: 'tue' }, log: { id: 'w1' } });
  });

  it('no link between a test and an ordinary run', () => {
    const plan = planMissed(input({ plannedSessions: [planned('test', 'tpl_test_run', '2026-10-26')], logs: [watchRun('w1', '2026-10-27')] }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'test' } });
  });

  it('after Liever niet no more for that pair', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], logs: [watchRun('w1', '2026-10-27')], memory: { declined: ['w1|easy'] } }));
    expect(plan.item).toMatchObject({ kind: 'ask', session: { id: 'easy' } });
  });

  it('no card for the training of today: a loose log of yesterday with a training of today', () => {
    const plan = planMissed(input({ plannedSessions: [planned('today', 'tpl_easy_run', TODAY)], logs: [watchRun('w1', '2026-10-27')] }));
    expect(plan).toEqual({ item: undefined, autoSkip: [] });
    // Also when there is an earlier training: the log belongs to today, and the one of Monday gets the usual question.
    const two = planMissed(input({ plannedSessions: [planned('mon', 'tpl_easy_run', '2026-10-26'), planned('today', 'tpl_easy_run', TODAY)], logs: [watchRun('w1', '2026-10-27')] }));
    expect(two.item).toMatchObject({ kind: 'link', session: { id: 'mon' } });
  });

  it('linkCandidates: the same link as the card, without the pair you said Liever niet to', () => {
    const sessions = [planned('easy', 'tpl_easy_run', '2026-10-26')];
    const logs = [watchRun('w1', '2026-10-27')];
    expect([...linkCandidates({ plannedSessions: sessions, logs, templates, today: TODAY })].map(([id, l]) => [id, l.id])).toEqual([['easy', 'w1']]);
    expect(linkCandidates({ plannedSessions: sessions, logs, templates, today: TODAY, declined: ['w1|easy'] }).size).toBe(0);
    // A log next to the training of today: nothing to link.
    expect(linkCandidates({ plannedSessions: [planned('t', 'tpl_easy_run', TODAY)], logs, templates, today: TODAY }).size).toBe(0);
  });

  it('off: no link proposal', () => {
    const plan = planMissed(input({ plannedSessions: [planned('easy', 'tpl_easy_run', '2026-10-26')], logs: [watchRun('w1', '2026-10-27')], settings: { ...MISSED_ADVICE, link: false } }));
    expect(plan.item).toMatchObject({ kind: 'ask' });
  });

  it('the question in words, with the source', () => {
    const easy = templates.find((t) => t.id === 'tpl_easy_run')!;
    const up = templates.find((t) => t.id === 'tpl_upper_b')!;
    expect(linkLine(planned('easy', 'tpl_easy_run', '2026-10-27'), easy, watchRun('w1', '2026-10-28'), TODAY)).toBe('Je rustige duurloop van dinsdag staat op woensdag in je horloge. Hoort die bij elkaar?');
    expect(linkEyebrow(watchRun('w1', '2026-10-28'))).toBe('Van je horloge');
    expect(linkEyebrow(mfStrength('m1', '2026-10-13'))).toBe('Van MacroFactor');
    expect(linkLine(planned('up', 'tpl_upper_b', '2026-10-12'), up, mfStrength('m1', '2026-10-13'), TODAY)).toBe('Je bovenlichaam B van maandag 12 oktober staat op dinsdag 13 oktober in MacroFactor. Hoort die bij elkaar?');
  });
});

describe('linking writes only the reference, and Ongedaan maken removes only that', () => {
  it('a log that hung on nothing gets the reference and the moment', () => {
    const log = watchRun('w1', '2026-10-28');
    const linked = linkLog(log, 'easy', '2026-10-28T09:00:00Z')!;
    expect(linked).toEqual({ ...log, plannedSessionId: 'easy', linkedLater: { at: '2026-10-28T09:00:00Z' } });
    expect(unlinkLog(linked)).toEqual(log);
  });

  it('a log you filled in yourself is never linked here', () => {
    expect(linkLog({ ...watchRun('h1', '2026-10-28'), externalId: undefined, source: 'manual' }, 'easy', '2026-10-28T09:00:00Z')).toBeUndefined();
  });

  it('a log that already hung on something is never switched over', () => {
    expect(linkLog({ ...watchRun('w1', '2026-10-28'), plannedSessionId: 'other' }, 'easy', '2026-10-28T09:00:00Z')).toBeUndefined();
  });

  it('a log that was linked from the start stays linked on undo', () => {
    const original = { ...watchRun('w1', '2026-10-28'), plannedSessionId: 'easy' };
    expect(unlinkLog(original)).toBe(original);
  });

  it('only a whole moment is valid', () => {
    expect(validLinkedLater({ at: '2026-10-28T09:00:00Z' })).toBe(true);
    expect(validLinkedLater({ at: 3 })).toBe(false);
    expect(validLinkedLater('ja')).toBe(false);
  });
});

describe('backup: SessionLog.linkedLater', () => {
  it('an old file without the field reads as it was, a whole field stays, something broken drops', () => {
    const log = { ...watchRun('w1', '2026-10-28'), plannedSessionId: 'easy' };
    expect(migrateLogLinkedLater(log)).toBe(log);
    const linked = { ...log, linkedLater: { at: '2026-10-28T09:00:00Z' } };
    expect(migrateLogLinkedLater(linked)).toBe(linked);
    const broken = { ...log, linkedLater: 'gisteren' } as unknown as SessionLog;
    expect(migrateLogLinkedLater(broken)).toEqual(log);
  });
});

describe('linking afterwards: a walking log on hill intervals on the StairMaster', () => {
  const hills = planned('hills', 'tpl_hill_intervals', '2026-10-26');
  const walkLog = (id: string, completedDate: string): SessionLog => ({
    id, templateId: 'tpl_herstel', type: 'recovery', sport: 'hiking', completedDate, completedAt: `${completedDate}T08:00:00Z`, variant: 'custom', durationMinutes: 39,
    externalId: `intervals.icu:i-${id}`, source: 'garmin', cardioData: { durationMinutes: 39, source: 'garmin' },
  } as SessionLog);
  const links = (logs: SessionLog[], places?: Record<string, string>) => [...linkCandidates({ plannedSessions: [hills], logs, templates, today: TODAY, places })].map(([id, l]) => [id, l.id]);

  it('with the choice and on the same day: the link proposal', () => {
    expect(links([walkLog('w1', '2026-10-26')], { hills: 'stairmaster_intervals' })).toEqual([['hills', 'w1']]);
    const plan = planMissed(input({ plannedSessions: [hills], logs: [walkLog('w1', '2026-10-26')], places: { hills: 'stairmaster_intervals' } }));
    expect(plan.item).toMatchObject({ kind: 'link', session: { id: 'hills' }, log: { id: 'w1' } });
  });
  it('without a choice or with another choice: no link, as it was', () => {
    expect(links([walkLog('w1', '2026-10-26')])).toEqual([]);
    expect(links([walkLog('w1', '2026-10-26')], { hills: 'incline_treadmill_intervals' })).toEqual([]);
  });
  it('a walk on another day: no link', () => {
    expect(links([walkLog('w1', '2026-10-27')], { hills: 'stairmaster_intervals' })).toEqual([]);
    expect(links([walkLog('w1', '2026-10-25')], { hills: 'stairmaster_intervals' })).toEqual([]);
  });
  it('linking only fills the empty reference: the log itself stays what it was', () => {
    const log = walkLog('w1', '2026-10-26');
    const linked = linkLog(log, 'hills', '2026-10-28T09:00:00.000Z')!;
    expect({ ...linked, plannedSessionId: undefined, linkedLater: undefined }).toEqual({ ...log, plannedSessionId: undefined, linkedLater: undefined });
    expect(unlinkLog(linked)).toEqual(log);
  });
});
