import { describe, it, expect } from 'vitest';
import { REPAIR_REASON, repairWeeks, validateWeeks, type CheckInput } from './weekValidator';
import { afterGoalWindows } from './raceBlock';
import type { TrainingGoal } from '../models/goals';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';

// Ronde 2b: het herstel na een doel (regel AFTER-GOAL in engine/weekValidator.ts), van de soort en
// nooit van het label. Nagemaakte week: dezelfde indeling als in weekValidator.test.ts.
const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-21';
const MONDAY = '2026-10-26';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week(MONDAY), ...week(addDays(MONDAY, 7))];
const input = (list: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions: list, logs: [], templates, today: TODAY, restDay: 4, goalDay: '2027-08-01', ...over });
const set = (list: PlannedSession[], id: string, patch: Partial<PlannedSession>) => list.map((s) => (s.id === id ? { ...s, ...patch } : s));
const budget = { preferredMinutes: 90, softFlexMinutes: 15 };
const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: { preferredMinutes: 10, softFlexMinutes: 15 }, fri: budget, sat: { preferredMinutes: 200, softFlexMinutes: 30 }, sun: { preferredMinutes: 200, softFlexMinutes: 30 } };

// Een wedstrijd op zaterdag 24 oktober, 5 dagen herstel: 25 tot en met 29 oktober.
const RACE_DAY = '2026-10-24';
const race: PlannedSession = { id: 'race', templateId: 'tpl_race', scheduledDate: RACE_DAY, weekStartDate: '2026-10-19', status: 'planned', order: 9 };
const afterGoals = [{ date: RACE_DAY, days: 5 }];
const shortOf = (id: string) => templates.find((t) => t.id === id)!.durationVariants.short;
const withRace = [race, ...sessions];
const found = (list: PlannedSession[], over: Partial<CheckInput> = {}) => validateWeeks(input(list, { afterGoals, ...over })).filter((f) => f.rule === 'AFTER-GOAL');

describe('AFTER-GOAL: herstel na een wedstrijd', () => {
  it('meldt zware beenkracht en een harde training binnen het herstel, niet daarbuiten en niet zonder doel', () => {
    const list = found(withRace);
    expect(list.map((f) => f.subjectId)).toEqual([`${MONDAY}-2`]);
    expect(list[0].message).toContain('4 dagen na je wedstrijd');
    expect(validateWeeks(input(withRace)).some((f) => f.rule === 'AFTER-GOAL')).toBe(false);
    // Een harde training op maandag 26 (dag 2).
    const hard = set(withRace, `${MONDAY}-0`, { templateId: 'tpl_tempo_run' });
    expect(found(hard).map((f) => f.subjectId).sort()).toEqual([`${MONDAY}-0`, `${MONDAY}-2`]);
  });

  it('een korte lange loop mag, en een korte beenkracht pas vanaf de derde dag', () => {
    const longShort = set(withRace, `${MONDAY}-6`, { scheduledDate: '2026-10-25', plannedMinutes: shortOf('tpl_long_run') });
    expect(found(longShort).map((f) => f.subjectId)).not.toContain(`${MONDAY}-6`);
    const lowerShort = set(withRace, `${MONDAY}-2`, { plannedMinutes: shortOf('tpl_lower_a') });
    expect(found(lowerShort)).toEqual([]);
    expect(found(set(lowerShort, `${MONDAY}-2`, { scheduledDate: '2026-10-26' })).map((f) => f.subjectId)).toEqual([`${MONDAY}-2`]);
  });

  it('de eerste dag na de wedstrijd blijft van AFTER-TEST, zonder dubbele melding', () => {
    const day1 = set(withRace, `${MONDAY}-5`, { scheduledDate: '2026-10-25', weekStartDate: '2026-10-19' });
    const all = validateWeeks(input(day1, { afterGoals })).filter((f) => f.subjectId === `${MONDAY}-5`);
    expect(all.map((f) => f.rule)).toEqual(['AFTER-TEST']);
  });

  it('wat jij zelf vastzette blijft: gemeld, niet verschoven', () => {
    const own = set(withRace, `${MONDAY}-2`, { lock: { by: 'user', at: '' } });
    const r = repairWeeks(input(own, { afterGoals, dailyTimeBudget }));
    expect(r.sessions.find((s) => s.id === `${MONDAY}-2`)!.scheduledDate).toBe('2026-10-28');
    expect(r.remaining.some((f) => f.rule === 'AFTER-GOAL' && f.level === 1)).toBe(true);
  });

  it('verschuift een zware beendag van het systeem naar een dag buiten het herstel, meldt het en laat een tweede ronde stil', () => {
    const r = repairWeeks(input(withRace, { afterGoals, dailyTimeBudget }));
    const moved = r.repairs.filter((x) => x.rule === 'AFTER-GOAL');
    expect(moved).toHaveLength(1);
    const lower = r.sessions.find((s) => s.id === `${MONDAY}-2`)!;
    expect(lower.scheduledDate >= '2026-10-30' || lower.plannedMinutes === shortOf('tpl_lower_a')).toBe(true);
    expect(found(r.sessions)).toEqual([]);
    expect(repairWeeks(input(r.sessions, { afterGoals, dailyTimeBudget })).repairs).toEqual([]);
  });

  it('maakt het lichter als er in de week geen dag buiten het herstel is', () => {
    // Acht dagen herstel: alle dagen tot en met zondag 1 november zijn bezet.
    const long = [{ date: RACE_DAY, days: 8 }];
    const r = repairWeeks(input(withRace, { afterGoals: long, dailyTimeBudget }));
    const lower = r.sessions.find((s) => s.id === `${MONDAY}-2`)!;
    // Dag 4 is te vroeg voor een korte beendag? Nee: vanaf dag 3 mag de korte versie.
    expect(lower.plannedMinutes).toBe(shortOf('tpl_lower_a'));
    expect(r.repairs.some((x) => x.rule === 'AFTER-GOAL' && x.sessionId === `${MONDAY}-2`)).toBe(true);
    // Een harde training wordt een rustig loopje, of verhuist naar de week erna.
    const hard = set(withRace, `${MONDAY}-0`, { templateId: 'tpl_tempo_run', scheduledDate: '2026-10-27' });
    const h = repairWeeks(input(hard, { afterGoals: long, dailyTimeBudget }));
    const tempo = h.sessions.find((s) => s.id === `${MONDAY}-0`)!;
    expect(tempo.templateId === 'tpl_easy_run' || tempo.scheduledDate > '2026-11-01').toBe(true);
    expect(found(h.sessions, { afterGoals: long }).filter((f) => f.subjectId === `${MONDAY}-0`)).toEqual([]);
  });

  describe('een harde training die het herstel rustig maakte, komt terug', () => {
    const tempo: PlannedSession = { id: 'tempo', templateId: 'tpl_tempo_run', scheduledDate: '2026-10-27', weekStartDate: MONDAY, status: 'planned', order: 1 };
    // Veertien dagen herstel: de hele week is bezet, er is geen andere dag.
    const long = [{ date: RACE_DAY, days: 14 }];
    const run = (list: PlannedSession[], goals: CheckInput['afterGoals']) => repairWeeks(input(list, { afterGoals: goals, dailyTimeBudget }));
    const eased = () => run([race, tempo], long);

    it('wordt een rustig loopje met een markering van wat het was en van welk doel', () => {
      const r = eased();
      const s = r.sessions.find((x) => x.id === 'tempo')!;
      expect(s.templateId).toBe('tpl_easy_run');
      expect(s.afterGoal).toEqual({ templateId: 'tpl_tempo_run', date: RACE_DAY });
      expect(r.repairs.some((x) => x.rule === 'AFTER-GOAL' && x.sessionId === 'tempo')).toBe(true);
      // Een tweede ronde met hetzelfde doel verandert niets.
      expect(run(r.sessions, long).repairs).toEqual([]);
    });

    it('komt terug als het doel verdwijnt of zo ver verschuift dat de dag vrij is', () => {
      const easy = eased().sessions;
      for (const goals of [[], [{ date: '2026-12-05', days: 14 }]]) {
        const back = run(easy, goals);
        const s = back.sessions.find((x) => x.id === 'tempo')!;
        expect(s.templateId).toBe('tpl_tempo_run');
        expect(s.afterGoal).toBeUndefined();
        expect(back.repairs.map((x) => x.sessionId)).toEqual(['tempo']);
        expect(run(back.sessions, goals).repairs).toEqual([]);
      }
    });

    it('blijft rustig zolang een doel de dag nog dekt, ook als het een dag verschuift', () => {
      const easy = eased().sessions;
      const still = run(easy, [{ date: '2026-10-25', days: 14 }]);
      expect(still.sessions.find((x) => x.id === 'tempo')!.templateId).toBe('tpl_easy_run');
    });

    it('van jou geworden (vastgezet) of al gedaan: niet teruggezet, de markering gaat weg', () => {
      const easy = eased().sessions;
      const locked = easy.map((s) => (s.id === 'tempo' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
      const r = run(locked, []);
      const s = r.sessions.find((x) => x.id === 'tempo')!;
      expect(s.templateId).toBe('tpl_easy_run');
      expect(s.afterGoal).toBeUndefined();
    });
  });

  describe('de terugzetlus laat de historie ongemoeid', () => {
    const mark = { templateId: 'tpl_tempo_run', date: RACE_DAY };
    const marked = (id: string, date: string, patch: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 1, afterGoal: mark, ...patch });
    const run = (list: PlannedSession[], over: Partial<CheckInput> = {}) => repairWeeks(input(list, { afterGoals: [], dailyTimeBudget, ...over }));

    it('een gelogde gemarkeerde sessie blijft precies zoals ze is, de markering ook', () => {
      const logged = marked('done', '2026-10-28');
      const logs = [{ id: 'l', plannedSessionId: 'done', templateId: 'tpl_easy_run', type: 'cardio' as const, completedDate: '2026-10-28', completedAt: '', variant: 'full' as const, durationMinutes: 30, source: 'manual' as const }];
      const r = run([race, logged], { logs, today: '2026-10-30' });
      expect(r.sessions.find((s) => s.id === 'done')).toEqual(logged);
      expect(r.repairs).toEqual([]);
    });

    it('een gemarkeerde sessie in het verleden blijft precies zoals ze is, de markering ook', () => {
      const past = marked('past', '2026-10-20', { weekStartDate: '2026-10-19' });
      const r = run([past]);
      expect(r.sessions.find((s) => s.id === 'past')).toEqual(past);
      expect(r.repairs).toEqual([]);
    });

    it('een toekomstige systeemsessie zonder herstelvenster krijgt haar harde training terug', () => {
      const r = run([marked('later', '2026-10-28')]);
      const s = r.sessions.find((x) => x.id === 'later')!;
      expect(s.templateId).toBe('tpl_tempo_run');
      expect(s.afterGoal).toBeUndefined();
    });
  });

  it('het herstel van het ene doel dat voorbij is, telt niet meer', () => {
    expect(found(withRace, { afterGoals: [{ date: '2026-10-10', days: 5 }] })).toEqual([]);
  });
});

describe('de weekcontrole zet een zware beendag niet op een dag die een andere zware beendag al heeft', () => {
  // Zaterdag 20 maart 2027 is een wedstrijd, daarna zes dagen herstel (tot en met vrijdag 26 maart). In de week erna staan Benen A (zwaar) en Bovenlichaam B
  // samen op vrijdag (te vol), Heuvel afdaling op zaterdag en een lange loop op zondag. Verplaatsen
  // van Benen A naar de zaterdag haalt de volle dag leeg, maar zet twee zware beendagen op een dag.
  const MON = '2027-03-22';
  const row = (id: string, templateId: string, offset: number): PlannedSession => ({ id, templateId, scheduledDate: addDays(MON, offset), weekStartDate: MON, status: 'planned', order: offset });
  const layout = (): PlannedSession[] => [
    { id: 'race2', templateId: 'tpl_race', scheduledDate: '2027-03-20', weekStartDate: '2027-03-15', status: 'planned', order: 9 },
    row('rest', 'tpl_herstel', 0),
    row('up-a', 'tpl_upper_a', 1),
    row('easy', 'tpl_easy_run', 3),
    row('z-low', 'tpl_lower_a', 4),
    row('a-up-b', 'tpl_upper_b', 4),
    row('hills', 'tpl_hills_descent', 5),
    row('long', 'tpl_long_run', 6),
  ];
  const go = (list: PlannedSession[]) => repairWeeks({ sessions: list, logs: [], templates, today: '2027-03-01', restDay: 1, goalDay: '2027-08-01', afterGoals: [{ date: '2027-03-20', days: 6 }], dailyTimeBudget });

  it('Benen A komt niet op de dag van Heuvel afdaling te staan', () => {
    const r = go(layout());
    const low = r.sessions.find((s) => s.id === 'z-low')!;
    const hills = r.sessions.find((s) => s.id === 'hills')!;
    expect(low.scheduledDate).not.toBe(hills.scheduledDate);
    expect(r.repairs.filter((x) => x.sessionId === 'z-low' && x.to === hills.scheduledDate)).toEqual([]);
  });

  it('een verplaatsing die dezelfde twee zware beendagen dichter bij elkaar zet, telt niet als beter', () => {
    const r = go(layout());
    const gap = (list: PlannedSession[]) => Math.abs(daysBetween(list.find((s) => s.id === 'z-low')!.scheduledDate, list.find((s) => s.id === 'hills')!.scheduledDate));
    expect(gap(r.sessions)).toBeGreaterThanOrEqual(gap(layout()));
  });
});

// Doel afsluiten fase 2: het herstel uit de afsluiting (engine/raceBlock.ts afterGoalWindows) met rustdagen, een rustig
// stuk en het woord van het doel. Een tocht die zaterdag 24 oktober eindigt: rust op 25 en 26 oktober, rustig tot en met
// 28 oktober, herstel tot en met 1 november.
describe('AFTER-GOAL: het herstel na een afgesloten doel', () => {
  const closing = [{ date: '2026-10-25', days: 7, restDays: 2, calmDays: 3, noun: 'tocht' as const }];
  const go = (list: PlannedSession[]) => repairWeeks(input(list, { afterGoals: closing, dailyTimeBudget }));
  const rest = (list: PlannedSession[]) => validateWeeks(input(list, { afterGoals: closing })).filter((f) => f.rule === 'AFTER-GOAL' && f.afterRest);

  it('op een rustdag staat alleen een hersteltraining of wandelen, met het woord tocht', () => {
    const list = rest(sessions);
    expect(list.map((f) => f.subjectId)).toEqual([`${MONDAY}-0`, `${MONDAY}-1`]);
    expect(list[0].message).toBe('Rustige duurloop 1 dag na je tocht, dan rust je (ma 26-10).');
    const walk = set(sessions, `${MONDAY}-0`, { templateId: 'tpl_herstel' });
    expect(rest(walk).map((f) => f.subjectId)).toEqual([`${MONDAY}-1`]);
  });

  it('wat op een rustdag staat schuift uit het herstel van die dagen, of valt weg', () => {
    const r = go(sessions);
    expect(rest(r.sessions)).toEqual([]);
    for (const id of [`${MONDAY}-0`, `${MONDAY}-1`]) {
      const fix = r.repairs.find((x) => x.rule === 'AFTER-GOAL' && x.sessionId === id)!;
      expect(fix.removed ? fix.reason : fix.to > '2026-10-27').toBeTruthy();
      if (fix.removed) expect(fix.reason).toBe('je rust na je tocht');
    }
  });

  it('zware beenkracht in het rustige stuk valt weg (I-308), met het woord tocht', () => {
    const r = go(sessions);
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-2`)).toMatchObject({ removed: true, reason: 'je herstelt nog van je tocht' });
    expect(r.sessions.some((s) => s.id === `${MONDAY}-2` && s.scheduledDate <= '2026-10-28')).toBe(false);
  });

  it('een wedstrijd zonder afsluiting houdt het oude herstel, zonder rustdagen', () => {
    expect(found(withRace).some((f) => f.afterRest)).toBe(false);
    expect(found(withRace).every((f) => f.message.includes('na je wedstrijd') || !f.message.includes('na je'))).toBe(true);
  });
});

// Warden fase 2 (Mag): kracht op een rustdag valt weg in plaats van te schuiven, niets schuift naar een rustdag, en de
// reden zonder eigen tekst zegt het woord van het doel (ook in een voorstel voor vrije dagen, leaveProposal.ts).
describe('AFTER-GOAL na een afsluiting: kracht eruit, nooit naar een rustdag, het juiste woord', () => {
  const closing = [{ date: '2026-10-25', days: 7, restDays: 2, calmDays: 3, noun: 'tocht' as const }];
  const go = (list: PlannedSession[], goals: CheckInput['afterGoals'] = closing) => repairWeeks(input(list, { afterGoals: goals, dailyTimeBudget }));
  const restDays = ['2026-10-26', '2026-10-27'];

  it('kracht op een rustdag valt weg, een loop schuift', () => {
    const r = go(sessions);
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-1`)).toMatchObject({ removed: true, reason: 'je rust na je tocht' });
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-0`)?.removed).toBeUndefined();
  });

  it('geen training van het systeem komt op een rustdag terecht', () => {
    const r = go(sessions);
    expect(r.sessions.filter((s) => restDays.includes(s.scheduledDate) && s.templateId !== 'tpl_herstel')).toEqual([]);
  });

  it('een reparatie zonder eigen reden zegt tocht; een gewone wedstrijd houdt wedstrijd', () => {
    for (const x of go(sessions).repairs.filter((x) => x.rule === 'AFTER-GOAL')) expect(x.reason ?? '', x.sessionId).not.toContain('wedstrijd');
    expect(REPAIR_REASON['AFTER-GOAL']).toContain('je wedstrijd');
  });
});

// Lookout ronde 9 (I-308, besluit): zware beenkracht valt het hele herstel na een afsluiting weg, ook na het rustige stuk
// en ook kort, en wordt niet verkort met het label (zwaar). Herstel van 25 oktober: rust 26 en 27, rustig alleen 28.
describe('AFTER-GOAL na een afsluiting: geen zware beendag in het hele herstel (I-308)', () => {
  const closing = [{ date: '2026-10-25', days: 7, restDays: 2, calmDays: 1, noun: 'wedstrijd' as const }];
  const legs = set(sessions, `${MONDAY}-2`, { scheduledDate: '2026-10-29', plannedMinutes: shortOf('tpl_lower_a') });

  it('ook kort en na het rustige stuk is het een melding, zonder afsluiting niet', () => {
    expect(validateWeeks(input(legs, { afterGoals: closing, restDay: 1 })).some((f) => f.rule === 'AFTER-GOAL' && f.subjectId === `${MONDAY}-2`)).toBe(true);
    expect(validateWeeks(input(legs, { afterGoals: [{ date: '2026-10-25', days: 7 }], restDay: 1 })).some((f) => f.rule === 'AFTER-GOAL' && f.subjectId === `${MONDAY}-2`)).toBe(false);
  });

  it('hij valt weg, niet verkort en niet verschoven', () => {
    const r = repairWeeks(input(legs, { afterGoals: closing, dailyTimeBudget, restDay: 1 }));
    expect(r.repairs.find((x) => x.sessionId === `${MONDAY}-2`)).toMatchObject({ removed: true, reason: 'je herstelt nog van je wedstrijd' });
    expect(r.sessions.some((s) => s.id === `${MONDAY}-2`)).toBe(false);
  });
});

describe('afterGoalWindows: het herstel loopt in de planner tot en met de zondag', () => {
  it('until op vrijdag: de dagen tot de maandag van Fit blijven horen bij het stuk Terug', () => {
    const goal = {
      id: 'g', name: '10 km', createdAt: '', updatedAt: '', status: 'completed', targetDate: '2027-03-13',
      requirements: [{ id: 'd', kind: 'distance', scope: 'SINGLE_SESSION', target: { amount: 10, unit: 'km' } }],
      closing: { outcome: 'done', closedAt: '2027-03-14T08:00:00.000Z', next: 'direction', recovery: { from: '2027-03-14', noHardUntil: '2027-03-16', until: '2027-03-19' } },
    } as unknown as TrainingGoal;
    const [w] = afterGoalWindows([goal], undefined, undefined, '2027-03-14');
    expect(addDays(w.date, w.days)).toBe('2027-03-21');
    expect(afterGoalWindows([goal], undefined, undefined, '2027-03-22')).toEqual([]);
  });
});
