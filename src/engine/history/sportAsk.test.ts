import { describe, expect, it } from 'vitest';
import { pendingSportLogs } from './sportAsk';
import { withCountingSports } from './sportTemplate';
import { sportLogDays } from './sportDays';
import type { SessionLog } from '../../models/training';

const today = '2026-11-20';
const log = (id: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id, templateId: 'sport_padel', type: 'cardio', countedSport: 'padel', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
});

describe('pendingSportLogs: a log you filled in yourself, of a sport without a role', () => {
  it('gives one question per sport, with the newest log and how many there are', () => {
    const q = pendingSportLogs([log('a', '2026-11-18'), log('b', '2026-11-19')], {}, today);
    expect(q).toHaveLength(1);
    expect(q[0].sport).toBe('padel');
    expect(q[0].log.id).toBe('b');
    expect(q[0].count).toBe(2);
  });
  it('also reads an old log that names the sport only in the templateId', () => {
    expect(pendingSportLogs([log('a', '2026-11-19', { countedSport: undefined })], {}, today)).toHaveLength(1);
  });
  it('no question once the sport has a role, Negeren too', () => {
    expect(pendingSportLogs([log('a', '2026-11-19')], { sportHandling: { padel: { role: 'count' } } }, today)).toEqual([]);
    expect(pendingSportLogs([log('a', '2026-11-19')], { sportHandling: { padel: { role: 'off' } } }, today)).toEqual([]);
  });
  it('no question for a log from the watch, an old log, a log in the future or another training', () => {
    expect(pendingSportLogs([log('a', '2026-11-19', { externalId: 'x1' })], {}, today)).toEqual([]);
    expect(pendingSportLogs([log('a', '2026-10-01')], {}, today)).toEqual([]);
    expect(pendingSportLogs([log('a', '2026-11-25')], {}, today)).toEqual([]);
    expect(pendingSportLogs([log('a', '2026-11-19', { templateId: 'tpl_easy_run', countedSport: undefined })], {}, today)).toEqual([]);
  });
});

describe('a log without a role counts nowhere', () => {
  it('without a role no sport day in the week check, with a role there is', () => {
    const l = [log('a', '2026-11-19', { rpe: 7 })];
    const without = new Map(withCountingSports([], {}).map((t) => [t.id, t]));
    expect(sportLogDays(l, without, today).sessions).toEqual([]);
    const withRole = new Map(withCountingSports([], { sportHandling: { padel: { role: 'count' } } }).map((t) => [t.id, t]));
    expect(sportLogDays(l, withRole, today).sessions).toHaveLength(1);
  });
});
