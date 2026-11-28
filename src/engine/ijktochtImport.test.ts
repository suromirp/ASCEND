// I-170: de ijktocht en een tocht van het horloge, de vergelijking gelijk met gelijk, en de instelling op één regel.
// Alles hier is nagemaakt. Vandaag is woensdag 11 november 2026.
import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { ActivityDetail } from '../models/activityDetail';
import type { TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionLog } from '../models/training';
import type { RowContext } from './settingsDefs/types';
import type { AppSettings } from '../storage/database';
import { mondayOfWeek } from '../utils/dates';
import { activityToDraft, candidatePlanned, fallbackTemplate, proposeMatch, type ExternalActivity } from './activityImport';
import { linkCandidates } from './missedTraining';
import { CALIBRATION_TEMPLATE_ID, calibrationAdvice, calibrationContext, calibrationLogs, calibrationView, readCalibration } from './ijktocht';
import { descentClockContext } from './descentClock';
import { isRowShown } from '../data/settingsLayout';

const TODAY = '2026-11-11';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

const planned = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 });
const hike = (date: string, over: Partial<ExternalActivity> = {}): ExternalActivity => ({
  externalId: `test:${date}`, source: 'garmin', start: `${date}T09:00:00`, kind: 'hike', durationSec: 3600, distanceM: 6000, elevationGainM: 300, treadmill: false, ...over,
});
const asLog = (draft: ReturnType<typeof activityToDraft>, id: string): SessionLog => ({ ...draft, id } as SessionLog);
const easyRun: SessionLog = { id: 'run', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-11-02', completedAt: '2026-11-02T10:00:00Z', variant: 'full', durationMinutes: 40 } as SessionLog;
const context = { intervalDays: 42, trips: [] };
const adviceWith = (logs: SessionLog[], plannedSessions: PlannedSession[] = []) =>
  calibrationAdvice({ today: TODAY, logs, plannedSessions, templates, context, respondedIds: new Set(), restDay: 1 });

describe('een ijktocht van het horloge', () => {
  it('gekoppeld aan een geplande ijktocht op dezelfde dag telt hij', () => {
    const session = planned('ijk', CALIBRATION_TEMPLATE_ID, '2026-11-07');
    const match = proposeMatch(hike('2026-11-07'), [session], templates, [])!;
    expect(match.template.id).toBe(CALIBRATION_TEMPLATE_ID);
    const log = asLog(activityToDraft(hike('2026-11-07'), match.template, match.session), 'l1');
    expect(calibrationLogs([log], TODAY).map((l) => l.id)).toEqual(['l1']);
  });

  it('los binnengekomen valt hij op Wandeling of Bergtocht en telt niet stil mee; de nulmeting blijft een voorstel', () => {
    const t = fallbackTemplate(hike('2026-11-07'), templates)!;
    expect(t.id).not.toBe(CALIBRATION_TEMPLATE_ID);
    const loose = asLog(activityToDraft(hike('2026-11-07'), t), 'l2');
    expect(calibrationLogs([loose], TODAY)).toEqual([]);
    const [advice] = adviceWith([easyRun, loose]);
    expect(advice.title).toBe('Een nulmeting voor de berg');
    // De uitleg zegt hoe je zo'n tocht wel laat tellen.
    expect(advice.why).toContain('Andere training en IJktocht');
  });

  it('bij Andere training zelf als IJktocht opgeslagen telt hij, en dan komt de nulmeting niet terug', () => {
    const own = asLog(activityToDraft(hike('2026-11-07'), byId.get(CALIBRATION_TEMPLATE_ID)!), 'l3');
    expect(calibrationLogs([own], TODAY).map((l) => l.id)).toEqual(['l3']);
    expect(adviceWith([easyRun, own])).toEqual([]);
  });
});

describe('koppelen: een ijktocht alleen op zijn eigen dag', () => {
  const session = planned('ijk', CALIBRATION_TEMPLATE_ID, '2026-11-07');
  const walk = planned('walk', 'tpl_walk', '2026-11-05');

  it('een wandeling van twee dagen ernaast wordt nooit de ijktocht, ook niet bij Andere training', () => {
    const ids = (opts: Parameters<typeof candidatePlanned>[4]) => candidatePlanned(hike('2026-11-05'), [session, walk], templates, [], opts).map((m) => m.session.id);
    expect(ids({})).toEqual(['walk']);
    expect(ids({ anyKind: true })).toEqual(['walk']);
  });

  it('op de dag zelf wel', () => {
    expect(candidatePlanned(hike('2026-11-07'), [session], templates, [], { anyKind: true }).map((m) => m.session.id)).toEqual(['ijk']);
  });

  it('een gewone training houdt het venster van zes dagen', () => {
    expect(candidatePlanned(hike('2026-11-11'), [walk], templates, []).map((m) => m.session.id)).toEqual(['walk']);
  });

  it('koppelen achteraf: een losse bergtocht van een dag later wordt niet de ijktocht, een van dezelfde dag wel', () => {
    const looseOn = (date: string) => asLog(activityToDraft(hike(date), byId.get('tpl_mountain_hike')!), `loose-${date}`);
    expect(linkCandidates({ plannedSessions: [session], logs: [looseOn('2026-11-08')], templates, today: TODAY }).size).toBe(0);
    expect(linkCandidates({ plannedSessions: [session], logs: [looseOn('2026-11-07')], templates, today: TODAY }).get('ijk')?.id).toBe('loose-2026-11-07');
  });
});

// Een nagemaakt profiel van 60 minuten in beweging, zonder klimmen van het horloge (alleen de stijging van de hele tocht).
const flatDetail = (movingSec: number): ActivityDetail => ({
  version: 1, source: 'garmin' as never, sliceCount: 12, movingSec,
  slices: Array.from({ length: 12 }, () => ({ sec: movingSec / 12, distanceM: 500, gainM: 25, lossM: 25, heartRate: 120 })),
  stretches: [], quality: { heartRateCoveragePct: 100 },
});
const ijk = (date: string, over: Partial<SessionLog> = {}, minutes = 60): SessionLog => ({
  id: `ijk-${date}`, templateId: CALIBRATION_TEMPLATE_ID, type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes,
  outdoorData: { durationMinutes: minutes, distanceKm: 6, elevationGainM: 300, backpackWeightKg: 8, source: 'garmin' }, ...over,
} as SessionLog);

describe('klimtempo over de hele tocht: gelijk met gelijk', () => {
  it('met profiel de tijd in beweging, zonder de duur met pauzes; beide staan erbij', () => {
    const withDetail = readCalibration(ijk('2026-10-03', { durationMinutes: 75, outdoorData: { durationMinutes: 75, distanceKm: 6, elevationGainM: 300, source: 'garmin' }, detail: flatDetail(3600) }), []);
    expect(withDetail.climb).toEqual({ metresPerHour: 300, basis: 'geheel', time: 'beweging', perTotal: 240 });
    expect(readCalibration(ijk('2026-10-03'), []).climb).toEqual({ metresPerHour: 300, basis: 'geheel', time: 'totaal', perTotal: 300 });
  });

  it('de ene met profiel en de andere zonder: allebei over de duur met pauzes, nooit beweging tegen totaal', () => {
    // Vorige keer 60 minuten zonder profiel (300 m per uur met pauzes). Nu 75 minuten met pauzes, waarvan 60 in beweging:
    // in beweging ook 300, met pauzes 240. Beweging tegen totaal zou "gelijk" zeggen; gelijk met gelijk is het trager.
    const before = ijk('2026-08-22');
    const now = ijk('2026-10-03', { durationMinutes: 75, outdoorData: { durationMinutes: 75, distanceKm: 6, elevationGainM: 300, backpackWeightKg: 8, source: 'garmin' }, detail: flatDetail(3600) });
    const v = calibrationView([before, now], [])!;
    expect(v.lines[0].text).toBe('Trager: 240 m per uur, vorige keer 300. Allebei over de hele tijd, met pauzes.');
    expect(v.row).toBe('trager bergop dan vorige keer');
  });

  it('beide met profiel: de tijd in beweging', () => {
    const v = calibrationView([ijk('2026-08-22', { detail: flatDetail(3600) }), ijk('2026-10-03', { detail: flatDetail(3600) })], [])!;
    expect(v.lines[0].text).toBe('Gelijk: 300 m per uur, vorige keer 300. Een verschil onder 8 procent is ruis.');
  });
});

describe('voorbehoud bij kort tegen volledig', () => {
  it('de ene keer 45 en de andere keer 60 minuten geeft een voorbehoud', () => {
    const short = ijk('2026-08-22', { variant: 'short' }, 45);
    const v = calibrationView([short, ijk('2026-10-03')], [])!;
    expect(v.caveats).toContain('Deze keer volledig, 60 minuten; vorige keer kort, 45 minuten. Het laatste derde valt dan op een ander moment, dus vooral de hartslag aan het eind zegt minder.');
  });

  it('een tocht van het horloge zonder variant: de duur beslist', () => {
    const v = calibrationView([ijk('2026-08-22', { variant: 'custom' }, 46), ijk('2026-10-03', { variant: 'custom' }, 61)], [])!;
    expect(v.caveats.some((c) => c.startsWith('Deze keer volledig'))).toBe(true);
  });

  it('twee keer volledig: geen voorbehoud', () => {
    expect(calibrationView([ijk('2026-08-22'), ijk('2026-10-03', {}, 58)], [])!.caveats).toEqual([]);
  });
});

describe('de instelling IJktocht: één regel met de afdaalklok', () => {
  const race = { id: 'r', name: '10 km', status: 'active', kind: 'run_race', targetDate: '2027-04-01', requirements: [], createdAt: '', updatedAt: '', priority: 1 } as unknown as TrainingGoal;
  const mountain = { id: 'g', name: 'Huttentocht', status: 'active', kind: 'trek_hut', targetDate: '2027-07-01', requirements: [], createdAt: '', updatedAt: '' } as unknown as TrainingGoal;
  const ctx = (over: Partial<RowContext>): RowContext => ({
    garmin: false, healthConnect: false, activities: false, sendToWatch: false, macroFactorExport: false, goal: false, program: false, trek: false, trekGoal: false,
    mountain: false, strengthInApp: true, strengthTrainings: false, longSundayVisible: true, noGoal: false, sameDayAllowed: true, folderSupported: false,
    noticeAvailable: false, timed: false, liveUpdate: false, bodyFat: false, ...over,
  });
  const settings = {} as AppSettings;

  it('een bergdoel dat geen hoofddoel is: het voorstel komt, dus de instelling staat er', () => {
    // De vraag van de afdaalklok bij het advies is ook die van de ijktocht.
    const mountainNow = !!descentClockContext('advies', [race, mountain], new Set(), [], TODAY);
    expect(mountainNow).toBe(true);
    expect(calibrationContext(undefined, [race, mountain], new Set(), [], TODAY)).toBeDefined();
    expect(isRowShown('ijktocht', settings, ctx({ mountain: mountainNow }))).toBe(true);
    expect(isRowShown('afdaalklok', settings, ctx({ mountain: mountainNow }))).toBe(true);
  });

  it('zonder doel, tocht of berg staan ze er niet; met een hoofddoel of tocht nog steeds wel', () => {
    for (const id of ['ijktocht', 'afdaalklok']) {
      expect(isRowShown(id, settings, ctx({})), id).toBe(false);
      expect(isRowShown(id, settings, ctx({ goal: true })), id).toBe(true);
      expect(isRowShown(id, settings, ctx({ trek: true })), id).toBe(true);
    }
  });
});
