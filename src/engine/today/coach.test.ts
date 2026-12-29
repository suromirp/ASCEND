import { describe, it, expect } from 'vitest';
import { coachLineForToday, coachReaction, noteBesideAddedWork } from './coach';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { Program } from '../../models/program';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { InjuryNote } from '../../models/injury';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { sportTemplate } from '../history/sportTemplate';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const t = (id: string) => byId.get(id)!;
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }] };
const log = (templateId: string, date: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: 'l', templateId, type: t(templateId).type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...extra,
});

describe('coachLineForToday', () => {
  it('warns to keep it easy before a heavy leg day', () => {
    const line = coachLineForToday({ template: t('tpl_easy_run'), date: '2026-09-29', program, tomorrow: [t('tpl_lower_a')], yesterdayLogs: [], templateById: byId });
    expect(line).toBe('Houd het vandaag rustig: morgen staat Benen A (zwaar).');
  });

  it('puts yesterday feeling heavy first, and knows a rest week', () => {
    const heavy = [log('tpl_easy_run', '2026-09-28', { rpe: 7 })];
    expect(coachLineForToday({ template: t('tpl_upper_a'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: heavy, templateById: byId })).toContain('voelde gisteren zwaar');
    expect(coachLineForToday({ template: t('tpl_easy_run'), date: '2026-10-22', program, tomorrow: [], yesterdayLogs: [], templateById: byId })).toContain('Rustweek');
  });
});

describe('coachLineForToday with a test or race', () => {
  const line = (id: string, yesterdayLogs: SessionLog[] = []) => coachLineForToday({ template: t(id), date: '2026-09-29', program, tomorrow: [], yesterdayLogs, templateById: byId });

  const sore = [log('tpl_long_run', '2026-09-28', { painAreas: ['Achillespees'] })];
  const heavy = [log('tpl_easy_run', '2026-09-28', { rpe: 9 })];

  it('gives its own sentence and never the short version', () => {
    for (const id of ['tpl_test_run', 'tpl_race']) {
      expect(line(id)).toContain('eerste kilometer');
      expect(line(id)).not.toMatch(/korte versie|Rustig en gelijkmatig/);
    }
  });

  it('with a test: the test shows what you can do, and with heavy legs you test another day', () => {
    expect(line('tpl_test_run')).toBe('Warm goed in en loop de eerste kilometer niet te snel. Dan laat de test zien wat je kunt.');
    for (const y of [sore, heavy]) {
      expect(line('tpl_test_run', y)).toBe('Een test op zware benen is geen goede meting. Voelt het inlopen zwaar, loop dan rustig en test een andere dag.');
    }
  });

  it('with a race: never about testing or a short version, but starting easy and building up', () => {
    for (const y of [[], sore, heavy]) {
      const text = line('tpl_race', y);
      expect(text).not.toMatch(/test|korte versie/i);
      expect(text).toMatch(/start rustig|Start rustiger/);
      expect(text).toContain('bouw');
    }
    expect(line('tpl_race', heavy)).not.toBe(line('tpl_race'));
  });

  it('new sentences without dashes', () => {
    for (const id of ['tpl_test_run', 'tpl_race']) for (const y of [[], heavy]) expect(line(id, y)).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('coachReaction', () => {
  it('reacts to what was filled in', () => {
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { rpe: 7, durationMinutes: 30 }), t('tpl_easy_run'), program)).toContain('Zwaarder dan gepland (zwaarte 7, gepland tot 4)');
    const planned = resolveEffectiveFullDuration(t('tpl_easy_run'), '2026-09-29', program);
    // One threshold: between half and the plan there is no second sentence.
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: Math.round(planned * 0.6) }), t('tpl_easy_run'), program)).not.toMatch(/Korter dan gepland|korte training/);
    // Below half: a short training.
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: Math.floor(planned * 0.5) - 1 }), t('tpl_easy_run'), program)).toBe('Een korte training. Dat telt ook.');
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3, plannedSessionId: 'p' }), t('tpl_easy_run'), program)).toBe('Gedaan zoals gepland. Zo bouw je op.');
    // A set below the range is not "zoals gepland".
    const heavy = (exerciseId: string, rowId: string) => ({ id: rowId, at: 1, exerciseId, exercise: exerciseId, rowId, set: '1', kind: 'onder' as const, to: { reps: 4, kg: 60, rir: 1 } });
    const lifted = (exerciseId: string, sets: [string, number][]) => ({ exerciseId, exerciseName: exerciseId.toUpperCase(), sets: sets.map(([rowId, reps]) => ({ rowId, reps, weightKg: 60, rir: 1 })) });
    const under = (forgeLog: ReturnType<typeof heavy>[], strengthData: ReturnType<typeof lifted>[]) =>
      coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3, plannedSessionId: 'p', forgeLog, strengthData }), t('tpl_easy_run'), program);
    expect(under([heavy('a', 'a1'), heavy('a', 'a2')], [lifted('a', [['a1', 4], ['a2', 4]])])).toBe('Je training is opgeslagen. Deze sets waren te zwaar: A, set 1 en 2.');
    const four = ['a', 'b', 'c', 'd'];
    expect(under(four.map((x) => heavy(x, `${x}1`)), four.map((x) => lifted(x, [[`${x}1`, 4]])))).toBe('Je training is opgeslagen. Deze sets waren te zwaar: A, set 1; B, set 1; C, set 1; en nog 1 oefening.');
    // Corrected afterwards, or unticked: not named.
    expect(under([heavy('a', 'a1')], [lifted('a', [['a1', 8]])])).toBe('Gedaan zoals gepland. Zo bouw je op.');
    expect(under([heavy('a', 'a1')], [lifted('a', [['a2', 8]])])).toBe('Gedaan zoals gepland. Zo bouw je op.');
    // Not planned: an extra training, never "zoals gepland".
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3 }), t('tpl_easy_run'), program)).toBe('Opgeslagen als extra training.');
  });
});

describe('pain after a run or a hike', () => {
  it('puts pain first, and calls the same spot twice in two weeks a pattern', () => {
    const now = log('tpl_easy_run', '2026-10-08', { id: 'now', painAreas: ['Knie'] });
    expect(coachReaction(now, t('tpl_easy_run'), program)).toContain('Pijn aan je knie.');
    const earlier = log('tpl_long_run', '2026-10-04', { id: 'earlier', painAreas: ['Knie', 'Enkel'] });
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now])).toMatch(/^Knie deed de afgelopen twee weken vaker pijn\. Meld het bij Lichaam/);
    // When the spot is open on Lichaam, the text says that it stands there; otherwise the invitation stays.
    const knee: InjuryNote = { id: 'n1', date: '2026-10-08', bodyPart: 'Knie', severity: 'matig', kind: 'pijn' };
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [knee] })).toContain('Het staat bij Lichaam');
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [] })).toContain('Meld het bij Lichaam');
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [{ ...knee, resolvedDate: '2026-10-08' }] })).toContain('Meld het bij Lichaam');
    const longAgo = log('tpl_long_run', '2026-09-20', { id: 'old', painAreas: ['Knie'] });
    expect(coachReaction(now, t('tpl_easy_run'), program, [longAgo, now])).toContain('Pijn aan je knie.');
  });

  it("brings yesterday's pain up in today's line", () => {
    const sore = [log('tpl_long_run', '2026-09-28', { painAreas: ['Achillespees'] })];
    expect(coachLineForToday({ template: t('tpl_upper_a'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: sore, templateById: byId })).toBe('Gisteren pijn aan je achillespees. Voelt het nog niet goed, neem dan de korte versie of verplaats de training.');
  });
});

describe('coachLineForToday with Trap af', () => {
  it('says where and how, not the general talking rule', () => {
    const l = coachLineForToday({ template: t('tpl_stairs_down'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: [], templateById: byId });
    expect(l).toContain('trappenhuis');
    expect(l).not.toMatch(/Rustig en gelijkmatig|hele zinnen/);
  });
});

describe('point C: the verdict after finishing fits what happened', () => {
  const upper = t('tpl_upper_a');
  const planned = upper.exercises!.reduce((n, e) => n + e.sets, 0);
  const sets = (n: number) => [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
  it('2 of all sets is a short training, never "zoals gepland"', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, strengthData: sets(2) }), upper, program);
    expect(r).toBe('Een korte training. Dat telt ook.');
  });
  it('half of the sets or more is not a short training', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, strengthData: sets(Math.ceil(planned / 2)) }), upper, program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('sets from MacroFactor do not count against the template', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, source: 'macrofactor', strengthData: sets(2) }), upper, program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('heavy or worse than normal goes before the short training', () => {
    const heavy = coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 5, rpe: 9 }), t('tpl_easy_run'), program);
    expect(heavy).toContain('Zwaarder dan gepland');
    const worse = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, subjectiveFeel: 'worse', strengthData: sets(2) }), upper, program);
    expect(worse).toContain('Slechter dan normaal');
  });
  it('an aborted test is not a short training', () => {
    const r = coachReaction(log('tpl_test_run', '2026-09-29', { durationMinutes: 5 }), t('tpl_test_run'), program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('an old log without duration is never short', () => {
    const r = coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: undefined as unknown as number }), t('tpl_easy_run'), program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
});

describe('point F: the tempo run says the same about talking as the Briefing', () => {
  it('short sentences, never whole sentences or calm', () => {
    for (const tomorrow of [[], [t('tpl_lower_a')]]) {
      const line = coachLineForToday({ template: t('tpl_tempo_run'), date: '2026-09-29', program, tomorrow, yesterdayLogs: [], templateById: byId });
      expect(line).toContain('korte zinnen');
      expect(line).not.toMatch(/hele zinnen|rustig/i);
    }
    const before = coachLineForToday({ template: t('tpl_tempo_run'), date: '2026-09-29', program, tomorrow: [t('tpl_lower_a')], yesterdayLogs: [], templateById: byId });
    expect(before).toContain('Morgen staat Benen A (zwaar).');
  });
  it('an easy long run keeps whole sentences', () => {
    const line = coachLineForToday({ template: t('tpl_easy_run'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: [], templateById: byId });
    expect(line).toContain('hele zinnen');
  });
});

describe('coachReaction after a loose sport', () => {
  const sportLog = (sport: 'swimming' | 'padel' | 'football', extra: Partial<SessionLog> = {}): SessionLog => ({
    id: 'ls', templateId: `sport_${sport}`, type: 'cardio', countedSport: sport, completedDate: '2026-10-05', completedAt: '2026-10-05T10:00:00Z', variant: 'full', durationMinutes: 25, source: 'manual', ...extra,
  });
  const react = (l: SessionLog, tp?: SessionTemplate) => coachReaction(l, tp, program);

  it('never says light and easy for padel', () => {
    expect(react(sportLog('padel'), sportTemplate('padel'))).toBe('Opgeslagen. Padel telt mee voor je benen en je week.');
  });
  it('does not call a short swim a short training', () => {
    expect(react(sportLog('swimming'), sportTemplate('swimming'))).toBe('Opgeslagen. Zwemmen telt mee voor je week, nauwelijks voor je benen.');
  });
  it('says something about tomorrow after a heavy match', () => {
    expect(react(sportLog('football', { rpe: 8 }), sportTemplate('football'))).toBe('Zwaar gespeeld. Morgen liever geen zware beendag.');
  });
  it('says played hard only for padel and football', () => {
    expect(react(sportLog('swimming', { rpe: 8 }), sportTemplate('swimming'))).toBe('Zwaar geweest. Morgen liever geen zware beendag.');
  });
  it('after Negeren says that the sport does not count, without nog', () => {
    expect(coachReaction(sportLog('football'), undefined, program, [], { sportOff: true })).toBe('Opgeslagen. Voetbal telt niet mee.');
  });
  it('says done as agreed also for a fixed swimming appointment', () => {
    expect(react(sportLog('swimming', { plannedSessionId: 'ps1' }), sportTemplate('swimming'))).toBe('Gedaan zoals afgesproken.');
  });
  it('without a role says that the sport does not count yet', () => {
    expect(react(sportLog('football'))).toBe('Opgeslagen. Voetbal telt nog niet mee.');
  });
  it('after a fixed appointment says it is done as agreed', () => {
    expect(react(sportLog('padel', { plannedSessionId: 'ps1' }), sportTemplate('padel'))).toBe('Gedaan zoals afgesproken.');
  });
  it('also reads an old log that names the sport only in the templateId', () => {
    expect(react(sportLog('padel', { countedSport: undefined }))).toBe('Opgeslagen. Padel telt nog niet mee.');
  });
  it('lets pain go first', () => {
    const l = sportLog('padel', { painReports: [{ area: 'Knie', score: 4 }] } as Partial<SessionLog>);
    expect(react(l, sportTemplate('padel'))).toContain('knie');
  });
});

describe('the note beside work that was just added to tomorrow', () => {
  it('drops only the advice about tomorrow or the next training, and keeps the note of a loose sport', () => {
    expect(noteBesideAddedWork('Slechter dan normaal, dat hoort erbij. Houd het morgen rustig; goed slapen en eten kan helpen.')).toBe('Slechter dan normaal, dat hoort erbij. Goed slapen en eten kan helpen.');
    expect(noteBesideAddedWork('Dit was geen rustige loop. Houd je volgende training rustig.')).toBe('Dit was geen rustige loop.');
    expect(noteBesideAddedWork('Dit telt zwaarder dan gepland. Houd je volgende training rustig.')).toBe('');
    for (const note of ['Zwaar geweest. Morgen liever geen zware beendag.', 'Zwaar gespeeld. Morgen liever geen zware beendag.', 'Gedaan zoals gepland. Zo bouw je op.']) expect(noteBesideAddedWork(note)).toBe(note);
  });
});
