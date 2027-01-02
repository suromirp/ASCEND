import { describe, expect, it } from 'vitest';
import { choiceFor, cleanChoices, eveningPlaceTarget, restoredStart, startAgain, withChoice, type StartPlaceChoice } from './startPlaceChoice';

// Made-up places.
const TODAY = '2026-11-15';
const TOMORROW = '2026-11-16';
const FAR: StartPlaceChoice = { date: TOMORROW, name: 'Verwegdal', lat: 50.72, lon: 4.1, placeId: 'pl-1' };
const HOME = { lat: 50.01, lon: 4.01 };

describe('cleanChoices', () => {
  it('broken or odd drops out, the good stays', () => {
    expect(cleanChoices(null)).toEqual({});
    expect(cleanChoices([])).toEqual({});
    expect(cleanChoices({ a: FAR, b: { date: 'morgen', name: 'x', lat: 1, lon: 1 }, c: { ...FAR, lat: 95 }, d: 'x' })).toEqual({ a: FAR });
  });
  it('a hit goes along if it is right', () => {
    const found = { name: 'Verwegdal', lat: 50.72, lon: 4.1, region: 'Ergens' };
    expect(cleanChoices({ a: { ...FAR, placeId: undefined, found } }).a?.found).toEqual(found);
    expect(cleanChoices({ a: { ...FAR, found: { name: 3 } } }).a?.found).toBeUndefined();
  });
});

describe('choiceFor and withChoice', () => {
  it('applies only to that training on that day, until the day is over', () => {
    const map = { s1: FAR };
    expect(choiceFor(map, 's1', TOMORROW, TODAY)).toEqual(FAR);
    expect(choiceFor(map, 's2', TOMORROW, TODAY)).toBeUndefined();
    expect(choiceFor(map, undefined, TOMORROW, TODAY)).toBeUndefined();
    expect(choiceFor(map, 's1', '2026-11-17', TODAY)).toBeUndefined();
    expect(choiceFor(map, 's1', TOMORROW, '2026-11-17')).toBeUndefined();
  });
  it('setting, clearing and cleaning up old days', () => {
    const old = { ...FAR, date: '2026-11-01' };
    const next = withChoice({ old }, 's1', FAR, TODAY);
    expect(next).toEqual({ s1: FAR });
    expect(withChoice(next, 's1', undefined, TODAY)).toEqual({});
  });
});

describe('restoredStart', () => {
  const places = [{ id: 'pl-1', name: 'Verwegdal nieuw', lat: 50.72, lon: 4.1 }];
  it('a saved place comes back with its current name; a cleared one does not', () => {
    expect(restoredStart(FAR, places)).toEqual({ placeId: 'pl-1', name: 'Verwegdal nieuw', point: { lat: 50.72, lon: 4.1 } });
    expect(restoredStart(FAR, [])).toBeUndefined();
    expect(restoredStart(FAR, undefined)).toBeUndefined();
    expect(restoredStart(FAR, [{ ...places[0], home: true }])).toBeUndefined();
  });
  it('a searched place comes back with its hit', () => {
    const found = { name: 'Verwegdal', lat: 50.72, lon: 4.1 };
    expect(restoredStart({ ...FAR, placeId: undefined, found }, undefined)).toEqual({ name: 'Verwegdal', point: { lat: 50.72, lon: 4.1 }, found });
  });
});

it('Thuis chosen for one training comes back as Thuis, wherever that lies now', () => {
  const choice = { ...FAR, placeId: 'place_home' };
  expect(startAgain(choice, [{ id: 'place_home', name: 'Thuis', lat: 50, lon: 4, home: true }])).toBe('home');
  // A place you kept first and made Thuis later has an id of its own.
  expect(startAgain(choice, [{ id: 'pl-9', name: 'Thuis', lat: 50, lon: 4, home: true }])).toBe('home');
  expect(startAgain(FAR, [{ id: 'pl-1', name: 'Verwegdal', lat: 50.72, lon: 4.1 }, { id: 'place_home', name: 'Thuis', lat: 50, lon: 4, home: true }])).toMatchObject({ placeId: 'pl-1' });
  expect(startAgain(choice, [])).toBeUndefined();
  expect(startAgain(choice, undefined)).toBeUndefined();
});

describe('eveningPlaceTarget', () => {
  const base = { placeWeatherOn: true, rememberOn: true, routeOn: true, sessions: [{ id: 's1', date: TOMORROW, routeShown: true }], choices: { s1: FAR }, today: TODAY, home: HOME, places: [{ id: 'pl-1', name: 'Verwegdal', lat: 50.72, lon: 4.1 }] };
  it('a far place for tomorrow: the weather there, to two decimals', () => {
    expect(eveningPlaceTarget(base)).toEqual({ sessionId: 's1', target: { name: 'Verwegdal', lat: 50.72, lon: 4.1 } });
  });
  it('a setting off, no route or a place nearby: no place', () => {
    expect(eveningPlaceTarget({ ...base, placeWeatherOn: false })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, rememberOn: false })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, routeOn: false })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, sessions: [{ id: 's1', date: TOMORROW, routeShown: false }] })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, choices: { s1: { ...FAR, lat: 50.02 } }, places: [{ id: 'pl-1', name: 'Dichtbij', lat: 50.02, lon: 4.1 }] })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, places: [] })).toBeUndefined();
    expect(eveningPlaceTarget({ ...base, choices: undefined })).toBeUndefined();
  });
});
