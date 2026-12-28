import { describe, expect, it } from 'vitest';
import { doneBetter } from './doneBetter';
import type { InsightLine } from '../../running/insight/insightModel';

const line = (over: Partial<InsightLine>): InsightLine => ({ topic: 'efficiency', text: 'De zin van het inzicht.', change: 6.2, seriesFormat: 'pace', series: [-493, -490, -487].map((value) => ({ label: '', value })), ...over }) as InsightLine;

describe('the tile Je wordt beter', () => {
  it('names the seconds, with the first and the last pace', () => {
    expect(doneBetter(line({}))).toEqual({
      headline: '6 seconden per km sneller', note: 'bij dezelfde hartslag als in je eerdere lopen',
      dots: { points: [[0, 0], [0.5, 0.5], [1, 1]], first: '8:13', last: '8:07', caption: 'tempo bij gelijke hartslag' },
    });
  });
  it('a climb is faster, or as fast with a calmer heart', () => {
    const series = [280, 285, 310].map((value) => ({ label: '', value }));
    expect(doneBetter(line({ topic: 'climb', change: 28, series, seriesFormat: 'metresPerHour' }))).toMatchObject({ headline: 'Je gaat sneller omhoog', note: 'De zin van het inzicht.', dots: { first: '280', last: '310' } });
    expect(doneBetter(line({ topic: 'climb', change: 3, series, seriesFormat: 'metresPerHour' }))?.headline).toBe('Je klimt met een lagere hartslag');
  });
  it('a long run whose heart rate rose less', () => {
    expect(doneBetter(line({ topic: 'drift', change: 3, series: [-6, -5.5, -2].map((value) => ({ label: '', value })), seriesFormat: 'percent' }))).toMatchObject({ headline: 'Je hartslag liep minder op', dots: { first: '6%', last: '2%' } });
  });
  it('draws no line with two points, and nothing without the insight', () => {
    expect(doneBetter(line({ series: line({}).series.slice(0, 2) }))?.dots).toBeUndefined();
    expect(doneBetter(undefined)).toBeUndefined();
  });
});
