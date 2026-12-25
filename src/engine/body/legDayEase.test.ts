import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { MorningCheckIn } from '../../models/checkIn';
import type { InjuryNote } from '../../models/injury';
import type { LegEaseDay } from '../../models/legEase';
import type { ExercisePrescription, PlannedSession, SessionLog } from '../../models/training';
import { legFatigueOn } from './legFatigue';
import {
  combineSignals, decisionFor, earlierTodayPoints, easeBecause, easeExerciseReason, easeExplain, easeFact, easeFactShort, easeForgeExplain, easeAdvice, easeSlots, easeSummary, easeTarget,
  easedLogIds, easeDoneLine, EASE_INDEX_EXPLAIN, EASE_SAVE_FAILED, EASE_STARTED_LINE, legDaySignals, LEG_EASE_INDEX, makeDecision, MAX_LEG_EASE_DAYS, moveLabel, moveLegNote, recordDecision, removeDecision, shouldOfferEase, soreFromNotes,
  type SignalDeps,
} from './legDayEase';

const { templates, program } = buildDefaultProgramData();
const TODAY = '2026-10-22';
const type = (id: string) => templates.find((t) => t.id === id)!.type;
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: type(templateId), completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});
const planned = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned' } as PlannedSession);
const note = (bodyPart: string, date: string, extra: Partial<InjuryNote> = {}): InjuryNote => ({ id: `n${n++}`, date, bodyPart, severity: 'licht', kind: 'spierpijn', ...extra });
const check = (date: string, legs: MorningCheckIn['legs']): MorningCheckIn => ({ date, legs });
const deps = (over: Partial<SignalDeps> = {}): SignalDeps => ({ logs: [], plannedSessions: [], templates, program, today: TODAY, injuries: [], checkIns: [], ...over });

describe('soreFromNotes', () => {
  it('a report of muscle soreness on a leg place of today counts', () => {
    expect(soreFromNotes([note('Knie links', TODAY)], [], TODAY)).toBe('spierpijn');
    expect(soreFromNotes([note('Quadriceps rechts', '2026-10-21')], [], TODAY)).toBe('spierpijn');
  });

  it('a report of two days back no longer counts', () => {
    expect(soreFromNotes([note('Quadriceps rechts', '2026-10-20')], [], TODAY)).toBeUndefined();
  });

  it('a report on a place that does not belong to the legs does not count', () => {
    expect(soreFromNotes([note('Schouder links', TODAY), note('Onderrug midden', TODAY)], [], TODAY)).toBeUndefined();
  });

  it('stiff and pain do not count as muscle soreness', () => {
    expect(soreFromNotes([note('Knie links', TODAY, { kind: 'stijf' }), note('Kuit rechts', TODAY, { kind: 'pijn' }), note('Kuit links', TODAY, { kind: undefined })], [], TODAY)).toBeUndefined();
  });

  it('a removed report does not count', () => {
    expect(soreFromNotes([note('Knie links', TODAY, { resolvedDate: TODAY })], [], TODAY)).toBeUndefined();
  });

  it('the morning check of today counts as heavily: Spierpijn and Flinke spierpijn', () => {
    expect(soreFromNotes([], [check(TODAY, 'spierpijn')], TODAY)).toBe('spierpijn');
    expect(soreFromNotes([], [check(TODAY, 'flink')], TODAY)).toBe('flink');
  });

  it('the last answer wins: Fris or Wat stijf today removes a report of yesterday', () => {
    const yesterday = [note('Knie links', '2026-10-21')];
    expect(soreFromNotes(yesterday, [check(TODAY, 'fris')], TODAY)).toBeUndefined();
    expect(soreFromNotes(yesterday, [check(TODAY, 'stijf')], TODAY)).toBeUndefined();
    // A report of today is not older than the answer.
    expect(soreFromNotes([note('Knie links', TODAY)], [check(TODAY, 'fris')], TODAY)).toBe('spierpijn');
  });
});

describe('earlierTodayPoints: planned or logged', () => {
  it('a planned hard run counts as planned, a logged one not', () => {
    const plan = [planned('r1', 'tpl_test_run', TODAY)];
    const e = earlierTodayPoints(TODAY, { logs: [], templates, program, plannedSessions: plan });
    expect(e.points).toBeGreaterThan(0);
    expect(e.planned).toBe(true);
    const done = log('tpl_test_run', TODAY, 25, { rpe: 9, completedAt: `${TODAY}T09:00:00`, plannedSessionId: 'r1' });
    expect(earlierTodayPoints(TODAY, { logs: [done], templates, program, plannedSessions: plan }).planned).toBeUndefined();
  });
});

describe('earlierTodayPoints', () => {
  const testRun = (date = TODAY, minutes = 25, rpe = 9) => log('tpl_test_run', date, minutes, { rpe, completedAt: `${date}T09:00:00` });

  // A test is planned at RPE 10 (legFatigue.ts#PLANNED_MAX_EFFORT_RPE): a 9 counts a little lighter than planned, so
  // about 7 points.
  it('a test run of 25 minutes at RPE 9 gives well over 6 and less than 12 points', () => {
    const e = earlierTodayPoints(TODAY, { logs: [testRun()], templates, program });
    expect(e.points).toBeGreaterThan(6);
    expect(e.points).toBeLessThan(12);
    expect(e.label).toBe('testloop');
    expect(e.morning).toBe(true);
  });

  it('an easy run of today gives nothing (RPE under 7)', () => {
    expect(earlierTodayPoints(TODAY, { logs: [log('tpl_easy_run', TODAY, 40, { rpe: 4 })], templates, program }).points).toBe(0);
    expect(earlierTodayPoints(TODAY, { logs: [testRun(TODAY, 25, 6)], templates, program }).points).toBe(0);
  });

  it('a short or an easy training does not count, a strength training of today neither', () => {
    expect(earlierTodayPoints(TODAY, { logs: [testRun(TODAY, 10, 9)], templates, program }).points).toBe(0);
    expect(earlierTodayPoints(TODAY, { logs: [log('tpl_lower_a', TODAY, 60, { rpe: 8 })], templates, program }).points).toBe(0);
  });

  it('a training of yesterday does not count here', () => {
    expect(earlierTodayPoints(TODAY, { logs: [testRun('2026-10-21')], templates, program }).points).toBe(0);
  });

  it('more hours in between gives fewer points, and muscle damage stays the same the first day', () => {
    const logs = [log('tpl_hill_intervals', TODAY, 45, { rpe: 8, outdoorData: { durationMinutes: 45, elevationGainM: 150, elevationLossM: 200, source: 'manual' } })];
    const six = earlierTodayPoints(TODAY, { logs, templates, program }, 6).points;
    const twelve = earlierTodayPoints(TODAY, { logs, templates, program }, 12).points;
    expect(twelve).toBeLessThan(six);
    // Half of the difference is in the intensity: the damage (descent) does not go down within 24 hours.
    const none = earlierTodayPoints(TODAY, { logs: [testRun()], templates, program }, 24).points;
    expect(none).toBeLessThan(earlierTodayPoints(TODAY, { logs: [testRun()], templates, program }, 6).points);
  });

  it('the training itself does not count as earlier', () => {
    const run = testRun();
    expect(earlierTodayPoints(TODAY, { logs: [run], templates, program, excludeId: run.id }).points).toBe(0);
  });

  it('a run after noon is called earlier today', () => {
    const evening = log('tpl_test_run', TODAY, 25, { rpe: 9, completedAt: `${TODAY}T18:30:00` });
    expect(earlierTodayPoints(TODAY, { logs: [evening], templates, program }).morning).toBe(false);
  });

  it('legFatigueOn itself keeps skipping a training of the same day (the planner does not change)', () => {
    const run = testRun();
    const inputs = { logs: [run], plannedSessions: [], templates, today: TODAY, program };
    expect(legFatigueOn(TODAY, inputs).index).toBe(0);
    expect(legFatigueOn(TODAY, inputs).contributions).toEqual([]);
  });
});

describe('the signals of a day', () => {
  const none = { points: 0 };
  it('around the limit of 12: 11,9 no reason, 12,1 it does, at the limit with "ongeveer"', () => {
    expect(combineSignals({ date: TODAY, earlier: none, baseIndex: 11.9 }).reasons).toEqual([]);
    const over = combineSignals({ date: TODAY, earlier: none, baseIndex: 12.1 });
    expect(over.reasons).toEqual(['index']);
    expect(over.nearLine).toBe(true);
    expect(combineSignals({ date: TODAY, earlier: none, baseIndex: 15 }).nearLine).toBe(false);
    expect(LEG_EASE_INDEX).toBe(12);
  });

  it('muscle soreness is a reason at a low index', () => {
    const s = combineSignals({ date: TODAY, earlier: none, baseIndex: 3, sore: 'spierpijn' });
    expect(s.reasons).toEqual(['spierpijn']);
  });

  it('the order is muscle soreness, hard run, index', () => {
    const s = combineSignals({ date: TODAY, earlier: { points: 9, label: 'testloop', morning: true }, baseIndex: 8, sore: 'flink' });
    expect(s.reasons).toEqual(['flink', 'harde-loop', 'index']);
    expect(s.index).toBe(17);
  });

  it('no training or reason today: nothing', () => {
    expect(legDaySignals(TODAY, deps()).reasons).toEqual([]);
  });

  it('legDaySignals reads a test run of this morning and a report together', () => {
    const run = log('tpl_test_run', TODAY, 25, { rpe: 9, completedAt: `${TODAY}T09:00:00` });
    const s = legDaySignals(TODAY, deps({ logs: [run], injuries: [note('Knie links', TODAY)] }));
    expect(s.reasons).toContain('spierpijn');
    expect(s.reasons).toContain('harde-loop');
    expect(s.index).toBeGreaterThan(8);
  });

  it('open pain on a leg place is another case: the pain brake, no proposal', () => {
    const s = legDaySignals(TODAY, deps({ injuries: [note('Knie links', '2026-10-20', { kind: 'pijn' }), note('Kuit links', TODAY)] }));
    expect(s.pain).toBe(true);
  });
});

describe('shouldOfferEase', () => {
  const sessions = [planned('s1', 'tpl_lower_a', TODAY)];
  const target = easeTarget(TODAY, sessions, templates, [])!;
  const sore = combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 4, sore: 'spierpijn' });
  const entry = (choice: LegEaseDay['choice']): LegEaseDay => makeDecision(sore, 's1', choice, new Date('2026-10-22T07:00:00Z'));

  it('a heavy leg day with a reason gets the card with Lichter and a day later', () => {
    expect(shouldOfferEase(sore, target, 'voorstel', [], [])).toEqual({ state: 'offer', kind: 'beendag', canEase: true, canMove: true });
  });

  it('logged, off or without reason: nothing', () => {
    expect(shouldOfferEase(sore, target, 'voorstel', [], [log('tpl_lower_a', TODAY, 60, { plannedSessionId: 's1' })]).state).toBe('none');
    expect(shouldOfferEase(sore, target, 'uit', [], []).state).toBe('none');
    expect(shouldOfferEase(combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 4 }), target, 'voorstel', [], []).state).toBe('none');
  });

  it('Liever niet of today gives no second question; Lichter gives the made state', () => {
    expect(shouldOfferEase(sore, target, 'voorstel', [entry('liever-niet')], []).state).toBe('none');
    expect(shouldOfferEase(sore, target, 'voorstel', [entry('lichter')], []).state).toBe('eased');
  });

  it('a skipped training or pain on a place gives nothing', () => {
    const skipped = { ...target, session: { ...target.session, status: 'skipped' as const } };
    expect(shouldOfferEase(sore, skipped, 'voorstel', [], []).state).toBe('none');
    expect(shouldOfferEase({ ...sore, pain: true }, target, 'voorstel', [], []).state).toBe('none');
  });

  it('a test or race gets nothing, they have their own check', () => {
    expect(easeTarget(TODAY, [planned('t1', 'tpl_test_run', TODAY)], templates, [])).toBeUndefined();
  });

  it('a quality run can only go a day later, no Lichter', () => {
    const quality = easeTarget(TODAY, [planned('q1', 'tpl_intervals', TODAY)], templates, [])!;
    expect(quality.kind).toBe('kwaliteit');
    expect(shouldOfferEase(sore, quality, 'voorstel', [], [])).toMatchObject({ state: 'offer', canEase: false, canMove: true });
  });

  it('the setting "regel" gives only the fact line, without buttons', () => {
    expect(shouldOfferEase(sore, target, 'regel', [], [])).toEqual({ state: 'line', kind: 'beendag', canEase: false, canMove: false });
  });

  it('a training of another day gets nothing', () => {
    const other = { ...target, session: { ...target.session, scheduledDate: '2026-10-23' } };
    expect(shouldOfferEase(sore, other, 'voorstel', [], []).state).toBe('none');
  });
});

describe('keeping choices', () => {
  const s = combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 4, sore: 'spierpijn' });
  it('there is one per date and training, the last 60 stay', () => {
    const a = makeDecision(s, 's1', 'liever-niet', new Date('2026-10-22T06:00:00Z'));
    const b = makeDecision(s, 's1', 'lichter', new Date('2026-10-22T07:00:00Z'));
    expect(recordDecision(recordDecision(undefined, a), b)).toEqual([b]);
    let list: LegEaseDay[] | undefined;
    for (let i = 0; i < 70; i++) list = recordDecision(list, { ...a, date: `2026-${i < 35 ? '08' : '09'}-${String((i % 28) + 1).padStart(2, '0')}`, plannedSessionId: `p${i}` });
    expect(list).toHaveLength(MAX_LEG_EASE_DAYS);
  });

  it('putting back removes the choice', () => {
    const b = makeDecision(s, 's1', 'lichter');
    expect(removeDecision([b], TODAY, 's1')).toBeUndefined();
    expect(decisionFor([b], TODAY, 's1')?.choice).toBe('lichter');
  });

  it('easedLogIds knows the logs of a training where you chose Lichter', () => {
    const l = log('tpl_lower_a', TODAY, 60, { plannedSessionId: 's1' });
    const other = log('tpl_lower_a', TODAY, 60, { plannedSessionId: 's2' });
    expect([...easedLogIds([l, other], [makeDecision(s, 's1', 'lichter')])]).toEqual([l.id]);
    expect(easedLogIds([l], [makeDecision(s, 's1', 'liever-niet')]).size).toBe(0);
  });
});

describe('easeSlots', () => {
  const slot = (over: Partial<ExercisePrescription>): ExercisePrescription => ({ id: 'x', exerciseName: 'Barbell Back Squat', sets: 4, reps: '6-8', priority: 'core', ...over });
  const squat = slot({ id: 'squat', rpe: 8 });

  it('an exercise with three sets or more loses the last and gets at least 3 reps in reserve', () => {
    const r = easeSlots([squat], 'standaard');
    expect(r.slots[0].sets).toBe(3);
    expect(r.slots[0].rpe).toBe(7);
    expect(r.setsRemoved).toBe(1);
    expect(r.lighter).toBe(1);
  });

  it('an exercise with two sets keeps two', () => {
    expect(easeSlots([slot({ sets: 2 })], 'standaard').slots[0].sets).toBe(2);
  });

  it('weight only leaves the number of sets alone', () => {
    const r = easeSlots([squat], 'alleen-gewicht');
    expect(r.slots[0].sets).toBe(4);
    expect(r.slots[0].rpe).toBe(7);
    expect(r.setsRemoved).toBe(0);
  });

  it('extra light asks 4 reps in reserve', () => {
    expect(easeSlots([squat], 'extra').slots[0].rpe).toBe(6);
  });

  it('a prescription without RPE gets the reserve of Lichter', () => {
    expect(easeSlots([slot({ id: 'squat' })], 'standaard').slots[0].rpe).toBe(7);
  });

  it('a prescription with more reserve keeps that reserve', () => {
    const r = easeSlots([slot({ rpe: 5 })], 'standaard');
    expect(r.slots[0].rpe).toBe(5);
    expect(r.lighter).toBe(0);
  });

  it('a set to failure becomes a normal set; MacroFactor sets with more reserve keep it', () => {
    const targets = [
      { repsLow: 6, repsHigh: 8, rir: 1 },
      { repsLow: 6, repsHigh: 8, rir: 5 },
      { repsLow: 9, repsHigh: 9, rir: 0, failure: true },
    ];
    const r = easeSlots([slot({ id: 'squat', setTargets: targets, sets: 3 })], 'alleen-gewicht');
    expect(r.slots[0].setTargets).toEqual([
      { repsLow: 6, repsHigh: 8, rir: 3 },
      { repsLow: 6, repsHigh: 8, rir: 5 },
      { repsLow: 9, repsHigh: 9, rir: 3 },
    ]);
    expect(r.slots[0].setTargets!.some((t) => t.failure)).toBe(false);
  });

  it('with set by set prescriptions the last set is dropped', () => {
    const targets = [1, 2, 3].map(() => ({ repsLow: 6, repsHigh: 8, rir: 1 }));
    const r = easeSlots([slot({ id: 'squat', setTargets: targets, sets: 3 })], 'standaard');
    expect(r.slots[0].setTargets).toHaveLength(2);
    expect(r.slots[0].sets).toBe(2);
  });

  it('an extra exercise (optional) is dropped, core always stays', () => {
    const extra = slot({ id: 'lunge', exerciseName: 'Walking Lunge', priority: 'optional' });
    const r = easeSlots([extra, squat], 'standaard');
    expect(r.slots.map((s) => s.id)).toEqual(['squat']);
    expect(r.dropped).toHaveLength(1);
    expect(easeSlots([extra], 'alleen-gewicht').slots).toHaveLength(1);
  });

  it('upper body and trunk stay as prescribed', () => {
    const bench = slot({ id: 'bench', exerciseName: 'Bench Press', rpe: 9, sets: 4 });
    const plank = slot({ id: 'plank', exerciseName: 'Plank', reps: '45s', priority: 'optional' });
    const r = easeSlots([bench, plank], 'standaard');
    expect(r.slots).toEqual([bench, plank]);
    expect(r.setsRemoved).toBe(0);
  });

  it('never changes the prescription itself', () => {
    const frozen = Object.freeze({ ...squat });
    expect(() => easeSlots([frozen], 'standaard')).not.toThrow();
    expect(frozen.sets).toBe(4);
  });
});

describe('the texts', () => {
  const sore = combineSignals({ date: TODAY, earlier: { points: 9.5, label: 'testloop', morning: true }, baseIndex: 5.5, sore: 'spierpijn' });
  const all = [
    easeFact(sore), easeFactShort(sore), EASE_INDEX_EXPLAIN, easeAdvice(true, true), easeAdvice(true, false), easeAdvice(false, true), easeExplain('standaard'), easeExplain('alleen-gewicht'), easeExplain('extra', false),
    easeForgeExplain('standaard'), easeForgeExplain('alleen-gewicht', false), easeDoneLine('standaard'), easeDoneLine('alleen-gewicht'), easeDoneLine('extra', false), EASE_STARTED_LINE, EASE_SAVE_FAILED,
    easeSummary({ setsRemoved: 3, lighter: 2, dropped: ['Side plank'] }), easeExerciseReason(3, easeBecause(sore.reasons)), moveLabel('2026-10-23'),
  ];

  it('names the reasons literally, with the leg index included', () => {
    expect(easeFact(sore)).toBe('Je meldde spierpijn in je benen en je liep vanochtend je testloop. Beenindex 15.');
    expect(easeFactShort(sore)).toBe('Spierpijn gemeld en vanochtend een testloop. Beenindex 15.');
    expect(easeFact(combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 12, sore: 'flink' }))).toBe('Je meldde flinke spierpijn in je benen. Beenindex 12.');
    expect(easeFact(combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 14.1 }))).toBe('Beenindex 14. Je benen dragen nog veel van de afgelopen dagen.');
    expect(easeFact(combineSignals({ date: TODAY, earlier: { points: 0 }, baseIndex: 12.4 }))).toContain('ongeveer 12');
  });

  it('a planned, not yet logged run says that you run it today', () => {
    const planned = combineSignals({ date: TODAY, earlier: { points: 9.5, label: 'testloop', planned: true }, baseIndex: 5.5, sore: 'spierpijn' });
    expect(easeFact(planned)).toBe('Je meldde spierpijn in je benen en je loopt vandaag ook je testloop. Beenindex 15.');
    expect(easeFactShort(planned)).toBe('Spierpijn gemeld en vandaag ook een testloop. Beenindex 15.');
    const hard = combineSignals({ date: TODAY, earlier: { points: 6, label: 'loop', planned: true }, baseIndex: 8 });
    expect(easeFact(hard)).toBe('Je loopt vandaag ook hard. Beenindex ongeveer 14.');
    expect(easeFact(hard)).not.toContain('liep');
  });

  it('the sentence after Lichter follows the manner and whether the weight comes along', () => {
    expect(easeDoneLine('standaard')).toBe('Lichter gemaakt. In Forge staan minder gewicht en minder sets klaar, met zeker 3 herhalingen over.');
    expect(easeDoneLine('alleen-gewicht')).not.toContain('sets');
    expect(easeDoneLine('extra')).toContain('zeker 4');
    expect(easeDoneLine('standaard', false)).toContain('Het gewicht blijft zoals voorgeschreven');
    expect(easeDoneLine('standaard', false)).not.toContain('minder gewicht');
  });

  it('no dashes in new text', () => {
    for (const text of all) expect(text).not.toMatch(/[–—]/);
  });

  it('the fixed words and the help with the number', () => {
    expect(easeAdvice(true, true)).toContain('Doortrainen mag');
    expect(EASE_INDEX_EXPLAIN).toContain('Beenindex: wat je benen nog dragen');
    expect(easeExplain('standaard')).toBe('Lichter is minder gewicht, zeker 3 herhalingen over en een set minder per oefening. Het blijft dezelfde training.');
    expect(easeExplain('standaard', false)).toContain('Het gewicht blijft zoals voorgeschreven');
    expect(easeSummary({ setsRemoved: 3, lighter: 2, dropped: ['Side plank'] })).toBe('Lichter gemaakt: 3 sets minder, 2 oefeningen lichter, Side plank vervalt.');
    expect(easeExerciseReason(3, 'spierpijn')).toBe('Lichter door spierpijn: zeker 3 herhalingen over.');
    expect(moveLabel('2026-10-23')).toBe('Naar vrijdag');
    expect(easeBecause(['spierpijn', 'harde-loop'])).toBe('spierpijn');
    expect(easeBecause(['harde-loop', 'index'])).toBe('je loop van vandaag');
    expect(easeBecause(['index'])).toBe('vermoeide benen');
  });
});

describe('the quiet line on moving', () => {
  // A heavy leg day after a hard run: the index on that day is high.
  const sessions = [planned('legs', 'tpl_lower_a', '2026-10-24')];
  const hardLogs = () => [log('tpl_hill_intervals', '2026-10-23', 60, { rpe: 9, outdoorData: { durationMinutes: 60, elevationGainM: 300, elevationLossM: 600, source: 'manual' } })];

  it('names the day and the leg index if it goes above 12, without blocking anything', () => {
    const out = moveLegNote({ sessionId: 'legs', toDate: '2026-10-24', deps: deps({ logs: hardLogs(), plannedSessions: sessions }), mode: 'voorstel' });
    expect(out?.line).toMatch(/^Op zaterdag is je beenindex ongeveer \d+/);
    expect(out?.line).toContain('Je kunt hem zo plannen, of een dag later.');
    expect(out?.explain).toContain('Tot 12 kan een zware dag.');
  });

  it('a fresh leg gives nothing', () => {
    expect(moveLegNote({ sessionId: 'legs', toDate: '2026-10-28', deps: deps({ plannedSessions: sessions }), mode: 'voorstel' })).toBeUndefined();
  });

  it('the setting Uit turns the line off too', () => {
    expect(moveLegNote({ sessionId: 'legs', toDate: '2026-10-24', deps: deps({ logs: hardLogs(), plannedSessions: sessions }), mode: 'uit' })).toBeUndefined();
  });

  it('a training other than a heavy leg day or hard training gets no line', () => {
    const easy = [planned('easy', 'tpl_easy_run', '2026-10-24')];
    expect(moveLegNote({ sessionId: 'easy', toDate: '2026-10-24', deps: deps({ logs: hardLogs(), plannedSessions: easy }), mode: 'voorstel' })).toBeUndefined();
  });
});
