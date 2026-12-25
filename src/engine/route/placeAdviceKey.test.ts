// The key trek in the place line and the number for "Maak hem langer". Everything is made up.
import { describe, expect, it } from 'vitest';
import type { TrainingSpot } from '../../data/trainingSpots';
import type { Program } from '../../models/program';
import type { RoutePoint, RouteTarget } from '../../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import { placeAdvice, type PlaceAdviceInput } from './placeAdvice';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const north = (km: number) => ({ lat: START.lat + km / 111.2, lon: START.lon });
const { templates } = buildDefaultProgramData();
const hike = templates.find((t) => t.id === 'tpl_mountain_hike') as SessionTemplate;
// 20 km straight: 24 minutes drive.
const FAR: TrainingSpot = { id: 'ver', name: 'Nepberg ver', place: 'Nergens', province: 'Nergens', ...north(20), coordType: 'start', kind: 'Stuwwal', climbM: 60, example: '', uses: ['bergop', 'bergaf', 'lange tocht'], terrain: '', access: '', tip: '', sources: [] };
const DATE = '2026-12-05';
const TODAY = '2026-12-01';
const LOW_WALK: RouteTarget = { distanceKm: 6, ascentM: 120, hillRepeats: false };
// The rucksack goal is what the standard programme's walk already asks.
const PROGRAM = { id: 'p', name: 'P', startDate: '2026-01-05', phases: [], packTargetKg: 6 } as unknown as Program;

const plan = (id: string, date: string, plannedMinutes?: number) => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status: 'planned', ...(plannedMinutes ? { plannedMinutes } : {}) }) as PlannedSession;
function descentLog(id: string, date: string, lossM: number, extra: Partial<SessionLog> = {}): SessionLog {
  return { id, templateId: 'tpl_mountain_hike', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 120, outdoorData: { durationMinutes: 120, elevationGainM: lossM, elevationLossM: lossM, environment: 'outdoor', backpackWeightKg: 4 }, ...extra } as SessionLog;
}
const painLog = (date: string) => ({ ...descentLog(`pijn-${date}`, date, 0), outdoorData: undefined, painReports: [{ area: 'Knie', score: 4 }] }) as SessionLog;

const own = plan('ps_eigen', DATE, 240);
// A fresh real descent: the clock is not due.
const fresh = descentLog('vers', addDays(DATE, -5), 400);
function input(over: Partial<PlaceAdviceInput> = {}): PlaceAdviceInput {
  return { template: hike, date: DATE, today: TODAY, minutes: 240, target: LOW_WALK, start: START, loop: { status: 'found', ascentM: 40 }, spots: [FAR], tripDate: addDays(DATE, 30), sessionId: own.id, plannedSessions: [own], templates, logs: [fresh], ...over };
}

describe('rule K: the key trek goes before the outdoor clock', () => {
  it('the dress rehearsal drives, even below the ceiling and with a fresh descent', () => {
    const a = placeAdvice(input());
    expect(a).toMatchObject({ state: 'drive', rule: 'K', key: { kind: 'rehearsal' } });
    expect(a.kind === 'advice' && a.reason).toContain('generale repetitie');
    // Without a key trek (too short for a rehearsal) it stays home.
    expect(placeAdvice(input({ minutes: 150, plannedSessions: [plan(own.id, DATE, 150)] }))).toMatchObject({ state: 'home' });
  });
  it('drives past a real hill within walking distance, and takes that hill when there is no drive', () => {
    const walk = { ...FAR, id: 'loop', ...north(2), climbM: 40 };
    expect(placeAdvice(input({ spots: [walk, FAR] }))).toMatchObject({ state: 'drive', rule: 'K', spot: { spotId: 'ver' } });
    expect(placeAdvice(input({ spots: [walk] }))).toMatchObject({ state: 'nearer', spot: { spotId: 'loop' } });
  });
  it('the clock does not go to an earlier training when this one is the key trek', () => {
    const earlier = plan('ps_eerder', '2026-12-03', 120);
    const noFresh = { logs: [], plannedSessions: [own, earlier] };
    expect(placeAdvice(input({ ...noFresh, minutes: 120, plannedSessions: [plan(own.id, DATE, 120), earlier] }))).toMatchObject({ state: 'home', rule: 'D' });
    expect(placeAdvice(input(noFresh))).toMatchObject({ state: 'drive', rule: 'K' });
  });
  it('the first time with your trek weight drives too', () => {
    const a = placeAdvice(input({ minutes: 150, plannedSessions: [plan(own.id, DATE, 150)], program: PROGRAM }));
    expect(a).toMatchObject({ state: 'drive', rule: 'K', key: { kind: 'firstPack', packKg: 6, tripPackKg: 6 } });
    expect(a.kind === 'advice' && a.reason).toContain('tochtgewicht van 6 kg');
  });
  it('too short for the drive: rule 0 with the number of Maak hem langer, rounded to 5', () => {
    const a = placeAdvice(input({ minutes: 60, plannedSessions: [plan(own.id, DATE, 60)], program: PROGRAM }));
    expect(a).toMatchObject({ state: 'home', rule: '0', key: { kind: 'firstPack' }, pays: { minutes: 75, spot: { name: 'Nepberg ver', minutes: 24 } } });
    expect(a.kind === 'advice' && a.reason).toContain('de rit loont vanaf 75 minuten.');
  });
  it('rule 0 switches on the rounded number: 73 minutes is still too short, 75 makes it', () => {
    const at = (m: number) => placeAdvice(input({ minutes: m, plannedSessions: [plan(own.id, DATE, m)], program: PROGRAM }));
    expect(at(73)).toMatchObject({ rule: '0', pays: { minutes: 75 } });
    expect(at(75)).toMatchObject({ state: 'drive', rule: 'K' });
  });
  it('pain and the taper go before the key trek', () => {
    expect(placeAdvice(input({ logs: [fresh, painLog(addDays(TODAY, -2))] }))).toMatchObject({ state: 'home', rule: 'E' });
    expect(placeAdvice(input({ tripDate: addDays(DATE, 7), program: PROGRAM }))).toMatchObject({ state: 'home', rule: 'D' });
  });
  it('no walk, no key trek', () => {
    const long = templates.find((t) => t.id === 'tpl_long_run') as SessionTemplate;
    const a = placeAdvice(input({ template: long, target: { distanceKm: 14, ascentM: 120, hillRepeats: false }, program: PROGRAM }));
    expect(a.kind === 'advice' ? a.rule : a.cause).not.toBe('K');
  });
});
