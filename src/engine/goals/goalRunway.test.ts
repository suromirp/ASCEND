import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { goalRunway, goalRunwayText, longestFor, noBuildUpText } from './goalRunway';

const TODAY = '2027-01-04';
const day = (weeks: number) => addDays(TODAY, 7 * weeks);
const race = (variant: string, weeks: number, minutes?: number, km?: number) => goalRunway({ kind: 'run_race', details: { variant }, date: day(weeks), today: TODAY, ...(minutes ? { longest: { minutes, km } } : {}) });
const log = (o: Partial<SessionLog>) => ({ id: 'l', templateId: 'x', type: 'cardio', sport: 'running', completedDate: '2026-12-20', durationMinutes: 60, ...o }) as SessionLog;

// The sentence names the year only when it is another one.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)); });
afterEach(() => vi.useRealTimers());

describe('whether a goal leaves time to prepare', () => {
  it('warns for a marathon in three weeks, with the weeks it takes, a day that does fit and a shorter race', () => {
    const r = race('marathon', 3, 60)!;
    expect(r).toMatchObject({ weeks: 3, needed: 14, from: day(14), shorter: '10k' });
    expect(goalRunwayText(r)).toBe('3 weken is te kort om rustig op te bouwen naar een hele marathon: reken op ongeveer 14 weken. Beter is een dag vanaf 12 april, of nu eerst een 10 km. Houd je deze dag, loop dan rustig en wandel stukken.');
  });

  it('takes the minimum of the kind when nothing is known of you, and is quiet from that week on', () => {
    expect(race('marathon', 13)?.needed).toBe(14);
    expect(race('marathon', 14)).toBeUndefined();
    expect(race('10k', 7)?.needed).toBe(8);
    expect(race('10k', 7)?.shorter).toBe('5k');
    expect(race('5k', 5)?.shorter).toBeUndefined();
  });

  it('asks less of who runs longer, and nothing of who is ready, in minutes or in km', () => {
    expect(race('marathon', 5, 90)!.needed).toBeLessThan(14);
    expect(race('marathon', 2, 160)).toBeUndefined();
    expect(race('marathon', 2, 130, 28)).toBeUndefined();
    expect(race('half', 1, 90)).toBeUndefined();
    expect(race('10k', 1, 60)).toBeUndefined();
  });

  it('never asks more weeks of a longer run', () => {
    for (const v of ['5k', '10k', 'half', 'marathon']) {
      const needed = [20, 30, 45, 60, 90, 120, 150, 180].map((m) => race(v, 0, m)?.needed ?? 0);
      expect(needed).toEqual([...needed].sort((a, b) => b - a));
    }
  });

  it('warns for a trek by its days, and for a day in the mountains', () => {
    const trek = (days: number, weeks: number, minutes?: number) => goalRunway({ kind: 'trek_hut', details: { days }, date: day(weeks), today: TODAY, ...(minutes ? { longest: { minutes } } : {}) });
    expect(trek(3, 3)?.needed).toBe(8);
    expect(trek(6, 3)?.needed).toBe(12);
    expect(trek(6, 3, 240)).toBeUndefined();
    expect(goalRunwayText(trek(6, 3)!)).toContain('dagen met een rugzak');
    // The start does not know the number of days.
    const open = goalRunwayText(goalRunway({ kind: 'trek_hut', date: day(3), today: TODAY })!, 'days');
    expect(open).toContain('hoogstens drie dagen');
    expect(goalRunwayText(trek(6, 3)!)).not.toContain('hoogstens drie dagen');
    expect(goalRunwayText(goalRunway({ kind: 'day_hike', details: { gainM: 1200 }, date: day(1), today: TODAY })!)).toContain('Een week is te kort');
  });

  it('says nothing without a date, for a day behind you, without a distance, and for a kind without a build-up', () => {
    expect(goalRunway({ kind: 'run_race', details: { variant: '10k' }, date: undefined, today: TODAY })).toBeUndefined();
    expect(race('10k', -1)).toBeUndefined();
    expect(goalRunway({ kind: 'run_race', details: {}, date: day(1), today: TODAY })).toBeUndefined();
    expect(goalRunway({ kind: 'trail', details: { distanceKm: 50 }, date: day(1), today: TODAY })).toBeUndefined();
    expect(goalRunway({ kind: 'fit', date: day(1), today: TODAY })).toBeUndefined();
  });

  it('reads runs for a race and hikes for the mountains, and only lately', () => {
    const logs = [log({}), log({ durationMinutes: 200, sport: 'cycling' }), log({ durationMinutes: 150, completedDate: '2026-10-01' }), log({ durationMinutes: 210, type: 'hiking', sport: 'hiking' })];
    expect(longestFor('run_race', logs, TODAY)?.minutes).toBe(60);
    expect(longestFor('trek_tent', logs, TODAY)?.minutes).toBe(210);
    expect(longestFor('run_race', [], TODAY)).toBeUndefined();
  });

  it('says that a trail run, a bike goal and a triathlon get no build-up', () => {
    expect(noBuildUpText('trail')).toBe('ASCEND maakt nog geen opbouw naar een trailrun. Je gewone trainingen lopen door, ook in de dagen ervoor en op de dag zelf.');
    expect(noBuildUpText('triathlon', true)).toBe('ASCEND maakt nog geen opbouw naar een triathlon.');
    expect(noBuildUpText('bike')).toContain('een fietsdoel');
    expect(noBuildUpText('run_race')).toBeUndefined();
  });
});
