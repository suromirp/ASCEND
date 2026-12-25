import { describe, expect, it } from 'vitest';
import { watchSheet, WATCH_SHEET_TEXT, type WatchSheetInput } from './watchSheet';
import { resolveWatchModel } from './watchFields';

const model = resolveWatchModel(undefined);
const longRun = { id: 'tpl_long_run', type: 'cardio' as const, roles: undefined };
const garmin = { sport: 'Hardlopen', lines: ['Warming-up · 10:00 · doel: hartslag zone 2', 'Herhaal 4×', '   Hard · 3:00 · doel: inspanning hard (RPE 8-9)', '   Rustig · 2:00 · doel: hartslag zone 1', 'Cooling-down · 10:00 · doel: hartslag zone 1'] };

function input(over: Partial<WatchSheetInput> = {}): WatchSheetInput {
  return { template: longRun, garmin, status: 'sent', showStatus: true, fieldsShown: true, model, store: undefined, hasZonesNote: false, brand: 'garmin', ...over };
}

describe('with an Apple Watch', () => {
  const apple = (over: Partial<WatchSheetInput> = {}) => watchSheet(input({ brand: 'apple', hasZonesNote: true, ...over }));
  it('only the way through intervals.icu is left', () => {
    expect(apple()).toMatchObject({ hasWatchSheet: true, rowSub: 'Workout', fields: undefined, zones: undefined });
    expect(apple().workout.parts.map((p) => p.kind)).toEqual(['status']);
    expect(apple({ status: 'unlinked' }).workout.parts.map((p) => p.kind)).toEqual(['unlinked']);
  });
  it('no empty sheet when there is nothing to say', () => {
    expect(apple({ showStatus: false }).hasWatchSheet).toBe(false);
    expect(apple({ status: 'none' }).hasWatchSheet).toBe(false);
  });
});

describe('watchSheet', () => {
  it('a run with a connection: first the state, then building it yourself, then the data fields as text', () => {
    const view = watchSheet(input());
    expect(view.hasWatchSheet).toBe(true);
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['status', 'manual']);
    const manual = view.workout.parts[1];
    expect(manual).toMatchObject({ title: WATCH_SHEET_TEXT.manual, sub: 'Hardlopen, 4 stappen' });
    expect(view.fields?.state).toBe('ready');
    expect(view.fields?.title).toBe('Datavelden · Lange duurloop');
    expect(view.fields?.lines[0]).toMatch(/^Pagina 1: /);
    expect(view.fields?.lines.every((l, i) => l.startsWith(`Pagina ${i + 1}: `))).toBe(true);
    expect(view.fields?.why).toBeTruthy();
    expect(view.fields?.to).toBe('/horloge/datavelden?soort=longRun');
    expect(view.fields?.ownVersionLine).toBeUndefined();
  });

  it('sending failed or not sent yet: the state stays at the top, there is Opnieuw or Nu versturen', () => {
    for (const status of ['failed', 'stale', 'pending', 'later'] as const) {
      expect(watchSheet(input({ status })).workout.parts[0].kind).toBe('status');
    }
  });

  // intervals.icu always stands on top, also without a link.
  it('no connection with intervals.icu: first the sentence and Vanzelf laten sturen, then building it yourself', () => {
    const view = watchSheet(input({ status: 'unlinked' }));
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['unlinked', 'manual']);
    expect(view.workout.parts[0]).toMatchObject({ text: WATCH_SHEET_TEXT.notLinked, rowTitle: WATCH_SHEET_TEXT.linkRow, to: '/koppelen/horloge' });
  });

  it('a loose training (no state): only building it yourself and the data fields', () => {
    const view = watchSheet(input({ status: undefined }));
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['manual']);
    expect(view.hasWatchSheet).toBe(true);
  });

  it('Laten zien of het gelukt is off: no state and no question to connect', () => {
    expect(watchSheet(input({ showStatus: false })).workout.parts.map((p) => p.kind)).toEqual(['manual']);
    expect(watchSheet(input({ status: 'unlinked', showStatus: false })).workout.parts.map((p) => p.kind)).toEqual(['manual']);
  });

  it('the setting Datavelden off: the group drops out, the sheet stays for the workout', () => {
    const view = watchSheet(input({ fieldsShown: false }));
    expect(view.fields).toBeUndefined();
    expect(view.hasWatchSheet).toBe(true);
  });

  it('a kind without advice (cycling): the sentence without advice and the row opens on Zone 2', () => {
    const bike = { id: 'tpl_bike_easy', type: 'cardio' as const, roles: undefined };
    const view = watchSheet(input({ template: bike }));
    expect(view.hasWatchSheet).toBe(true);
    expect(view.fields).toMatchObject({ state: 'noAdvice', noAdviceText: WATCH_SHEET_TEXT.noAdvice, to: '/horloge/datavelden', lines: [] });
  });

  it('an own version: the line added, the lines stay the advice', () => {
    const plain = watchSheet(input());
    const store = { longRun: { v2: { pages: [['heartRate', 'timer']] } } };
    const view = watchSheet(input({ store }));
    expect(view.fields?.ownVersionLine).toBe(WATCH_SHEET_TEXT.ownVersion);
    expect(view.fields?.lines).toEqual(plain.fields?.lines);
    // A broken stored value does not count as an own version.
    expect(watchSheet(input({ store: { longRun: { v2: 'kapot' } } })).fields?.ownVersionLine).toBeUndefined();
  });

  it('strength: no workout and no advice, so no sheet and no button Horloge', () => {
    const strength = { id: 'tpl_upper_a', type: 'strength' as const, roles: undefined };
    const view = watchSheet(input({ template: strength, garmin: undefined, status: 'none', hasZonesNote: true }));
    expect(view.hasWatchSheet).toBe(false);
    expect(view.workout.emptyText).toBe(WATCH_SHEET_TEXT.noWorkout);
    expect(view.fields).toBeUndefined();
    expect(view.zones).toBeUndefined();
  });

  it('a trek without a workout but with advice: a sheet, the workout says it does not go to the watch', () => {
    const hike = { id: 'tpl_mountain_hike', type: 'hiking' as const, roles: undefined };
    const view = watchSheet(input({ template: hike, garmin: undefined, status: 'none' }));
    expect(view.hasWatchSheet).toBe(true);
    expect(view.workout).toEqual({ parts: [], emptyText: WATCH_SHEET_TEXT.noWorkout });
    expect(view.fields?.state).toBe('ready');
  });

  it('without a workout, with Datavelden off: no sheet', () => {
    const hike = { id: 'tpl_mountain_hike', type: 'hiking' as const, roles: undefined };
    expect(watchSheet(input({ template: hike, garmin: undefined, status: 'none', fieldsShown: false })).hasWatchSheet).toBe(false);
  });

  it('the row Je horloge instellen only if the guide has that remark', () => {
    expect(watchSheet(input()).zones).toBeUndefined();
    expect(watchSheet(input({ hasZonesNote: true })).zones).toEqual({ title: WATCH_SHEET_TEXT.zones, to: '/koppelen/horloge', section: 'horloge-instellen' });
  });

  it('a race does get a sheet: the workout goes on your watch, the data fields without advice', () => {
    const race = { id: 'tpl_race', type: 'cardio' as const, roles: ['race' as const] };
    const view = watchSheet(input({ template: race, garmin: { sport: 'Hardlopen', lines: ['Hardlopen · 60:00 · doel: inspanning hard (RPE 8-9)'] } }));
    expect(view.hasWatchSheet).toBe(true);
    expect(view.workout.parts.map((p) => p.kind)).toEqual(['status', 'manual']);
    expect(view.fields?.state).toBe('noAdvice');
  });

  it('the line under the row Je horloge: the state if there is one, otherwise Workout en datavelden', () => {
    expect(watchSheet(input({ statusText: 'Verstuurd naar je horloge om 07:12' })).rowSub).toBe('Verstuurd naar je horloge om 07:12');
    expect(watchSheet(input({ status: 'unlinked', statusText: 'Naar je horloge sturen?' })).rowSub).toBe(WATCH_SHEET_TEXT.rowSub);
    expect(watchSheet(input({ showStatus: false, statusText: 'Verstuurd naar je horloge om 07:12' })).rowSub).toBe(WATCH_SHEET_TEXT.rowSub);
    expect(watchSheet(input({ status: undefined })).rowSub).toBe(WATCH_SHEET_TEXT.rowSub);
  });

  it('no dashes in the texts', () => {
    expect(Object.values(WATCH_SHEET_TEXT).join(' ')).not.toMatch(/[\u2013\u2014]/);
  });
});
