import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { hasStrength, standingListRows, zone2EmptyLine } from './standingPage';

// Made-up logs. The empty card of Tempo bij zone 2 never says there are no runs while the Logboek has one.
const today = '2026-10-31';
const run = (date: string, avgHeartRate?: number): SessionLog =>
  ({ id: date, type: 'cardio', templateId: 'x', completedDate: date, durationMinutes: 40, cardioData: { modality: 'run', durationMinutes: 40, distanceKm: 6, avgHeartRate } }) as SessionLog;
const none = { measurements: [], outsideZone: 0, afterHard: 0 };

describe('zone2EmptyLine', () => {
  it('says nothing without a run', () => expect(zone2EmptyLine([], none, today)).toBeUndefined());
  it('names a missing heart rate', () => expect(zone2EmptyLine([run('2026-10-20'), run('2026-10-23')], none, today)).toBe('Je lopen hebben geen hartslag, daarom staat hier nog geen tempo.'));
  it('names a missing heart rate after own numbers are put back, whatever the source left behind', () => {
    const leftover = { ...run('2026-10-20'), source: 'manual', zone2Pieces: { version: 1, pieces: [] } } as unknown as SessionLog;
    expect(zone2EmptyLine([leftover], none, today)).toContain('geen hartslag');
    expect(zone2EmptyLine([{ ...leftover, externalId: 'intervals.icu:x' }], none, today)).not.toContain('geen hartslag');
  });
  it('names old runs', () => expect(zone2EmptyLine([run('2026-01-05', 140)], none, today)).toBe('Je laatste loop is te lang geleden voor deze grafiek.'));
  it('takes the reason of the trend', () => expect(zone2EmptyLine([run('2026-10-20', 175)], { ...none, outsideZone: 1 }, today)).toBe('1 loop lag te ver van zone 2 en telt niet mee.'));
  it('points to the i with more than one or no known reason', () => {
    const line = 'Geen loop van de laatste weken telt mee. Wat meetelt staat achter de i.';
    expect(zone2EmptyLine([run('2026-10-20', 150)], none, today)).toBe(line);
    expect(zone2EmptyLine([run('2026-10-20', 150)], { ...none, outsideZone: 1, afterHard: 1 }, today)).toBe(line);
  });
  it('gives a reason only when it holds for every run', () => {
    const two = [run('2026-10-20', 175), run('2026-10-23')];
    expect(zone2EmptyLine(two, { ...none, outsideZone: 1 }, today)).toBe('Geen loop van de laatste weken telt mee. Wat meetelt staat achter de i.');
    const warm = { ...none, measurements: [{ counts: false }, { counts: false }] as never };
    expect(zone2EmptyLine([run('2026-10-20', 150), run('2026-10-23', 150)], warm, today)).toBe('2 warme lopen tellen niet mee.');
  });
});

describe('the row Kracht', () => {
  const templates = [{ id: 's', type: 'strength' }, { id: 'r', type: 'cardio' }] as SessionTemplate[];
  const planned = (templateId: string, scheduledDate: string) => [{ templateId, scheduledDate }] as PlannedSession[];
  it('knows whether there is any strength', () => {
    expect(hasStrength([], planned('r', today), templates, today)).toBe(false);
    expect(hasStrength([], planned('s', '2026-10-01'), templates, today)).toBe(false);
    expect(hasStrength([], planned('s', '2026-11-02'), templates, today)).toBe(true);
    expect(hasStrength([{ type: 'strength' } as SessionLog], [], templates, today)).toBe(true);
  });
  it('is left out without strength', () => {
    expect(standingListRows({ order: ['kracht'], forge: { off: false, line: 'Nog niets.', none: true } })).toEqual([]);
  });
});
