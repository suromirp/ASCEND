import { describe, expect, it } from 'vitest';

import { makeForecast } from '../../test/fixtures/weatherFixture';
import { readWeatherPageLink, weatherCardMinutes, weatherPageLink, weatherPageNote, weatherPageView, weatherRefreshOutcome } from './weatherPageLink';

// Made-up place.
const PLACE = { name: 'Verwegdal', lat: 50.72, lon: 4.1 };
const TODAY = '2026-11-13';

describe('weatherPageLink: what the Briefing passes on to the page Weer', () => {
  it('a chosen place goes along with the training and the day', () => {
    expect(weatherPageLink(PLACE, 'tpl-run', TODAY)).toEqual({ weatherPlace: { place: PLACE, templateId: 'tpl-run', date: TODAY } });
  });
  it('no place chosen: the training and the day still go along, so the page shows this training with the weather of home', () => {
    expect(weatherPageLink(undefined, 'tpl-run', TODAY)).toEqual({ weatherPlace: { templateId: 'tpl-run', date: TODAY } });
    expect(readWeatherPageLink(weatherPageLink(undefined, 'tpl-run', TODAY, 45), TODAY)).toEqual({ templateId: 'tpl-run', date: TODAY, minutes: 45 });
  });
  it('there and back: the page reads exactly what the Briefing passed along', () => {
    expect(readWeatherPageLink(weatherPageLink(PLACE, 'tpl-run', TODAY), TODAY)).toEqual({ place: PLACE, templateId: 'tpl-run', date: TODAY });
  });
});

describe('readWeatherPageLink: an unknown or broken place is home, without an error', () => {
  const link = (over: Record<string, unknown>) => ({ weatherPlace: { place: PLACE, templateId: 'tpl-run', date: TODAY, ...over } });
  it('nothing, something else or an empty shape: home', () => {
    for (const raw of [undefined, null, 'weer', 7, [], {}, { weatherPlace: null }, { weatherPlace: 'Verwegdal' }, { weatherPlace: {} }]) {
      expect(readWeatherPageLink(raw, TODAY)).toBeUndefined();
    }
  });
  it('a place without usable coordinates: home', () => {
    expect(readWeatherPageLink(link({ place: { name: 'Kapot', lat: Number.NaN, lon: 4 } }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ place: { name: 'Buiten de aarde', lat: 95, lon: 4 } }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ place: { name: 'Tekst', lat: '50', lon: '4' } }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ place: null }), TODAY)).toBeUndefined();
  });
  it('no training or no valid day: home', () => {
    expect(readWeatherPageLink(link({ templateId: '' }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ templateId: 4 }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ date: 'morgen' }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ date: undefined }), TODAY)).toBeUndefined();
  });
  it('a training of yesterday (an old step in the history): home; today and tomorrow count', () => {
    expect(readWeatherPageLink(link({ date: '2026-11-12' }), TODAY)).toBeUndefined();
    expect(readWeatherPageLink(link({ date: TODAY }), TODAY)).toBeDefined();
    expect(readWeatherPageLink(link({ date: '2026-11-14' }), TODAY)).toBeDefined();
  });
  it('a name that is not text becomes a place without a name; the coordinates go to two decimals', () => {
    expect(readWeatherPageLink(link({ place: { name: 12, lat: 50.87654, lon: 4.12345 } }), TODAY)?.place).toEqual({ name: '', lat: 50.88, lon: 4.12 });
    expect(readWeatherPageLink(link({ place: { name: '  Verwegdal ', lat: 50.72, lon: 4.1 } }), TODAY)?.place?.name).toBe('Verwegdal');
  });
});

describe('weatherPageView: which forecast the card reads and what goes with it', () => {
  const home = makeForecast(TODAY);
  const there = { ...makeForecast(TODAY), place: PLACE };
  const link = { place: PLACE, templateId: 'tpl-run', date: TODAY };

  it('no place: the weather of home, without a line', () => {
    expect(weatherPageView(undefined, undefined, home)).toEqual({ forecast: home, loading: false });
  });
  it('a training without a place: the same as home', () => {
    expect(weatherPageView({ templateId: 'tpl-run', date: TODAY }, undefined, home)).toEqual({ forecast: home, loading: false });
  });
  it('the place is still loading: no numbers of home, but a line', () => {
    const v = weatherPageView(link, { status: 'loading' }, home);
    expect(v).toEqual({ forecast: undefined, loading: true, note: weatherPageNote.loading('Verwegdal') });
    expect(weatherPageView(link, undefined, home).loading).toBe(true);
  });
  it('succeeded: the forecast of the place, with the place by name', () => {
    const v = weatherPageView(link, { status: 'ok', forecast: there }, home);
    expect(v.forecast).toBe(there);
    expect(v.note).toBe('Weer in Verwegdal, de plek uit je Briefing.');
    expect(v.place).toBe(true);
  });
  it('failed: the weather of home with an honest line', () => {
    const v = weatherPageView(link, { status: 'failed' }, home);
    expect(v.forecast).toBe(home);
    expect(v.note).toBe('Weer in Verwegdal laadde niet. Dit is het weer van thuis.');
    expect(v.place).toBeUndefined();
  });
  it('failed and no weather of home either: only the fact', () => {
    expect(weatherPageView(link, { status: 'failed' }, undefined)).toEqual({ forecast: undefined, loading: false, note: 'Weer in Verwegdal laadde niet.' });
  });
  it('a place without a name is called your place', () => {
    const nameless = { ...link, place: { ...PLACE, name: '' } };
    expect(weatherPageView(nameless, { status: 'ok', forecast: there }, home).note).toBe('Weer op je plek uit de Briefing.');
    expect(weatherPageView(nameless, { status: 'loading' }, home).note).toBe('Weer op je plek wordt opgehaald.');
    expect(weatherPageView(nameless, { status: 'failed' }, home).note).toBe('Weer op je plek laadde niet. Dit is het weer van thuis.');
  });
  it('no thought dashes in the texts', () => {
    const all = [weatherPageNote.loading('X'), weatherPageNote.shown('X'), weatherPageNote.failed('X', true), weatherPageNote.failed('', false)].join(' ');
    expect(all).not.toMatch(/[–—]/);
  });
});

describe('the duration: the page calculates with the same minutes as the row Weer', () => {
  it('the duration of the Briefing goes there and back along', () => {
    expect(readWeatherPageLink(weatherPageLink(PLACE, 'tpl-run', TODAY, 45), TODAY)?.minutes).toBe(45);
  });
  it('a duration that cannot be a training does not go along and is not read', () => {
    for (const bad of [0, -5, 12.5, 24 * 60 + 1, Number.NaN]) expect(weatherPageLink(PLACE, 'tpl-run', TODAY, bad).weatherPlace.minutes).toBeUndefined();
    const raw = { weatherPlace: { place: PLACE, templateId: 'tpl-run', date: TODAY, minutes: '45' } };
    expect(readWeatherPageLink(raw, TODAY)).toEqual({ place: PLACE, templateId: 'tpl-run', date: TODAY });
  });
  it('order: the Briefing, then the adjusted duration of the planned training, then the full duration', () => {
    const link = { place: PLACE, templateId: 'tpl-run', date: TODAY };
    expect(weatherCardMinutes({ ...link, minutes: 40 }, 90, 60)).toBe(40);
    expect(weatherCardMinutes(link, 90, 60)).toBe(90);
    expect(weatherCardMinutes(undefined, 90, 60)).toBe(90);
    expect(weatherCardMinutes(undefined, undefined, 60)).toBe(60);
    expect(weatherCardMinutes(undefined, 0, 60)).toBe(60);
  });
});

describe('weatherRefreshOutcome: Nu verversen names home and the place', () => {
  it('without a place: as always', () => {
    expect(weatherRefreshOutcome(undefined, false, undefined)).toEqual({ tone: 'ok', text: 'Het weer is bijgewerkt.' });
    expect(weatherRefreshOutcome(undefined, false, 'Geen verbinding.')).toEqual({ tone: 'error', text: 'Geen verbinding.' });
  });
  it('with a place: both succeeded, or the fact of what failed first', () => {
    expect(weatherRefreshOutcome('Verwegdal', true, undefined).text).toBe('Het weer is bijgewerkt, thuis en in Verwegdal.');
    expect(weatherRefreshOutcome('', true, undefined).text).toBe('Het weer is bijgewerkt, thuis en op je plek.');
    expect(weatherRefreshOutcome('Verwegdal', false, undefined)).toEqual({ tone: 'error', text: 'Weer in Verwegdal laadde niet. Het weer van thuis is bijgewerkt.' });
    expect(weatherRefreshOutcome('Verwegdal', false, 'Geen verbinding.').text).toBe('Weer in Verwegdal laadde niet. Geen verbinding.');
    expect(weatherRefreshOutcome('Verwegdal', true, 'Geen verbinding.').tone).toBe('error');
  });
});
