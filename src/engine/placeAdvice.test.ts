import { describe, expect, it } from 'vitest';
import type { TrainingSpot } from '../data/trainingSpots';
import type { Place, SavedRoute } from '../models/place';
import type { RoutePoint, RouteTarget } from '../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { addDays } from '../utils/dates';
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

// Alles is nagemaakt: een startpunt dat nergens is en plekken die niet bestaan, op een afstand naar het noorden.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const north = (km: number) => ({ lat: START.lat + km / 111.2, lon: START.lon });
const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;

function spot(id: string, km: number, climbM: number, uses: TrainingSpot['uses'], kind = 'Stuwwal'): TrainingSpot {
  return { id, name: `Nepberg ${id}`, place: 'Nergens', province: 'Nergens', ...north(km), coordType: 'start', kind, climbM, example: '', uses, terrain: '', access: '', tip: '', region: 'elders', sources: [] };
}
// 20 km hemelsbreed: 26 km over de weg, 24 minuten rijden.
const FAR = spot('ver', 20, 60, ['bergop', 'bergaf', 'lange tocht']);
// 7 km: 9 km over de weg, 8 minuten rijden.
const NEAR = spot('dicht', 7, 25, ['bergop', 'heuvelintervallen', 'bergaf']);
// 2 km: te lopen, een klim van 12 m.
const DIKE = spot('dijk', 2, 12, ['bergop', 'bergaf']);
// Een trap telt nooit als rijden waard, ook niet als hij hoog is.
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

const stand = (a: PlaceAdvice) => (a.kind === 'advice' ? a.stand : a.cause);
const rule = (a: PlaceAdvice) => (a.kind === 'advice' ? a.rule : undefined);

describe('placeAdvice: geen advies, met de oorzaak', () => {
  it('geen hoogtemeters en geen wandeling: niets', () => {
    expect(placeAdvice(input({ template: easy, target: { distanceKm: 8, ascentM: 0 } }))).toEqual({ kind: 'none', cause: 'flat' });
    expect(placeAdviceText({ kind: 'none', cause: 'flat' })).toBeUndefined();
  });
  it('een fietstocht met hoogtemeters is geen wandeling: niets', () => {
    expect(placeAdvice(input({ template: byId('tpl_bike'), target: { distanceKm: 30, ascentM: 300 } }))).toEqual({ kind: 'none', cause: 'flat' });
  });
  it('geen startpunt, de lus wordt gezocht, de kaart antwoordde niet, de hoogte ontbrak', () => {
    expect(placeAdvice(input({ start: undefined }))).toEqual({ kind: 'none', cause: 'start' });
    expect(placeAdvice(input({ loop: { status: 'searching' } }))).toEqual({ kind: 'none', cause: 'searching' });
    expect(placeAdvice(input({ loop: { status: 'failed' } }))).toEqual({ kind: 'none', cause: 'terrain' });
    expect(placeAdvice(input({ loop: { status: 'found' } }))).toEqual({ kind: 'none', cause: 'height' });
    expect(placeAdviceText(placeAdvice(input({ loop: { status: 'searching' } })))?.line).toBe('Een lus zoeken vanaf je plek.');
  });
  it('haalt de lus vanaf je start het al, dan is er niets te rijden', () => {
    const a = placeAdvice(input({ loop: { status: 'found', ascentM: 380 } }));
    expect(a).toEqual({ kind: 'none', cause: 'fits', ascentM: 380, askedM: 500 });
    expect(placeAdviceText(a)?.line).toBe('Doe het hier: je lus haalt 380 m, je training vraagt 500.');
  });
});

describe('placeAdvice: de drie standen', () => {
  it('drive: echte heuvels, met de naam en de rijtijd', () => {
    const a = placeAdvice(input());
    expect(a).toMatchObject({ kind: 'advice', stand: 'drive', rule: 'C', spot: { name: 'Nepberg ver', minutes: 24, travel: 'drive', spotId: 'ver' } });
    expect(placeAdviceText(a)?.line).toBe('Rijden waard: Nepberg ver, 24 minuten rijden.');
    expect(placeAdviceText(a)?.miss).toBeUndefined();
  });
  it('nearer: een heuvel dichterbij, rond een kwartier', () => {
    const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR, NEAR] }));
    expect(a).toMatchObject({ stand: 'nearer', rule: 'A', spot: { spotId: 'dicht', minutes: 8, travel: 'drive' } });
    expect(placeAdviceText(a)?.line).toBe('Een heuvel dichterbij: Nepberg dicht, 8 minuten rijden.');
    // Een dijk van 12 m op loopafstand gaat voor, met het gemis van een kleine heuvel.
    const dike = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR, NEAR, DIKE] }));
    expect(dike).toMatchObject({ stand: 'nearer', spot: { spotId: 'dijk', travel: 'walk' }, miss: MISS_SMALL_HILL });
  });
  it('home: loopband op helling eerst bij hardlopen, de StairMaster als alternatief', () => {
    const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes: 60, spots: [FAR] }));
    expect(a).toMatchObject({ stand: 'home', rule: 'A', miss: MISS_REPEATS_HOME, indoor: { main: 'treadmill', alternative: 'stairmaster', mainKey: 'incline_treadmill_intervals', alternativeKey: 'stairmaster_intervals' } });
    expect(placeAdviceText(a)?.line).toBe('Doe het thuis: loopband op helling, of anders de StairMaster.');
  });
  it('een trap is nooit rijden waard', () => {
    expect(stand(placeAdvice(input({ spots: [STAIRS] })))).toBe('home');
  });
  it('buiten je rijtijd telt geen heuvel', () => {
    expect(stand(placeAdvice(input({ driveLimit: 15 })))).toBe('home');
    expect(stand(placeAdvice(input({ driveLimit: 0 })))).toBe('home');
    expect(stand(placeAdvice(input({ driveLimit: 'free' })))).toBe('drive');
  });
  it('een bewaarde plek met een passende route telt als echte heuvels', () => {
    const place: Place = { id: 'place_nep', name: 'Eigen heuvel', ...north(12), source: 'map', createdAt: '2026-11-13' };
    const route: SavedRoute = { id: 'r1', placeId: 'place_nep', name: 'Rondje 8 km', source: 'proposal', style: 'adventure', distanceM: 8000, ascentM: 380, points: [], createdAt: '2026-11-13' };
    const a = placeAdvice(input({ saved: { places: [place], routes: [route] } }));
    expect(a).toMatchObject({ stand: 'drive', spot: { placeId: 'place_nep', name: 'Eigen heuvel', routeId: 'r1' } });
  });
});

describe('regel 0: rijden loont alleen als de training lang genoeg is', () => {
  // 60 minuten, 24 minuten rijden: vanaf 2 keer (48) wel, vanaf 3 keer (72) niet.
  it.each([
    [2, 'drive', 'C'],
    [3, 'home', '0'],
    [4, 'home', '0'],
    ['never', 'home', '0'],
    [undefined, 'home', '0'],
  ] as const)('factor %s', (factor, want, why) => {
    const a = placeAdvice(input({ minutes: 60, driveFactor: factor }));
    expect(stand(a)).toBe(want);
    expect(rule(a)).toBe(why);
  });
  it('3 uur haalt ook 4 keer; Nooit blijft nooit, en nearer en home blijven', () => {
    expect(stand(placeAdvice(input({ driveFactor: 4 })))).toBe('drive');
    expect(stand(placeAdvice(input({ driveFactor: 'never' })))).toBe('home');
    expect(stand(placeAdvice(input({ driveFactor: 'never', spots: [FAR, NEAR] })))).toBe('nearer');
  });
  it('de reden noemt de getallen', () => {
    // Naar boven op 5 (I-185): 3 keer 24 is 72, de zin zegt 75, net als het voorstel Maak hem langer.
    const a = placeAdvice(input({ minutes: 60 }));
    expect(a.kind === 'advice' && a.reason).toContain('60 minuten training is te kort voor 24 minuten rijden: de rit loont vanaf 75 minuten.');
  });
  it('de instelling leest alles wat geen keuze is als het advies', () => {
    expect(DRIVE_FACTOR_ADVICE).toBe(3);
    for (const v of [2, 3, 4, 'never'] as const) expect(resolveDriveFactor(v)).toBe(v);
    for (const v of [undefined, 5, '3', null, 'nooit']) expect(resolveDriveFactor(v)).toBe(3);
  });
});

describe('regel A: korte heuvelherhalingen nooit rijden', () => {
  it('ook niet met een lange training, een bergdoel en een verlopen klok', () => {
    for (const minutes of [60, 240]) {
      const a = placeAdvice(input({ template: hills, target: HILL_TARGET, minutes, tripDate: addDays(DATE, 30), driveFactor: 2 }));
      expect(stand(a)).not.toBe('drive');
      expect(rule(a)).toBe('A');
    }
    // Heuvel op en af wandelen is een heuveltraining, aan de manier herkend.
    const walkRepeats = placeAdvice(input({ template: byId('tpl_bergconditie'), modalityKey: 'walking_hill_repeats', target: { distanceKm: 5, ascentM: 200 }, minutes: 180 }));
    expect(rule(walkRepeats)).toBe('A');
  });
});

describe('regel B: een lange duurloop met hoogtemeters', () => {
  it('zonder bergdoel en zonder heuvelachtig doel: thuis', () => {
    const a = placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75 }));
    expect(a).toMatchObject({ stand: 'home', rule: 'B', miss: MISS_TREADMILL, indoor: { main: 'treadmill' } });
  });
  it('met een trail als doel, daling boven het plafond en lang genoeg: rijden', () => {
    expect(stand(placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75, hillyRaceGoal: true })))).toBe('drive');
    // Onder het plafond van 150 m nooit.
    expect(stand(placeAdvice(input({ template: long, target: { ...LONG_TARGET, ascentM: HOME_CEILING_M }, minutes: 75, hillyRaceGoal: true })))).toBe('home');
  });
  it('de buitenklok die afloopt telt ook voor de duurloop', () => {
    const a = placeAdvice(input({ template: long, target: LONG_TARGET, minutes: 75, tripDate: addDays(DATE, 30) }));
    expect(a).toMatchObject({ stand: 'drive', rule: 'D' });
  });
});

describe('regel D: de buitenklok per fase', () => {
  // Een wandeling onder het plafond: alleen de klok kan de rit rechtvaardigen.
  const clockWalk = (daysToTrip: number, lastDaysAgo?: number, extra: Partial<PlaceAdviceInput> = {}) =>
    placeAdvice(input({ target: LOW_WALK, tripDate: addDays(DATE, daysToTrip), logs: lastDaysAgo === undefined ? [] : [descentLog('l1', addDays(DATE, -lastDaysAgo), 350)], ...extra }));

  it.each([
    ['meer dan 16 weken: één per 6 weken', 130, 40, 44],
    ['16 tot 8 weken: één per 4 weken', 80, 27, 30],
    ['8 tot 2 weken: één per 2 weken', 30, 13, 16],
  ])('%s', (_name, days, fresh, stale) => {
    expect(stand(clockWalk(days, fresh))).toBe('home');
    const due = clockWalk(days, stale);
    expect(due).toMatchObject({ stand: 'drive', rule: 'D' });
    expect(due.kind === 'advice' && due.reason).toContain(`Je laatste echte afdaling was ${stale} dagen geleden`);
  });
  it('de laatste 10 dagen: geen nieuwe of grotere afdaling, ook niet boven het plafond', () => {
    for (const days of [10, 7, 1]) {
      expect(clockWalk(days)).toMatchObject({ stand: 'home', rule: 'D' });
      expect(placeAdvice(input({ tripDate: addDays(DATE, days) }))).toMatchObject({ rule: 'D' });
    }
    expect(outdoorClock({ date: DATE, tripDate: addDays(DATE, 10) })).toEqual({ phase: 'taper', daysToTrip: 10 });
  });
  it('zonder echte afdaling in je logs loopt de klok af', () => {
    const a = clockWalk(30);
    expect(a.kind === 'advice' && a.reason).toContain('Je logs hebben nog geen echte afdaling van 300 m');
  });
  it('een trap, een loopband en minder dan 300 m tellen niet als echte afdaling', () => {
    const date = addDays(DATE, -3);
    const stair = descentLog('s', date, 400, { templateId: 'tpl_stairs_down' });
    const band = descentLog('b', date, 0, { outdoorData: undefined, cardioData: { durationMinutes: 60, elevationGainM: 500, environment: 'treadmill' } as SessionLog['cardioData'] });
    const small = descentLog('k', date, 250);
    for (const log of [stair, band, small]) expect(stand(clockWalk(30, undefined, { logs: [log] }))).toBe('drive');
    expect(stand(clockWalk(30, undefined, { logs: [descentLog('e', date, 300)] }))).toBe('home');
    // Ook met een daling op het log (Warden 29 november): een loopband, een StairMaster of een binnenmanier telt niet.
    const bandLoss = descentLog('bl', date, 400, { outdoorData: { durationMinutes: 60, elevationGainM: 400, elevationLossM: 400, environment: 'treadmill' } as SessionLog['outdoorData'] });
    const stairMaster = descentLog('sm', date, 400, { outdoorData: { durationMinutes: 60, elevationLossM: 400, modality: 'stairmaster' } as SessionLog['outdoorData'] });
    const indoorWay = descentLog('iw', date, 400, { outdoorData: { durationMinutes: 60, elevationLossM: 400, modality: 'incline_treadmill' } as SessionLog['outdoorData'] });
    for (const log of [bandLoss, stairMaster, indoorWay]) expect(stand(clockWalk(30, undefined, { logs: [log] }))).toBe('drive');
    const outdoorWay = descentLog('ow', date, 400, { outdoorData: { durationMinutes: 180, elevationLossM: 400, modality: 'hill_hike', environment: 'outdoor' } as SessionLog['outdoorData'] });
    expect(stand(clockWalk(30, undefined, { logs: [outdoorWay] }))).toBe('home');
  });
  it('zonder bergdoel geen klok: een lage wandeling blijft thuis', () => {
    expect(placeAdvice(input({ target: LOW_WALK }))).toMatchObject({ stand: 'home', rule: 'C' });
    // Een wandeling met daling boven het plafond rijdt ook zonder bergdoel (regel C, punt 1).
    expect(stand(placeAdvice(input()))).toBe('drive');
    expect(outdoorClock({ date: DATE })).toEqual({ phase: 'none' });
    expect(outdoorClock({ date: DATE, tripDate: addDays(DATE, -1) })).toEqual({ phase: 'none' });
  });
  it('de eerstvolgende wandeling krijgt de rit, de latere niet', () => {
    const plan = (id: string, date: string, status: PlannedSession['status'] = 'planned') => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status }) as PlannedSession;
    const own = plan('ps_later', DATE);
    const earlier = plan('ps_eerder', '2026-12-03');
    const extra = { sessionId: own.id, templates, target: LOW_WALK, tripDate: addDays(DATE, 30) };
    expect(placeAdvice(input({ ...extra, plannedSessions: [own, earlier] }))).toMatchObject({ stand: 'home', rule: 'D' });
    expect(stand(placeAdvice(input({ ...extra, plannedSessions: [own, { ...earlier, status: 'skipped' }] })))).toBe('drive');
    const logged = { ...descentLog('gedaan', '2026-12-01', 80), plannedSessionId: earlier.id };
    expect(stand(placeAdvice(input({ ...extra, plannedSessions: [own, earlier], logs: [logged] })))).toBe('drive');
    // De vroege zelf krijgt hem wel.
    expect(stand(placeAdvice(input({ ...extra, sessionId: earlier.id, date: earlier.scheduledDate, plannedSessions: [own, earlier] })))).toBe('drive');
  });
  it('de eerdere training telt met de geplande minuten, niet met de lengte van het sjabloon (I-195)', () => {
    const plan = (id: string, date: string, extra: Partial<PlannedSession> = {}) => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status: 'planned', ...extra }) as PlannedSession;
    const own = plan('ps_later', DATE);
    const extra = { sessionId: own.id, templates, target: LOW_WALK, tripDate: addDays(DATE, 30) };
    // Een eerdere wandeling die je kort plande haalt de rit niet: deze krijgt hem.
    const big = { ...hike, id: 'tpl_lang', weeklyProgression: undefined, durationVariants: { ...hike.durationVariants, full: 300 } } as SessionTemplate;
    const kept = plan('ps_eerder', '2026-12-03', { templateId: big.id, plannedMinutes: 30 });
    expect(stand(placeAdvice(input({ ...extra, templates: [...templates, big], plannedSessions: [own, kept] })))).toBe('drive');
    // Een kort sjabloon dat Langer en rijd al langer maakte haalt hem wel.
    const short = { ...hike, id: 'tpl_kort', weeklyProgression: undefined, durationVariants: { ...hike.durationVariants, full: 30 } } as SessionTemplate;
    const longer = plan('ps_eerder', '2026-12-03', { templateId: short.id, plannedMinutes: 180 });
    expect(placeAdvice(input({ ...extra, templates: [...templates, short], plannedSessions: [own, longer] }))).toMatchObject({ stand: 'home', rule: 'D' });
  });
});

describe('regel E: pijn waar dalen op drukt', () => {
  it.each(['Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet'])('%s: geen rit vanwege de afdaling', (area) => {
    const a = placeAdvice(input({ tripDate: addDays(DATE, 30), logs: [painLog(addDays(TODAY, -3), area, 4)] }));
    expect(a).toMatchObject({ stand: 'home', rule: 'E' });
    expect(a.kind === 'advice' && a.reason).toContain(`pijn in je ${area.toLowerCase()}`);
  });
  it('lichte pijn, oude pijn of pijn elders houdt de rit niet tegen', () => {
    for (const log of [painLog(addDays(TODAY, -3), 'Knie', 2), painLog(addDays(TODAY, -20), 'Knie', 5), painLog(addDays(TODAY, -3), 'Schouder', 5)]) {
      expect(stand(placeAdvice(input({ logs: [log] })))).toBe('drive');
    }
  });
  it('met pijn ook geen korte rit: alleen een heuvel op loopafstand, anders thuis', () => {
    const pain = [painLog(addDays(TODAY, -2), 'Knie', 4)];
    expect(placeAdvice(input({ logs: pain, spots: [FAR, NEAR] }))).toMatchObject({ stand: 'home', rule: 'E' });
    expect(placeAdvice(input({ logs: pain, spots: [FAR, NEAR, DIKE] }))).toMatchObject({ stand: 'nearer', rule: 'E', spot: { travel: 'walk' } });
    // Zonder pijn mag de korte rit wel.
    expect(placeAdvice(input({ template: hills, target: HILL_TARGET, spots: [FAR, NEAR] }))).toMatchObject({ stand: 'nearer', spot: { travel: 'drive' } });
  });
  it('pijn gaat voor regel A: de reden noemt de pijn', () => {
    expect(rule(placeAdvice(input({ template: hills, target: HILL_TARGET, logs: [painLog(TODAY, 'Enkel', 3)] })))).toBe('E');
  });
});

describe('placeAdvice: deterministisch en eerlijk', () => {
  it('twee keer dezelfde invoer, en de gids in een andere volgorde: hetzelfde advies', () => {
    const a = input({ spots: [FAR, NEAR, DIKE, STAIRS], tripDate: addDays(DATE, 30), logs: [descentLog('l', addDays(DATE, -20), 320)] });
    expect(placeAdvice(a)).toStrictEqual(placeAdvice(a));
    expect(placeAdvice({ ...a, spots: [STAIRS, DIKE, NEAR, FAR] })).toStrictEqual(placeAdvice(a));
  });
  it('elke reden is hoogstens 40 woorden, zonder gedachtestreepje', () => {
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
