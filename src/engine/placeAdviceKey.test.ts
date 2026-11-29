// De sleuteltocht in de plekregel (I-186) en het getal voor Maak hem langer (I-185). Alles is nagemaakt.
import { describe, expect, it } from 'vitest';
import type { TrainingSpot } from '../data/trainingSpots';
import type { Program } from '../models/program';
import type { RoutePoint, RouteTarget } from '../models/route';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { addDays } from '../utils/dates';
import { placeAdvice, type PlaceAdviceInput } from './placeAdvice';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const north = (km: number) => ({ lat: START.lat + km / 111.2, lon: START.lon });
const { templates } = buildDefaultProgramData();
const hike = templates.find((t) => t.id === 'tpl_mountain_hike') as SessionTemplate;
// 20 km hemelsbreed: 24 minuten rijden.
const FAR: TrainingSpot = { id: 'ver', name: 'Nepberg ver', place: 'Nergens', province: 'Nergens', ...north(20), coordType: 'start', kind: 'Stuwwal', climbM: 60, example: '', uses: ['bergop', 'bergaf', 'lange tocht'], terrain: '', access: '', tip: '', region: 'elders', sources: [] };
const DATE = '2026-12-05';
const TODAY = '2026-12-01';
const LOW_WALK: RouteTarget = { distanceKm: 6, ascentM: 120, hillRepeats: false };
// Het rugzakdoel is wat de wandeling uit het standaardprogramma al vraagt.
const PROGRAM = { id: 'p', name: 'P', startDate: '2026-01-05', phases: [], packTargetKg: 6 } as unknown as Program;

const plan = (id: string, date: string, plannedMinutes?: number) => ({ id, templateId: 'tpl_mountain_hike', scheduledDate: date, weekStartDate: date, status: 'planned', ...(plannedMinutes ? { plannedMinutes } : {}) }) as PlannedSession;
function descentLog(id: string, date: string, lossM: number, extra: Partial<SessionLog> = {}): SessionLog {
  return { id, templateId: 'tpl_mountain_hike', type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 120, outdoorData: { durationMinutes: 120, elevationGainM: lossM, elevationLossM: lossM, environment: 'outdoor', backpackWeightKg: 4 }, ...extra } as SessionLog;
}
const painLog = (date: string) => ({ ...descentLog(`pijn-${date}`, date, 0), outdoorData: undefined, painReports: [{ area: 'Knie', score: 4 }] }) as SessionLog;

const own = plan('ps_eigen', DATE, 240);
// Een verse echte afdaling: de klok is niet aan de beurt.
const fresh = descentLog('vers', addDays(DATE, -5), 400);
function input(over: Partial<PlaceAdviceInput> = {}): PlaceAdviceInput {
  return { template: hike, date: DATE, today: TODAY, minutes: 240, target: LOW_WALK, start: START, loop: { status: 'found', ascentM: 40 }, spots: [FAR], tripDate: addDays(DATE, 30), sessionId: own.id, plannedSessions: [own], templates, logs: [fresh], ...over };
}

describe('regel K: de sleuteltocht gaat voor de buitenklok', () => {
  it('de generale repetitie rijdt, ook onder het plafond en met een verse afdaling', () => {
    const a = placeAdvice(input());
    expect(a).toMatchObject({ stand: 'drive', rule: 'K', key: { kind: 'rehearsal' } });
    expect(a.kind === 'advice' && a.reason).toContain('generale repetitie');
    // Zonder sleuteltocht (te kort voor een repetitie) blijft hij thuis, zoals voorheen.
    expect(placeAdvice(input({ minutes: 150, plannedSessions: [plan(own.id, DATE, 150)] }))).toMatchObject({ stand: 'home' });
  });
  it('de klok gaat niet naar een eerdere training als deze de sleuteltocht is', () => {
    const earlier = plan('ps_eerder', '2026-12-03', 120);
    const noFresh = { logs: [], plannedSessions: [own, earlier] };
    expect(placeAdvice(input({ ...noFresh, minutes: 120, plannedSessions: [plan(own.id, DATE, 120), earlier] }))).toMatchObject({ stand: 'home', rule: 'D' });
    expect(placeAdvice(input(noFresh))).toMatchObject({ stand: 'drive', rule: 'K' });
  });
  it('de eerste keer met je tochtgewicht rijdt ook', () => {
    const a = placeAdvice(input({ minutes: 150, plannedSessions: [plan(own.id, DATE, 150)], program: PROGRAM }));
    expect(a).toMatchObject({ stand: 'drive', rule: 'K', key: { kind: 'firstPack', packKg: 6, tripPackKg: 6 } });
    expect(a.kind === 'advice' && a.reason).toContain('tochtgewicht van 6 kg');
  });
  it('te kort voor de rit: regel 0 met het getal van Maak hem langer, op 5 afgerond', () => {
    const a = placeAdvice(input({ minutes: 60, plannedSessions: [plan(own.id, DATE, 60)], program: PROGRAM }));
    expect(a).toMatchObject({ stand: 'home', rule: '0', key: { kind: 'firstPack' }, pays: { minutes: 75, spot: { name: 'Nepberg ver', minutes: 24 } } });
    expect(a.kind === 'advice' && a.reason).toContain('de rit loont vanaf 75 minuten.');
  });
  it('regel 0 schakelt op het afgeronde getal: 73 minuten is nog te kort, 75 haalt het', () => {
    const at = (m: number) => placeAdvice(input({ minutes: m, plannedSessions: [plan(own.id, DATE, m)], program: PROGRAM }));
    expect(at(73)).toMatchObject({ rule: '0', pays: { minutes: 75 } });
    expect(at(75)).toMatchObject({ stand: 'drive', rule: 'K' });
  });
  it('pijn en de afbouw gaan voor de sleuteltocht', () => {
    expect(placeAdvice(input({ logs: [fresh, painLog(addDays(TODAY, -2))] }))).toMatchObject({ stand: 'home', rule: 'E' });
    expect(placeAdvice(input({ tripDate: addDays(DATE, 7), program: PROGRAM }))).toMatchObject({ stand: 'home', rule: 'D' });
  });
  it('geen wandeling, geen sleuteltocht', () => {
    const long = templates.find((t) => t.id === 'tpl_long_run') as SessionTemplate;
    const a = placeAdvice(input({ template: long, target: { distanceKm: 14, ascentM: 120, hillRepeats: false }, program: PROGRAM }));
    expect(a.kind === 'advice' ? a.rule : a.cause).not.toBe('K');
  });
});
