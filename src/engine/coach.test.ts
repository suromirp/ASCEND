import { describe, it, expect } from 'vitest';
import { coachLineForToday, coachReaction, UNDER_RANGE_TEXT } from './coach';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { Program } from '../models/program';
import type { SessionLog } from '../models/training';
import type { InjuryNote } from '../models/injury';
import { resolveEffectiveFullDuration } from './substitutions';
import { sportTemplate } from './sportTemplate';
import type { SessionTemplate } from '../models/training';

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

describe('coachLineForToday bij een test of wedstrijd', () => {
  const line = (id: string, yesterdayLogs: SessionLog[] = []) => coachLineForToday({ template: t(id), date: '2026-09-29', program, tomorrow: [], yesterdayLogs, templateById: byId });

  const sore = [log('tpl_long_run', '2026-09-28', { painAreas: ['Achillespees'] })];
  const heavy = [log('tpl_easy_run', '2026-09-28', { rpe: 9 })];

  it('geeft een eigen zin en nooit de korte versie', () => {
    for (const id of ['tpl_test_run', 'tpl_race']) {
      expect(line(id)).toContain('eerste kilometer');
      expect(line(id)).not.toMatch(/korte versie|Rustig en gelijkmatig/);
    }
  });

  it('bij een test: de test laat zien wat je kunt, en op zware benen test je een andere dag', () => {
    expect(line('tpl_test_run')).toBe('Warm goed in en loop de eerste kilometer niet te snel. Dan laat de test zien wat je kunt.');
    for (const y of [sore, heavy]) {
      expect(line('tpl_test_run', y)).toBe('Een test op zware benen is geen goede meting. Voelt het inlopen zwaar, loop dan rustig en test een andere dag.');
    }
  });

  it('bij een wedstrijd: nooit over testen of een korte versie, wel rustig starten en opbouwen', () => {
    for (const y of [[], sore, heavy]) {
      const text = line('tpl_race', y);
      expect(text).not.toMatch(/test|korte versie/i);
      expect(text).toMatch(/start rustig|Start rustiger/);
      expect(text).toContain('bouw');
    }
    expect(line('tpl_race', heavy)).not.toBe(line('tpl_race'));
  });

  it('nieuwe zinnen zonder gedachtestreepjes', () => {
    for (const id of ['tpl_test_run', 'tpl_race']) for (const y of [[], heavy]) expect(line(id, y)).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('coachReaction', () => {
  it('reacts to what was filled in', () => {
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { rpe: 7, durationMinutes: 30 }), t('tpl_easy_run'), program)).toContain('Zwaarder dan gepland (zwaarte 7, gepland tot 4)');
    const planned = resolveEffectiveFullDuration(t('tpl_easy_run'), '2026-09-29', program);
    // Eén drempel: tussen de helft en het plan geen tweede zin meer.
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: Math.round(planned * 0.6) }), t('tpl_easy_run'), program)).not.toMatch(/Korter dan gepland|korte training/);
    // Onder de helft: een korte training (profielen 14 november, punt C).
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: Math.floor(planned * 0.5) - 1 }), t('tpl_easy_run'), program)).toBe('Een korte training. Dat telt ook.');
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3, plannedSessionId: 'p' }), t('tpl_easy_run'), program)).toBe('Gedaan zoals gepland. Zo bouw je op.');
    // Een set onder het bereik: niet "zoals gepland" (I-260).
    const under = log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3, plannedSessionId: 'p', forgeLog: [{ id: 'e', at: 1, exerciseId: 'bench-press', exercise: 'Bankdrukken', rowId: 'r', set: '1', kind: 'onder' }] });
    expect(coachReaction(under, t('tpl_easy_run'), program)).toBe(UNDER_RANGE_TEXT);
    // Niet gepland: een extra training, nooit "zoals gepland" (profiel horloge, punt 2).
    expect(coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 30, rpe: 3 }), t('tpl_easy_run'), program)).toBe('Opgeslagen als extra training.');
  });
});

describe('pain after a run or a hike', () => {
  it('puts pain first, and calls the same spot twice in two weeks a pattern', () => {
    const now = log('tpl_easy_run', '2026-10-08', { id: 'now', painAreas: ['Knie'] });
    expect(coachReaction(now, t('tpl_easy_run'), program)).toContain('Pijn aan je knie.');
    const earlier = log('tpl_long_run', '2026-10-04', { id: 'earlier', painAreas: ['Knie', 'Enkel'] });
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now])).toMatch(/^Knie deed de afgelopen twee weken vaker pijn\. Meld het bij Lichaam/);
    // Staat de plek open op Lichaam, dan staat het er al; zo niet, dan blijft de uitnodiging.
    const knie: InjuryNote = { id: 'n1', date: '2026-10-08', bodyPart: 'Knie', severity: 'matig', kind: 'pijn' };
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [knie] })).toContain('Het staat bij Lichaam');
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [] })).toContain('Meld het bij Lichaam');
    expect(coachReaction(now, t('tpl_easy_run'), program, [earlier, now], { injuries: [{ ...knie, resolvedDate: '2026-10-08' }] })).toContain('Meld het bij Lichaam');
    const longAgo = log('tpl_long_run', '2026-09-20', { id: 'old', painAreas: ['Knie'] });
    expect(coachReaction(now, t('tpl_easy_run'), program, [longAgo, now])).toContain('Pijn aan je knie.');
  });

  it("brings yesterday's pain up in today's line", () => {
    const sore = [log('tpl_long_run', '2026-09-28', { painAreas: ['Achillespees'] })];
    expect(coachLineForToday({ template: t('tpl_upper_a'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: sore, templateById: byId })).toBe('Gisteren pijn aan je achillespees. Voelt het nog niet goed, neem dan de korte versie of verplaats de training.');
  });
});

describe('coachLineForToday bij Trap af', () => {
  it('zegt waar en hoe, niet de algemene praatregel', () => {
    const l = coachLineForToday({ template: t('tpl_stairs_down'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: [], templateById: byId });
    expect(l).toContain('trappenhuis');
    expect(l).not.toMatch(/Rustig en gelijkmatig|hele zinnen/);
  });
});

describe('punt C: het oordeel na afronden past bij wat er gebeurde', () => {
  const upper = t('tpl_upper_a');
  const planned = upper.exercises!.reduce((n, e) => n + e.sets, 0);
  const sets = (n: number) => [{ exerciseId: upper.exercises![0].id, exerciseName: 'x', sets: Array.from({ length: n }, () => ({ reps: 8, weightKg: 20 })) }];
  it('2 van alle sets is een korte training, nooit "zoals gepland"', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, strengthData: sets(2) }), upper, program);
    expect(r).toBe('Een korte training. Dat telt ook.');
  });
  it('de helft of meer van de sets is geen korte training', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, strengthData: sets(Math.ceil(planned / 2)) }), upper, program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('sets uit MacroFactor tellen niet tegen de template', () => {
    const r = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, source: 'macrofactor', strengthData: sets(2) }), upper, program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('zwaar of slechter dan normaal gaat voor de korte training', () => {
    const heavy = coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: 5, rpe: 9 }), t('tpl_easy_run'), program);
    expect(heavy).toContain('Zwaarder dan gepland');
    const worse = coachReaction(log('tpl_upper_a', '2026-09-29', { durationMinutes: 55, subjectiveFeel: 'worse', strengthData: sets(2) }), upper, program);
    expect(worse).toContain('Slechter dan normaal');
  });
  it('een afgebroken test is geen korte training', () => {
    const r = coachReaction(log('tpl_test_run', '2026-09-29', { durationMinutes: 5 }), t('tpl_test_run'), program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
  it('een oud log zonder duur is nooit kort', () => {
    const r = coachReaction(log('tpl_easy_run', '2026-09-29', { durationMinutes: undefined as unknown as number }), t('tpl_easy_run'), program);
    expect(r).not.toBe('Een korte training. Dat telt ook.');
  });
});

describe('punt F: de tempoloop zegt hetzelfde over praten als de Briefing', () => {
  it('korte zinnen, nooit hele zinnen of rustig', () => {
    for (const tomorrow of [[], [t('tpl_lower_a')]]) {
      const line = coachLineForToday({ template: t('tpl_tempo_run'), date: '2026-09-29', program, tomorrow, yesterdayLogs: [], templateById: byId });
      expect(line).toContain('korte zinnen');
      expect(line).not.toMatch(/hele zinnen|rustig/i);
    }
    const before = coachLineForToday({ template: t('tpl_tempo_run'), date: '2026-09-29', program, tomorrow: [t('tpl_lower_a')], yesterdayLogs: [], templateById: byId });
    expect(before).toContain('Morgen staat Benen A (zwaar).');
  });
  it('een rustige duurloop houdt hele zinnen', () => {
    const line = coachLineForToday({ template: t('tpl_easy_run'), date: '2026-09-29', program, tomorrow: [], yesterdayLogs: [], templateById: byId });
    expect(line).toContain('hele zinnen');
  });
});

describe('coachReaction na een losse sport', () => {
  const sportLog = (sport: 'swimming' | 'padel' | 'football', extra: Partial<SessionLog> = {}): SessionLog => ({
    id: 'ls', templateId: `sport_${sport}`, type: 'cardio', countedSport: sport, completedDate: '2026-10-05', completedAt: '2026-10-05T10:00:00Z', variant: 'full', durationMinutes: 25, source: 'manual', ...extra,
  });
  const react = (l: SessionLog, tp?: SessionTemplate) => coachReaction(l, tp, program);

  it('zegt bij padel nooit licht en rustig', () => {
    expect(react(sportLog('padel'), sportTemplate('padel'))).toBe('Opgeslagen. Padel telt mee voor je benen en je week.');
  });
  it('noemt een korte zwembeurt geen korte training', () => {
    expect(react(sportLog('swimming'), sportTemplate('swimming'))).toBe('Opgeslagen. Zwemmen telt mee voor je week, nauwelijks voor je benen.');
  });
  it('zegt na een zware partij iets over morgen', () => {
    expect(react(sportLog('football', { rpe: 8 }), sportTemplate('football'))).toBe('Zwaar gespeeld. Morgen liever geen zware beendag.');
  });
  it('zegt zwaar gespeeld alleen bij padel en voetbal', () => {
    expect(react(sportLog('swimming', { rpe: 8 }), sportTemplate('swimming'))).toBe('Zwaar geweest. Morgen liever geen zware beendag.');
  });
  it('zegt na Negeren dat de sport niet meetelt, zonder nog', () => {
    expect(coachReaction(sportLog('football'), undefined, program, [], { sportOff: true })).toBe('Opgeslagen. Voetbal telt niet mee.');
  });
  it('zegt gedaan zoals afgesproken ook bij een vaste zwemafspraak', () => {
    expect(react(sportLog('swimming', { plannedSessionId: 'ps1' }), sportTemplate('swimming'))).toBe('Gedaan zoals afgesproken.');
  });
  it('zegt zonder rol dat de sport nog niet meetelt', () => {
    expect(react(sportLog('football'))).toBe('Opgeslagen. Voetbal telt nog niet mee.');
  });
  it('zegt na een vaste afspraak dat het gedaan is zoals afgesproken', () => {
    expect(react(sportLog('padel', { plannedSessionId: 'ps1' }), sportTemplate('padel'))).toBe('Gedaan zoals afgesproken.');
  });
  it('leest ook een oud log dat de sport alleen in het templateId noemt', () => {
    expect(react(sportLog('padel', { countedSport: undefined }))).toBe('Opgeslagen. Padel telt nog niet mee.');
  });
  it('laat pijn voorgaan', () => {
    const l = sportLog('padel', { painReports: [{ area: 'Knie', score: 4 }] } as Partial<SessionLog>);
    expect(react(l, sportTemplate('padel'))).toContain('knie');
  });
});
