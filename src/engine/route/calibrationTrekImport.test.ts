// The test walk and a walk from the watch, compared like for like. Everything here is made up.
import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { ActivityDetail } from '../../models/activityDetail';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { RowContext } from '../settings/settingsDefs/types';
import type { AppSettings } from '../../storage/core/database';
import { mondayOfWeek } from '../../utils/dates';
import { activityToDraft } from '../integrations/activityImport/activityDraft';
import { candidatePlanned, proposeMatch } from '../integrations/activityImport/plannedMatch';
import { fallbackTemplate } from '../integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { linkCandidates } from '../week/missedTraining';
import { CALIBRATION_TEMPLATE_ID, calibrationAdvice, calibrationContext, calibrationLogs, calibrationView, readCalibration } from './calibrationTrek';
import { descentClockContext } from './descentClock';
import { isRowShown } from '../../data/settingsLayout';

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

describe('a calibration trek from the watch', () => {
  it('linked to a planned calibration trek on the same day it counts', () => {
    const session = planned('ijk', CALIBRATION_TEMPLATE_ID, '2026-11-07');
    const match = proposeMatch(hike('2026-11-07'), [session], templates, [])!;
    expect(match.template.id).toBe(CALIBRATION_TEMPLATE_ID);
    const log = asLog(activityToDraft(hike('2026-11-07'), match.template, match.session), 'l1');
    expect(calibrationLogs([log], TODAY).map((l) => l.id)).toEqual(['l1']);
  });

  it('coming in unlinked it falls on Wandeling or Bergtocht and does not count silently; the baseline remains a proposal', () => {
    const t = fallbackTemplate(hike('2026-11-07'), templates)!;
    expect(t.id).not.toBe(CALIBRATION_TEMPLATE_ID);
    const loose = asLog(activityToDraft(hike('2026-11-07'), t), 'l2');
    expect(calibrationLogs([loose], TODAY)).toEqual([]);
    const [advice] = adviceWith([easyRun, loose]);
    expect(advice.title).toBe('Een nulmeting voor de berg');
    // The explanation says how to make such a walk count.
    expect(advice.why).toContain('Andere training en IJktocht');
  });

  it('saved as IJktocht yourself under Andere training it counts, and then the baseline does not come back', () => {
    const own = asLog(activityToDraft(hike('2026-11-07'), byId.get(CALIBRATION_TEMPLATE_ID)!), 'l3');
    expect(calibrationLogs([own], TODAY).map((l) => l.id)).toEqual(['l3']);
    expect(adviceWith([easyRun, own])).toEqual([]);
  });
});

describe('linking: a calibration trek only on its own day', () => {
  const session = planned('ijk', CALIBRATION_TEMPLATE_ID, '2026-11-07');
  const walk = planned('walk', 'tpl_walk', '2026-11-05');

  it('a walk from two days away never becomes the calibration trek, not under Andere training either', () => {
    const ids = (opts: Parameters<typeof candidatePlanned>[4]) => candidatePlanned(hike('2026-11-05'), [session, walk], templates, [], opts).map((m) => m.session.id);
    expect(ids({})).toEqual(['walk']);
    expect(ids({ anyKind: true })).toEqual(['walk']);
  });

  it('on the day itself it does', () => {
    expect(candidatePlanned(hike('2026-11-07'), [session], templates, [], { anyKind: true }).map((m) => m.session.id)).toEqual(['ijk']);
  });

  it('an ordinary training keeps the window of six days', () => {
    expect(candidatePlanned(hike('2026-11-11'), [walk], templates, []).map((m) => m.session.id)).toEqual(['walk']);
  });

  it('linking afterwards: a loose mountain trek from a day later does not become the calibration trek, one from the same day does', () => {
    const looseOn = (date: string) => asLog(activityToDraft(hike(date), byId.get('tpl_mountain_hike')!), `loose-${date}`);
    expect(linkCandidates({ plannedSessions: [session], logs: [looseOn('2026-11-08')], templates, today: TODAY }).size).toBe(0);
    expect(linkCandidates({ plannedSessions: [session], logs: [looseOn('2026-11-07')], templates, today: TODAY }).get('ijk')?.id).toBe('loose-2026-11-07');
  });
});

// A made-up 60 minute moving profile without climbs from the watch.
const flatDetail = (movingSec: number): ActivityDetail => ({
  version: 1, source: 'garmin' as never, sliceCount: 12, movingSec,
  slices: Array.from({ length: 12 }, () => ({ sec: movingSec / 12, distanceM: 500, gainM: 25, lossM: 25, heartRate: 120 })),
  stretches: [], quality: { heartRateCoveragePct: 100 },
});
const calibration = (date: string, over: Partial<SessionLog> = {}, minutes = 60): SessionLog => ({
  id: `ijk-${date}`, templateId: CALIBRATION_TEMPLATE_ID, type: 'hiking', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes,
  outdoorData: { durationMinutes: minutes, distanceKm: 6, elevationGainM: 300, backpackWeightKg: 8, source: 'garmin' }, ...over,
} as SessionLog);

describe('climbing pace over the whole trek: like with like', () => {
  it('with a profile the moving time, without the duration with breaks; both are stated', () => {
    const withDetail = readCalibration(calibration('2026-10-03', { durationMinutes: 75, outdoorData: { durationMinutes: 75, distanceKm: 6, elevationGainM: 300, source: 'garmin' }, detail: flatDetail(3600) }), []);
    expect(withDetail.climb).toEqual({ metresPerHour: 300, basis: 'geheel', time: 'beweging', perTotal: 240 });
    expect(readCalibration(calibration('2026-10-03'), []).climb).toEqual({ metresPerHour: 300, basis: 'geheel', time: 'totaal', perTotal: 300 });
  });

  it('one with a profile and the other without: both on the duration with breaks, never moving against total', () => {
    // Last time without a profile, now with pauses and moving time: comparing moving with total
    // would call it equal, like with like it is slower.
    const before = calibration('2026-08-22');
    const now = calibration('2026-10-03', { durationMinutes: 75, outdoorData: { durationMinutes: 75, distanceKm: 6, elevationGainM: 300, backpackWeightKg: 8, source: 'garmin' }, detail: flatDetail(3600) });
    const v = calibrationView([before, now], [])!;
    expect(v.lines[0].text).toBe('Trager: 240 m per uur, vorige keer 300. Allebei over de hele tijd, met pauzes.');
    expect(v.row).toBe('trager bergop dan vorige keer');
  });

  it('both with a profile: the moving time', () => {
    const v = calibrationView([calibration('2026-08-22', { detail: flatDetail(3600) }), calibration('2026-10-03', { detail: flatDetail(3600) })], [])!;
    expect(v.lines[0].text).toBe('Gelijk: 300 m per uur, vorige keer 300. Een verschil onder 8 procent is ruis.');
  });
});

describe('reservation for short against full', () => {
  it('45 minutes one time and 60 the other gives a reservation', () => {
    const short = calibration('2026-08-22', { variant: 'short' }, 45);
    const v = calibrationView([short, calibration('2026-10-03')], [])!;
    expect(v.caveats).toContain('Deze keer volledig, 60 minuten; vorige keer kort, 45 minuten. Het laatste derde valt dan op een ander moment, dus vooral de hartslag aan het eind zegt minder.');
  });

  it('a trek from the watch without a variant: the duration decides', () => {
    const v = calibrationView([calibration('2026-08-22', { variant: 'custom' }, 46), calibration('2026-10-03', { variant: 'custom' }, 61)], [])!;
    expect(v.caveats.some((c) => c.startsWith('Deze keer volledig'))).toBe(true);
  });

  it('twice full: no reservation', () => {
    expect(calibrationView([calibration('2026-08-22'), calibration('2026-10-03', {}, 58)], [])!.caveats).toEqual([]);
  });
});

describe('the IJktocht setting: one line with the descent clock', () => {
  const race = { id: 'r', name: '10 km', status: 'active', kind: 'run_race', targetDate: '2027-04-01', requirements: [], createdAt: '', updatedAt: '', priority: 1 } as unknown as TrainingGoal;
  const mountain = { id: 'g', name: 'Huttentocht', status: 'active', kind: 'trek_hut', targetDate: '2027-07-01', requirements: [], createdAt: '', updatedAt: '' } as unknown as TrainingGoal;
  const ctx = (over: Partial<RowContext>): RowContext => ({
    garminWatch: true, androidPhone: true, garmin: false, healthConnect: false, activities: false, sendToWatch: false, goal: false, program: false, trek: false, trekGoal: false,
    mountain: false, strengthTrainings: false, longSundayVisible: true, noGoal: false, race: false, backButton: true, sameDayAllowed: true, folderSupported: false,
    noticeAvailable: false, timed: false, liveUpdate: false, bodyFat: false, ...over,
  });
  const settings = {} as AppSettings;

  it('a mountain goal that is not a main goal: the proposal comes, so the setting is there', () => {
    // The descent clock question at the advice is also the test walk's.
    const mountainNow = !!descentClockContext('advies', [race, mountain], new Set(), [], TODAY);
    expect(mountainNow).toBe(true);
    expect(calibrationContext(undefined, [race, mountain], new Set(), [], TODAY)).toBeDefined();
    expect(isRowShown('ijktocht', settings, ctx({ mountain: mountainNow }))).toBe(true);
    expect(isRowShown('afdaalklok', settings, ctx({ mountain: mountainNow }))).toBe(true);
  });

  it('without a goal, trek or mountain they are not there; with a main goal or trek they still are', () => {
    for (const id of ['ijktocht', 'afdaalklok']) {
      expect(isRowShown(id, settings, ctx({})), id).toBe(false);
      expect(isRowShown(id, settings, ctx({ goal: true })), id).toBe(true);
      expect(isRowShown(id, settings, ctx({ trek: true })), id).toBe(true);
    }
  });
});
