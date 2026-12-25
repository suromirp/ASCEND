import { describe, expect, it } from 'vitest';
import { heatPace, heatRunKind } from './heatPace';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { mapForecast, forecastUrl } from '../../integrations/openMeteo';

describe('heat and dew point with the pace', () => {
  it('says nothing with ordinary running weather', () => {
    expect(heatPace({ feelsC: 15, dewPointC: 9, bad: [] })).toBeUndefined();
    expect(heatPace({ feelsC: 21.4, bad: [] })).toBeUndefined();
  });

  it('warm gives a band of 10 to 20 seconds and the advice to run by heart rate', () => {
    const h = heatPace({ feelsC: 24, dewPointC: 12, bad: [] })!;
    expect(h.level).toBe('warm');
    expect(h.text).toBe("Warm (voelt als 24 graden). Loop op hartslag: je tempo ligt dan zo'n 10 tot 20 seconden per km trager, en dat is goed.");
  });

  it('humid counts too if it does not feel that warm, and names the dew point', () => {
    const h = heatPace({ feelsC: 20, dewPointC: 17, bad: [] })!;
    expect(h.text.startsWith('Vochtig (voelt als 20 graden, dauwpunt 17).')).toBe(true);
  });

  it('only humid with a cool feel gives a smaller band', () => {
    const h = heatPace({ feelsC: 19, dewPointC: 17, bad: [] })!;
    expect([h.slowerFrom, h.slowerTo]).toEqual([5, 10]);
    expect(h.text).toContain('5 tot 10 seconden per km trager');
    expect(heatPace({ feelsC: 23, dewPointC: 17, bad: [] })?.slowerTo).toBe(20);
  });

  it('with repeats no pace band and no heart rate, but more rest', () => {
    const h = heatPace({ feelsC: 19, dewPointC: 17, bad: [] }, 'reps')!;
    expect(h.text).toBe('Vochtig (voelt als 19 graden, dauwpunt 17). Herhalingen voelen zwaarder: neem wat meer rust ertussen en drink vooraf.');
    expect(h.text).not.toMatch(/hartslag|seconden/);
    expect(heatPace({ feelsC: 15, dewPointC: 9, bad: [] }, 'reps')).toBeUndefined();
  });

  it('repeats are intervals, hills, sprints and fartlek; a test run or race not', () => {
    const byName = new Map(buildDefaultProgramData().templates.map((t) => [t.name, t]));
    for (const name of ['Heuvelintervallen', 'Intervallen', 'Fartlek']) expect(heatRunKind(byName.get(name)!), name).toBe('reps');
    for (const name of ['Testloop 5 km', 'Wedstrijd', 'Rustige duurloop', 'Lange duurloop']) expect(heatRunKind(byName.get(name)!), name).toBe('steady');
  });

  it('never says that your pace is lower (that reads as faster)', () => {
    for (const w of [{ feelsC: 24, dewPointC: 12 }, { feelsC: 19, dewPointC: 17 }, { feelsC: 29, dewPointC: 21 }]) {
      expect(heatPace({ ...w, bad: [] })!.text).not.toContain('lager');
    }
  });

  it('hot or muggy gives a wider band', () => {
    expect(heatPace({ feelsC: 29, dewPointC: 14, bad: [] })?.slowerTo).toBe(40);
    const muggy = heatPace({ feelsC: 25, dewPointC: 21, bad: [] })!;
    expect(muggy.level).toBe('heet');
    expect(muggy.text).toContain('Warm en vochtig (voelt als 25 graden, dauwpunt 21)');
  });

  it('the forecast asks for dew point and humidity and reads them per hour', () => {
    expect(forecastUrl({ name: 'Ergens', lat: 52.1, lon: 5.1 })).toContain('dew_point_2m,relative_humidity_2m');
    const f = mapForecast(
      {
        hourly: { time: ['2026-07-10T18:00'], temperature_2m: [26], apparent_temperature: [28], wind_speed_10m: [8], dew_point_2m: [19.4], relative_humidity_2m: [62] },
        daily: { time: ['2026-07-10'], sunrise: ['2026-07-10T05:30'], sunset: ['2026-07-10T21:55'] },
      },
      { name: 'Ergens', lat: 52.1, lon: 5.1 },
      '2026-07-10T08:00:00.000Z',
    );
    expect(f.hours[0].dewPointC).toBe(19.4);
    expect(f.hours[0].humidityPct).toBe(62);
  });
});
