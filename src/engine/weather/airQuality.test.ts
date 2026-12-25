import { describe, expect, it } from 'vitest';
import { airQualityNote } from './airQuality';
import { airQualityUrl, mapAirQuality, type AirQualityHour } from '../../integrations/openMeteo';

const today = '2026-07-10';
const hour = (h: number, v: Omit<AirQualityHour, 'time'>): AirQualityHour => ({ time: `${today}T${String(h).padStart(2, '0')}:00`, ...v });

describe('air quality on a hard training', () => {
  it('says nothing with ordinary air or without numbers', () => {
    expect(airQualityNote([hour(18, { aqi: 35, ozone: 90 })], today, 18, 60, today)).toBeUndefined();
    expect(airQualityNote([], today, 18, 60, today)).toBeUndefined();
  });

  it('a lot of ozone in the hours of the training gives the advice to go in the morning', () => {
    const note = airQualityNote([hour(15, { aqi: 72, ozone: 160 }), hour(16, { aqi: 66, ozone: 150 })], today, 15, 75, today)!;
    expect(note.cause).toBe('ozon');
    expect(note.text).toBe("Veel ozon vanmiddag. Liever 's ochtends, of vandaag rustig.");
  });

  it('with a training in the morning no advice to go in the morning, only take it easy', () => {
    expect(airQualityNote([hour(9, { aqi: 64, ozone: 140 })], today, 9, 60, today)?.text).toBe('Veel ozon vanochtend. Doe vandaag liever rustig.');
    expect(airQualityNote([{ time: '2026-07-12T07:00', aqi: 64, ozone: 140 }], '2026-07-12', 7, 60, today)?.text).toBe('Veel ozon op dat uur. Doe die dag liever rustig.');
  });

  it('particulates and other bad air say can help', () => {
    expect(airQualityNote([hour(19, { aqi: 65, ozone: 40, pm25: 38 })], today, 19, 45, today)?.text).toBe('Veel fijnstof in de lucht vanavond. Een rustige training of binnen kan helpen.');
    expect(airQualityNote([hour(8, { aqi: 61 })], '2026-07-11', 8, 45, today)).toBeUndefined();
    expect(airQualityNote([{ time: '2026-07-11T08:00', aqi: 61 }], '2026-07-11', 8, 45, today)?.text).toBe('Slechte luchtkwaliteit op dat uur. Een rustige training of binnen kan helpen.');
  });

  it('asks for the index, ozone and particulates at the rounded spot and reads them per hour', () => {
    const url = airQualityUrl({ name: 'Ergens', lat: 52.1234, lon: 5.1678 });
    expect(url).toContain('air-quality-api.open-meteo.com');
    expect(url).toContain('latitude=52.12&longitude=5.17');
    expect(url).toContain('hourly=european_aqi,ozone,pm2_5');
    const f = mapAirQuality({ hourly: { time: ['2026-07-10T15:00', 'rommel'], european_aqi: [72, 10], ozone: [160, 1], pm2_5: [null, 1] } }, { name: 'Ergens', lat: 52.1, lon: 5.1 }, '2026-07-10T08:00:00.000Z');
    expect(f.hours).toEqual([{ time: '2026-07-10T15:00', aqi: 72, ozone: 160 }]);
    expect(() => mapAirQuality({}, { name: 'Ergens', lat: 52.1, lon: 5.1 }, '')).toThrow();
  });
});
