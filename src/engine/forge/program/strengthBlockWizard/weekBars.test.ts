import { describe, expect, it } from 'vitest';
import type { Program } from '../../../../models/program';
import type { PlannedSession, SessionTemplate } from '../../../../models/training';
import { weekRowMinutes } from '../../../week/weekRow';
import { runChanges, trainingDays, weekBars, weekWithBlock } from './weekBars';

const MONDAY = '2026-12-07';
const template = (id: string, over: Partial<SessionTemplate>) => ({ id, name: id, type: 'strength', durationVariants: { full: 50 }, ...over }) as SessionTemplate;
const planned = (templateId: string, scheduledDate: string, status: PlannedSession['status'] = 'planned') => ({ id: `${templateId}-${scheduledDate}`, templateId, scheduledDate, status }) as PlannedSession;
const TEMPLATES = [
  template('lift', {}),
  template('run', { type: 'cardio', sport: 'running' }),
  template('hike', { type: 'hiking' }),
  template('stroll', { type: 'recovery', durationVariants: { full: 20 } as SessionTemplate['durationVariants'] }),
];

describe('weekBars', () => {
  it('a run that names its sport is a run, not another sport', () => {
    const days = weekBars({ sessions: [planned('run', MONDAY)], templates: TEMPLATES, monday: MONDAY, program: undefined });
    expect(days[0].parts.map((p) => p.sport)).toEqual(['run']);
  });

  it('a walk as rest is drawn but is no training day', () => {
    const days = weekBars({ sessions: [planned('stroll', '2026-12-08'), planned('lift', MONDAY)], templates: TEMPLATES, monday: MONDAY, program: undefined });
    expect(days[1].parts).toEqual([{ sport: 'walk', label: 'stroll', minutes: 20 }]);
    expect(trainingDays(days)).toBe(1);
  });

  it('skipped and optional trainings are left out, strength stands first on a double day', () => {
    const sessions = [planned('hike', MONDAY), planned('lift', MONDAY), planned('run', '2026-12-08', 'skipped'), planned('run', '2026-12-09', 'optional')];
    const days = weekBars({ sessions, templates: TEMPLATES, monday: MONDAY, program: undefined });
    expect(days[0].parts.map((p) => p.sport)).toEqual(['strength', 'walk']);
    expect(trainingDays(days)).toBe(1);
  });
});

describe('the minutes are those of the row in Week', () => {
  const program = { startDate: MONDAY, phases: [{ id: 'base', name: 'Basis', weekCount: 8 }] } as unknown as Program;
  const growing = template('easy', { type: 'cardio', sport: 'running', durationVariants: { full: 35 } as SessionTemplate['durationVariants'], weeklyProgression: [{ weekInPhase: 1, targetMinutes: 35 }, { weekInPhase: 3, targetMinutes: 50 }] });
  const minutesOf = (s: PlannedSession, over: SessionTemplate = growing) => weekBars({ sessions: [s], templates: [over], monday: '2026-12-21', program }).flatMap((d) => d.parts.map((p) => p.minutes));

  it('a run that grows shows the length of that week, not the basic length of its template', () => {
    const run = planned('easy', '2026-12-22');
    expect(minutesOf(run)).toEqual([50]);
    expect(minutesOf(run)).toEqual([weekRowMinutes(run, growing, program, undefined)]);
  });

  it('a long run on Sunday in a later phase shows the grown length too', () => {
    const phases = { startDate: MONDAY, phases: [{ id: 'base', name: 'Basis', weekCount: 2 }, { id: 'build', name: 'Opbouw', weekCount: 8 }] } as unknown as Program;
    const long = template('long', { type: 'cardio', sport: 'running', durationVariants: { full: 75 } as SessionTemplate['durationVariants'], weeklyProgression: [{ weekInPhase: 1, targetMinutes: 75 }, { weekInPhase: 3, targetMinutes: 90 }] });
    const sunday = planned('long', '2027-01-10');
    const days = weekBars({ sessions: [sunday], templates: [long], monday: '2027-01-04', program: phases });
    const inWeek = weekRowMinutes(sunday, long, phases, undefined);
    expect(inWeek).toBeGreaterThanOrEqual(90);
    expect(days[6].parts.map((p) => p.minutes)).toEqual([inWeek]);
  });

  it('a length of your own on the row wins in both', () => {
    const run = { ...planned('easy', '2026-12-22'), plannedMinutes: 40 };
    expect(minutesOf(run)).toEqual([40]);
    expect(minutesOf(run)).toEqual([weekRowMinutes(run, growing, program, undefined)]);
  });
});

describe('weekWithBlock', () => {
  const ids = new Set(['lift']);
  it('takes the first week that holds a training of the block', () => {
    expect(weekWithBlock({ sessions: [planned('run', MONDAY), planned('lift', '2026-12-23')], ids, monday: MONDAY })).toBe('2026-12-21');
  });
  it('stays on the asked week without one', () => {
    expect(weekWithBlock({ sessions: [planned('lift', '2026-12-23', 'skipped')], ids, monday: MONDAY })).toBe(MONDAY);
  });
});

describe('runChanges', () => {
  it('counts the runs that go and that move, not other trainings', () => {
    const templates = [{ id: 'r', type: 'cardio' }, { id: 's', type: 'strength' }] as unknown as SessionTemplate[];
    const sessions = [{ id: '1', templateId: 'r' }, { id: '2', templateId: 's' }] as unknown as PlannedSession[];
    expect(runChanges([
      { plannedSessionId: '1', action: 'remove' }, { plannedSessionId: '1', action: 'move' }, { plannedSessionId: '2', action: 'remove' },
    ], sessions, templates)).toEqual({ gone: 1, moved: 1 });
  });
});
