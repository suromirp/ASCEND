// The clock is fixed to Europe/Amsterdam, because the texts show local times.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { makeForecast } from '../../test/fixtures/weatherFixture';
import { resolveWatchModel } from '../integrations/watchFields';
import { watchText } from '../../text/watch';
import { BRIEFING_TEXT, kmText } from './briefing/briefingText';
import {
  ZONE_FACT,
  briefing,
  briefingEntry,
  doTodayOpens,
  entryAction,
  footerNow,
  hasBriefing,
  missionButton,
  placeTransition,
} from './briefing/briefing';
import { briefingRowLine } from './briefing/briefingRows';
import type { BriefingInput } from './briefing/briefingModel';
import { resolveRouteSearch } from '../settings/routeSearchSetting';
import { drinkLine } from './eveningBefore';
import { fuelForTraining, fuelShortText } from '../running/fuelOnTheGo';
import { routeTarget, targetText } from '../route/routeTarget';
import { climbHikes } from '../../test/fixtures/climbLogs';
import { addDays } from '../../utils/dates';

const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;
const EASY = byId('tpl_easy_run');
const TEST = byId('tpl_test_run');
const RACE = byId('tpl_race');
const RUCK = byId('tpl_ruck_walk');
const LONG = byId('tpl_long_run');
const MOUNTAIN = byId('tpl_mountain_hike');

// A Wednesday at 08:00.
const TODAY = '2026-11-11';
const NOW = new Date(2026, 10, 11, 8, 0);
const plan = (templateId: string, date = TODAY, id = 'p1'): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: '2026-11-09', status: 'planned', order: 0,
});

function input(over: Partial<BriefingInput> = {}): BriefingInput {
  return {
    template: EASY,
    session: plan('tpl_easy_run'),
    date: TODAY,
    now: NOW,
    program: null,
    logs: [],
    routeOn: true,
    watchLink: { linked: true, autoTick: true, activities: true },
    watch: { showStatus: true, fieldsShown: true, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' },
    watchStatus: { kind: 'sent', sentAt: new Date(2026, 10, 11, 7, 18).toISOString() },
    forecast: makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8 })),
    weatherOn: true,
    clothingOn: true,
    fuelOn: true,
    ...over,
  };
}

const tile = (view: ReturnType<typeof briefing>, id: string) => view?.rows.find((t) => t.id === id);

describe('for which training', () => {
  it('a run and a walk outdoors, no strength and no rest', () => {
    expect(hasBriefing(EASY)).toBe(true);
    expect(hasBriefing(RUCK)).toBe(true);
    expect(hasBriefing(byId('tpl_upper_a'))).toBe(false);
    expect(briefing(input({ template: byId('tpl_upper_a') }))).toBeUndefined();
  });
});

describe('a run with a connected watch', () => {
  const view = briefing(input());
  it('your watch ticks off, the button sends the route to Garmin Connect', () => {
    expect(view?.state).toEqual({ kind: 'watch', line: BRIEFING_TEXT.watchTicks, manualLabel: 'Zelf invullen' });
    // Without a loop there is no bar; the back button closes.
    expect(view?.footer).toEqual({ kind: 'route', label: 'Route delen', fallback: { kind: 'none' } });
  });
  it('Buiten is chosen and in the place of the card is the route, which today searches on opening', () => {
    expect(view?.place).toBe('run_outdoor');
    const target = routeTarget({ template: EASY, date: TODAY });
    // Only the kilometres: the climb stands in the heart card.
    expect(view?.map).toEqual({ kind: 'route', target, line: kmText(target), search: 'open' });
    expect(targetText(target)).toBe(`35 minuten, ongeveer ${kmText(target)}`);
  });
  it('one list: watch, weather, before and after and places, except food for a short run, each with one short line', () => {
    expect(view?.rows.map((t) => t.id)).toEqual(['watch', 'weather', 'stretch', 'spots']);
    expect(tile(view, 'watch')?.line).toBe('Staat erop, 07:18. Afvinken gaat vanzelf.');
    expect(tile(view, 'weather')?.line).toMatch(/^9 graden, /);
    for (const t of view?.rows ?? []) expect(t.line).not.toMatch(/[\u2013\u2014]/);
  });
  it('tomorrow it also searches on opening, further away only after a tap', () => {
    expect(briefing(input({ date: '2026-11-12', session: plan('tpl_easy_run', '2026-11-12') }))?.map).toMatchObject({ search: 'open' });
    expect(briefing(input({ date: '2026-11-14', session: plan('tpl_easy_run', '2026-11-14') }))?.map).toMatchObject({ search: 'tap' });
  });
  it('a race is as long as its goal says, also on the Briefing', () => {
    const race = byId('tpl_race');
    const of = (over: Partial<BriefingInput>) => briefing(input({ template: race, session: plan('tpl_race'), ...over }))?.map;
    expect(of({ raceKm: 10 })).toMatchObject({ kind: 'route', target: { distanceKm: 10 } });
    const without = of({});
    expect(without?.kind === 'route' && without.target.distanceKm).not.toBe(10);
  });
  it('sending failed: the watch row gets an amber dot and the full text', () => {
    expect(tile(briefing(input({ watchStatus: { kind: 'failed', reason: 'geen verbinding' } })), 'watch')).toMatchObject({ line: 'Versturen lukte niet. Afvinken gaat vanzelf.', tone: 'warn' });
  });
});

describe('without a connection', () => {
  it('fill in yourself; with a loop the route to your watch stays the button, without a loop Gedaan', () => {
    const view = briefing(input({ watchLink: { linked: false, autoTick: true, activities: true }, watchStatus: { kind: 'unlinked' } }));
    expect(view?.state).toEqual({ kind: 'manual', reason: 'unlinked' });
    expect(view?.footer).toEqual({ kind: 'route', label: 'Route delen', fallback: { kind: 'manual', label: 'Gedaan' } });
    // The route stays: the map belongs to "Buiten", not to the connection.
    expect(view?.map.kind).toBe('route');
    expect(tile(view, 'watch')?.line).toBe('Workout zelf instellen');
    // The sheet of an Apple Watch has no steps to build by hand, so the row names what is there.
    const apple = input({ watchLink: { linked: false, autoTick: true, activities: true }, watchStatus: { kind: 'unlinked' } });
    expect(tile(briefing({ ...apple, watch: { ...apple.watch, brand: 'apple' } }), 'watch')?.line).toBe('Vanzelf laten sturen');
  });
  it('while the connection is being read: the safe side, fill in yourself', () => {
    expect(briefing(input({ watchLink: undefined }))?.state).toEqual({ kind: 'manual', reason: 'unknown' });
  });
  it('Vanzelf afvinken off, or no trainings from your watch: fill in yourself', () => {
    expect(briefing(input({ watchLink: { linked: true, autoTick: false, activities: true } }))?.state).toMatchObject({ reason: 'autoTickOff' });
    expect(briefing(input({ watchLink: { linked: true, autoTick: true, activities: false } }))?.state).toMatchObject({ reason: 'noActivities' });
  });
});

describe('a silent connection', () => {
  // Four days without activity of the watch while the user filled something in twice.
  const typed = (id: string, date: string): SessionLog => ({ id, templateId: 'tpl_easy_run', completedDate: date, type: 'cardio', variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog);
  const watchSource = {
    today: TODAY,
    linked: true,
    fetchedAt: new Date(2026, 10, 11, 7, 0).toISOString(),
    activitiesOn: true,
    morningsOn: false,
    activityDays: ['2026-11-06'],
    morningDays: [],
    logs: [typed('l1', '2026-11-08'), typed('l2', '2026-11-09')],
  };
  it('fill in yourself, with the sentence of the source watch', () => {
    const view = briefing(input({ watchSource }));
    expect(view?.state).toMatchObject({ kind: 'manual', reason: 'silent' });
    expect(view?.state.kind === 'manual' && view.state.line).toMatch(/^Sinds /);
    expect(view?.footer.kind === 'route' && view.footer.fallback.kind).toBe('manual');
  });
  it('only silent mornings: the watch still ticks off as usual', () => {
    const mornings = { ...watchSource, activitiesOn: false, morningsOn: true, morningDays: ['2026-11-06'], activityDays: [] };
    expect(briefing(input({ watchSource: mornings }))?.state.kind).toBe('watch');
  });
});

describe('loopband', () => {
  const view = briefing(input({ storedPlace: 'run_treadmill' }));
  it('no map and no search: what you set on the treadmill is in the line under the chips', () => {
    expect(view?.place).toBe('run_treadmill');
    expect(view?.map.kind).toBe('place');
    expect(view?.placeLine).toBe('Houd de helling laag en kies een snelheid waarbij je rustig loopt. Je kunt dan blijven praten.');
  });
  it('no weather and no route button; your watch still ticks off; no bottom bar', () => {
    expect(view?.rows.map((t) => t.id)).toEqual(['watch', 'stretch']);
    expect(view?.state.kind).toBe('watch');
    expect(view?.footer).toEqual({ kind: 'none' });
  });
  it('Buiten chosen again: the map is back', () => {
    expect(briefing(input({ storedPlace: 'run_outdoor' }))?.map.kind).toBe('route');
  });
});

describe('test run and race', () => {
  it('you fill in a test run yourself, also with a connected watch', () => {
    const view = briefing(input({ template: TEST, session: plan('tpl_test_run') }));
    expect(view?.state).toEqual({ kind: 'manual', reason: 'testOrRace', line: 'Een testloop vul je zelf in.' });
    expect(view?.footer.kind === 'route' && view.footer.fallback.kind).toBe('manual');
  });
  it('a race too', () => {
    expect(briefing(input({ template: RACE, session: plan('tpl_race') }))?.state).toMatchObject({ reason: 'testOrRace', line: 'Een wedstrijd vul je zelf in.' });
  });
});

describe('UV and elevation in the row Weer', () => {
  const sunny = (uvIndex: number, elevationM?: number) => ({ ...makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8, uvIndex })), ...(elevationM !== undefined ? { elevationM } : {}) });
  // An hour is long enough for sunburn in the clothing advice (45 minutes).
  const hour = { ...plan('tpl_easy_run'), plannedMinutes: 60 };
  const line = (over: Partial<BriefingInput>) => tile(briefing(input({ session: hour, ...over })), 'weather')?.line ?? '';
  // Only the number, with a fixed space (U+00A0): what to do and the altitude stand on the page "Weer".
  const NBSP = '\u00A0';
  it('UV from 3: only "UV 8" after the weather and the clothing, with a fixed space', () => {
    const l = line({ forecast: sunny(8.2) });
    expect(l.endsWith(`, UV${NBSP}8`)).toBe(true);
    expect(l).not.toMatch(/UV 8/);
  });
  it('no "smeer je in", no cap or sunglasses and no sunburn in the row', () => {
    for (const minutes of [30, 45, 90]) {
      const l = line({ forecast: sunny(8), session: { ...plan('tpl_easy_run'), plannedMinutes: minutes } });
      expect(l).not.toMatch(/smeer|pet|zonnebril|zonnebrand/i);
    }
  });
  it('never the elevation in the row, also not at a place at 1.250 m', () => {
    expect(line({ forecast: sunny(8, 1250), weatherPlace: { name: 'Bergdorp', state: 'shown' } })).not.toMatch(/ligt op|1\.250/);
    expect(line({ forecast: sunny(1, 1250) })).not.toMatch(/ligt op|UV/);
  });
  it('UV under 3: nothing added, the row as before', () => {
    expect(line({ forecast: sunny(2, 40) })).toBe(line({ forecast: makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8 })) }));
  });
  it('night, UV 0: nothing', () => {
    expect(line({ forecast: sunny(0) })).not.toMatch(/UV/);
  });
  it('offline or no answer within the limit: no forecast, the row stays without UV', () => {
    expect(line({ forecast: undefined })).toBe('Nog geen weer');
  });
  it('a forecast without UV values: no UV and no empty spot', () => {
    const l = line({ forecast: makeForecast(TODAY, () => ({ tempC: 9, feelsC: 8 })) });
    expect(l).not.toMatch(/UV|, ,|, $/);
  });
  it('training indoors (treadmill): no row Weer, so no UV either', () => {
    expect(tile(briefing(input({ storedPlace: 'run_treadmill', forecast: sunny(7, 1500) })), 'weather')).toBeUndefined();
  });
  it('the place did not load and the weather is from home: the UV, no elevation', () => {
    const l = line({ forecast: sunny(4, 1500), weatherPlace: { name: 'Bergdorp', state: 'failed' } });
    expect(l).toContain(`UV${NBSP}4`);
    expect(l).not.toMatch(/ligt op/);
  });
  it('setting off: nothing added', () => {
    expect(line({ forecast: sunny(7, 1500), uvAltitudeOn: false })).not.toMatch(/UV/);
  });
  it('does not change the tone: amber stays only for Let op', () => {
    expect(tile(briefing(input({ forecast: sunny(9, 2000) })), 'weather')?.tone).toBeUndefined();
  });
});

describe('no weather', () => {
  it('without a forecast the row says there is no weather yet', () => {
    expect(tile(briefing(input({ forecast: undefined })), 'weather')?.line).toBe('Nog geen weer');
  });
  it('weather and clothing both off: no row', () => {
    expect(tile(briefing(input({ weatherOn: false, clothingOn: false })), 'weather')).toBeUndefined();
  });
  it('bad weather: an amber dot', () => {
    const storm = makeForecast(TODAY, () => ({ tempC: 9, feelsC: 5, windKmh: 70, gustKmh: 100 }));
    expect(tile(briefing(input({ forecast: storm })), 'weather')?.tone).toBe('warn');
  });
  it('wind that matters is in the row, before the clothing', () => {
    const breezy = makeForecast(TODAY, () => ({ tempC: 11, feelsC: 8, windKmh: 20, gustKmh: 30 }));
    expect(tile(briefing(input({ forecast: breezy })), 'weather')?.line).toMatch(/^11 graden, voelt als 8, wind 20 km\/u, /);
  });
  it('Weer off and Kledingadvies on: the clothing sentence names the wind', () => {
    const breezy = makeForecast(TODAY, () => ({ tempC: 11, feelsC: 8, windKmh: 20, gustKmh: 30 }));
    const line = tile(briefing(input({ forecast: breezy, weatherOn: false })), 'weather')?.line;
    expect(line).toMatch(/^Wind 20 km\/u, /);
    expect(line).not.toMatch(/graden/);
    const calm = makeForecast(TODAY, () => ({ tempC: 11, feelsC: 10, windKmh: 5, gustKmh: 10 }));
    expect(tile(briefing(input({ forecast: calm, weatherOn: false })), 'weather')?.line).not.toMatch(/wind/i);
  });
  it('no wind: only the temperature, as before', () => {
    const calm = makeForecast(TODAY, () => ({ tempC: 11, feelsC: 10, windKmh: 5, gustKmh: 10 }));
    expect(tile(briefing(input({ forecast: calm })), 'weather')?.line).toMatch(/^11 graden, /);
    expect(tile(briefing(input({ forecast: calm })), 'weather')?.line).not.toMatch(/voelt als|wind/);
  });
});

describe('eating and drinking', () => {
  const long = (over: Partial<BriefingInput> = {}) => input({ template: LONG, session: { ...plan('tpl_long_run'), plannedMinutes: 100 }, ...over });
  it('no drinking line and no food for a short run: no row', () => {
    expect(tile(briefing(input()), 'fuel')).toBeUndefined();
  });
  it('a long run outdoors: drinking from your sweat rate and food on the way, short, from the same rules as De avond ervoor', () => {
    const line = tile(briefing(long()), 'fuel')?.line;
    const fuel = fuelForTraining(LONG, 100)!;
    // The row is called "Mee", so the word does not return behind the value.
    expect(line).toMatch(new RegExp(`^[\\d,]+ liter en ${fuelShortText(fuel)}$`));
    const evening = drinkLine({ template: LONG, minutes: 100, forecast: input().forecast, logs: [], date: TODAY, now: NOW });
    expect(evening).toContain(line!.split(' en ')[0]);
  });
  it('without weather it only knows that you take drink along', () => {
    expect(tile(briefing(long({ forecast: undefined })), 'fuel')?.line).toBe(`Drinken en ${fuelShortText(fuelForTraining(LONG, 100)!)}`);
  });
  it('Eten onderweg off: only drinking', () => {
    expect(tile(briefing(long({ fuelOn: false })), 'fuel')?.line).toMatch(/^[\d,]+ liter$/);
  });
  it('on the treadmill no drinking line from the weather outside, but food', () => {
    expect(tile(briefing(long({ storedPlace: 'long_run_treadmill' })), 'fuel')?.line).toBe(`${fuelShortText(fuelForTraining(LONG, 100)!).replace(/^./, (c) => c.toUpperCase())}`);
  });
});

describe('a backpack training', () => {
  it('the weight is in the heart card, and outdoors it gets a loop on the duration (engine/goals/hikeTarget.ts)', () => {
    const view = briefing(input({ template: RUCK, session: plan('tpl_ruck_walk') }));
    expect(view?.heart.facts.find((f) => f.label === 'rugzak')?.value).toMatch(/^\d/);
    expect(view?.map.kind).toBe('route');
    if (view?.map.kind !== 'route') return;
    // 75 minutes without climb: 5 km by the hiking norm, and it searches on opening like a run.
    expect(view.map.target).toMatchObject({ distanceKm: 5, ascentM: 0, minutes: 75 });
    expect(view.map.line).toBe('1 uur 15, ongeveer 5 km');
    expect(view.map.search).toBe('open');
  });
  it('with the backpack at your own climbing pace the Briefing calculates with your body weight, just like the sheet Route', () => {
    // An own climbing pace measured with 2 kg and a trek with 14 kg: slower with the body weight, so a shorter loop.
    const heavy = { ...MOUNTAIN, outdoorTarget: { targetElevationM: 500, backpackWeightKg: 14 } };
    const logs = climbHikes(2);
    const at = (bodyKg?: number) => briefing(input({ template: heavy, session: plan('tpl_mountain_hike'), logs, bodyKg }))?.map;
    const withBody = at(75);
    const without = at(undefined);
    if (withBody?.kind !== 'route' || without?.kind !== 'route') throw new Error('geen route');
    expect(withBody.target).toStrictEqual(routeTarget({ template: heavy, date: TODAY, program: null, logs, bodyKg: 75 }));
    expect(withBody.target.distanceKm).toBeLessThan(without.target.distanceKm);
    expect(withBody.line).toBe('3 uur, ongeveer 8 km');
    expect(without.line).toBe('3 uur, ongeveer 8,5 km');
  });
  it('a trek above 3 hours does not search on its own on opening, up to and including 3 hours it does', () => {
    const at = (minutes: number) => briefing(input({ template: { ...MOUNTAIN, durationVariants: { full: minutes } }, session: plan('tpl_mountain_hike') }))?.map;
    expect(at(180)).toMatchObject({ kind: 'route', search: 'open' });
    expect(at(181)).toMatchObject({ kind: 'route', search: 'tap' });
  });
  it('on a day of a trek in your planning no loop: you walk your stage', () => {
    const trek = [{ id: 'l1', kind: 'trek' as const, startDate: TODAY, endDate: addDays(TODAY, 3) }];
    expect(briefing(input({ template: MOUNTAIN, session: plan('tpl_mountain_hike'), leavePeriods: trek }))?.map.kind).toBe('none');
    expect(briefing(input({ template: MOUNTAIN, session: plan('tpl_mountain_hike'), leavePeriods: trek, date: addDays(TODAY, 4) }))?.map.kind).toBe('route');
  });
  it('on the treadmill or the stairs indoors no loop', () => {
    expect(briefing(input({ template: RUCK, session: plan('tpl_ruck_walk'), storedPlace: 'incline_treadmill' }))?.map.kind).toBe('place');
  });
  it('Trap af: a place, no loop; outdoors the places nearby stay', () => {
    const view = briefing(input({ template: byId('tpl_stairs_down'), session: plan('tpl_stairs_down') }));
    expect(view?.map.kind).toBe('nearby');
  });
});

describe('a training already logged today', () => {
  it('nothing to lay out: no card, no search, no button', () => {
    const log = { id: 'l1', templateId: 'tpl_easy_run', plannedSessionId: 'p1', completedDate: TODAY, type: 'cardio', variant: 'full', durationMinutes: 40 } as SessionLog;
    const view = briefing(input({ logs: [log] }));
    expect(view?.state).toEqual({ kind: 'done', line: 'Deze training is al gedaan.' });
    expect(view?.map.kind).toBe('none');
    expect(view?.footer.kind).toBe('none');
  });
  it('no place line in the result, also not with a way other than the default', () => {
    const log = { id: 'l1', templateId: 'tpl_easy_run', plannedSessionId: 'p1', completedDate: TODAY, type: 'cardio', variant: 'full', durationMinutes: 40, outdoorData: { environment: 'outdoor', distanceKm: 8 } } as SessionLog;
    expect(briefing(input({ logs: [], storedPlace: 'run_treadmill' }))?.placeLine).toBeDefined();
    expect(briefing(input({ logs: [log], storedPlace: 'run_treadmill' }))?.placeLine).toBeUndefined();
  });
});

describe('track 9: the zone bar as result', () => {
  const hrTime = { version: 1 as const, wholeKm: 0, wholeMinutes: 40, builtAt: '2026-11-11T09:00:00.000Z', bins: [[140, 1920], [160, 360]] as [number, number][] };
  const done = (over: Partial<SessionLog> = {}) => ({ id: 'l1', templateId: 'tpl_easy_run', plannedSessionId: 'p1', completedDate: TODAY, type: 'cardio', variant: 'full', durationMinutes: 40, hrTime, ...over }) as SessionLog;
  it('after the training the time per zone with your current zones', () => {
    const view = briefing(input({ logs: [done()], heartRate: { lthr: 170 } }));
    expect(view?.heart.result).toEqual({ seconds: [0, 1920, 360, 0, 0], line: '32\u00a0min in zone\u00a02 en 6\u00a0min in zone\u00a03.' });
    expect(view?.heart.zones).toBeDefined();
  });
  it('the key figures show what you ran, not the plan', () => {
    const plan = briefing(input({ logs: [], heartRate: { lthr: 170 } }))!.heart.facts;
    const view = briefing(input({ logs: [done({ durationMinutes: 52, outdoorData: { distanceKm: 8.43, avgHeartRate: 141.6 } as SessionLog['outdoorData'], hrTime: { ...hrTime, wholeKm: 8.43, wholeMinutes: 52 } })], heartRate: { lthr: 170 } }));
    expect(view?.heart.result).toBeDefined();
    expect(view?.heart.facts).toEqual([{ value: '52 min', label: 'gelopen' }, { value: '8,43', label: 'km' }, { value: '142', label: 'gem. hartslag' }]);
    expect(view?.heart.facts).not.toEqual(plan);
    expect(view?.heart.paceNote).toBeUndefined();
  });
  it('without a result the key figures stay the plan', () => {
    const plan = briefing(input({ logs: [], heartRate: { lthr: 170 } }))!.heart.facts;
    expect(briefing(input({ logs: [done({ durationMinutes: 45 })], heartRate: { lthr: 170 } }))!.heart.facts).toEqual(plan);
  });
  it('nothing beforehand, without a heart rate setting or with other totals', () => {
    expect(briefing(input({ logs: [], heartRate: { lthr: 170 } }))?.heart.result).toBeUndefined();
    expect(briefing(input({ logs: [done()] }))?.heart.result).toBeUndefined();
    expect(briefing(input({ logs: [done({ durationMinutes: 45 })], heartRate: { lthr: 170 } }))?.heart.result).toBeUndefined();
  });
});

describe('an old backup or a device without a saved choice', () => {
  it('no choice, a broken or an unknown one: the default, Buiten', () => {
    for (const stored of [undefined, null, 42, { key: 'run_treadmill' }, 'bestaat_niet']) {
      const view = briefing(input({ storedPlace: stored }));
      expect(view?.place).toBe('run_outdoor');
      expect(view?.map.kind).toBe('route');
    }
  });
});

describe('cycling on a running day', () => {
  it('outdoors on the bike: no running loop and no places to walk', () => {
    expect(briefing(input({ storedPlace: 'bike_outdoor' }))?.map.kind).toBe('none');
  });
});

describe('Route voorstellen off', () => {
  it('no map, but the list; no bottom bar', () => {
    const view = briefing(input({ routeOn: false }));
    expect(view?.map.kind).toBe('none');
    expect(view?.rows.length).toBeGreaterThan(0);
    expect(view?.footer.kind).toBe('none');
  });
});

describe('Route zoeken (track 5)', () => {
  it('the advice is searching on opening, also for an old backup without the setting or a broken value', () => {
    expect(resolveRouteSearch(undefined)).toBe('open');
    expect(resolveRouteSearch('open')).toBe('open');
    expect(resolveRouteSearch(42)).toBe('open');
    expect(resolveRouteSearch('tap')).toBe('tap');
    expect(briefing(input({ routeSearch: undefined }))?.map).toMatchObject({ search: 'open' });
  });
  it('Na een tik: today too search only after a tap', () => {
    expect(briefing(input({ routeSearch: 'tap' }))?.map).toMatchObject({ kind: 'route', search: 'tap' });
  });
});

describe('Zelf invullen beforehand', () => {
  it('a training of tomorrow without a connection: without a loop no bottom bar, filling in is possible on the day itself', () => {
    const view = briefing(input({ date: '2026-11-12', session: plan('tpl_easy_run', '2026-11-12'), watchLink: { linked: false, autoTick: true, activities: true } }));
    expect(view?.state.kind).toBe('manual');
    expect(view?.footer).toEqual({ kind: 'route', label: 'Route delen', fallback: { kind: 'none' } });
  });
});

describe('the entrance and the button on Vandaag (track 6)', () => {
  const linked = { linked: true, autoTick: true, activities: true };
  it('the entrance: every training on foot, also walking and backpack; not strength, rest or cycling', () => {
    expect(briefingEntry(EASY)).toBe(true);
    expect(briefingEntry(LONG)).toBe(true);
    expect(briefingEntry(TEST)).toBe(true);
    expect(briefingEntry(RUCK)).toBe(true);
    expect(briefingEntry(byId('tpl_mountain_hike'))).toBe(true);
    expect(briefingEntry(byId('tpl_bergconditie'))).toBe(true);
    for (const t of templates) expect(briefingEntry(t)).toBe(hasBriefing(t));
    expect(briefingEntry(byId('tpl_upper_a'))).toBe(false);
    expect(briefingEntry(byId('tpl_herstel'))).toBe(false);
    expect(briefingEntry(byId('tpl_bike'))).toBe(false);
  });
  it('connected watch that ticks off: Briefing', () => {
    expect(missionButton({ template: EASY, session: plan('tpl_easy_run'), logs: [], watchLink: linked })).toBe('briefing');
  });
  it('no connection, or the connection is still being read: Gedaan', () => {
    expect(missionButton({ template: EASY, session: plan('tpl_easy_run'), logs: [], watchLink: { ...linked, linked: false } })).toBe('done');
    expect(missionButton({ template: EASY, session: plan('tpl_easy_run'), logs: [] })).toBe('done');
  });
  it('a silent connection: Gedaan', () => {
    const typed = (id: string, date: string): SessionLog => ({ id, templateId: 'tpl_easy_run', completedDate: date, type: 'cardio', variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog);
    const watchSource = { today: TODAY, linked: true, fetchedAt: new Date(2026, 10, 11, 7, 0).toISOString(), activitiesOn: true, morningsOn: false, activityDays: ['2026-11-06'], morningDays: [], logs: [typed('l1', '2026-11-08'), typed('l2', '2026-11-09')] };
    expect(missionButton({ template: EASY, session: plan('tpl_easy_run'), logs: [], watchLink: linked, watchSource })).toBe('done');
  });
  it('test run and race: Gedaan, like the exception in Vanzelf afvinken', () => {
    expect(missionButton({ template: TEST, session: plan('tpl_test_run'), logs: [], watchLink: linked })).toBe('done');
    expect(missionButton({ template: RACE, session: plan(RACE.id), logs: [], watchLink: linked })).toBe('done');
  });
  // A walk follows the same rule as a run.
  it('strength: Gedaan; a walk with a watch that ticks off: Briefing, without a connection Gedaan', () => {
    expect(missionButton({ template: byId('tpl_upper_a'), session: plan('tpl_upper_a'), logs: [], watchLink: linked })).toBe('done');
    expect(missionButton({ template: RUCK, session: plan('tpl_ruck_walk'), logs: [], watchLink: linked })).toBe('briefing');
    expect(missionButton({ template: RUCK, session: plan('tpl_ruck_walk'), logs: [], watchLink: { ...linked, linked: false } })).toBe('done');
    expect(missionButton({ template: RUCK, session: plan('tpl_ruck_walk'), logs: [] })).toBe('done');
  });
});

describe('motion when changing place', () => {
  it('in Vol 200 ms, in Rustig and Uit straight to the end state', () => {
    expect(placeTransition('full')).toMatch(/200ms ease-out/);
    expect(placeTransition('calm')).toBeUndefined();
    expect(placeTransition('off')).toBeUndefined();
  });
});

describe('the box weather and clothing is short', () => {
  it('only the first sentence of the clothing: no second sentence in a narrow box', () => {
    const cold = briefing(input({ forecast: makeForecast(TODAY, () => ({ tempC: 4, feelsC: 1 })) }));
    const line = tile(cold, 'weather')?.line ?? '';
    expect(line).toMatch(/^4 graden, /);
    expect(line).not.toContain('.');
  });
});

describe('the line under the row Briefing in Week', () => {
  it('without route, watch, weather and food: Wat je loopt', () => {
    const bare = briefing(input({ routeOn: false, weatherOn: false, clothingOn: false, watch: { ...input().watch, showStatus: false, fieldsShown: false }, watchLink: { linked: false, autoTick: false, activities: false } }))!;
    expect(briefingRowLine({ ...bare, rows: bare.rows.filter((r) => r.id === 'stretch') })).toBe(BRIEFING_TEXT.run);
  });
  it('what is really in it: no food for a short run', () => {
    expect(briefingRowLine(briefing(input())!)).toBe('Route, horloge en weer');
  });
  it('a long run: food too', () => {
    expect(briefingRowLine(briefing(input({ template: LONG, session: { ...plan('tpl_long_run'), plannedMinutes: 100 } }))!)).toMatch(/^Route, horloge, weer en eten$/);
  });
  it('treadmill: no route and no weather', () => {
    expect(briefingRowLine(briefing(input({ storedPlace: 'run_treadmill' }))!)).toBe('Loopband en horloge');
  });
});

const INTERVALS = byId('tpl_intervals');
const views = (over: Partial<BriefingInput> = {}) => briefing(input(over))!;
// All text the Briefing shows except the stop rules, which talk about talking themselves.
const screenText = (v: NonNullable<ReturnType<typeof briefing>>) =>
  [v.head.eyebrow, v.head.purpose, v.head.dayLine, ...v.heart.facts.map((f) => `${f.value} ${f.label}`), v.placeLine ?? '', ...v.rows.map((r) => `${r.label} ${r.line}`), v.state.kind !== 'watch' ? v.state.line ?? '' : ''].join(' | ');

describe('track 1: the entrance', () => {
  it('Hoe je het doet and Training starten become the Briefing for a training on foot, also on a day that is past', () => {
    expect(entryAction('preview', EASY)).toBe('briefing');
    expect(entryAction('start', LONG)).toBe('briefing');
    expect(entryAction('preview', RUCK)).toBe('briefing');
    expect(entryAction('done', EASY)).toBe('done');
    expect(entryAction('doToday', EASY)).toBe('doToday');
    expect(entryAction('move', RUCK)).toBe('move');
  });
  it('strength, rest and cycling keep their own screen', () => {
    expect(entryAction('start', byId('tpl_upper_a'))).toBe('start');
    expect(entryAction('preview', byId('tpl_bike'))).toBe('preview');
    expect(entryAction('start', byId('tpl_herstel'))).toBe('start');
  });
  it('the button on Vandaag follows the state for every training on foot, also a walk and a training on the treadmill', () => {
    const linked = { linked: true, autoTick: true, activities: true };
    for (const t of templates.filter((x) => hasBriefing(x))) {
      const want = briefing(input({ template: t, session: plan(t.id) }))!.state.kind === 'watch' ? 'briefing' : 'done';
      expect(missionButton({ template: t, session: plan(t.id), logs: [], watchLink: linked })).toBe(want);
    }
    expect(missionButton({ template: byId('tpl_bergconditie'), session: plan('tpl_bergconditie'), logs: [], watchLink: linked })).toBe('briefing');
  });
  it('test run and race: always fill in yourself, also via Vandaag al doen', () => {
    const linked = { linked: true, autoTick: true, activities: true };
    for (const t of [TEST, RACE]) {
      expect(missionButton({ template: t, session: plan(t.id), logs: [], watchLink: linked })).toBe('done');
      expect(doTodayOpens(t)).toBe('log');
    }
  });
  it('Vandaag al doen: on foot the filling in, strength its own screen', () => {
    expect(doTodayOpens(LONG)).toBe('log');
    expect(doTodayOpens(RUCK)).toBe('log');
    expect(doTodayOpens(byId('tpl_upper_a'))).toBe('start');
    expect(doTodayOpens(byId('tpl_bike'))).toBe('start');
  });
});

describe('track 2: the heading and the heart card', () => {
  const long = views({ template: LONG, session: plan('tpl_long_run') });
  it('the heading: the label of the training, one sentence of explanation and the day', () => {
    expect(long.head.eyebrow).toMatch(/^HARDLOPEN/);
    expect(long.head.purpose.match(/[.!?](\s|$)/g)?.length ?? 1).toBeLessThanOrEqual(1);
    expect(long.head.dayLine).toMatch(/^Wo 11 november/);
  });
  it('a long run: the duration and the metres of climb, the zone bar on zone 2; zone and talk test not as number', () => {
    expect(long.heart.zone).toBe(2);
    expect(long.heart.steps).toBe(false);
    expect(long.heart.facts.map((f) => f.label)).toEqual(['totaal', 'omhoog als het kan']);
    expect(long.heart.facts.some((f) => ZONE_FACT.test(f.value))).toBe(false);
  });
  it('an interval: the profile of the steps, no zone bar', () => {
    const v = views({ template: INTERVALS, session: plan('tpl_intervals') });
    expect(v.heart.steps).toBe(true);
    expect(v.heart.zone).toBeUndefined();
    expect(v.heart.facts[0].label).toBe('totaal');
  });
  it('a walk with backpack: the backpack in the heart, the talk test once (under the bar)', () => {
    const v = views({ template: RUCK, session: plan('tpl_ruck_walk') });
    expect(v.heart.facts.some((f) => f.label === 'rugzak')).toBe(true);
    expect(v.heart.facts.some((f) => ZONE_FACT.test(f.value))).toBe(false);
  });
  it('without heart rate data and without test pace: the same heart card, nothing made up', () => {
    const a = views({ easyPace: undefined });
    const b = views({ easyPace: { fast: 330, slow: 360 } });
    expect(a.heart).toEqual(b.heart);
  });
  it('the box Wat je loopt no longer exists: the list has no row for the duration or the zone', () => {
    for (const v of [views(), views({ template: LONG, session: plan('tpl_long_run') }), views({ template: RUCK, session: plan('tpl_ruck_walk') })]) {
      expect(v.rows.map((r) => r.id)).not.toContain('run');
      for (const r of v.rows) expect(r.line).not.toMatch(/zone|min\b|praten/i);
    }
  });
});

describe('track 3: one list, the watch once, one button', () => {
  it('the text of the screen names zone and talk test nowhere outside the bar, and the duration once', () => {
    for (const v of [views(), views({ template: LONG, session: plan('tpl_long_run') })]) {
      const text = screenText(v);
      expect(text).not.toMatch(/zone \d|praten/i);
      const minutes = v.heart.facts[0].value;
      expect(text.split(minutes).length - 1).toBe(1);
    }
  });
  it('the watch once: only the row Horloge, and it also says who ticks off', () => {
    const v = views();
    const text = screenText(v).toLowerCase();
    expect(text.split('horloge').length - 1).toBe(1);
    expect(tile(v, 'watch')?.line).toContain(BRIEFING_TEXT.watchTicks);
  });
  it('without a watch that ticks off: the row only says what is on your watch', () => {
    const v = views({ watchLink: { linked: false, autoTick: true, activities: true }, watchStatus: { kind: 'unlinked' } });
    expect(tile(v, 'watch')?.line).not.toContain(BRIEFING_TEXT.watchTicks);
  });
  it('sent on another day: since that day', () => {
    const v = views({ watchStatus: { kind: 'sent', sentAt: new Date(2026, 10, 9, 20, 0).toISOString() } });
    expect(tile(v, 'watch')?.line).toBe('Staat erop sinds 9 november. Afvinken gaat vanzelf.');
  });
  it('the line Je training names only the kilometres, also with metres of climb', () => {
    const v = views({ template: LONG, session: plan('tpl_long_run') });
    expect(v.map.kind === 'route' && v.map.line).toMatch(/^[\d,]+ km$/);
  });
  it('warming up and stretching in one row, which opens the sheet', () => {
    expect(tile(views({ template: LONG, session: plan('tpl_long_run') }), 'stretch')).toMatchObject({ label: 'Voor en na', opens: true });
  });
  it('the bottom bar: the route, or Gedaan on the day itself without a watch that ticks off, or none', () => {
    expect(views().footer).toMatchObject({ kind: 'route', fallback: { kind: 'none' } });
    expect(views({ routeOn: false, watchLink: { linked: false, autoTick: true, activities: true } }).footer).toEqual({ kind: 'manual', label: 'Gedaan' });
    expect(views({ routeOn: false }).footer).toEqual({ kind: 'none' });
    const ahead = views({ routeOn: false, date: '2026-11-14', session: plan('tpl_easy_run', '2026-11-14'), watchLink: undefined });
    expect(ahead.footer).toEqual({ kind: 'none' });
  });
  it('a race and a test run: fill in yourself, with their own line; the watch does not tick off', () => {
    for (const t of [TEST, RACE]) {
      const v = views({ template: t, session: plan(t.id) });
      expect(v.state.kind).toBe('manual');
      expect(tile(v, 'watch')?.line ?? '').not.toContain(BRIEFING_TEXT.watchTicks);
    }
  });
  it('a silent connection: fill in yourself, and the sentence is there in full', () => {
    const typed = (id: string, date: string): SessionLog => ({ id, templateId: 'tpl_easy_run', completedDate: date, type: 'cardio', variant: 'full', durationMinutes: 40, source: 'manual' } as SessionLog);
    const watchSource = { today: TODAY, linked: true, fetchedAt: new Date(2026, 10, 11, 7, 0).toISOString(), activitiesOn: true, morningsOn: false, activityDays: ['2026-11-06'], morningDays: [], logs: [typed('l1', '2026-11-08'), typed('l2', '2026-11-09')] };
    const v = views({ watchSource });
    expect(v.state.kind === 'manual' && v.state.line).toMatch(/^Sinds .*\.$/);
    expect(tile(v, 'watch')?.line).not.toContain(BRIEFING_TEXT.watchTicks);
  });
  it('already done: no card, no button, but the line', () => {
    const log = { id: 'l1', templateId: 'tpl_easy_run', plannedSessionId: 'p1', completedDate: TODAY, type: 'cardio', variant: 'full', durationMinutes: 40 } as SessionLog;
    const v = views({ logs: [log] });
    expect(v.footer.kind).toBe('none');
    expect(v.state).toMatchObject({ kind: 'done', line: BRIEFING_TEXT.done });
  });
  it('no dashes in what the Briefing says', () => {
    for (const v of [views(), views({ template: LONG, session: plan('tpl_long_run') }), views({ template: INTERVALS, session: plan('tpl_intervals') }), views({ template: RUCK, session: plan('tpl_ruck_walk') }), views({ storedPlace: 'run_treadmill' })]) {
      expect(screenText(v)).not.toMatch(/[\u2013\u2014]/);
      for (const s of v.stopSignals) expect(s).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('track 4: the stop rules and the line under the chips', () => {
  it('the stop rules are there in full at every place', () => {
    for (const t of [EASY, LONG, INTERVALS, RUCK]) {
      for (const c of (placeChoicesOf(t))) {
        const v = views({ template: t, session: plan(t.id), storedPlace: c });
        expect(v.stopSignals.length).toBeGreaterThan(0);
      }
    }
  });
  it('with the default no line under the chips; with another choice the verdict and what you do differently', () => {
    expect(views().placeLine).toBeUndefined();
    expect(views({ storedPlace: 'run_outdoor' }).placeLine).toBeUndefined();
    const hike = views({ template: LONG, session: plan('tpl_long_run'), storedPlace: 'long_hike_outdoor' }).placeLine;
    expect(hike).toMatch(/^Ook goed\. /);
    expect(hike).toContain('Dit telt als wandelen, niet als hardlopen.');
  });
  it('a broken saved choice is the default: no line', () => {
    expect(views({ storedPlace: 42 }).placeLine).toBeUndefined();
  });
});

function placeChoicesOf(t: SessionTemplate): string[] {
  return (briefing(input({ template: t, session: plan(t.id) }))?.places ?? []).filter((p) => !p.locked).map((p) => p.key);
}

describe('track 1 with the sheet in Week: the cause at the Lange duurloop', () => {
  it('a day that is past, or beforehand, or the day itself: nowhere Hoe je het doet for a training on foot anymore', async () => {
    const { sessionSheetActions } = await import('../history/sessionActions');
    for (const date of ['2026-11-09', TODAY, '2026-11-15']) {
      for (const t of [LONG, RUCK]) {
        const planned = sessionSheetActions({ date, today: TODAY, skipped: false, canComeBack: false, kind: 'log', briefing: briefingEntry(t) });
        const all = [planned.main, ...planned.rows].map((a) => entryAction(a, t));
        expect(all).not.toContain('start');
        expect(all).not.toContain('preview');
        expect(all).toContain('briefing');
      }
    }
  });
});

describe('the button that is now at the bottom', () => {
  const route = { kind: 'route', label: watchText.route.label, fallback: { kind: 'manual', label: 'Gedaan' } } as const;
  it('the route as soon as the loop is there; while it searches (or only after a tap) Gedaan', () => {
    expect(footerNow(route, true, true)).toBe('route');
    expect(footerNow(route, false, true)).toBe('manual');
  });
  it('without a way to filling in (beforehand): no bottom bar', () => {
    expect(footerNow(route, false, false)).toBe('none');
    expect(footerNow({ kind: 'manual', label: 'Gedaan' }, false, false)).toBe('none');
    expect(footerNow({ kind: 'route', label: watchText.route.label, fallback: { kind: 'none' } }, false, true)).toBe('none');
  });
});

describe('Minder hoogtemeters after Akkoord', () => {
  const long = (over: Partial<BriefingInput> = {}) => input({ template: LONG, session: { ...plan('tpl_long_run'), plannedMinutes: 100 }, storedPlace: 'long_run_outdoor', ...over });
  const metersFact = (v: ReturnType<typeof briefing>) => v?.heart.facts.find((f) => /^±/.test(f.value))?.value;
  const asks = (over: object = {}) => ({ p1: { date: TODAY, lowered: { from: 300, to: 120 }, ...over } });
  it('the heart card and the map show the lowered number, no longer the 300 of the template', () => {
    expect(LONG.outdoorTarget?.targetElevationM).toBe(300);
    expect(metersFact(briefing(long()))).toBe('±300 m');
    const view = briefing(long({ ascentAsks: asks() }));
    expect(metersFact(view)).toBe('±120 m');
    expect(view?.map).toMatchObject({ kind: 'route' });
    const target = routeTarget({ template: LONG, date: TODAY, program: null, logs: [], loweredAscentM: 120 });
    expect(view?.map.kind === 'route' && view.map.target.ascentM).toBe(target.ascentM);
    expect(target.ascentM).toBe(120);
  });
  it('a choice for another training or another day does not count; without Akkoord (only Niet nu) not either', () => {
    expect(metersFact(briefing(long({ ascentAsks: { p2: { date: TODAY, lowered: { from: 300, to: 120 } } } })))).toBe('±300 m');
    expect(metersFact(briefing(long({ ascentAsks: asks({ date: addDays(TODAY, 1) }) })))).toBe('±300 m');
    expect(metersFact(briefing(long({ ascentAsks: { p1: { date: TODAY, declined: 300 } } })))).toBe('±300 m');
  });
});

describe('a done training reads the place from the log, not the stored choice', () => {
  const log = (outdoorData: SessionLog['outdoorData']): SessionLog => ({
    id: 'l1', plannedSessionId: 'p1', templateId: 'tpl_easy_run', completedDate: TODAY, completedAt: `${TODAY}T09:00:00.000Z`,
    type: 'cardio', title: 'Rustige loop', durationMinutes: 40, variant: 'full', source: 'manual', ...(outdoorData ? { outdoorData } : {}),
  } as SessionLog);
  const placeOf = (stored: string | undefined, data: SessionLog['outdoorData']) =>
    briefing(input({ storedPlace: stored, logs: [log(data)] }))?.place;

  it('outdoors in the log beats a stored treadmill', () => {
    expect(placeOf('run_treadmill', { source: 'manual', durationMinutes: 40, environment: 'outdoor' })).toBe('run_outdoor');
  });
  it('the treadmill in the log beats a stored outdoors', () => {
    expect(placeOf('run_outdoor', { source: 'manual', durationMinutes: 40, environment: 'treadmill' })).toBe('run_treadmill');
  });
  it('the way of training in the log wins', () => {
    expect(placeOf(undefined, { source: 'manual', durationMinutes: 40, environment: 'treadmill', modality: 'run_treadmill' })).toBe('run_treadmill');
  });
  it('a log that says nothing gives the default, never the stored choice', () => {
    expect(placeOf('run_treadmill', undefined)).toBe('run_outdoor');
  });
});
