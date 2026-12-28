import { describe, expect, it } from 'vitest';
import type { TrainingSpot } from '../../data/trainingSpots';
import type { Place, SavedRoute } from '../../models/place';
import type { RoutePoint, RouteTarget } from '../../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import {
  DRIVE_FACTOR_ADVICE,
  HOME_CEILING_M,
  MISS_SMALL_HILL,
  MISS_REPEATS_HOME,
  MISS_TREADMILL,
  outdoorClock,
  placeAdvice,
  placeAdviceText,
  resolveDriveFactor,
  type PlaceAdvice,
  type PlaceAdviceInput,
} from './placeAdvice';

// Everything is made up: a start that is nowhere and places that do not exist.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const north = (km: number) => ({ lat: START.lat + km / 111.2, lon: START.lon });
const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;

function spot(id: string, km: number, climbM: number, uses: TrainingSpot['uses'], kind = 'Stuwwal'): TrainingSpot {
  return { id, name: `Nepberg ${id}`, place: 'Nergens', province: 'Nergens', ...north(km), coordType: 'start', kind, climbM, example: '', uses, terrain: '', access: '', tip: '', sources: [] };
}
// 20 km straight, 26 km by road, 24 minutes drive.
const FAR = spot('ver', 20, 60, ['bergop', 'bergaf', 'lange tocht']);
// 7 km straight, 9 km by road, 8 minutes drive.
const NEAR = spot('dicht', 7, 25, ['bergop', 'heuvelintervallen', 'bergaf']);
// 2 km: walkable, a 12 m climb.
const DIKE = spot('dijk', 2, 12, ['bergop', 'bergaf']);
// Stairs never justify a drive, even when high.
const STAIRS = spot('trap', 15, 70, ['trap', 'bergop', 'bergaf', 'rugzak'], 'Trap op een oude berg');

const DATE = '2026-12-05';
const TODAY = '2026-12-01';

const long = byId('tpl_long_run');
const hills = byId('tpl_hill_intervals');
const hike = byId('tpl_mountain_hike');
const easy = byId('tpl_easy_run');

const LONG_TARGET: RouteTarget = { distanceKm: 14, ascentM: 300, hillRepeats: false };
const HILL_TARGET: RouteTarget = { distanceKm: 8, ascentM: 110, hillRepeats: true };
const WALK_TARGET: RouteTarget = { distanceKm: 8, ascentM: 375, askedAscentM: 500, hillRepeats: false };
const LOW_WALK: RouteTarget = { distanceKm: 6, ascentM: 120, hillRepeats: false };

function input(over: Partial<PlaceAdviceInput> = {}): PlaceAdviceInput {
  return { template: hike, date: DATE, today: TODAY, minutes: 180, target: WALK_TARGET, start: START, loop: { status: 'found', ascentM: 40 }, spots: [FAR], ...over };
}

function descentLog(id: string, date: string, lossM: number, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id,
    templateId: 'tpl_mountain_hike',
    type: 'hiking',
    completedDate: date,
    completedAt: `${date}T10:00:00.000Z`,
    variant: 'full',
    durationMinutes: 180,
    outdoorData: { durationMinutes: 180, elevationGainM: lossM, elevationLossM: lossM, environment: 'outdoor' },
    ...extra,
  } as SessionLog;
}
const painLog = (date: string, area: string, score: number) => ({ ...descentLog(`pijn-${date}-${area}`, date, 0), outdoorData: undefined, painReports: [{ area, score }] }) as SessionLog;

const state = (a: PlaceAdvice) => (a.kind === 'advice' ? a.state : a.cause);
const rule = (a: PlaceAdvice) => (a.kind === 'advice' ? a.rule : undefined);

describe('placeAdvice: no advice, with the cause', () => {
  it('no elevation gain and no walk: nothing', () => {
    expect(placeAdvice(input({ template: easy, target: { distanceKm: 8, ascentM: 0 } }))).toEqual({ kind: 'none', cause: 'flat' });
    expect(placeAdviceText({ kind: 'none', cause: 'flat' })).toBeUndefined();
  });
  it('a bike ride with elevation gain is no walk: nothing', () => {
    expect(placeAdvice(input({ template: byId('tpl_bike'), target: { distanceKm: 30, ascentM: 300 } }))).toEqual({ kind: 'none', cause: 'flat' });
  });
  it('no start point, the loop is being searched, the map did not answer, the elevation was missing', () => {
    expect(placeAdvice(input({ start: undefined }))).toEqual({ kind: 'none', cause: 'start' });
    expect(placeAdvice(input({ loop: { status: 'searching' } }))).toEqual({ kind: 'none', cause: 'searching' });
    expect(placeAdvice(input({ loop: { status: 'failed' } }))).toEqual({ kind: 'none', cause: 'terrain' });
    expect(placeAdvice(input({ loop: { status: 'found' } }))).toEqual({ kind: 'none', cause: 'height' });
    expect(placeAdviceText(placeAdvice(input({ loop: { status: 'searching' } })))?.line).toBe('Een route zoeken vanaf je plek.');
  });
  it('if the loop from your start already reaches it, there is nothing to drive to', () => {
    const a = placeAdvice(input({ loop: { status: 'found', ascentM: 380 } }));
    expect(a).toEqual({ kind: 'none', cause: 'fits', ascentM: 380, askedM: 500 });
    expect(placeAdviceText(a)?.line).toBe('Doe het hier: je route haalt 380 m, je training vraagt 500.');
  });
});

describe('placeAdvice: the three states', () => {
  it('nearer for a walk: a real hill goes before a bump that is closer, and with pain only what you can walk to', () => {
    const near = placeAdvice(input({ minutes: 60, spots: [NEAR, DIKE] }));
    expect(near).toMatchObject({ state: 'nearer', spot: { spotId: 'dicht', travel: 'drive' } });
    const pain = placeAdvice(input({ minutes: 60, spots: [NEAR, DIKE], logs: [painLog('2026-11-29', 'Knie', 4)] }));
    expect(pain).toMatchObject({ state: 'nearer', rule: 'E', spot: { spotId: 'dijk', travel: 'walk' } });
  });
  it('the taper and pain keep the nearest hill, however small', () => {
    const taper = placeAdvice(input({ spots: [NEAR, DIKE], tripDate: addDays(DATE, 7) }));
    expect(taper).toMatchObject({ state: 'nearer', rule: 'D', spot: { spotId: 'dijk' } });
    const big = spot('groot', 2.2, 40, ['bergop', 'bergaf']);
    expect(placeAdvice(input({ spots: [big, DIKE], logs: [painLog('2026-11-29', 'Knie', 4)] }))).toMatchObject({ rule: 'E', spot: { spotId: 'dijk' } });
  });
  it('a real hill within walking distance goes before a drive', () => {
    const walk = spot('loop', 2, 40, ['bergop', 'bergaf']);
    expect(placeAdvice(input({ spots: [FAR, walk] }))).toMatchObject({ state: 'nearer', rule: 'C', spot: { spotId: 'loop', travel: 'walk' }, reason: expect.stringContaining('loopafstand') });
    expect(placeAdvice(input({ spots: [walk] }))).not.toMatchObject({ reason: expect.stringContaining('geen echte heuvel') });
  });
  it('stairs are stairs by their mark, whatever the language of the kind', () => {
    const marked = { ...spot('stairs', 15, 70, ['trap', 'bergop', 'bergaf'], 'Stairs'), stairs: true as const };
    expect(placeAdvice(input({ spots: [marked] }))).toMatchObject({ state: 'home' });
  });
  it('drive: real hills, with the name and the drive time', () => {
    const a = placeAdvice(input());
    expect(a).toMatchObject({ kind: 'advice', state: 'drive', rule: 'C', spot: { name: 'Nepberg ver', minutes: 24, travel: 'drive', spotId: 'ver' } });
    expect(placeAdviceText(a)?.line).toBe('Rijden waard: Nepberg ver, 24 minuten rijden.');
    expect(placeAdviceText(a)?.miss).toBeUndefined();
  });
  it('nearer: a hill closer by, around a quarter of an hour', () => {
    const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR, NEAR] }));
    expect(a).toMatchObject({ state: 'nearer', rule: 'A', spot: { spotId: 'dicht', minutes: 8, travel: 'drive' } });
    expect(placeAdviceText(a)?.line).toBe('Een heuvel dichterbij: Nepberg dicht, 8 minuten rijden.');
    // A 12 m dyke in walking distance goes first, noting it is a small hill.
    const dike = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR, NEAR, DIKE] }));
    expect(dike).toMatchObject({ state: 'nearer', spot: { spotId: 'dijk', travel: 'walk' }, miss: MISS_SMALL_HILL });
  });
  it('home: incline treadmill first for running, the StairMaster as alternative', () => {
    const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR] }));
    expect(a).toMatchObject({ state: 'home', rule: 'A', miss: MISS_REPEATS_HOME, indoor: { main: 'treadmill', alternative: 'stairmaster', mainKey: 'incline_treadmill_intervals', alternativeKey: 'stairmaster_intervals' } });
    expect(placeAdviceText(a)?.line).toBe('Doe het thuis: loopband op helling, of anders de StairMaster.');
  });
  it('stairs are never worth driving to', () => {
    expect(state(placeAdvice(input({ spots: [STAIRS] })))).toBe('home');
  });
  it('no hill counts outside your drive time', () => {
    expect(state(placeAdvice(input({ driveLimit: 15 })))).toBe('home');
    expect(state(placeAdvice(input({ driveLimit: 0 })))).toBe('home');
    expect(state(placeAdvice(input({ driveLimit: 'free' })))).toBe('drive');
  });
  it('a saved place with a suitable route counts as real hills', () => {
    const place: Place = { id: 'place_nep', name: 'Eigen heuvel', ...north(12), source: 'map', createdAt: '2026-11-13' };
    const route: SavedRoute = { id: 'r1', placeId: 'place_nep', name: 'Rondje 8 km', source: 'proposal', style: 'adventure', distanceM: 8000, ascentM: 380, points: [], createdAt: '2026-11-13' };
    const a = placeAdvice(input({ saved: { places: [place], routes: [route] } }));
    expect(a).toMatchObject({ state: 'drive', spot: { placeId: 'place_nep', name: 'Eigen heuvel', routeId: 'r1' } });
  });
});

describe('rule 0: driving pays off only when the training is long enough', () => {
  // 60 minutes with 24 minutes drive: from 2 times (48) yes, from 3 times (72) no.
  it.each([
    [2, 'drive', 'C'],
    [3, 'home', '0'],
    [4, 'home', '0'],
    ['never', 'home', '0'],
    [undefined, 'home', '0'],
  ] as const)('factor %s', (factor, want, why) => {
    const a = placeAdvice(input({ minutes: 60, driveFactor: factor }));
    expect(state(a)).toBe(want);
    expect(rule(a)).toBe(why);
  });
  it('3 hours also reaches 4 times; Nooit stays never, and nearer and home stay', () => {
    expect(state(placeAdvice(input({ driveFactor: 4 })))).toBe('drive');
    expect(state(placeAdvice(input({ driveFactor: 'never' })))).toBe('home');
    expect(state(placeAdvice(input({ driveFactor: 'never', spots: [FAR, NEAR] })))).toBe('nearer');
  });
  it('the reason names the numbers', () => {
    // Rounded up to 5: 3 times 24 is 72 and the sentence says 75, like the "Maak hem langer"
    // proposal.
    const a = placeAdvice(input({ minutes: 60 }));
    expect(a.kind === 'advice' && a.reason).toContain('60 minuten training is te kort voor 24 minuten rijden: de rit loont vanaf 75 minuten.');
  });
  it('the setting reads everything that is no choice as the advice', () => {
    expect(DRIVE_FACTOR_ADVICE).toBe(3);
    for (const v of [2, 3, 4, 'never'] as const) expect(resolveDriveFactor(v)).toBe(v);
    for (const v of [undefined, 5, '3', null, 'nooit']) expect(resolveDriveFactor(v)).toBe(3);
  });
});

describe('rule A: never drive for short hill repeats', () => {
  it('not with a long training, a mountain goal and an expired clock either', () => {
    for (const minutes of [60, 240]) {
      const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes, tripDate: addDays(DATE, 30), driveFactor: 2 }));
      expect(state(a)).not.toBe('drive');
      expect(rule(a)).toBe('A');
    }
    // Walking up and down a hill is a hill training, by modality.
    const walkRepeats = placeAdvice(input({ template: byId('tpl_bergconditie'), modalityKey: 'walking_hill_repeats', target: { distanceKm: 5, ascentM: 200 }, minutes: 180 }));
    expect(rule(walkRepeats)).toBe('A');
  });
});

describe('rule B: a long endurance run with elevation gain', () => {
  it('without a mountain goal and without a hilly goal: home', () => {
    const a = placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75 }));
    expect(a).toMatchObject({ state: 'home', rule: 'B', miss: MISS_TREADMILL, indoor: { main: 'treadmill' } });
  });
  it('with a trail as goal, descent above the ceiling and long enough: drive', () => {
    expect(state(placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75, hillyRaceGoal: true })))).toBe('drive');
    // Never below the 150 m ceiling.
    expect(state(placeAdvice(input({ template: long, target: { ...LONG_TARGET, ascentM: HOME_CEILING_M }, minutes: 75, hillyRaceGoal: true })))).toBe('home');
  });
  it('the expiring outdoor clock counts for the endurance run too', () => {
    const a = placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75, tripDate: addDays(DATE, 30) }));
    expect(a).toMatchObject({ state: 'drive', rule: 'D' });
  });
});

describe('rule D: the outdoor clock per phase', () => {
  // A walk below the ceiling: only the clock can justify the drive.
  const clockWalk = (daysToTrip: number, lastDaysAgo?: number, extra: Partial<PlaceAdviceInput> = {}) =>
    placeAdvice(input({ target: LOW_WALK, tripDate: addDays(DATE, daysToTrip), logs: lastDaysAgo === undefined ? [] : [descentLog('l1', addDays(DATE, -lastDaysAgo), 350)], ...extra }));

  it.each([
    ['meer dan 16 weken: één per 6 weken', 130, 40, 44],
    ['16 tot 8 weken: één per 4 weken', 80, 27, 30],
    ['8 tot 2 weken: één per 2 weken', 30, 13, 16],
  ])('%s', (_name, days, fresh, stale) => {
    expect(state(clockWalk(days, fresh))).toBe('home');
    const due = clockWalk(days, stale);
    expect(due).toMatchObject({ state: 'drive', rule: 'D' });
    expect(due.kind === 'advice' && due.reason).toContain(`Je laatste echte afdaling was ${stale} dagen geleden`);
  });
  it('the last 10 days: no new or bigger descent, above the ceiling too', () => {
    for (const days of [10, 7, 1]) {
      expect(clockWalk(days)).toMatchObject({ state: 'home', rule: 'D' });
      expect(placeAdvice(input({ tripDate: addDays(DATE, days) }))).toMatchObject({ rule: 'D' });
    }
    expect(outdoorClock({ date: DATE, tripDate: addDays(DATE, 10) })).toEqual({ phase: 'taper', daysToTrip: 10 });
  });
  it('without a real descent in your logs the clock expires', () => {
    const a = clockWalk(30);
    expect(a.kind === 'advice' && a.reason).toContain('Je logs hebben nog geen echte afdaling van 300 m');
  });
  it('stairs, a treadmill and less than 300 m do not count as a real descent', () => {
    const date = addDays(DATE, -3);
    const stair = descentLog('s', date, 400, { templateId: 'tpl_stairs_down' });
    const band = descentLog('b', date, 0, { outdoorData: undefined, cardioData: { durationMinutes: 60, elevationGainM: 500, environment: 'treadmill' } as SessionLog['cardioData'] });
    const small = descentLog('k', date, 250);
    for (const log of [stair, band, small]) expect(state(clockWalk(30, undefined, { logs: [log] }))).toBe('drive');
    expect(state(clockWalk(30, undefined, { logs: [descentLog('e', date, 300)] }))).toBe('home');
    // With a descent on the log too, a treadmill, StairMaster or indoor modality does not count.
    const bandLoss = descentLog('bl', date, 400, { outdoorData: { durationMinutes: 60, elevationGainM: 400, elevationLossM: 400, environment: 'treadmill' } as SessionLog['outdoorData'] });
    const stairMaster = descentLog('sm', date, 400, { outdoorData: { durationMinutes: 60, elevationLossM: 400, modality: 'stairmaster' } as SessionLog['outdoorData'] });
    const indoorWay = descentLog('iw', date, 400, { outdoorData: { durationMinutes: 60, elevationLossM: 400, modality: 'incline_treadmill' } as SessionLog['outdoorData'] });
    for (const log of [bandLoss, stairMaster, indoorWay]) expect(state(clockWalk(30, undefined, { logs: [log] }))).toBe('drive');
    const outdoorWay = descentLog('ow', date, 400, { outdoorData: { durationMinutes: 180, elevationLossM: 400, modality: 'hill_hike', environment: 'outdoor' } as SessionLog['outdoorData'] });
    expect(state(clockWalk(30, undefined, { logs: [outdoorWay] }))).toBe('home');
  });
  it('without a mountain goal no clock: a low walk stays home', () => {
    expect(placeAdvice(input({ target: LOW_WALK }))).toMatchObject({ state: 'home', rule: 'C' });
    // A walk with descent over the ceiling drives without a mountain goal too.
    expect(state(placeAdvice(input()))).toBe('drive');
    expect(outdoorClock({ date: DATE })).toEqual({ phase: 'none' });
    expect(outdoorClock({ date: DATE, tripDate: addDays(DATE, -1) })).toEqual({ phase: 'none' });
  });
  it('the next walk gets the drive, the later one does not', () => {
    const plan = (id: string, date: string, status: PlannedSession['status'] = 'planned') => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status }) as PlannedSession;
    const own = plan('ps_later', DATE);
    const earlier = plan('ps_eerder', '2026-12-03');
    const extra = { sessionId: own.id, templates, target: LOW_WALK, tripDate: addDays(DATE, 30) };
    expect(placeAdvice(input({ ...extra, plannedSessions: [own, earlier] }))).toMatchObject({ state: 'home', rule: 'D' });
    expect(state(placeAdvice(input({ ...extra, plannedSessions: [own, { ...earlier, status: 'skipped' }] })))).toBe('drive');
    const logged = { ...descentLog('gedaan', '2026-12-01', 80), plannedSessionId: earlier.id };
    expect(state(placeAdvice(input({ ...extra, plannedSessions: [own, earlier], logs: [logged] })))).toBe('drive');
    // The early one itself does get it.
    expect(state(placeAdvice(input({ ...extra, sessionId: earlier.id, date: earlier.scheduledDate, plannedSessions: [own, earlier] })))).toBe('drive');
  });
  it('the earlier training counts with the planned minutes, not with the length of the template', () => {
    const plan = (id: string, date: string, extra: Partial<PlannedSession> = {}) => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status: 'planned', ...extra }) as PlannedSession;
    const own = plan('ps_later', DATE);
    const extra = { sessionId: own.id, templates, target: LOW_WALK, tripDate: addDays(DATE, 30) };
    // An earlier walk you planned short does not reach the drive: this one gets it.
    const big = { ...hike, id: 'tpl_lang', weeklyProgression: undefined, durationVariants: { ...hike.durationVariants, full: 300 } } as SessionTemplate;
    const kept = plan('ps_eerder', '2026-12-03', { templateId: big.id, plannedMinutes: 30 });
    expect(state(placeAdvice(input({ ...extra, templates: [...templates, big], plannedSessions: [own, kept] })))).toBe('drive');
    // A short template already lengthened by "Langer en rijd" does.
    const short = { ...hike, id: 'tpl_kort', weeklyProgression: undefined, durationVariants: { ...hike.durationVariants, full: 30 } } as SessionTemplate;
    const longer = plan('ps_eerder', '2026-12-03', { templateId: short.id, plannedMinutes: 180 });
    expect(placeAdvice(input({ ...extra, templates: [...templates, short], plannedSessions: [own, longer] }))).toMatchObject({ state: 'home', rule: 'D' });
  });
});

describe('rule E: pain that descending presses on', () => {
  it.each(['Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet'])('%s: no drive because of the descent', (area) => {
    const a = placeAdvice(input({ tripDate: addDays(DATE, 30), logs: [painLog(addDays(TODAY, -3), area, 4)] }));
    expect(a).toMatchObject({ state: 'home', rule: 'E' });
    expect(a.kind === 'advice' && a.reason).toContain(`pijn in je ${area.toLowerCase()}`);
  });
  it('light pain, old pain or pain elsewhere does not stop the drive', () => {
    for (const log of [painLog(addDays(TODAY, -3), 'Knie', 2), painLog(addDays(TODAY, -20), 'Knie', 5), painLog(addDays(TODAY, -3), 'Schouder', 5)]) {
      expect(state(placeAdvice(input({ logs: [log] })))).toBe('drive');
    }
  });
  it('with pain no short drive either: only a hill within walking distance, otherwise home', () => {
    const pain = [painLog(addDays(TODAY, -2), 'Knie', 4)];
    expect(placeAdvice(input({ logs: pain, spots: [FAR, NEAR] }))).toMatchObject({ state: 'home', rule: 'E' });
    expect(placeAdvice(input({ logs: pain, spots: [FAR, NEAR, DIKE] }))).toMatchObject({ state: 'nearer', rule: 'E', spot: { travel: 'walk' } });
    // Without pain the short drive is fine.
    expect(placeAdvice(input({ template: hills, target: HILL_TARGET, spots: [FAR, NEAR] }))).toMatchObject({ state: 'nearer', spot: { travel: 'drive' } });
  });
  it('pain goes before rule A: the reason names the pain', () => {
    expect(rule(placeAdvice(input({ template: hills, target: HILL_TARGET, logs: [painLog(TODAY, 'Enkel', 3)] })))).toBe('E');
  });
});

describe('placeAdvice: deterministic and honest', () => {
  it('not every place was read: a hill that is there still counts, and nothing says there is none', () => {
    const none = { kind: 'none', cause: 'places' };
    const over = { spotsIncomplete: true, spots: [] };
    expect(placeAdvice(input(over))).toEqual(none);
    const near = placeAdvice(input({ ...over, spots: [NEAR] }));
    expect(near).toMatchObject({ state: 'nearer', spot: { spotId: 'dicht' } });
    expect(JSON.stringify(near)).not.toContain('geen echte heuvel');
    expect(placeAdvice(input({ ...over, template: hills, target: HILL_TARGET, minutes: 60 }))).toEqual(none);
    expect(placeAdvice(input({ ...over, spots: [FAR] }))).toMatchObject({ state: 'drive' });
    expect(placeAdvice(input({ ...over, logs: [painLog('2026-11-29', 'Knie', 4)] }))).toMatchObject({ state: 'home', rule: 'E' });
    expect(placeAdvice(input({ ...over, spotsIncomplete: false }))).toMatchObject({ state: 'home' });
  });

  it('twice the same input, and the places in another order: the same advice', () => {
    const a = input({ spots: [FAR, NEAR, DIKE, STAIRS], tripDate: addDays(DATE, 30), logs: [descentLog('l', addDays(DATE, -20), 320)] });
    expect(placeAdvice(a)).toStrictEqual(placeAdvice(a));
    expect(placeAdvice({ ...a, spots: [STAIRS, DIKE, NEAR, FAR] })).toStrictEqual(placeAdvice(a));
  });
  it('every reason is at most 40 words, without an em dash', () => {
    const cases: PlaceAdviceInput[] = [
      input(),
      input({ minutes: 60 }),
      input({ driveFactor: 'never' }),
      input({ template: hills, target: HILL_TARGET, spots: [NEAR] }),
      input({ template: long, target: LONG_TARGET, minutes: 75 }),
      input({ target: LOW_WALK, tripDate: addDays(DATE, 30) }),
      input({ target: LOW_WALK, tripDate: addDays(DATE, 5) }),
      input({ logs: [painLog(TODAY, 'Knie', 4)] }),
      input({ spots: [] }),
    ];
    for (const c of cases) {
      const text = placeAdviceText(placeAdvice(c));
      expect(text).toBeDefined();
      const all = `${text?.line} ${text?.miss ?? ''} ${text?.reason ?? ''}`;
      expect(all).not.toMatch(/[–—]/);
      expect((text?.reason ?? '').split(/\s+/).filter(Boolean).length).toBeLessThanOrEqual(40);
    }
  });
});
