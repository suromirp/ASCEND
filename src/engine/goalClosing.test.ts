// Doel afsluiten (engine/goalClosing.ts, ontwerp docs/ontwerp/Doel afsluiten 2026-12-03.md, fase 1 en 2). Testdata is
// nagemaakt.
import { describe, expect, it } from 'vitest';
import type { GoalKindId, TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { GOAL_KINDS } from '../data/goalKinds';
import {
  GOAL_CLOSING_TEXT, awaitsClosing, buildClosing, closingAdviceId, closingChoices, closingLogOffer, closingName, closingResult, closingResultLine,
  closingRow, closingSilencesWaves, closingView, openGoalName, closingVisibleOnToday, directionStartAfter, goalEndDay, isClosable, openClosing, readGoalClosing,
  recoveryPlanFor, recoveryToStore, recoveryTotalDays, withResult,
} from './goalClosing';

const RACE = '2026-11-29'; // een zondag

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

describe('wanneer een doel op afsluiten wacht', () => {
  it('een race: niet op de dag zelf, wel de dag erna', () => {
    expect(awaitsClosing(race(), RACE)).toBe(false);
    expect(awaitsClosing(race(), '2026-11-30')).toBe(true);
  });

  it('een tocht pas na de laatste tochtdag', () => {
    const g = trek(6); // 20 tot en met 25 november
    expect(goalEndDay(g)).toBe('2026-11-25');
    expect(awaitsClosing(g, '2026-11-25')).toBe(false);
    expect(awaitsClosing(g, '2026-11-26')).toBe(true);
  });

  it('niet voor Sterker worden of Fit blijven, niet als het al afgesloten, gearchiveerd of gepauzeerd is', () => {
    expect(isClosable(race({ kind: 'stronger' }))).toBe(false);
    expect(awaitsClosing(race({ kind: 'fit' }), '2026-12-03')).toBe(false);
    expect(awaitsClosing(race({ status: 'archived' }), '2026-12-03')).toBe(false);
    expect(awaitsClosing(race({ status: 'paused' }), '2026-12-03')).toBe(false);
    const closed = race({ closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30T08:00:00.000Z' } });
    expect(awaitsClosing(closed, '2026-12-03')).toBe(false);
  });

  it('een kapotte afsluiting telt als geen afsluiting: het doel wacht weer', () => {
    const broken = race({ closing: { outcome: 'gewonnen', next: 'stop', closedAt: 'x' } as unknown as TrainingGoal['closing'] });
    expect(awaitsClosing(broken, '2026-12-03')).toBe(true);
  });

  it('bij twee het laatste eerst', () => {
    const a = race({ id: 'a', targetDate: '2026-11-15' });
    const b = race({ id: 'b', targetDate: '2026-11-29' });
    expect(openClosing([a, b], new Set(), '2026-12-03')?.id).toBe('b');
    expect(openClosing([race({ targetDate: '2027-01-10' })], new Set(), '2026-12-03')).toBeUndefined();
  });
});

describe('readGoalClosing', () => {
  it('leest een goede afsluiting en laat kapotte losse velden weg', () => {
    expect(readGoalClosing({ outcome: 'done', next: 'direction', closedAt: '2026-11-30', minutes: -3, logId: '', daysDone: 1.5, recovery: { from: '2026-11-30', noHardUntil: 'morgen', until: '2026-12-06' } }))
      .toEqual({ outcome: 'done', next: 'direction', closedAt: '2026-11-30' });
    expect(readGoalClosing({ outcome: 'cut_short', next: 'goal', closedAt: '2026-11-30', daysDone: 3, recovery: { from: '2026-11-26', noHardUntil: '2026-11-28', until: '2026-12-02' } }))
      .toEqual({ outcome: 'cut_short', next: 'goal', closedAt: '2026-11-30', daysDone: 3, recovery: { from: '2026-11-26', noHardUntil: '2026-11-28', until: '2026-12-02' } });
    // Niet nu (fase 1).
    expect(readGoalClosing({ outcome: 'done', next: 'later', closedAt: 'x' })).toEqual({ outcome: 'done', next: 'later', closedAt: 'x' });
  });

  it('niets bij een kapotte waarde', () => {
    for (const raw of [undefined, null, 'done', 3, [], {}, { outcome: 'done' }, { outcome: 'done', next: 'soon', closedAt: 'x' }, { outcome: 'done', next: 'stop', closedAt: '' }]) {
      expect(readGoalClosing(raw)).toBeUndefined();
    }
  });
});

describe('herstel (4.4)', () => {
  it('de formule: 4 dagen of minder is een week, anders de dagen plus 7 naar boven op hele weken', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 15].map(recoveryTotalDays)).toEqual([7, 7, 7, 14, 14, 14, 21, 21, 21, 21, 28]);
  });

  it('elke soort en variant uit GOAL_KINDS', () => {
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

  it('een tocht van 9 tot 14 dagen is twee weken, een GR5 van 30 dagen drie weken', () => {
    for (const days of [9, 10, 12, 14]) expect(recoveryPlanFor(trek(days), 'done')?.totalDays).toBe(14);
    expect(recoveryPlanFor(trek(30), 'done')?.totalDays).toBe(21);
  });

  it('dagen: rust 2, rustig tot en met de dagen van de soort, vanaf de dag na het doel', () => {
    const plan = recoveryPlanFor(race({ km: 42.2, variant: 'marathon' }), 'done')!;
    expect(plan).toMatchObject({ restDays: 2, noHardDays: 10, totalDays: 21, from: '2026-11-30', noHardUntil: '2026-12-09', until: '2026-12-20' });
  });

  it('uitgestapt is vol herstel, niet gestart geen herstel, een ingekorte tocht rekent met de gelopen dagen', () => {
    expect(recoveryPlanFor(race({ km: 42.2, variant: 'marathon' }), 'cut_short')?.totalDays).toBe(21);
    expect(recoveryPlanFor(race(), 'not_started')).toBeUndefined();
    expect(recoveryPlanFor(trek(12), 'cut_short', 3)?.totalDays).toBe(7);
  });

  it('een doel zonder soort krijgt een week', () => {
    expect(recoveryPlanFor(race({ kind: undefined }), 'done')?.totalDays).toBe(7);
  });

  it('wie laat afsluit krijgt geen herstel meer (4.7)', () => {
    const plan = recoveryPlanFor(race(), 'done');
    expect(recoveryToStore(plan, '2026-12-06')).toEqual({ from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' });
    expect(recoveryToStore(plan, '2026-12-07')).toBeUndefined();
  });
});

describe('uitslag', () => {
  it('uit het log van de racedag', () => {
    const r = closingResult(race(), [log()], planned, []);
    expect(r.log?.id).toBe('l_race');
    expect(r.time?.seconds).toBe(49 * 60);
    expect(r.km).toBe(10);
  });

  it('zonder log niets, en een tocht heeft geen tijd', () => {
    expect(closingResult(race(), [], planned, [])).toEqual({});
    expect(closingResult(trek(6), [log({ completedDate: '2026-11-20' })], planned, [])).toEqual({});
  });

  it('later binnengekomen log: de tijd om over te nemen, alleen bij Gelopen zonder tijd', () => {
    const closed = race({ closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30' } });
    expect(closingLogOffer(closed, [log()], planned, [])).toEqual({ minutes: 49, logId: 'l_race' });
    expect(closingLogOffer({ ...closed, closing: { ...closed.closing!, minutes: 50 } }, [log()], planned, [])).toBeUndefined();
    expect(closingLogOffer(race(), [log()], planned, [])).toBeUndefined();
  });
});

describe('daarna (4.5)', () => {
  it('ligt er nog een doel voor je, dan verder ernaartoe en niets te kiezen', () => {
    const next = race({ id: 'n', name: 'Halve', targetDate: '2027-03-21' });
    expect(closingChoices([race(), next], race(), '2026-11-30')).toEqual({ kind: 'onward', goalName: 'Halve', weeks: 16 });
  });

  it('zonder volgend doel drie keuzes, Fit blijven het advies en vooraf gekozen', () => {
    expect(closingChoices([race()], race(), '2026-11-30')).toEqual({ kind: 'choose', options: ['goal', 'direction', 'stop'], preset: 'direction', advice: 'direction' });
    expect(closingChoices([race()], race(), '2026-11-30', { afterMainGoal: 'maintain' })).toMatchObject({ preset: 'direction' });
    expect(GOAL_CLOSING_TEXT.nextOptions).toEqual({ goal: 'Nieuw doel', direction: 'Fit blijven', stop: 'Niets plannen' });
  });

  it('"Na je hoofddoel" zelf op Stoppen: Niets plannen vooraf gekozen, het advies blijft Fit blijven', () => {
    expect(closingChoices([race()], race(), '2026-11-30', { afterMainGoal: 'stop' })).toMatchObject({ preset: 'stop', advice: 'direction' });
  });

  it('een richting begint op de maandag na het herstel, nooit op een maandag die al voorbij is', () => {
    expect(directionStartAfter({ from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' }, '2026-11-30')).toBe('2026-12-07');
    expect(directionStartAfter(undefined, '2026-12-03')).toBe('2026-12-07');
    expect(directionStartAfter(undefined, '2026-11-30')).toBe('2026-11-30');
    // Lookout ronde 10: Niet gegaan op een tocht van eind oktober, afgesloten op 31 oktober.
    expect(directionStartAfter({ from: '2026-10-20', noHardUntil: '2026-10-22', until: '2026-10-25' }, '2026-10-31')).toBe('2026-11-02');
  });
});

describe('de afsluiting', () => {
  it('houdt alleen wat bij de uitslag hoort', () => {
    const c = buildClosing({ goal: race(), outcome: 'done', minutes: 48.5, logId: 'l_race', daysDone: 2, next: 'direction', today: '2026-11-30', now: '2026-11-30T09:00:00.000Z' });
    expect(c).toEqual({ outcome: 'done', minutes: 48.5, logId: 'l_race', closedAt: '2026-11-30T09:00:00.000Z', next: 'direction', recovery: { from: '2026-11-30', noHardUntil: '2026-12-03', until: '2026-12-06' } });
    const not = buildClosing({ goal: race(), outcome: 'not_started', minutes: 48.5, next: 'stop', today: '2026-11-30', now: 'x' });
    expect(not).toEqual({ outcome: 'not_started', closedAt: 'x', next: 'stop' });
  });

  it('Uitslag wijzigen laat het herstel en Daarna staan', () => {
    const c = buildClosing({ goal: race(), outcome: 'done', minutes: 48.5, next: 'direction', today: '2026-11-30', now: 'x' });
    const changed = withResult(c, { outcome: 'cut_short', minutes: 50 });
    expect(changed).toEqual({ outcome: 'cut_short', closedAt: 'x', next: 'direction', recovery: c.recovery });
  });

  it('de regel bij Eerdere doelen', () => {
    expect(closingResultLine(race({ closing: { outcome: 'done', minutes: 27 + 41 / 60, next: 'stop', closedAt: 'x' } }))).toBe('Gelopen, 27:41');
    expect(closingResultLine(race({ closing: { outcome: 'not_started', next: 'stop', closedAt: 'x' } }))).toBe('Niet gestart');
    expect(closingResultLine(trek(6, { closing: { outcome: 'cut_short', daysDone: 4, next: 'stop', closedAt: 'x' } }))).toBe('Ingekort, 4 van 6 dagen');
    expect(closingResultLine(trek(6, { closing: { outcome: 'not_started', next: 'stop', closedAt: 'x' } }))).toBe('Niet gegaan');
    expect(closingResultLine(race())).toBeUndefined();
    // Een tijd op de minuut (uit het log) is minuten, nooit 49:00.
    expect(closingResultLine(race({ closing: { outcome: 'done', minutes: 49, next: 'later', closedAt: 'x' } }))).toBe('Gelopen, 49 minuten');
  });
});

describe('de rij op Vandaag (5.1)', () => {
  it('gisteren met tijd uit het log (hele minuten zonder seconden), zonder log uitslag invullen, later alleen afsluiten', () => {
    const r = closingResult(race(), [log()], planned, []);
    expect(closingRow(race(), r, '2026-11-30')).toEqual({ eyebrow: 'Voorbij', title: 'Stadsloop', line: 'Gisteren, 49 minuten. Afsluiten' });
    expect(closingRow(race(), {}, '2026-11-30').line).toBe('Gisteren. Uitslag invullen');
    expect(closingRow(race(), r, '2026-12-02').line).toBe('3 dagen geleden. Afsluiten');
  });

  it('een lege naam of de naam van de soort zegt niets', () => {
    expect(closingName(race({ name: '' , km: 5, variant: '5k' }))).toBe('Je 5 km');
    expect(closingName(trek(6, { name: '' }))).toBe('Je tocht');
  });

  it('te zien tot het einde van het herstel, niet na Liever niet', () => {
    expect(closingVisibleOnToday(race(), '2026-12-06')).toBe(true);
    expect(closingVisibleOnToday(race(), '2026-12-07')).toBe(false);
    expect(closingVisibleOnToday(race(), '2026-11-30', true)).toBe(false);
    expect(closingAdviceId('g_race')).toBe('goal-closing-g_race');
  });
});

describe('het blad (5.3)', () => {
  const base = { goals: [race()], today: '2026-11-30' };

  it('race met log: de tijd, de doeltijd, het herstel als advies en het voorstel', () => {
    const g = race({ target: 50 });
    const v = closingView({ ...base, goal: g, goals: [g], result: closingResult(g, [log()], planned, []), outcome: 'done' });
    expect(v.fromLog?.lines).toEqual(['Je liep 10,0 km in 49 minuten, ongeveer 4:54 per km.', 'Je doeltijd was 50:00.']);
    expect(v.outcomes.map((o) => o.label)).toEqual(['Gelopen', 'Uitgestapt', 'Niet gestart']);
    expect(v.recovery?.line).toBe('7 dagen herstel, tot en met zondag 6 december.');
    expect(v.line).toBe('Zondag 29 november');
    expect(v.recovery?.pain).toBeUndefined();
    // Zonder iets gepland: alleen wat na het herstel komt (Fit blijven vooraf gekozen), de uitslag en wat blijft.
    expect(v.proposalLines).toEqual(['Vanaf maandag 7 december: Fit blijven, in golven.', GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('een tocht: andere woorden, dagen gelopen, en de pijnregel vanaf 7 dagen', () => {
    const g = trek(12);
    const v = closingView({ ...base, goal: g, goals: [g], result: {}, outcome: 'done', today: '2026-12-02' });
    expect(v.outcomes.map((o) => o.label)).toEqual(['Gelopen', 'Ingekort', 'Niet gegaan']);
    expect(v.tripDays).toBe(12);
    expect(v.line).toBe('Vrijdag 20 november tot en met dinsdag 1 december');
    expect(v.recovery?.pain).toBe(GOAL_CLOSING_TEXT.pain);
  });

  it('niet gestart: geen herstel nodig', () => {
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'not_started', next: 'stop' });
    expect(v.recovery?.line).toBe('Geen herstel nodig.');
    expect(v.proposalLines).toEqual([GOAL_CLOSING_TEXT.proposalStop, GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('de regels van het voorstel (5.5) uit wat er gepland staat, hoogstens vier, Wat je deed blijft staan als laatste', () => {
    const tpl = (id: string, type: SessionTemplate['type'], full: number, short?: number) => ({ id, name: id, type, durationVariants: { full, ...(short ? { short } : {}) } }) as SessionTemplate;
    const legs = { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'heavy' } as const;
    const templates = [
      tpl('tpl_tempo', 'cardio', 45, 30), tpl('tpl_long', 'cardio', 70, 45), tpl('tpl_herstel', 'recovery', 20), tpl('tpl_wandel', 'hiking', 60, 40),
      // Een lange duurloop die als wandeling telt maar zwaar is voor de benen: valt in de rust weg, zoals in de planner.
      { ...tpl('tpl_lang', 'hiking', 90, 60), baseStressProfile: legs },
      // Zware beenkracht: valt het hele herstel weg, ook kort (I-308).
      { ...tpl('tpl_benen', 'strength', 45, 30), baseStressProfile: { ...legs, cardioLoad: 'low' } },
    ] as SessionTemplate[];
    const p = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}) => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-30', status: 'planned', order: 0, ...over }) as PlannedSession;
    const plannedNow = [
      p('a', 'tpl_tempo', '2026-12-01'), // morgen: valt weg
      p('b', 'tpl_herstel', '2026-12-01'), // een hersteltraining mag
      p('c', 'tpl_wandel', '2026-11-30'), // wandelen mag
      p('j', 'tpl_lang', '2026-12-01'), // morgen: zwaar voor de benen, valt weg
      p('k', 'tpl_benen', '2026-12-03', { plannedMinutes: 30 }), // zware beenkracht: valt weg, ook kort
      p('d', 'tpl_tempo', '2026-12-03'), // rustig en korter
      p('e', 'tpl_long', '2026-12-06'), // korter
      p('f', 'tpl_long', '2026-12-05', { plannedMinutes: 45 }), // al kort
      p('g', 'tpl_tempo', '2026-12-04', { lock: { by: 'user', at: 'x' } } as Partial<PlannedSession>), // van jou: blijft
      p('h', 'tpl_tempo', '2026-12-08'), // na het herstel
    ];
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'direction', planned: plannedNow, templates });
    expect(v.proposalLines).toEqual([
      '3 trainingen vervallen. Morgen staat er niets.',
      '2 trainingen worden rustig en korter.',
      'Vanaf maandag 7 december: Fit blijven, in golven.',
      GOAL_CLOSING_TEXT.proposalKept,
    ]);
    // Afgesloten op de racedag zelf: morgen en overmorgen.
    const early = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'goal', today: RACE, planned: [...plannedNow, p('i', 'tpl_long', '2026-11-30')], templates });
    expect(early.proposalLines[0]).toBe('4 trainingen vervallen. Morgen en overmorgen staat er niets.');
    expect(early.proposalLines.at(-1)).toBe(GOAL_CLOSING_TEXT.proposalKept);
    // Niets plannen.
    const stop = closingView({ ...base, goal: race(), result: {}, outcome: 'done', next: 'stop' });
    expect(stop.proposalLines).toEqual([GOAL_CLOSING_TEXT.proposalStop, GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept]);
  });

  it('herstel al voorbij: het deel valt weg', () => {
    const v = closingView({ ...base, goal: race(), result: {}, outcome: 'done', today: '2026-12-20' });
    expect(v.recovery).toBeUndefined();
  });

  it('geen gedachtestreepjes in de teksten', () => {
    const all = JSON.stringify(GOAL_CLOSING_TEXT);
    expect(all).not.toMatch(/[–—]/);
  });
});

describe('golven zonder doel zwijgen (ontwerp 3, één stem)', () => {
  it('zolang een doel op afsluiten wacht in zijn herstelperiode (ook na Liever niet), en tijdens een lopend herstel', () => {
    expect(closingSilencesWaves([race()], new Set(), '2026-12-01')).toBe(true);
    expect(closingSilencesWaves([race()], new Set(), '2026-12-06')).toBe(true);
    // Na de herstelperiode spreekt het weer, met de naam van het open doel en niet "Je hebt nu geen doel" (4.7).
    expect(closingSilencesWaves([race()], new Set(), '2026-12-07')).toBe(false);
    expect(openGoalName([race()], new Set(), '2026-12-07')).toBe('Stadsloop');
    expect(openGoalName([race({ name: '' })], new Set(), '2026-12-07')).toBe('Je 10 km');
    const closed = race({ closing: buildClosing({ goal: race(), outcome: 'done', next: 'later', today: '2026-11-30', now: 'x' }) });
    expect(closingSilencesWaves([closed], new Set(), '2026-12-05')).toBe(true);
    expect(closingSilencesWaves([closed], new Set(), '2026-12-07')).toBe(false);
  });
});
