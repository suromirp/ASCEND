import { describe, expect, it } from 'vitest';
import type { InjuryNote } from '../../models/injury';
import type { SessionLog } from '../../models/training';
import { recurringSpots, recurrenceRange } from './bodyRecurrence';

// A Wednesday; the eight weeks run back from the week of this day, which counts too.
const TODAY = '2026-10-28';
const note = (over: Partial<InjuryNote>): InjuryNote => ({ id: `n-${Math.random()}`, date: '2026-10-20', bodyPart: 'Knie rechts', severity: 'licht', ...over });

describe('what comes back', () => {
  it('leaves out a place with one week and shows two or more', () => {
    expect(recurringSpots({ notes: [note({ kind: 'spierpijn', bodyPart: 'Quadriceps' })], logs: [], today: TODAY })).toEqual([]);
    const out = recurringSpots({
      notes: [note({ kind: 'spierpijn', bodyPart: 'Quadriceps', date: '2026-10-21' }), note({ kind: 'stijf', bodyPart: 'Quadriceps', date: '2026-10-06' })],
      logs: [],
      today: TODAY,
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ label: 'Bovenbenen', weeks: 2, open: false, worst: 1 });
    expect(out[0].cells).toEqual([0, 0, 0, 0, 1, 0, 1, 0]);
  });

  it('counts a week once, however often you reported it', () => {
    const out = recurringSpots({
      notes: [
        note({ kind: 'spierpijn', bodyPart: 'Kuit', date: '2026-10-20' }), note({ kind: 'stijf', bodyPart: 'Kuit', date: '2026-10-21' }), note({ kind: 'spierpijn', bodyPart: 'Kuit', date: '2026-10-22' }),
        note({ kind: 'spierpijn', bodyPart: 'Kuit', date: '2026-10-08' }),
      ],
      logs: [],
      today: TODAY,
    });
    expect(out[0].weeks).toBe(2);
  });

  it('lets pain weigh heavier than muscle soreness and runs on as long as it is open', () => {
    const out = recurringSpots({ notes: [note({ date: '2026-10-08' })], logs: [], today: TODAY });
    expect(out[0]).toMatchObject({ label: 'Knie rechts', open: true, worst: 2, weeks: 4 });
    expect(out[0].cells).toEqual([0, 0, 0, 0, 2, 2, 2, 2]);
    const closed = recurringSpots({ notes: [note({ date: '2026-10-08', resolvedDate: '2026-10-14' })], logs: [], today: TODAY });
    expect(closed[0]).toMatchObject({ open: false, weeks: 2 });
  });

  it('counts the pain that trainings gave and the old week answers too', () => {
    const painLog = (date: string): SessionLog => ({ id: date, templateId: 't', type: 'cardio', completedDate: date, completedAt: date, variant: 'full', durationMinutes: 40, source: 'manual', painReports: [{ area: 'Scheen', score: 4 }] }) as SessionLog;
    const out = recurringSpots({ notes: [], logs: [painLog('2026-10-21')], checks: [{ weekStart: '2026-10-05', trouble: 'minder', area: 'Scheen' }], today: TODAY });
    expect(out[0]).toMatchObject({ label: 'Scheenbenen', weeks: 2, worst: 2 });
  });

  it('puts an open complaint on top and then what comes back most often', () => {
    const out = recurringSpots({
      notes: [
        note({ kind: 'spierpijn', bodyPart: 'Schouder', date: '2026-10-21' }), note({ kind: 'spierpijn', bodyPart: 'Schouder', date: '2026-10-14' }), note({ kind: 'spierpijn', bodyPart: 'Schouder', date: '2026-10-07' }),
        note({ date: '2026-10-14' }),
      ],
      logs: [],
      today: TODAY,
    });
    expect(out.map((o) => o.label)).toEqual(['Knie rechts', 'Schouders']);
  });

  it('ignores what lies outside the eight weeks, and gives the range for the line', () => {
    expect(recurringSpots({ notes: [note({ kind: 'spierpijn', bodyPart: 'Kuit', date: '2026-01-05' }), note({ kind: 'spierpijn', bodyPart: 'Kuit', date: '2026-01-12' })], logs: [], today: TODAY })).toEqual([]);
    expect(recurrenceRange(TODAY)).toEqual({ from: '2026-09-07', to: TODAY });
  });

  it('does not put the same knee down twice if the report has a side and the week answer does not', () => {
    const out = recurringSpots({
      notes: [note({ bodyPart: 'Knie rechts', date: '2026-10-20' }), note({ bodyPart: 'Knie rechts', date: '2026-10-13', resolvedDate: '2026-10-14' })],
      logs: [],
      checks: [
        { weekStart: '2026-10-19', trouble: 'wel_gewoon', area: 'Knie', severity: 'mild' },
        { weekStart: '2026-10-12', trouble: 'wel_gewoon', area: 'Knie', severity: 'mild' },
      ],
      today: TODAY,
    });
    expect(out).toHaveLength(1);
    expect(out[0].key).toBe('Knie|rechts');
    expect(out[0].weeks).toBe(3);
  });
});
