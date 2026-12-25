import { describe, expect, it } from 'vitest';
import type { ExternalActivity } from './activityImport/externalActivity';
import type { SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import { durationsMatch, isSameMoment, momentOfActivity, momentOfLog, offeredActivities, orderBySource, sourcePrefix } from './sourcePrecedence';

// Made-up activities and logs.
function act(id: string, start: string, minutes: number, extra: Partial<ExternalActivity> = {}): ExternalActivity {
  return { externalId: id, source: id.startsWith('health-connect:') ? 'health-connect' : 'garmin', start, kind: 'run', durationSec: minutes * 60, treadmill: false, ...extra };
}

function log(id: string, externalId: string | undefined, start: string, minutes: number, type: SessionLog['type'] = 'cardio'): SessionLog {
  const end = new Date(new Date(start).getTime() + minutes * 60_000).toISOString();
  return {
    id,
    templateId: 'tpl_easy_run',
    type,
    completedDate: start.slice(0, 10),
    completedAt: end,
    variant: 'custom',
    durationMinutes: minutes,
    ...(externalId ? { externalId, source: externalId.startsWith('health-connect:') ? 'health-connect' : 'garmin' } : { source: 'manual' }),
  } as SessionLog;
}

describe('the same activity from two sources', () => {
  it('recognises the source at the start of the id', () => {
    expect(sourcePrefix('intervals.icu:i42')).toBe('intervals.icu');
    expect(sourcePrefix('health-connect:abc')).toBe('health-connect');
    expect(sourcePrefix('zonder')).toBe('zonder');
  });

  it('about the same duration: ranges that touch, with five minutes or ten percent margin', () => {
    const r = (minMinutes: number, maxMinutes = minMinutes) => ({ minMinutes, maxMinutes });
    expect(durationsMatch(r(40), r(43))).toBe(true);
    expect(durationsMatch(r(120), r(131))).toBe(true);
    expect(durationsMatch(r(40), r(52))).toBe(false);
    // Moving time 240, elapsed 300: a duration from start to end of 300 fits.
    expect(durationsMatch(r(240, 300), r(300))).toBe(true);
    expect(durationsMatch(r(240), r(300))).toBe(false);
  });

  it('same start within five minutes and about the same duration is the same activity', () => {
    const a = momentOfActivity(act('intervals.icu:i1', '2026-10-20T07:30:00', 40));
    expect(isSameMoment(a, momentOfActivity(act('health-connect:x', '2026-10-20T07:33:00', 41)))).toBe(true);
    expect(isSameMoment(a, momentOfActivity(act('health-connect:x', '2026-10-20T07:40:00', 40)))).toBe(false);
    expect(isSameMoment(a, momentOfActivity(act('health-connect:x', '2026-10-20T07:31:00', 70)))).toBe(false);
  });

  it('a log without a source id has no moment to compare with', () => {
    expect(momentOfLog(log('l1', undefined, '2026-10-20T07:30:00', 40))).toBeUndefined();
    const m = momentOfLog(log('l2', 'intervals.icu:i1', '2026-10-20T07:30:00', 40));
    expect([m?.minMinutes, m?.maxMinutes, m?.strength]).toEqual([40, 60, false]);
    expect(momentOfLog(log('l3', 'health-connect:x', '2026-10-20T07:30:00', 40))?.maxMinutes).toBe(40);
    expect(m?.startMs).toBe(new Date('2026-10-20T07:30:00').getTime());
  });
});

describe('what comes as a proposal (intervals.icu goes first)', () => {
  const icu = act('intervals.icu:i1', '2026-10-20T07:30:00', 40);
  const hcSame = act('health-connect:a', '2026-10-20T07:32:00', 41);
  const hcOther = act('health-connect:b', '2026-10-21T18:00:00', 60, { kind: 'hike' });

  it('an activity from Health Connect that already came in via intervals.icu drops out', () => {
    expect(offeredActivities([icu], [hcSame, hcOther], []).map((a) => a.externalId)).toEqual(['intervals.icu:i1', 'health-connect:b']);
  });

  it('also if intervals.icu has it only in the older list', () => {
    expect(offeredActivities([], [hcSame], [], [icu]).map((a) => a.externalId)).toEqual([]);
  });

  it('an activity of which a log from another source already exists no longer becomes a proposal', () => {
    const fromIcu = log('l1', 'intervals.icu:i9', '2026-10-21T18:01:00', 59);
    expect(offeredActivities([], [hcOther], [fromIcu]).map((a) => a.externalId)).toEqual([]);
    // The other way round too: saved through Health Connect first, in through intervals.icu later.
    const fromHc = log('l2', 'health-connect:a', '2026-10-20T07:32:00', 41);
    expect(offeredActivities([icu], [], [fromHc]).map((a) => a.externalId)).toEqual([]);
  });

  it('for intervals.icu nothing changes through a log from a source other than Health Connect', () => {
    const fromMf = log('l5', 'macrofactor:2026-10-20:benen a', '2026-10-20T07:31:00', 40);
    expect(offeredActivities([icu], [], [fromMf]).map((a) => a.externalId)).toEqual(['intervals.icu:i1']);
  });

  it('a trek with an hour of pause: moving time and total time from intervals.icu, start to end from Health Connect', () => {
    // Four hours of walking and one hour of standing still: intervals.icu says 240 minutes moving and 300 in total.
    const hike = act('intervals.icu:t1', '2026-10-25T09:00:00', 240, { kind: 'hike', elapsedSec: 300 * 60 });
    const hcHike = act('health-connect:t', '2026-10-25T09:01:00', 300, { kind: 'hike' });
    expect(offeredActivities([hike], [hcHike], []).map((a) => a.externalId)).toEqual(['intervals.icu:t1']);
    // The other way round: saved through Health Connect first (300 minutes), then the same one through intervals.icu.
    const hcLog = log('l6', 'health-connect:t', '2026-10-25T09:01:00', 300);
    expect(offeredActivities([hike], [], [hcLog]).map((a) => a.externalId)).toEqual([]);
    // Without the elapsed time they would look like two hikes.
    const without = act('intervals.icu:t2', '2026-10-25T09:00:00', 240, { kind: 'hike' });
    expect(offeredActivities([without], [hcHike], []).map((a) => a.externalId)).toEqual(['intervals.icu:t2', 'health-connect:t']);
  });

  it('a log from intervals.icu knows only the moving time: a duration up to one and a half times fits', () => {
    // Saved with 200 minutes moving; Health Connect says 290 minutes from start to end.
    const icuLog = log('l10', 'intervals.icu:t9', '2026-10-26T09:00:00', 200);
    const hcLong = act('health-connect:l', '2026-10-26T09:02:00', 290, { kind: 'hike' });
    expect(offeredActivities([], [hcLong], [icuLog]).map((a) => a.externalId)).toEqual([]);
    // Well over one and a half times (plus the margin) is another training.
    const hcTooLong = act('health-connect:m', '2026-10-26T09:02:00', 340, { kind: 'hike' });
    expect(offeredActivities([], [hcTooLong], [icuLog]).map((a) => a.externalId)).toEqual(['health-connect:m']);
    // A log from another source does not get that room.
    const otherLog = log('l11', 'garmin:t9', '2026-10-26T09:00:00', 200);
    expect(offeredActivities([], [hcLong], [otherLog]).map((a) => a.externalId)).toEqual(['health-connect:l']);
  });

  it('strength and cardio are never the same training', () => {
    const strength = log('l7', 'intervals.icu:k1', '2026-10-21T18:00:00', 60, 'strength');
    expect(offeredActivities([], [hcOther], [strength]).map((a) => a.externalId)).toEqual(['health-connect:b']);
    const hcStrength = act('health-connect:k', '2026-10-21T18:00:00', 60, { kind: 'strength' });
    expect(offeredActivities([], [hcStrength], [strength]).map((a) => a.externalId)).toEqual([]);
    expect(offeredActivities([act('intervals.icu:r', '2026-10-21T18:00:00', 60)], [hcStrength], []).map((a) => a.externalId)).toEqual(['intervals.icu:r', 'health-connect:k']);
  });

  it('a log from MacroFactor without its own time (12:00) does not count as a moment', () => {
    const estimated = log('l8', 'macrofactor:2026-10-22:benen a', '2026-10-22T12:00:00', 60, 'strength');
    expect(momentOfLog(estimated)).toBeUndefined();
    const hcAfternoon = act('health-connect:m', '2026-10-22T12:02:00', 60, { kind: 'strength' });
    expect(offeredActivities([], [hcAfternoon], [estimated]).map((a) => a.externalId)).toEqual(['health-connect:m']);
    // With a real time it does.
    const measured = log('l9', 'macrofactor:2026-10-22:benen b', '2026-10-22T18:00:00', 60, 'strength');
    expect(momentOfLog(measured)).toBeDefined();
  });

  it('a log from the same source leaves the activity (the ordinary proposal round recognises it by the id)', () => {
    const own = log('l3', 'health-connect:b', '2026-10-21T18:00:00', 60);
    expect(offeredActivities([], [hcOther], [own]).map((a) => a.externalId)).toEqual(['health-connect:b']);
  });

  it('a log filled in by hand does not count here', () => {
    const hand = log('l4', undefined, '2026-10-21T18:00:00', 60);
    expect(offeredActivities([], [hcOther], [hand]).map((a) => a.externalId)).toEqual(['health-connect:b']);
  });

  it('the same id from Health Connect twice comes only once', () => {
    expect(offeredActivities([], [hcOther, hcOther], []).length).toBe(1);
  });
});

describe('morning numbers per source', () => {
  it('Health Connect comes behind every other source, further the order stays', () => {
    const list: RecoveryMetric[] = [
      { id: 'health-connect:2026-10-20', date: '2026-10-20', restingHeartRate: 50, source: 'health-connect' },
      { id: 'intervals.icu:2026-10-20', date: '2026-10-20', restingHeartRate: 48, source: 'import' },
      { id: 'manual:2026-10-19', date: '2026-10-19', hrv: 60, source: 'manual' },
    ];
    expect(orderBySource(list).map((m) => m.id)).toEqual(['intervals.icu:2026-10-20', 'manual:2026-10-19', 'health-connect:2026-10-20']);
    // The list itself is not changed.
    expect(list[0].id).toBe('health-connect:2026-10-20');
  });
});
