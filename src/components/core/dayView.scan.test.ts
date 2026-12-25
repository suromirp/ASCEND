import { describe, expect, it } from 'vitest';

// What is on a day comes from one place, `weekPlan`. No screen that shows a day picks its own rows (by comparing the date with today
// or with a day), and the filter for what is not a row (a rest day given up, what a period dropped) is only in `hiddenFromDay`.
const SOURCES = {
  ...import.meta.glob<string>('../../pages/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../today/yourDay/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../today/useToday*.ts', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../weather/DayWeatherStrip.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../week/WeekPlanner.tsx', { query: '?raw', import: 'default', eager: true }),
};
const OWN_DAY = /\.(filter|find)\(\(?\w+\)?\s*=>[^\n]*\.scheduledDate === (today|date)\b/;
const OWN_HIDDEN = /leave\?\.role === 'dropped'/;

describe('a day from the day view', () => {
  const files = Object.entries(SOURCES).filter(([path]) => !path.endsWith('.test.ts') && !path.endsWith('.test.tsx'));

  it('finds the files', () => {
    expect(files.some(([p]) => p.endsWith('Today.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('useTodayActions.ts'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('WeekStrip.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('WeekPlanner.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('yourDay/DayRow.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('DayWeatherStrip.tsx'))).toBe(true);
  });

  it('no own filter on the day', () => {
    const own = files.filter(([, src]) => OWN_DAY.test(src)).map(([p]) => p);
    expect(own).toEqual([]);
  });

  it('no own copy of what is not a row', () => {
    const own = files.filter(([, src]) => OWN_HIDDEN.test(src)).map(([p]) => p);
    expect(own).toEqual([]);
  });
});
