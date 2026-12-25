import { describe, it, expect } from 'vitest';
import { straightKm, travelAdvice, spotsByDistance, spotsForTraining, spotTrainings, filterForTraining, TRAINING_FILTERS } from './trainingSpots';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SpotUse, TrainingSpot } from '../../data/trainingSpots';

// Everything is made up: a home that is nowhere and places that do not exist, `km` straight to the north.
const home = { name: 'Nergens', lat: 52, lon: 6 };
const spot = (id: string, km: number, uses: SpotUse[], over: Partial<TrainingSpot> = {}): TrainingSpot => ({
  id, name: `Nepberg ${id}`, place: 'Nergens', province: '', lat: home.lat + km / 111.2, lon: home.lon, coordType: 'start', kind: 'Heuvel', example: '', uses, access: '', sources: [], ...over,
});
const hillWork = (limited: boolean) => ({ sessions: [{ templateId: 'tpl_hill_intervals', how: 'Zo.', ...(limited ? { limited } : {}) }] });
const SPOTS = [
  spot('ver', 90, ['bergop', 'lange tocht'], { station: { name: 'Nergens Centraal', km: 2 } }),
  spot('dichtbij', 5, ['heuvelintervallen'], hillWork(true)),
  spot('heuvel', 12, ['heuvelintervallen', 'trap'], hillWork(false)),
  spot('baan', 20, ['vlak']),
];

describe('training spots', () => {
  it('straight-line distance: a tenth of a degree north is 11.1 km', () => {
    expect(straightKm(home, { lat: 52.1, lon: 6 })).toBeCloseTo(11.1, 1);
  });

  it('suggests walking, cycling or the car by distance, with the train where there is a station', () => {
    expect(travelAdvice(home, spot('x', 0.5, ['vlak'])).mode).toBe('lopen');
    expect(travelAdvice(home, SPOTS[1]).mode).toBe('fiets');
    const far = travelAdvice(home, SPOTS[0]);
    expect(far.mode).toBe('auto');
    expect(far.text).toMatch(/trein naar Nergens Centraal/);
  });

  it('sorts by distance from home and by name without one, and filters by what you want to train', () => {
    expect(spotsByDistance(SPOTS, home).map((s) => s.id)).toEqual(['dichtbij', 'heuvel', 'baan', 'ver']);
    expect(spotsByDistance(SPOTS, undefined).map((s) => s.id)).toEqual(['baan', 'dichtbij', 'heuvel', 'ver']);
    expect(spotsByDistance(SPOTS, home, 'trap').map((s) => s.id)).toEqual(['heuvel']);
  });

  it('every training that a use stands for exists in the catalogue', () => {
    const ids = new Set(buildDefaultProgramData().templates.map((t) => t.id));
    const uses: Record<SpotUse, true> = { bergop: true, bergaf: true, trap: true, rugzak: true, heuvelintervallen: true, 'lange tocht': true, vlak: true, duurloop: true };
    const all = spot('alles', 1, Object.keys(uses) as SpotUse[]);
    for (const id of spotTrainings(all)) expect(ids.has(id), id).toBe(true);
    for (const f of TRAINING_FILTERS) expect(spotsForTraining([all], home, f), f.label).toHaveLength(1);
  });

  it('hill intervals: a spot that only fits limited comes after the good ones, also when it is nearer', () => {
    expect(spotsForTraining(SPOTS, home, filterForTraining('tpl_hill_intervals')).map((s) => s.id)).toEqual(['heuvel', 'dichtbij']);
  });

  it('the test run goes to a flat place, never to a hill', () => {
    expect(spotsForTraining(SPOTS, home, filterForTraining('tpl_test_run')).map((s) => s.id)).toEqual(['baan']);
  });
});
