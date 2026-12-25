// The weather in English: other words, the same verdicts, clothes and proposals.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WeatherHour } from '../../models/weather';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { loadInDutch, loadInEnglish } from '../../test/english';

const load = async () => ({
  ...(await import('./weather')),
  ...(await import('./clothing')),
  ...(await import('./clothingFeedback')),
  ...(await import('./dayWeather')),
  ...(await import('./placeWeather')),
  ...(await import('../today/bestMoment')),
  ...(await import('../today/adviceEngine')),
  ...(await import('../../data/defaultProgram')),
  ...(await import('../../text/weather')),
});
type App = Awaited<ReturnType<typeof load>>;

async function inBoth<T>(look: (app: App) => T): Promise<[dutch: T, english: T]> {
  let seed = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  const dutch = look(await loadInDutch(load));
  seed = 1;
  return [dutch, look(await loadInEnglish(load))];
}

const DAY = '2026-10-21';
const NOW = new Date(`${DAY}T06:30:00`);
const WEATHERS: Partial<WeatherHour>[] = [
  {},
  { code: 95 },
  { code: 66, tempC: -1, feelsC: -4 },
  { code: 75, tempC: -3, feelsC: -8 },
  { code: 73, tempC: 0, feelsC: -6 },
  { windKmh: 70, gustKmh: 95 },
  { windKmh: 45, gustKmh: 66 },
  { precipMm: 5, code: 65 },
  { precipMm: 0.8, code: 61 },
  { precipProb: 60 },
  { code: 45 },
  { tempC: 33, feelsC: 35, uvIndex: 8 },
  { tempC: 27, feelsC: 28, uvIndex: 4 },
  { tempC: -14, feelsC: -18 },
];

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the weather in both languages', () => {
  it('has the same verdict, reasons, clothes and best moment, in other words', async () => {
    const [dutch, english] = await inBoth((app) => {
      const { templates } = app.buildDefaultProgramData();
      return templates.filter(app.isWeatherSensitive).flatMap((template) => WEATHERS.map((hour) => {
        const forecast = makeForecast(DAY, (_date, h) => (h >= 17 ? hour : undefined));
        const asked = { forecast, template, logs: [], date: DAY, durationMinutes: 100, now: NOW };
        const w = app.weatherForTraining(asked);
        const best = app.bestMomentForTraining(asked);
        const clothes = app.clothingForTraining(asked);
        return {
          rules: { verdict: w?.verdict, reasons: w?.reasons, feels: w?.feelsC, best: best?.startMinutes, lines: clothes?.lines.length, pack: !!clothes?.packLine, dark: clothes?.darkShown, sun: clothes?.sunscreenShown },
          words: [w && app.verdictLine(w), w?.line, best?.text, ...(clothes?.lines ?? []), clothes?.packLine].filter((t): t is string => !!t),
        };
      }));
    });
    expect(new Set(dutch.flatMap((d) => d.rules.reasons ?? [])).size).toBe(13);
    expect(english.map((e) => e.rules)).toEqual(dutch.map((d) => d.rules));
    expect(dutch.some((d) => d.rules.best !== undefined)).toBe(true);
    for (const text of english.flatMap((e) => e.words)) expect(text).not.toMatch(/\b(en|de|het|een|graden|met|vanaf|tot|jack|broek|regen|wind,|mee|geen)\b/i);
  });

  it('gives the proposal to move a training word for word, because it is stored', async () => {
    const [dutch, english] = await inBoth((app) => {
      vi.useFakeTimers({ toFake: ['Date'], now: NOW });
      const { templates, program, plannedSessions } = app.buildDefaultProgramData();
      const isOutdoor = (id: string) => templates.some((t) => t.id === id && app.isWeatherSensitive(t));
      const date = plannedSessions.filter((s) => s.scheduledDate >= DAY && isOutdoor(s.templateId)).map((s) => s.scheduledDate).sort()[0];
      const forecast = makeForecast(date, (d) => (d === date ? { code: 95, precipMm: 5 } : undefined));
      const advice = app.computeAdvice({
        logs: [], plannedSessions, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: date,
        weather: { forecast, now: new Date(`${date}T06:30:00`) },
      });
      return advice.filter((a) => a.ruleId === 'WEATHER-SWAP');
    });
    expect(dutch[0]?.title).toMatch(/onweer en zware regen/);
    expect(english).toEqual(dutch);
  });

  it('says it in English on the screen, and keeps the notification in Dutch', async () => {
    const app = await loadInEnglish(load);
    const forecast = makeForecast(DAY, (_date, h) => (h >= 17 ? { precipMm: 1.5, code: 63, windKmh: 45, gustKmh: 66 } : undefined));
    const w = app.sessionWeather({ forecast, date: DAY, startHour: 18, durationMinutes: 60 })!;
    expect(app.verdictLine(w)).toBe('Take care: strong wind and rain');
    expect(w.line).toBe('14 degrees, light rain, strong wind, gusts up to 66 km/h, dark from 18:12, take a light');
    expect(app.weatherRuleRows().watch.find((r) => r.label === 'Rain')?.text).toBe('1 mm in total or 0.5 mm in an hour');
    expect(app.feedbackSentence({ running: 1 }, 'running', 'too_warm')).toBe('Noted. Lighter next time: now 1.5 degrees lighter.');
    expect(app.placeWeatherLine('', 'Dry')).toBe('At your location: dry');
    const day = app.summarizeDay(forecast.hours, DAY)!;
    expect(app.daySpanText(day.rain!, day)).toBe('from 17:00');
    expect(app.dayClothing(day)).toBe('Jumper or light jacket. Bring a rain jacket.');
    expect(app.noticeWeatherFor(forecast, DAY, new Date(forecast.fetchedAt))).toMatch(/^Bewolkt, 14°\. Regen vanaf 17 uur, 9 mm\. Weer van /);
  });

  it('has the words of the strip equal to those of the morning notification', async () => {
    const app = await loadInDutch(load);
    const said = (words: object) => JSON.stringify(words, (_key, value: unknown) => (typeof value === 'function' ? String((value as (...a: number[]) => string)(7, 9)) : value));
    expect(JSON.parse(said(app.weatherText.day))).toEqual(JSON.parse(said(app.NOTICE_WORDS)));
  });
});
