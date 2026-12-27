import { describe, expect, it } from 'vitest';
import { buildTemplates } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { whyOfSession } from './whyOfSession';

const TODAY = '2027-03-10';
const templates = buildTemplates();
const run = templates.find((t) => t.id === 'tpl_long_run');
const session = { id: 'own', templateId: 'tpl_long_run', scheduledDate: TODAY, status: 'planned', plannedMinutes: 65, weekStartDate: '2027-03-08', order: 1 } as unknown as PlannedSession;
const log = { id: 'l', templateId: 'tpl_long_run', completedDate: '2027-03-01', durationMinutes: 60, type: 'cardio', sport: 'running' } as unknown as SessionLog;
const data = { program: undefined, templates, plannedSessions: [session], sessionLogs: [log], trainingGoals: [], goalMilestones: [], settings: {} };
const why = (more: Partial<typeof data> & { settings?: Parameters<typeof whyOfSession>[2]['settings'] } = {}) => whyOfSession(run, 'own', { ...data, ...more }, TODAY);

describe('the reasons of a planned training', () => {
  it('has the minutes of the row itself', () => {
    expect(why()).toMatchObject({ minutes: 65, date: TODAY });
    expect(why()?.questions[0].rule).toBe('longestRun');
  });

  it('none for one that is done, skipped or past, or while you are ill', () => {
    expect(why({ sessionLogs: [{ ...log, plannedSessionId: 'own' }] })).toBeUndefined();
    expect(why({ plannedSessions: [{ ...session, status: 'skipped' }] })).toBeUndefined();
    expect(why({ plannedSessions: [{ ...session, scheduledDate: '2027-03-09' }] })).toBeUndefined();
    expect(why({ settings: { illnessEpisodes: [{ id: 'i', kind: 'fever', startDate: '2027-03-09' }] as never } })).toBeUndefined();
    // The day you report better is no ill day any more.
    expect(why({ settings: { illnessEpisodes: [{ id: 'i', kind: 'above_neck', startDate: '2027-03-08', endDate: TODAY }] as never } })).toBeDefined();
  });

  it('after illness the length says so and names the signs, after a break it does not speak of illness', () => {
    const ill = why({ settings: { illnessEpisodes: [{ id: 'i', kind: 'fever', startDate: '2027-03-03', endDate: '2027-03-09' }] as never } });
    expect(ill?.questions[0]).toMatchObject({ rule: 'afterBreak', mark: 'choice' });
    expect(ill?.questions[0].say).toContain('huisarts');
    const back = why({ settings: { reentryWeeks: [{ from: '2027-03-08', until: '2027-03-14', factor: 0.75 }] }, plannedSessions: [{ ...session, plannedMinutes: 45 }] });
    expect(back?.questions[0].rule).toBe('afterBreak');
    expect(back?.questions[0].say).not.toContain('ziek');
  });
});
