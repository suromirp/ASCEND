import { describe, expect, it } from 'vitest';
import { keptNumbersLine, logSource, sourceNoun } from './logSource';
import type { SessionLog } from '../../models/training';

function log(extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'l1', templateId: 't', type: 'cardio', completedDate: '2026-10-01', completedAt: '2026-10-01T10:00:00.000Z',
    variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
  };
}

describe('the source of a log', () => {
  it('filled in yourself is the default', () => {
    expect(logSource(log())).toEqual({ label: 'Zelf ingevuld', icon: 'notitie' });
  });
  it('the source of the block with the numbers goes first', () => {
    expect(logSource(log({ source: 'manual', cardioData: { durationMinutes: 60, source: 'garmin' } })).label).toBe('Garmin');
    expect(logSource(log({ source: 'garmin', outdoorData: { durationMinutes: 60, source: 'health-connect' } })).label).toBe('Health Connect');
    expect(logSource(log({ source: 'garmin', cardioData: { durationMinutes: 60, source: 'manual' } })).label).toBe('Garmin');
  });
  it('an id from intervals.icu without a known maker is your watch, an Apple Watch too', () => {
    expect(logSource(log({ source: 'import', externalId: 'intervals.icu:a1' }))).toEqual({ label: 'Horloge', icon: 'horloge' });
    expect(sourceNoun(logSource(log({ source: 'import', externalId: 'intervals.icu:a1' })))).toBe('je horloge');
    expect(logSource(log({ source: 'garmin', externalId: 'intervals.icu:a1' }))).toEqual({ label: 'Garmin', icon: 'horloge' });
  });
  it('MacroFactor and import have their own name', () => {
    expect(logSource(log({ type: 'strength', source: 'macrofactor' })).label).toBe('MacroFactor');
    expect(logSource(log({ source: 'import' })).label).toBe('Geïmporteerd');
  });
});

describe('the saved own numbers', () => {
  const taken = log({
    source: 'garmin', externalId: 'intervals.icu:a1',
    manualMeasured: { at: '2026-10-02T08:00:00.000Z', values: { durationMinutes: 55, elevationGainM: 41, avgHeartRate: null }, block: 'cardioData' },
  });
  it('names only the fields that were yours', () => {
    expect(keptNumbersLine(taken)).toBe('Je eigen getallen staan bewaard: 55 min, 41 m D+');
  });
  it('is not there for an ordinary log or for strength from MacroFactor', () => {
    expect(keptNumbersLine(log())).toBeUndefined();
    expect(keptNumbersLine(log({ manualMeasured: { at: 'x', values: {}, strength: { workoutId: 'w' } } }))).toBeUndefined();
  });
  it('fits in Dutch, with a comma for distance', () => {
    const l = log({ manualMeasured: { at: 'x', values: { distanceKm: 6.9, durationMinutes: 75 }, block: 'cardioData' } });
    expect(keptNumbersLine(l)).toBe('Je eigen getallen staan bewaard: 1 uur 15 min, 6,9 km');
  });
});
