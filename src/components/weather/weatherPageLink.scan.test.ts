import { describe, expect, it } from 'vitest';
import briefingMain from '../today/briefing/TrainingBriefing.tsx?raw';
import briefingMap from '../today/briefing/MapPlace.tsx?raw';
import todayCard from './WeatherTodayCard.tsx?raw';
import weatherPage from '../../pages/Weather.tsx?raw';

const briefingScreen = briefingMain + briefingMap;

// What travels is tested in engine/weather/weatherPageLink.test.ts; this only checks that the
// three screens use those functions.
describe('the place of the Briefing on the page Weer', () => {
  it('the row Weer passes the goal of the weather box along, not an own choice', () => {
    expect(briefingScreen).toContain("toPage('/weer', weatherPageLink(weatherTarget, template.id, date, minutes))");
  });
  it('the place travels in the step of the router, not in the address', () => {
    expect(briefingScreen).toContain('navigate(to, state === undefined ? undefined : { state })');
    expect(briefingScreen).not.toMatch(/\/weer\?/);
  });
  it('the page reads the step with the day of today and gives it to the card', () => {
    expect(weatherPage).toContain('readWeatherPageLink(useLocation().state, todayISO())');
    expect(weatherPage).toContain('<WeatherTodayCard link={briefingLink} refreshed={refreshed} />');
  });
  it('the card shows a training that no longer exists as home and only then fetches nothing', () => {
    expect(todayCard).toContain('const link = linked ? given : undefined;');
    expect(todayCard).toContain('weatherPageView(link, usePlaceWeather(link?.place, refreshed), weather.forecast)');
  });
  it('the line about the place is above the numbers, and during loading there are no numbers', () => {
    expect(todayCard).toMatch(/\{view\.note && <p role="status"[\s\S]*?\{view\.loading \? null : w \?/);
  });
});

// The card passes on whether the clothing advice already names sunscreen and how long the
// training is. Cap and sunglasses only here.
describe('UV on the page Weer', () => {
  it('passes on the sunburn of the clothing advice, the minutes and full', () => {
    expect(todayCard).toContain('sunscreenSaid: !!advice?.sunscreenShown,');
    expect(todayCard).toContain('minutes: durationMinutes,');
    expect(todayCard).toContain('full: true,');
  });
});
