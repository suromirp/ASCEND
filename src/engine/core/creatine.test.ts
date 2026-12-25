import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { CREATINE_NOTICE_DAYS, CREATINE_NOTICE_IDS, creatineSchedule, isCreatineDay, resolveCreatine } from './creatine';
import { MORNING_NOTICE_IDS, REST_NOTICE_ID, WEEK_NOTICE_ID } from './deviceNotices';
import { EVENING_NOTICE_ID } from '../today/eveningBefore';
import { syncTimedNotices, type NotificationPort } from '../../integrations/notifications';

const templates = new Map([
  ['run', { id: 'run', type: 'run' } as unknown as SessionTemplate],
  ['rest', { id: 'rest', type: 'recovery' } as unknown as SessionTemplate],
]);
const session = (scheduledDate: string, templateId: string, status = 'planned') => ({ id: scheduledDate + templateId, templateId, scheduledDate, status }) as PlannedSession;
const planned = [session('2026-10-31', 'run'), session('2026-11-01', 'rest'), session('2026-11-02', 'run', 'skipped'), session('2026-11-03', 'run')];
const plan = { planned, templateById: templates };
const now = new Date(2026, 9, 31, 7, 0);

describe('creatine reminder', () => {
  it('is off at 08:00 until switched on, also for unknown stored values', () => {
    expect(resolveCreatine({})).toEqual({ mode: 'off', time: '08:00' });
    expect(resolveCreatine({ creatineReminder: 'weekly', creatineTime: '25:00' })).toEqual({ mode: 'off', time: '08:00' });
    expect(creatineSchedule({ ...plan, now, mode: 'off', time: '08:00' })).toEqual([]);
  });

  it('plans every coming day ahead, each with its own number', () => {
    const list = creatineSchedule({ ...plan, now, mode: 'daily', time: '08:00' });
    expect(list).toHaveLength(CREATINE_NOTICE_DAYS);
    expect(new Set(list.map((n) => n.id)).size).toBe(CREATINE_NOTICE_DAYS);
    expect(list[0]).toMatchObject({ at: new Date(2026, 9, 31, 8, 0).getTime(), title: 'Creatine', channel: 'ascend-creatine' });
  });

  it('leaves out today once the time has passed', () => {
    const list = creatineSchedule({ ...plan, now: new Date(2026, 9, 31, 9, 0), mode: 'daily', time: '08:00' });
    expect(list[0].at).toBe(new Date(2026, 10, 1, 8, 0).getTime());
  });

  it('counts a training day, not a rest day or a skipped training', () => {
    expect(['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04'].map((d) => isCreatineDay('training', d, plan))).toEqual([true, false, false, true, false]);
    expect(creatineSchedule({ ...plan, now, mode: 'training', time: '18:00' }).map((n) => n.at)).toEqual([new Date(2026, 9, 31, 18, 0).getTime(), new Date(2026, 10, 3, 18, 0).getTime()]);
  });

  it('has notice numbers that no other notice uses', () => {
    const all = [REST_NOTICE_ID, ...MORNING_NOTICE_IDS, WEEK_NOTICE_ID, EVENING_NOTICE_ID, ...CREATINE_NOTICE_IDS];
    expect(new Set(all).size).toBe(all.length);
  });

  it('cancels its own numbers once switched off, and never the notice of the evening before', async () => {
    const cancelled: number[] = [];
    const port = { timed: true, cancel: async (ids: number[]) => { cancelled.push(...ids); }, schedule: async () => {} } as unknown as NotificationPort;
    await syncTimedNotices(port, []);
    expect(cancelled).toEqual(expect.arrayContaining(CREATINE_NOTICE_IDS));
    expect(cancelled).not.toContain(EVENING_NOTICE_ID);
  });

  it('has no training day while you rest from a fever, and keeps the daily reminder', () => {
    const fever = { ...plan, episodes: [{ id: 'i', kind: 'below_neck' as const, startDate: '2026-10-30' }] };
    expect(isCreatineDay('training', '2026-11-03', fever)).toBe(false);
    expect(isCreatineDay('daily', '2026-11-03', fever)).toBe(true);
  });

  it('keeps an easy training day with a cold and drops a heavy one', () => {
    const heavy = { id: 'heavy', type: 'strength', baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'high' } } as unknown as SessionTemplate;
    const cold = { planned: [session('2026-11-03', 'run'), session('2026-11-04', 'heavy')], templateById: new Map([...templates, ['heavy', heavy]]), episodes: [{ id: 'i', kind: 'above_neck' as const, startDate: '2026-10-30' }] };
    expect(isCreatineDay('training', '2026-11-03', cold)).toBe(true);
    expect(isCreatineDay('training', '2026-11-04', cold)).toBe(false);
  });
});
