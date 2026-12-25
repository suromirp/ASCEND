import { describe, expect, it } from 'vitest';
import type { GoalKindId, TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { GOAL_KINDS } from '../../data/goalKinds';
import {
  GOAL_CLOSING_TEXT, awaitsClosing, buildClosing, closingAdviceId, closingChoices, closingLogOffer, closingName, closingResult, closingResultLine,
  closingRow, closingSilencesWaves, closingView, openGoalName, closingVisibleOnToday, directionStartAfter, goalEndDay, isClosable, openClosing, readGoalClosing,
  recoveryPlanFor, recoveryToStore, recoveryTotalDays, withResult,
} from './goalClosing';

// A Sunday.
const RACE = '2026-11-29';

function race(over: Partial<TrainingGoal> & { km?: number; variant?: string; target?: number } = {}): TrainingGoal {
  const { km = 10, variant = '10k', target, ...rest } = over;
  return {
    id: 'g_race', name: 'Stadsloop', status: 'active', targetDate: RACE, kind: 'run_race',
    details: { distanceKm: km, variant, ...(target ? { targetMinutes: target } : {}) },
    requirements: [{ kind: 'distance', discipline: 'running', target: { amount: km, unit: 'km' } }],
    createdAt: '2026-06-01', updatedAt: '2026-06-01',
    ...rest,
  } as TrainingGoal;
}

function trek(days: number, over: Partial<TrainingGoal> = {}): TrainingGoal {
  return {
    id: 'g_trek', name: 'Huttentocht', status: 'active', targetDate: '2026-11-20', kind: 'trek_hut',
    details: { days },
    requirements: [{ kind: 'eventDays', target: { amount: days, unit: 'days' } }],
    createdAt: '2026-06-01', updatedAt: '2026-06-01',
    ...over,
  } as TrainingGoal;
}

const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'l_race', plannedSessionId: 'p_race', templateId: 'tpl_race', type: 'cardio', completedDate: RACE, completedAt: `${RACE}T10:52:00.000Z`,
  variant: 'full', durationMinutes: 49, rpe: 9, source: 'import',
  cardioData: { durationMinutes: 49, distanceKm: 10, source: 'import' },
  ...over,
} as SessionLog);
const planned: PlannedSession[] = [{ id: 'p_race', templateId: 'tpl_race', scheduledDate: RACE, weekStartDate: '2026-11-23', status: 'planned', order: 0 } as PlannedSession];

describe('when a goal waits for closing', () => {
  it('a race: not on the day itself, but the day after', () => {
    expect(awaitsClosing(race(), RACE)).toBe(false);
    expect(awaitsClosing(race(), '2026-11-30')).toBe(true);
  });

  it('a trek only after the last trek day', () => {
    // Six days, the first and the last included.
    const g = trek(6);
    expect(goalEndDay(g)).toBe('2026-11-25');
    expect(awaitsClosing(g, '2026-11-25')).toBe(false);
    expect(awaitsClosing(g, '2026-11-26')).toBe(true);
  });

  it('not for Sterker worden or Fit blijven, not when already closed, archived or paused', () => {
    expect(isClosable(race({ kind: 'stronger' }))).toBe(false);
    expect(awaitsClosing(race({ kind: 'fit' }), '2026-12-03')).toBe(false);
    expect(awaitsClosing(race({ status: 'archived' }), '2026-12-03')).toBe(false);
    expect(awaitsClosing(race({ status: 'paused' }), '2026-12-03')).toBe(false);
    const closed = race({ closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30T08:00:00.000Z' } });
    expect(awaitsClosing(closed, '2026-12-03')).toBe(false);
  });

  it('a broken closing counts as no closing: the goal waits again', () => {
    const broken = race({ closing: { outcome: 'gewonnen', next: 'stop', closedAt: 'x' } as unknown as TrainingGoal['closing'] });
    expect(awaitsClosing(broken, '2026-12-03')).toBe(true);
  });

  it('with two the last one first', () => {
    const a = race({ id: 'a', targetDate: '2026-11-15' });
    const b = race({ id: 'b', targetDate: '2026-11-29' });
    expect(openClosing([a, b], new Set(), '2026-12-03')?.id).toBe('b');
    expect(openClosing([race({ targetDate: '2027-01-10' })], new Set(), '2026-12-03')).toBeUndefined();
  });
});

describe('readGoalClosing', () => {
  it('reads a good closing and leaves out broken loose fields', () => {
    expect(readGoalClosing({ outcome: 'done', next: 'direction', closedAt: '2026-11-30', minutes: -3, logId: '', daysDone: 1.5, recovery: { from: '2026-11-30', noHardUntil: 'morgen', until: '2026-12-06' } }))
      .toEqual({ outcome: 'done', next: 'direction', closedAt: '2026-11-30' });
    expect(readGoalClosing({ outcome: 'cut_short', next: 'goal', closedAt: '2026-11-30', daysDone: 3, recovery: { from: '2026-11-26', noHardUntil: '2026-11-28', until: '2026-12-02' } }))
      .toEqual({ outcome: 'cut_short', next: 'goal', closedAt: '2026-11-30', daysDone: 3, recovery: { from: '2026-11-26', noHardUntil: '2026-11-28', until: '2026-12-02' } });
    expect(readGoalClosing({ outcome: 'done', next: 'later', closedAt: 'x' })).toEqual({ outcome: 'done', next: 'later', closedAt: 'x' });
  });

  it('nothing with a broken value', () => {
    for (const raw of [undefined, null, 'done', 3, [], {}, { outcome: 'done' }, { outcome: 'done', next: 'soon', closedAt: 'x' }, { outcome: 'done', next: 'stop', closedAt: '' }]) {
      expect(readGoalClosing(raw)).toBeUndefined();
    }
  });
});

describe('recovery', () => {
  it('the formula: 4 days or less is one week, otherwise the days plus 7 rounded up to whole weeks', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 15].map(recoveryTotalDays)).toEqual([7, 7, 7, 14, 14, 14, 21, 21, 21, 21, 28]);
  });

  it('every kind and variant from GOAL_KINDS', () => {
    const expected: Partial<Record<GoalKindId, Record<string, number>>> = {
      run_race: { '': 7, '5k': 7, '10k': 7, half: 14, marathon: 21 },
      trail: { '': 7, kort: 7, ultra: 21 },
      bike: { '': 7, tocht: 7, wedstrijd: 7, cols: 7, reis: 14 },
      triathlon: { '': 7, sprint: 7, olympisch: 7, half: 21 },
      trek_hut: { '': 7, kort: 7, gewoon: 7, lang: 7 },
      trek_tent: { '': 7, kort: 7, gewoon: 7, lang: 7 },
      day_hike: { '': 7, gewoon: 7, zwaar: 7 },
      mountaineering: { '': 7, gewoon: 7 },
    };
    for (const kind of Object.keys(GOAL_KINDS) as GoalKindId[]) {
      if (kind === 'stronger' || kind === 'fit') continue;
      for (const variant of ['', ...GOAL_KINDS[kind].variants.map((v) => v.id)]) {
        const g = race({ kind, details: variant ? { variant } : {}, requirements: [] } as Partial<TrainingGoal>);
        const plan = recoveryPlanFor(g, 'done');
        expect({ kind, variant, total: plan?.totalDays }).toEqual({ kind, variant, total: expected[kind]?.[variant] });
      }
    }
  });

  it('a trek of 9 to 14 days is two weeks, a GR5 of 30 days three weeks', () => {
    for (const days of [9, 10, 12, 14]) expect(recoveryPlanFor(trek(days), 'done')?.totalDays).toBe(14);
    expect(recoveryPlanFor(trek(30), 'done')?.totalDays).toBe(21);
  });

  it('days: rest 2, easy up to and including the days of the kind, from the day after the goal', () => {
    const plan = recoveryPlanFor(race({ km: 42.2, variant: 'marathon' }), 'done')!;
    expect(plan).toMatchObject({ restDays: 2, noHardDays: 14, totalDays: 21, from: '2026-11-30', noHardUntil: '2026-12-13', until: '2026-12-20' });
  });

  it('dropped out is full recovery, not started no recovery, a shortened trek counts with the days walked', () => {
    expect(recoveryPlanFor(race({ km: 42.2, variant: 'marathon' }), 'cut_short')?.totalDays).toBe(21);
    expect(recoveryPlanFor(race(), 'not_started')).toBeUndefined();
    expect(recoveryPlanFor(trek(12), 'cut_short', 3)?.totalDays).toBe(7);
  });

  it('a goal without kind gets one week', () => {
    expect(recoveryPlanFor(race({ kind: undefined }), 'done')?.totalDays).toBe(7);
  });

  it('whoever closes late gets no recovery anymore', () => {
    const plan = recoveryPlanFor(race(), 'done');
    expect(recoveryToStore(plan, '2026-12-06')).toEqual({ from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' });
    expect(recoveryToStore(plan, '2026-12-07')).toBeUndefined();
  });
});

describe('uitslag', () => {
  it('from the log of the race day', () => {
    const r = closingResult(race(), [log()], planned, []);
    expect(r.log?.id).toBe('l_race');
    expect(r.time?.seconds).toBe(49 * 60);
    expect(r.km).toBe(10);
  });

  it('without log nothing, and a trek has no time', () => {
    expect(closingResult(race(), [], planned, [])).toEqual({});
    expect(closingResult(trek(6), [log({ completedDate: '2026-11-20' })], planned, [])).toEqual({});
  });

  it('log that came in later: the time to take over, only for Gelopen without time', () => {
    const closed = race({ closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30' } });
    expect(closingLogOffer(closed, [log()], planned, [])).toEqual({ minutes: 49, logId: 'l_race' });
    expect(closingLogOffer({ ...closed, closing: { ...closed.closing!, minutes: 50 } }, [log()], planned, [])).toBeUndefined();
    expect(closingLogOffer(race(), [log()], planned, [])).toBeUndefined();
  });
});

describe('afterwards', () => {
  it('when another goal lies ahead, then on towards it and nothing to choose', () => {
    const next = race({ id: 'n', name: 'Halve', targetDate: '2027-03-21' });
    expect(closingChoices([race(), next], race(), '2026-11-30')).toEqual({ kind: 'onward', goalName: 'Halve', weeks: 16 });
  });

  it('without a next goal three choices, Fit blijven the advice and preselected', () => {
    expect(closingChoices([race()], race(), '2026-11-30')).toEqual({ kind: 'choose', options: ['goal', 'direction', 'stop'], preset: 'direction', advice: 'direction' });
    expect(closingChoices([race()], race(), '2026-11-30', { afterMainGoal: 'maintain' })).toMatchObject({ preset: 'direction' });
    expect(GOAL_CLOSING_TEXT.nextOptions).toEqual({ goal: 'Nieuw doel', direction: 'Fit blijven', stop: 'Niets plannen' });
  });

  it('"Na je hoofddoel" itself on Stoppen: Niets plannen preselected, the advice stays Fit blijven', () => {
    expect(closingChoices([race()], race(), '2026-11-30', { afterMainGoal: 'stop' })).toMatchObject({ preset: 'stop', advice: 'direction' });
  });

  it('a direction starts on the Monday after the recovery, never on a Monday that is already past', () => {
    expect(directionStartAfter({ from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' }, '2026-11-30')).toBe('2026-12-07');
    expect(directionStartAfter(undefined, '2026-12-03')).toBe('2026-12-07');
    expect(directionStartAfter(undefined, '2026-11-30')).toBe('2026-11-30');
    // "Niet gegaan" on a trek, closed when the recovery is already over.
    expect(directionStartAfter({ from: '2026-10-20', noHardUntil: '2026-10-22', until: '2026-10-25' }, '2026-10-31')).toBe('2026-11-02');
  });
});

describe('the closing', () => {
  it('keeps only what belongs to the result', () => {
    const c = buildClosing({ goal: race(), outcome: 'done', minutes: 48.5, logId: 'l_race', daysDone: 2, next: 'direction', today: '2026-11-30', now: '2026-11-30T09:00:00.000Z' });
    expect(c).toEqual({ outcome: 'done', minutes: 48.5, logId: 'l_race', closedAt: '2026-11-30T09:00:00.000Z', next: 'direction', recovery: { from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' } });
    const not = buildClosing({ goal: race(), outcome: 'not_started', minutes: 48.5, next: 'stop', today: '2026-11-30', now: 'x' });
    expect(not).toEqual({ outcome: 'not_started', closedAt: 'x', next: 'stop' });
  });

  it('Uitslag wijzigen leaves the recovery and Daarna', () => {
    const c = buildClosing({ goal: race(), outcome: 'done', minutes: 48.5, next: 'direction', today: '2026-11-30', now: 'x' });
    const changed = withResult(c, { outcome: 'cut_short', minutes: 50 });
    expect(changed).toEqual({ outcome: 'cut_short', closedAt: 'x', next: 'direction', recovery: c.recovery });
  });

  it('the line with Eerdere doelen', () => {
    expect(closingResultLine(race({ closing: { outcome: 'done', minutes: 27 + 41 / 60, next: 'stop', closedAt: 'x' } }))).toBe('Gelopen, 27:41');
    expect(closingResultLine(race({ closing: { outcome: 'not_started', next: 'stop', closedAt: 'x' } }))).toBe('Niet gestart');
    expect(closingResultLine(trek(6, { closing: { outcome: 'cut_short', daysDone: 4, next: 'stop', closedAt: 'x' } }))).toBe('Ingekort, 4 van 6 dagen');
    expect(closingResultLine(trek(6, { closing: { outcome: 'not_started', next: 'stop', closedAt: 'x' } }))).toBe('Niet gegaan');
    expect(closingResultLine(race())).toBeUndefined();
    // A time on whole minutes, from the log, is shown in minutes and never as 49:00.
    expect(closingResultLine(race({ closing: { outcome: 'done', minutes: 49, next: 'later', closedAt: 'x' } }))).toBe('Gelopen, 49 minuten');
  });
});

describe('the row on Vandaag', () => {
  const wait = 'Tot je afsluit blijft je plan zoals het is.';

  it('yesterday with the time from the log (whole minutes without seconds), and what happens while you wait', () => {
    const r = closingResult(race(), [log()], planned, []);
    expect(closingRow(race(), r, '2026-11-30')).toEqual({ eyebrow: 'Voorbij', title: 'Stadsloop', line: `Gisteren, 49 minuten. ${wait}` });
  });

  it('without a log it asks for the result first', () => {
    expect(closingRow(race(), {}, '2026-11-30').line).toBe(`Gisteren. Vul je uitslag in. ${wait}`);
  });

  it('later on it no longer names the time, for a trek too', () => {
    const r = closingResult(race(), [log()], planned, []);
    expect(closingRow(race(), r, '2026-12-02').line).toBe(`3 dagen geleden. ${wait}`);
    expect(closingRow(trek(6), {}, '2026-11-28').line).toBe(`3 dagen geleden. ${wait}`);
  });

  it('an empty name or the name of the kind says nothing', () => {
    expect(closingName(race({ name: '' , km: 5, variant: '5k' }))).toBe('Je 5 km');
    expect(closingName(trek(6, { name: '' }))).toBe('Je tocht');
  });

  it('visible until the end of the recovery, not after Liever niet', () => {
    expect(closingVisibleOnToday(race(), '2026-12-06')).toBe(true);
    expect(closingVisibleOnToday(race(), '2026-12-07')).toBe(false);
    expect(closingVisibleOnToday(race(), '2026-11-30', true)).toBe(false);
    expect(closingAdviceId('g_race')).toBe('goal-closing-g_race');
  });
});

describe('the sheet', () => {
  const base = { goals: [race()], today: '2026-11-30' };

  it('race with log: the time, the goal time, the recovery as advice and the proposal', () => {
    const g = race({ target: 50 });
    const v = closingView({ ...base, goal: g, goals: [g], result: closingResult(g, [log()], planned, []), outcome: 'done' });
    expect(v.fromLog?.lines).toEqual(['Je liep 10,0 km in 49 minuten, ongeveer 4:54 per km.', 'Je doeltijd was 50:00.']);
    expect(v.outcomes.map((o) => o.label)).toEqual(['Gelopen', 'Uitgestapt', 'Niet gestart']);
    expect(v.recovery?.line).toBe('7 dagen herstel, tot en met zondag 6 december.');
    expect(v.line).toBe('Zondag 29 november');
    expect(v.recovery?.pain).toBeUndefined();
    // With nothing planned: only what comes after the recovery ("Fit blijven" chosen beforehand), the result and what
    // stays.
    expect(v.proposalLines).toEqual(['Vanaf maandag 7 december: Fit blijven, in golven.', GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('a trek: other words, days walked, and the pain rule from 7 days', () => {
    const g = trek(12);
    const v = closingView({ ...base, goal: g, goals: [g], result: {}, outcome: 'done', today: '2026-12-02' });
    expect(v.outcomes.map((o) => o.label)).toEqual(['Gelopen', 'Ingekort', 'Niet gegaan']);
    expect(v.tripDays).toBe(12);
    expect(v.line).toBe('Vrijdag 20 november tot en met dinsdag 1 december');
    expect(v.recovery?.pain).toBe(GOAL_CLOSING_TEXT.pain);
  });

  it('not started: no recovery needed', () => {
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'not_started', next: 'stop' });
    expect(v.recovery?.line).toBe('Geen herstel nodig.');
    expect(v.proposalLines).toEqual([GOAL_CLOSING_TEXT.proposalStop, GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('the lines of the proposal from what is planned, at most four, Wat je deed stays as last', () => {
    const tpl = (id: string, type: SessionTemplate['type'], full: number, short?: number) => ({ id, name: id, type, durationVariants: { full, ...(short ? { short } : {}) } }) as SessionTemplate;
    const legs = { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'heavy' } as const;
    const templates = [
      tpl('tpl_tempo', 'cardio', 45, 30), tpl('tpl_long', 'cardio', 70, 45), tpl('tpl_herstel', 'recovery', 20), tpl('tpl_wandel', 'hiking', 60, 40),
      // A long run that counts as hiking but is heavy for the legs. It goes during the rest, as in the planner.
      { ...tpl('tpl_lang', 'hiking', 90, 60), baseStressProfile: legs },
      // Heavy leg strength goes during the whole recovery, also a short one.
      { ...tpl('tpl_benen', 'strength', 45, 30), baseStressProfile: { ...legs, cardioLoad: 'low' } },
    ] as SessionTemplate[];
    const p = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}) => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-30', status: 'planned', order: 0, ...over }) as PlannedSession;
    const plannedNow = [
      // Tomorrow: goes.
      p('a', 'tpl_tempo', '2026-12-01'),
      // A recovery session may stay.
      p('b', 'tpl_herstel', '2026-12-01'),
      // Walking may stay.
      p('c', 'tpl_wandel', '2026-11-30'),
      // Tomorrow and heavy for the legs: goes.
      p('j', 'tpl_lang', '2026-12-01'),
      // Heavy leg strength: goes, also when it is short.
      p('k', 'tpl_benen', '2026-12-03', { plannedMinutes: 30 }),
      // Becomes easy and shorter.
      p('d', 'tpl_tempo', '2026-12-03'),
      // Becomes shorter.
      p('e', 'tpl_long', '2026-12-06'),
      // Short already.
      p('f', 'tpl_long', '2026-12-05', { plannedMinutes: 45 }),
      // Fixed by you: stays.
      p('g', 'tpl_tempo', '2026-12-04', { lock: { by: 'user', at: 'x' } } as Partial<PlannedSession>),
      // After the recovery.
      p('h', 'tpl_tempo', '2026-12-08'),
    ];
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'direction', planned: plannedNow, templates });
    expect(v.proposalLines).toEqual([
      '3 trainingen vervallen. Morgen staat er niets.',
      '2 trainingen worden rustig en korter.',
      'Vanaf maandag 7 december: Fit blijven, in golven.',
      GOAL_CLOSING_TEXT.proposalKept,
    ]);
    // Closed on the race day itself: tomorrow and the day after.
    const early = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'goal', today: RACE, planned: [...plannedNow, p('i', 'tpl_long', '2026-11-30')], templates });
    expect(early.proposalLines[0]).toBe('4 trainingen vervallen. Morgen en overmorgen staat er niets.');
    expect(early.proposalLines.at(-1)).toBe(GOAL_CLOSING_TEXT.proposalKept);
    // The choice "Niets plannen".
    const stop = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'stop' });
    expect(stop.proposalLines).toEqual([GOAL_CLOSING_TEXT.proposalStop, GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('recovery already past: the part drops out', () => {
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'done', today: '2026-12-20' });
    expect(v.recovery).toBeUndefined();
  });

  it('no dash characters in the texts', () => {
    const all = JSON.stringify(GOAL_CLOSING_TEXT);
    expect(all).not.toMatch(/[–—]/);
  });
});

describe('waves without goal are silent', () => {
  it('while a goal waits for closing in its recovery period (also after Liever niet), and during a running recovery', () => {
    expect(closingSilencesWaves([race()], new Set(), '2026-12-01')).toBe(true);
    expect(closingSilencesWaves([race()], new Set(), '2026-12-06')).toBe(true);
    // After the recovery it speaks again, with the name of the open goal and not "Je hebt nu geen doel".
    expect(closingSilencesWaves([race()], new Set(), '2026-12-07')).toBe(false);
    expect(openGoalName([race()], new Set(), '2026-12-07')).toBe('Stadsloop');
    expect(openGoalName([race({ name: '' })], new Set(), '2026-12-07')).toBe('Je 10 km');
    const closed = race({ closing: buildClosing({ goal: race(), outcome: 'done', next: 'later', today: '2026-11-30', now: 'x' }) });
    expect(closingSilencesWaves([closed], new Set(), '2026-12-05')).toBe(true);
    expect(closingSilencesWaves([closed], new Set(), '2026-12-07')).toBe(false);
  });
});
