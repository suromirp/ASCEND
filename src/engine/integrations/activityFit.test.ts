import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { pendingProposals, proposeImport, type ImportFit } from './activityImport/proposeImport';
import type { ExternalActivity } from './activityImport/externalActivity';
import { autoTickMatch, planAutoTicks } from '../core/autoTick';
import { coachReaction, EXTRA_TRAINING_TEXT } from '../today/coach';
import { linkCandidates } from '../week/missedTraining';
import { hardEffort, isEasyRun, isWalkLike, isWalkPaced, logSizeFits, paceText, resolveWatchKindCheck } from './activityFit';
import { racePaces } from '../running/racePaces';
import { SHORT_TRAINING_TEXT } from '../today/shortTraining';
import { recentSessionMaxima } from '../planning/substitutions';

// Made-up plans, runs and heart rates.
const templates: SessionTemplate[] = buildDefaultProgramData().templates;
const byId = (id: string) => templates.find((t) => t.id === id)!;
const DAY = '2026-11-05';
// With a threshold of 170, zone 2 ends at 151 and an average from 157 counts as hard.
const FIT: ImportFit = { hr: { lthr: 170 }, kindCheck: true };

function planned(id: string, templateId: string, scheduledDate = DAY, extra: Partial<PlannedSession> = {}): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate: '2026-11-02', status: 'planned', order: 0, ...extra };
}

function act(id: string, extra: Partial<ExternalActivity> = {}): ExternalActivity {
  return { externalId: `test:${id}`, source: 'garmin', start: `${DAY}T07:30:00`, kind: 'run', durationSec: 42 * 60, distanceM: 6800, avgHeartRate: 142, treadmill: false, ...extra };
}

function watchLog(id: string, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id, templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: DAY, completedAt: `${DAY}T08:10:00.000Z`, variant: 'custom', durationMinutes: 42,
    source: 'garmin', externalId: `test:${id}`, cardioData: { durationMinutes: 42, distanceKm: 6.8, avgHeartRate: 142, environment: 'outdoor', source: 'garmin' }, ...extra,
  } as SessionLog;
}

describe('the checks themselves', () => {
  it('walking pace from 10 min per km, not below half a km', () => {
    expect(isWalkPaced({ minutes: 55, km: 4.2 })).toBe(true); // 13:06 per km
    expect(isWalkPaced({ minutes: 59, km: 6 })).toBe(false); // 9:50 per km
    expect(isWalkPaced({ minutes: 10, km: 0.4 })).toBe(false);
    expect(isWalkPaced({ minutes: 55 })).toBe(false);
    expect(paceText(786)).toBe('13:06');
  });

  it('hard: heart rate more than 5 above zone 2; without heart rate the pace; without both no verdict', () => {
    expect(hardEffort({ minutes: 44, km: 10, avgHr: 172 }, FIT)).toEqual({ by: 'hr', value: 172, limit: 151 });
    expect(hardEffort({ minutes: 44, km: 10, avgHr: 156 }, FIT)).toBeUndefined();
    const easyPace = { fast: 340, slow: 380 };
    expect(hardEffort({ minutes: 44, km: 10 }, { easyPace })).toEqual({ by: 'pace', value: 264, limit: 340 });
    expect(hardEffort({ minutes: 44, km: 10, treadmill: true }, { easyPace })).toBeUndefined();
    expect(hardEffort({ minutes: 44, km: 10 }, {})).toBeUndefined();
    expect(hardEffort({ minutes: 44, km: 10, avgHr: 172 }, {})).toBeUndefined();
  });

  it('an easy endurance run is easy, a tempo run is not', () => {
    expect(isEasyRun(byId('tpl_easy_run'), DAY, null)).toBe(true);
    expect(isEasyRun(byId('tpl_tempo_run'), DAY, null)).toBe(false);
    expect(isEasyRun(byId('tpl_test_run'), DAY, null)).toBe(false);
  });

  it('the choice is on by default', () => {
    expect(resolveWatchKindCheck(undefined)).toBe(true);
    expect(resolveWatchKindCheck(false)).toBe(false);
  });
});

describe('warm-up run plus run on one day', () => {
  // A warm-up of 9 minutes, then the long run of 90 minutes on the same day.
  const plan = [planned('long', 'tpl_long_run', DAY, { plannedMinutes: 70 })];
  const warm = act('warm', { start: `${DAY}T08:00:00`, durationSec: 9 * 60, distanceM: 1500 });
  const long = act('long', { start: `${DAY}T08:15:00`, durationSec: 90 * 60, distanceM: 14000 });

  it('the long run keeps the training, the warm-up run comes apart with a line why', () => {
    const proposals = pendingProposals([warm, long], [], plan, templates, [], undefined, FIT);
    expect(proposals.map((p) => [p.activity.externalId, p.match?.session.id])).toEqual([['test:long', 'long'], ['test:warm', undefined]]);
    expect(proposals[1].fitNote).toBe('Een andere activiteit van die dag past beter bij lange duurloop.');
  });

  it('even if the warm-up run is the newest, the card does not silently choose the newest', () => {
    // 42 minutes in the morning and 12 in the evening, with 35 planned.
    const morning = act('am', { start: `${DAY}T07:00:00` });
    const evening = act('pm', { start: `${DAY}T19:00:00`, durationSec: 12 * 60, distanceM: 2000 });
    const proposals = pendingProposals([evening, morning], [], [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 35 })], templates, [], undefined, FIT);
    expect(proposals[0]).toMatchObject({ activity: { externalId: 'test:am' }, match: { session: { id: 'easy' } } });
    expect(proposals[1].match).toBeUndefined();
  });

  it('ticking off automatically: only the long run', () => {
    const ticks = planAutoTicks([warm, long], [], [], plan, templates, [], DAY, undefined, FIT);
    expect(ticks.map((t) => t.activity.externalId)).toEqual(['test:long']);
  });
});

describe('a run of 12 min with 45 planned', () => {
  const plan = [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 45 })];
  const short = act('short', { durationSec: 12 * 60, distanceM: 2000 });

  it('is not ticked off automatically, and the card says it is short', () => {
    expect(autoTickMatch(short, plan, templates, [], DAY, undefined, FIT)).toBeUndefined();
    const p = proposeImport(short, plan, templates, [], undefined, undefined, FIT)!;
    expect(p.match?.session.id).toBe('easy');
    expect(p.fitNote).toBe('Kort voor rustige duurloop: 12 van 45 min. Hoort hij er niet bij, kies dan Andere training.');
  });

  it('saved it is not called "zoals gepland"', () => {
    const log = watchLog('short', { plannedSessionId: 'easy', durationMinutes: 12, cardioData: { durationMinutes: 12, distanceKm: 2, avgHeartRate: 140, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], FIT)).toBe(SHORT_TRAINING_TEXT);
  });

  it('a strength of 28 min against 60 neither', () => {
    const log = { id: 's', templateId: 'tpl_upper_a', type: 'strength', completedDate: DAY, completedAt: `${DAY}T19:00:00Z`, variant: 'custom', durationMinutes: 28, plannedSessionId: 'x', source: 'garmin', externalId: 'test:s' } as SessionLog;
    const upper = { ...byId('tpl_upper_a'), durationVariants: { ...byId('tpl_upper_a').durationVariants, full: 60 } };
    expect(coachReaction(log, upper, null, [], FIT)).toBe(SHORT_TRAINING_TEXT);
  });
});

describe('a hard run with an easy training', () => {
  const plan = [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 45 })];
  const hard = act('hard', { durationSec: 44 * 60, distanceM: 10000, avgHeartRate: 172 });

  it('no automatic tick; the card says harder than planned, with the numbers', () => {
    expect(autoTickMatch(hard, plan, templates, [], DAY, undefined, FIT)).toBeUndefined();
    // Without zones or paces there is no judgement, so ticking off by itself goes on.
    expect(autoTickMatch(hard, plan, templates, [], DAY)?.session.id).toBe('easy');
    const p = proposeImport(hard, plan, templates, [], undefined, undefined, FIT)!;
    expect(p.fitNote).toBe('Harder dan gepland: gemiddeld 172 bpm, zone 2 gaat tot 151.');
  });

  it('saved: harder than planned, not as planned', () => {
    const log = watchLog('hard', { plannedSessionId: 'easy', durationMinutes: 44, cardioData: { durationMinutes: 44, distanceKm: 10, avgHeartRate: 172, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], FIT)).toBe('Dit telt zwaarder dan gepland. Houd je volgende training rustig.');
  });

  it('a hard run without a training becomes a tempo run, with the choice off it stays easy', () => {
    const free = proposeImport(hard, [], templates, [], undefined, undefined, FIT)!;
    expect(free.template?.id).toBe('tpl_tempo_run');
    expect(free.fitNote).toBe('Harder dan rustig: gemiddeld 172 bpm, zone 2 gaat tot 151. Dit wordt een tempoloop.');
    expect(proposeImport(hard, [], templates, [], undefined, undefined, { ...FIT, kindCheck: false })!.template?.id).toBe('tpl_easy_run');
  });

  it('a loose log without planning is called an extra training', () => {
    const log = watchLog('free', { templateId: 'tpl_tempo_run', durationMinutes: 44 });
    expect(coachReaction(log, byId('tpl_tempo_run'), null, [], FIT)).toBe(EXTRA_TRAINING_TEXT);
  });
});

describe('a walk of 4 km with a long endurance run', () => {
  // The watch calls it a run: 4.2 km in 55 minutes at an average heart rate of 104.
  const walk = act('walk', { start: '2026-11-02T10:00:00', durationSec: 55 * 60, distanceM: 4200, avgHeartRate: 104 });

  it('on the card a walk, with the reason; Andere training keeps the run', () => {
    const p = proposeImport(walk, [planned('long', 'tpl_long_run', '2026-11-02')], templates, [], undefined, undefined, FIT)!;
    expect(p.activity.kind).toBe('hike');
    expect(p.original?.kind).toBe('run');
    expect(p.match).toBeUndefined();
    expect(p.template?.id).toBe('tpl_walk');
    expect(p.fitNote).toBe('Wandeltempo, 13:06 per km: dit wordt een wandeling. Was het een loop? Kies dan Andere training.');
    expect(autoTickMatch(walk, [planned('long', 'tpl_long_run', '2026-11-02')], templates, [], '2026-11-02', undefined, FIT)).toBeUndefined();
  });

  it('with the choice off it stays a run', () => {
    const p = proposeImport(walk, [], templates, [], undefined, undefined, { ...FIT, kindCheck: false })!;
    expect(p.activity.kind).toBe('run');
    expect(p.original).toBeUndefined();
  });

  it('the link card afterwards does not call it the long endurance run', () => {
    const log = watchLog('walk', { completedDate: '2026-11-02', completedAt: '2026-11-02T11:00:00Z', durationMinutes: 55, cardioData: { durationMinutes: 55, distanceKm: 4.2, avgHeartRate: 104, source: 'garmin' } });
    const plan = [planned('long', 'tpl_long_run', '2026-11-01')];
    expect(linkCandidates({ plannedSessions: plan, logs: [log], templates, today: '2026-11-03' }).size).toBe(0);
    // A real run of 60 minutes does.
    const real = watchLog('real', { completedDate: '2026-11-02', completedAt: '2026-11-02T11:00:00Z', durationMinutes: 60, cardioData: { durationMinutes: 60, distanceKm: 10, source: 'garmin' } });
    expect([...linkCandidates({ plannedSessions: plan, logs: [real], templates, today: '2026-11-03' }).keys()]).toEqual(['long']);
  });

  it('a warm-up run of 9 min neither; strength keeps its own length', () => {
    const warm = watchLog('w', { durationMinutes: 9, cardioData: { durationMinutes: 9, distanceKm: 1.5, source: 'garmin' } });
    expect(logSizeFits(warm, byId('tpl_long_run'), 70)).toBe(false);
    const strength = { id: 's', templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 20 } as SessionLog;
    expect(logSizeFits(strength, byId('tpl_upper_a'), 60)).toBe(true);
  });
});

describe('no heart rate in the data', () => {
  const plan = [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 45 })];
  const noHr = act('nohr', { durationSec: 44 * 60, distanceM: 10000, avgHeartRate: undefined });

  it('without paces: no verdict on hard, ticking off automatically as it was', () => {
    expect(autoTickMatch(noHr, plan, templates, [], DAY, undefined, FIT)?.session.id).toBe('easy');
    expect(proposeImport(noHr, plan, templates, [], undefined, undefined, FIT)!.fitNote).toBeUndefined();
    const log = watchLog('nohr', { plannedSessionId: 'easy', durationMinutes: 44, cardioData: { durationMinutes: 44, distanceKm: 10, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], FIT)).toBe('Gedaan zoals gepland. Zo bouw je op.');
  });

  it('with your easy pace the pace counts', () => {
    const withPace: ImportFit = { ...FIT, easyPace: { fast: 340, slow: 380 } };
    expect(autoTickMatch(noHr, plan, templates, [], DAY, undefined, withPace)).toBeUndefined();
    expect(proposeImport(noHr, plan, templates, [], undefined, undefined, withPace)!.fitNote).toBe('Harder dan gepland: tempo 4:24 per km, rustig is vanaf 5:40.');
  });
});

describe('the text for Strava', () => {
  it('a hard run with an easy training is not called "zone 2 · rustige duurloop"', async () => {
    const { stravaText } = await import('./activityText');
    const hard = watchLog('h', { plannedSessionId: 'easy', durationMinutes: 44, cardioData: { durationMinutes: 44, distanceKm: 10, avgHeartRate: 172, source: 'garmin' } });
    expect(stravaText({ log: hard, template: byId('tpl_easy_run'), fit: FIT }).title).toBe('Duurloop');
    expect(stravaText({ log: watchLog('e', { plannedSessionId: 'easy' }), template: byId('tpl_easy_run'), fit: FIT }).title).toBe('Zone 2 · rustige duurloop');
    // Without zones there is no judgement and the title stays.
    expect(stravaText({ log: hard, template: byId('tpl_easy_run') }).title).toBe('Zone 2 · rustige duurloop');
  });
});

describe('after the review', () => {
  it('a run at walking pace never ticks off automatically, also with the choice off', async () => {
    const walk = act('w90', { durationSec: 90 * 60, distanceM: 9000, avgHeartRate: undefined });
    const plan = [planned('long', 'tpl_long_run', DAY, { plannedMinutes: 90 })];
    expect(autoTickMatch(walk, plan, templates, [], DAY, undefined, { kindCheck: false })).toBeUndefined();
    expect(autoTickMatch(walk, plan, templates, [], DAY)).toBeUndefined();
  });

  it('a shortened training counts with its own planned minutes', async () => {
    const { looseStandIns } = await import('../history/looseLog');
    const plan = [planned('long', 'tpl_long_run', DAY, { plannedMinutes: 30 })];
    const log = watchLog('l35', { durationMinutes: 35, cardioData: { durationMinutes: 35, distanceKm: 6, source: 'garmin' } });
    const covered = looseStandIns({ plannedSessions: plan, logs: [log], templates, minutesOf: (s, t) => s.plannedMinutes ?? t.durationVariants.full });
    expect([...covered]).toEqual(['long']);
    // Against the full 75 minutes it is too short.
    expect([...looseStandIns({ plannedSessions: plan, logs: [log], templates, minutesOf: () => 75 })]).toEqual([]);
  });

  it('without distance no pace verdict and no walking pace', () => {
    const noKm = act('nokm', { distanceM: undefined, avgHeartRate: undefined, durationSec: 60 * 60 });
    expect(isWalkPaced({ minutes: 60 })).toBe(false);
    expect(proposeImport(noKm, [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 45 })], templates, [], undefined, undefined, { ...FIT, easyPace: { fast: 340, slow: 380 } })!.fitNote).toBeUndefined();
  });

  it('three activities for one training: the best fitting one keeps it, the other two come apart', () => {
    const plan = [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 40 })];
    const a = act('a', { start: `${DAY}T07:00:00`, durationSec: 10 * 60, distanceM: 1600 });
    const b = act('b', { start: `${DAY}T08:00:00`, durationSec: 41 * 60 });
    const c = act('c', { start: `${DAY}T18:00:00`, durationSec: 15 * 60, distanceM: 2500 });
    const proposals = pendingProposals([a, b, c], [], plan, templates, [], undefined, FIT);
    expect(proposals.map((p) => [p.activity.externalId, p.match?.session.id])).toEqual([['test:b', 'easy'], ['test:c', undefined], ['test:a', undefined]]);
  });
});

describe('recovery round: pace says nothing about the kind when climbing or on a treadmill', () => {
  // Hill sprints and descents, walking back: 45 min, 4 km, 180 m of climb (11:15 per km).
  const hills = act('hills', { durationSec: 45 * 60, distanceM: 4000, elevationGainM: 180, avgHeartRate: undefined });
  const flatSlow = act('flat', { durationSec: 45 * 60, distanceM: 4000, elevationGainM: 20, avgHeartRate: undefined });

  it('a hill training with walking back stays a run and belongs to the planned training', () => {
    const plan = [planned('h', 'tpl_hills_descent', DAY, { plannedMinutes: 45 })];
    const p = proposeImport(flatSlow, plan, templates, [], undefined, undefined, FIT)!;
    // Also without climb: a run of that day that is not an easy one may be slow.
    expect(p.activity.kind).toBe('run');
    expect(p.match?.session.id).toBe('h');
    expect(p.fitNote).toBe('Wandeltempo, 11:15 per km. Hoort hij er niet bij, kies dan Andere training.');
    // With the 180 m of climb there is nothing to report.
    expect(proposeImport(hills, plan, templates, [], undefined, undefined, FIT)!.fitNote).toBeUndefined();
    // Ticking off by itself may refuse.
    expect(autoTickMatch(flatSlow, plan, templates, [], DAY, undefined, FIT)).toBeUndefined();
  });

  it('a climb of 30 m per km or more: not a walk, also without planning', () => {
    expect(proposeImport(hills, [], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('run');
    expect(proposeImport(act('c29', { durationSec: 45 * 60, distanceM: 4000, elevationGainM: 116 }), [], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('hike');
    expect(proposeImport(act('c30', { durationSec: 45 * 60, distanceM: 4000, elevationGainM: 120 }), [], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('run');
  });

  it('a treadmill with incline: not a walk', () => {
    const treadmill = act('tm', { durationSec: 40 * 60, distanceM: 3500, treadmill: true, avgHeartRate: undefined });
    expect(proposeImport(treadmill, [planned('easy', 'tpl_easy_run', DAY)], templates, [], undefined, undefined, FIT)!.match?.session.id).toBe('easy');
  });

  it('with an easy run it is: a flat walk stays a walk', () => {
    expect(proposeImport(flatSlow, [planned('easy', 'tpl_easy_run', DAY)], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('hike');
  });

  it('can be linked afterwards to the hill training, not to an easy endurance run', () => {
    const log = watchLog('hl', { completedDate: '2026-11-04', completedAt: '2026-11-04T11:00:00Z', durationMinutes: 45, cardioData: { durationMinutes: 45, distanceKm: 4, elevationGainM: 20, source: 'garmin' } });
    expect([...linkCandidates({ plannedSessions: [planned('h', 'tpl_hills_descent', '2026-11-03', { plannedMinutes: 45 })], logs: [log], templates, today: '2026-11-05' }).keys()]).toEqual(['h']);
    expect(linkCandidates({ plannedSessions: [planned('e', 'tpl_easy_run', '2026-11-03')], logs: [log], templates, today: '2026-11-05' }).size).toBe(0);
    const climbing = { ...log, cardioData: { ...log.cardioData!, elevationGainM: 180 } } as SessionLog;
    expect(logSizeFits(climbing, byId('tpl_easy_run'), 40)).toBe(true);
    const onBand = { ...log, cardioData: { ...log.cardioData!, environment: 'treadmill' } } as SessionLog;
    expect(logSizeFits(onBand, byId('tpl_easy_run'), 40)).toBe(true);
  });
});

describe('grenzen', () => {
  it('exactly 10:00 per km is walking pace, 9:59 is not', () => {
    expect(isWalkPaced({ minutes: 50, km: 5 })).toBe(true);
    expect(isWalkPaced({ minutes: 49.9, km: 5 })).toBe(false);
  });
  it('157 bpm with zone 2 up to 151 is hard, 156 is not', () => {
    expect(hardEffort({ minutes: 40, km: 7, avgHr: 157 }, FIT)?.value).toBe(157);
    expect(hardEffort({ minutes: 40, km: 7, avgHr: 156 }, FIT)).toBeUndefined();
  });
  it('a loose easy log that was hard: harder than easy, not harder than planned', () => {
    const log = watchLog('loose', { durationMinutes: 44, cardioData: { durationMinutes: 44, distanceKm: 10, avgHeartRate: 172, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], FIT)).toBe('Dit was geen rustige loop. Houd je volgende training rustig.');
  });
  it('short is tested against the planned minutes of the session', () => {
    const log = watchLog('s20', { plannedSessionId: 'easy', durationMinutes: 20, cardioData: { durationMinutes: 20, distanceKm: 3.5, avgHeartRate: 140, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], { ...FIT, sessionMinutes: 30 })).toBe('Gedaan zoals gepland. Zo bouw je op.');
    expect(coachReaction(log, byId('tpl_easy_run'), null, [], { ...FIT, sessionMinutes: 60 })).toBe(SHORT_TRAINING_TEXT);
  });
});

describe('two trainings and three activities on one day', () => {
  it('every training gets the activity that fits best, the third comes apart', () => {
    const plan = [planned('easy', 'tpl_easy_run', DAY, { plannedMinutes: 40 }), planned('long', 'tpl_long_run', DAY, { plannedMinutes: 80, order: 1 })];
    const warm = act('warm', { start: `${DAY}T06:50:00`, durationSec: 8 * 60, distanceM: 1300 });
    const short = act('short', { start: `${DAY}T07:00:00`, durationSec: 41 * 60 });
    const long = act('long', { start: `${DAY}T17:00:00`, durationSec: 82 * 60, distanceM: 13000 });
    const proposals = pendingProposals([warm, short, long], [], plan, templates, [], undefined, FIT);
    const by = Object.fromEntries(proposals.map((p) => [p.activity.externalId, p.match?.session.id]));
    expect(by).toEqual({ 'test:short': 'easy', 'test:long': 'long', 'test:warm': undefined });
  });
});

describe('klimgrens', () => {
  it('29.9 m per km is walking, 30 climbing; without distance no climb exception needed', () => {
    expect(isWalkLike({ minutes: 50, km: 4, gainM: 119.6 })).toBe(true);
    expect(isWalkLike({ minutes: 50, km: 4, gainM: 120 })).toBe(false);
    expect(isWalkLike({ minutes: 50, gainM: 300 })).toBe(false);
  });
});

describe('recovery round 2', () => {
  it('the hard loose run becomes the Tempoloop, in whatever order the templates are', async () => {
    const { hardRunTemplate } = await import('./activityImport/proposeImport');
    const byKey = [...templates].sort((a, b) => a.id.localeCompare(b.id));
    expect(hardRunTemplate(byKey)?.id).toBe('tpl_tempo_run');
    expect(hardRunTemplate([...byKey].reverse())?.id).toBe('tpl_tempo_run');
    expect(hardRunTemplate(templates)?.id).toBe('tpl_tempo_run');
    const hard = act('hk', { durationSec: 44 * 60, distanceM: 10000, avgHeartRate: 172 });
    expect(proposeImport(hard, [], byKey, [], undefined, undefined, FIT)!.template?.id).toBe('tpl_tempo_run');
  });

  it('a manual log of the whole training (full) is short below half', async () => {
    const { isShortTraining } = await import('../today/shortTraining');
    const hand = { id: 'm', templateId: 'tpl_easy_run', type: 'cardio', completedDate: DAY, completedAt: `${DAY}T10:00:00Z`, variant: 'full', durationMinutes: 14, source: 'manual' } as SessionLog;
    expect(isShortTraining(hand, byId('tpl_easy_run'), null, 30)).toBe(true);
    expect(isShortTraining({ ...hand, durationMinutes: 15 }, byId('tpl_easy_run'), null, 30)).toBe(false);
  });

  it('the hard title: without "rustig" and without zone', async () => {
    const { stravaText } = await import('./activityText');
    const hard = (templateId: string) => watchLog('t', { templateId, plannedSessionId: 'p', durationMinutes: 40, cardioData: { durationMinutes: 40, distanceKm: 8, avgHeartRate: 172, source: 'garmin' } });
    expect(stravaText({ log: hard('tpl_hill_easy'), template: byId('tpl_hill_easy'), fit: FIT }).title).toBe('Heuvelloop');
    expect(stravaText({ log: hard('tpl_recovery_run'), template: byId('tpl_recovery_run'), fit: FIT }).title).toBe('Herstelloop');
  });
});

describe('isEasyRun without a plan falls back to the profile', () => {
  it('the long endurance run (low, no zones) is easy: run hard is harder than planned', () => {
    expect(isEasyRun(byId('tpl_long_run'), DAY, null)).toBe(true);
    const log = watchLog('lr', { templateId: 'tpl_long_run', plannedSessionId: 'long', durationMinutes: 80, cardioData: { durationMinutes: 80, distanceKm: 15, avgHeartRate: 165, source: 'garmin' } });
    expect(coachReaction(log, byId('tpl_long_run'), null, [], FIT)).toBe('Dit telt zwaarder dan gepland. Houd je volgende training rustig.');
  });
});

describe('last round: hardRunTemplate', () => {
  it('with two equivalent templates the id decides, in both orders', async () => {
    const { hardRunTemplate } = await import('./activityImport/proposeImport');
    const copy = { ...byId('tpl_tempo_run'), id: 'tpl_a_tempo_copy', name: 'Tempoloop kopie' };
    const pool = [byId('tpl_tempo_run'), copy];
    expect(hardRunTemplate(pool)?.id).toBe('tpl_a_tempo_copy');
    expect(hardRunTemplate([...pool].reverse())?.id).toBe('tpl_a_tempo_copy');
  });

  it('without Tempoloop and Progressieve duurloop: Intervallen, never a hill training, sentence without article', async () => {
    const { hardRunTemplate } = await import('./activityImport/proposeImport');
    const pool = templates.filter((t) => t.id !== 'tpl_tempo_run' && t.id !== 'tpl_progression_run');
    const chosen = hardRunTemplate(pool);
    expect(chosen?.id).toBe('tpl_intervals');
    expect(hardRunTemplate(pool.filter((t) => t.id !== 'tpl_intervals'))?.id).not.toMatch(/hill|descent|stairs/);
    const hard = act('hi', { durationSec: 44 * 60, distanceM: 10000, avgHeartRate: 172 });
    expect(proposeImport(hard, [], pool, [], undefined, undefined, FIT)!.fitNote).toBe(`Harder dan rustig: gemiddeld 172 bpm, zone 2 gaat tot 151. Dit wordt ${chosen!.name}.`);
  });
});

// Walking and jogging averages about 10:00 per km or slower. A watch run at that pace on the day of a planned training
// with the role start_only stays a run and belongs to that training; otherwise the brake after the start
// (engine/planning/substitutions.ts#recentSessionMaxima) does not count it.
describe('walking and jogging at walking pace', () => {
  // 20 minutes, 1.9 km: 10:32 per km.
  const slow = act('wj', { durationSec: 20 * 60, distanceM: 1900, avgHeartRate: 128 });

  it('stays a run and fits the planned walking and jogging, without a line about walking pace', () => {
    const p = proposeImport(slow, [planned('wj', 'tpl_walk_jog')], templates, [], undefined, undefined, FIT)!;
    expect(p.activity.kind).toBe('run');
    expect(p.original).toBeUndefined();
    expect(p.match?.session.id).toBe('wj');
    expect(p.template?.id).toBe('tpl_walk_jog');
    expect(p.fitNote).toBeUndefined();
    // The long version too: 30 minutes, 2.9 km.
    const long = proposeImport(act('wjl', { durationSec: 30 * 60, distanceM: 2900 }), [planned('wjl', 'tpl_walk_jog_long')], templates, [], undefined, undefined, FIT)!;
    expect(long.template?.id).toBe('tpl_walk_jog_long');
  });

  it('the log counts for the brake after the start', () => {
    const p = proposeImport(slow, [planned('wj', 'tpl_walk_jog')], templates, [], undefined, undefined, FIT)!;
    const max = recentSessionMaxima([{ templateId: p.template!.id, completedDate: DAY, durationMinutes: slow.durationSec / 60 }], DAY);
    expect(max.fromStart).toEqual({ tpl_easy_run: 20 });
  });

  it('linking afterwards is also allowed at walking pace, with an easy run still not', () => {
    const log = watchLog('wj', { durationMinutes: 20, cardioData: { durationMinutes: 20, distanceKm: 1.9, source: 'garmin' } });
    expect(logSizeFits(log, byId('tpl_walk_jog'), 20)).toBe(true);
    expect(logSizeFits(log, byId('tpl_easy_run'), 20)).toBe(false);
  });

  it('without planned walking and jogging the same pace stays a walk', () => {
    expect(proposeImport(slow, [], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('hike');
    expect(proposeImport(slow, [planned('e', 'tpl_easy_run')], templates, [], undefined, undefined, FIT)!.activity.kind).toBe('hike');
  });
});

describe('a slow runner at their own easy pace', () => {
  // A 5 km test of 45 minutes, made up.
  const easyPace = racePaces([{ date: '2026-10-20', km: 5, minutes: 45 }])!.easy;
  const at = (secKm: number) => ({ minutes: (5 * secKm) / 60, km: 5 });
  const fit: ImportFit = { ...FIT, easyPace };
  const easy = act('slow', { distanceM: 4000, durationSec: 4 * easyPace.slow, avgHeartRate: 140 });
  const plan = [planned('e', 'tpl_easy_run', DAY, { plannedMinutes: Math.round((4 * easyPace.slow) / 60) })];

  it('that easy pace passes 10:00 per km, and running it is no walk', () => {
    expect(easyPace.slow).toBeGreaterThan(600);
    expect(isWalkPaced(at(easyPace.slow), easyPace)).toBe(false);
    expect(isWalkPaced(at(easyPace.slow + 5), easyPace)).toBe(true);
  });

  it('is proposed as the planned run and ticks off by itself', () => {
    const p = proposeImport(easy, plan, templates, [], undefined, undefined, fit)!;
    expect([p.activity.kind, p.match?.session.id, p.fitNote]).toEqual(['run', 'e', undefined]);
    expect(autoTickMatch(easy, plan, templates, [], DAY, undefined, fit)?.session.id).toBe('e');
    // Without the test it is a walk, as before.
    expect(proposeImport(easy, plan, templates, [], undefined, undefined, FIT)!.activity.kind).toBe('hike');
    expect(autoTickMatch(easy, plan, templates, [], DAY, undefined, FIT)).toBeUndefined();
  });

  it('a loose log at that pace is offered for the missed run', () => {
    const minutes = Math.round((4 * easyPace.slow) / 60);
    const log = watchLog('slow', { durationMinutes: minutes, cardioData: { durationMinutes: minutes, distanceKm: 4, source: 'garmin' } });
    const missed = [planned('e', 'tpl_easy_run', '2026-11-04')];
    expect(linkCandidates({ plannedSessions: missed, logs: [log], templates, today: DAY, easyPace }).get('e')?.id).toBe('slow');
    expect(linkCandidates({ plannedSessions: missed, logs: [log], templates, today: DAY }).size).toBe(0);
  });

  it('from 12:00 per km it is a walk for everybody, and a fast runner keeps the limit of 10:00', () => {
    expect(isWalkPaced(at(719), { fast: 700, slow: 800 })).toBe(false);
    expect(isWalkPaced(at(720), { fast: 700, slow: 800 })).toBe(true);
    expect(isWalkPaced(at(599), { fast: 340, slow: 380 })).toBe(false);
    expect(isWalkPaced(at(600), { fast: 340, slow: 380 })).toBe(true);
  });
});
