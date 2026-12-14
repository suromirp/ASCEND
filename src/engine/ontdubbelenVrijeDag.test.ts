import { describe, it, expect } from 'vitest';
import { computeScheduleFit, restDatesOfWeek } from './scheduleFit';
import { repairWeeks } from './weekValidator';
import { effectiveTimeBudget } from './timeBudget';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';
import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../models/goalEngineConfig';

// I-443: bij het ontdubbelen gaat een training naar een andere vrije dag, pas daarna naar de rustdag.
// Nagemaakte week, geen echte gegevens. Maandag 28 september 2026; rustdag vrijdag (restDay 5).
describe('Ontdubbelen: een vrije dag gaat voor de rustdag (I-443)', () => {
  const { templates, program } = buildDefaultProgramData();
  const MON = '2026-09-28';
  const [, TUE, WED, THU, FRI, SAT, SUN] = ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'];
  const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
  const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: Math.max(15, Math.round(m * 0.15)) });
  const budget: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(75), tue: day(90), wed: day(75), thu: day(90), fri: day(120), sat: day(200), sun: day(200) };
  const all: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const availability = (): TrainingAvailability => ({ allowedDays: all, dailyTimeBudget: budget, longSessionDays: [], temporaryExceptions: [], dailyTimeBudgetEnabled: false });
  const fit = (plannedSessions: PlannedSession[], restDay: number | undefined, pairing: 'automatic' | 'never' = 'automatic', restDayForBudget = 5) => computeScheduleFit({
    plannedSessions, templates, sessionLogs: [], program, dailyTimeBudget: effectiveTimeBudget(availability(), restDayForBudget),
    sameDayPairingPreference: pairing, asOf: MON, settingLabel: 'Trainingstijd per dag meetellen', restDay,
  });
  const moveOf = (r: ReturnType<typeof fit>, id: string) => r.proposal.changes.find((c) => c.plannedSessionId === id && c.action === 'move');

  // De week van de eigenaar: zaterdag Heuvelsprints en Upper B, donderdag vrij, vrijdag rustdag (geen rij: ASCEND gaf hem op).
  const week = [
    s('lowerA', 'tpl_lower_a', MON),
    s('easy', 'tpl_easy_run', TUE),
    s('upperA', 'tpl_upper_a', WED),
    s('hills', 'tpl_hill_intervals', SAT),
    s('upperB', 'tpl_upper_b', SAT, { order: 1 }),
    s('long', 'tpl_long_run', SUN),
  ];

  it('zonder de regel (restDay onbekend) wint de rustdag op belasting: de fout uit I-443', () => {
    expect(moveOf(fit(week, undefined), 'upperB')?.toDate).toBe(FRI);
  });

  // Dezelfde week met Upper A op dinsdag en de rustige loop op woensdag: donderdag ligt dan 48 uur na Upper A.
  const cleanThu = week.map((w) => (w.id === 'upperA' ? { ...w, scheduledDate: TUE } : w.id === 'easy' ? { ...w, scheduledDate: WED } : w));

  it('met de regel gaat Upper B naar de vrije donderdag, niet naar de rustdag', () => {
    const r = fit(cleanThu, 5);
    expect(moveOf(r, 'upperB')?.fromDate).toBe(SAT);
    expect(moveOf(r, 'upperB')?.toDate).toBe(THU);
    expect(r.stuck).toEqual([]);
  });

  it('ook als de rustdag een weggelaten rustrij heeft (status skipped) telt hij als rustdag', () => {
    const withSkipped = [...cleanThu, s('rest', 'tpl_herstel', FRI, { status: 'skipped' })];
    expect(moveOf(fit(withSkipped, undefined), 'upperB')?.toDate).toBe(THU);
    expect(moveOf(fit(withSkipped, 5), 'upperB')?.toDate).toBe(THU);
  });

  it('een gewone Wandeling maakt van een dag geen rustdag, een Herstelwandeling wel (I-445)', () => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    expect([...restDatesOfWeek(MON, undefined, [s('w', 'tpl_walk', THU)], byId)]).toEqual([]);
    expect([...restDatesOfWeek(MON, undefined, [s('r', 'tpl_herstel', THU)], byId)]).toEqual([THU]);
  });

  it('donderdag direct na Upper A op woensdag is een regelbreuk: dan is de schone rustdag de uitweg (I-446)', () => {
    // Voor I-446 koos de zoekactie donderdag. Upper B kreeg na Akkoord een slot, dus de weekcontrole zette Upper A op
    // maandag, buiten het bevestigblad.
    const r = fit(week, 5);
    expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
    expect(r.stuck).toEqual([]);
    // Het bevestigblad noemt de rustdag en de reden (planning nooit stil).
    expect(r.proposal.consequences).toContain('Bovenlichaam B gaat naar je rustdag (vr 2 okt): donderdag ligt te dicht op Bovenlichaam A (woensdag) voor dezelfde spieren, de rustdag is de enige dag die past.');
  });

  it('naar een vrije dag zonder rustdag: geen zin over de rustdag', () => {
    expect(fit(cleanThu, 5).proposal.consequences).not.toContain('rustdag');
  });

  it('naspelen I-446: na Akkoord verzet de weekcontrole niets meer (rustige loop maandag, Upper A woensdag)', () => {
    const lookout = [
      s('easy', 'tpl_easy_run', MON), s('lowerA', 'tpl_lower_a', TUE), s('upperA', 'tpl_upper_a', WED),
      s('hills', 'tpl_hill_intervals', SAT), s('upperB', 'tpl_upper_b', SAT, { order: 1 }), s('long', 'tpl_long_run', SUN),
    ];
    for (const pairing of ['automatic', 'never'] as const) {
      const r = fit(lookout, 5, pairing);
      expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
      // Akkoord: een verplaatste rij krijgt status moved en daarmee jouw slot; de weekcontrole draait daarna.
      const after = lookout.map((w) => { const c = moveOf(r, w.id); return c?.toDate ? { ...w, scheduledDate: c.toDate, status: 'moved' as const } : w; });
      const repaired = repairWeeks({ sessions: after, logs: [], templates, today: MON, restDay: 5, program, dailyTimeBudget: effectiveTimeBudget(availability(), 5), sameDayPairingPreference: pairing });
      expect(repaired.repairs).toEqual([]);
    }
  });

  it('de rustdag blijft de uitweg als er geen andere vrije dag is (één per dag)', () => {
    const thuTaken = [...week, s('thu', 'tpl_easy_run', THU)];
    const r = fit(thuTaken, 5, 'never');
    // Maandag t/m donderdag en zondag zijn gevuld; alleen vrijdag, de rustdag, is leeg.
    expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
    expect(r.stuck).toEqual([]);
  });

  it('een week zonder vrije dag: niets verhuist en het staat in stuck, met en zonder rustdag-voorkeur', () => {
    const full = [...week, s('thu', 'tpl_easy_run', THU), s('fri', 'tpl_bodyweight', FRI)];
    for (const rest of [5, undefined]) {
      const r = fit(full, rest, 'never');
      expect(moveOf(r, 'upperB')).toBeUndefined();
      expect(r.stuck).toEqual(['Bovenlichaam B']);
      expect(r.proposal.consequences).toContain('geen andere dag vrij');
    }
  });

  it('blijft een training staan door de 48 uur, dan zegt het voorstel dat, niet "geen andere dag vrij"', () => {
    // Alleen donderdag vrij, een dag na Upper A; geen rustdag.
    const r = fit([...week, s('fri', 'tpl_easy_run', FRI)], undefined, 'never');
    expect(r.stuck).toEqual(['Bovenlichaam B']);
    expect(r.proposal.consequences).toContain('de vrije dagen liggen te dicht op een zware training voor dezelfde spieren');
    expect(r.proposal.consequences).not.toContain('geen andere dag vrij');
  });

  it('bij Uit en een week zonder vrije dag blijft een dubbele dag staan: geen verschuiving van dubbel naar dubbel', () => {
    const thuTaken = [...week, s('thu', 'tpl_easy_run', THU)];
    const r = fit(thuTaken, 5);
    expect(r.proposal.changes).toEqual([]);
    expect(r.stuck).toEqual([]);
  });

  it('een tempoloop op een dubbele maandag gaat naar de vrije donderdag, niet naar de rustdag (de twee verplaatsingen van januari)', () => {
    const doubleMon = [
      s('tempo', 'tpl_tempo_run', MON, { order: 1 }),
      s('upperA', 'tpl_upper_a', MON),
      s('easy', 'tpl_easy_run', TUE),
      s('intervals', 'tpl_intervals', WED),
      s('upperB', 'tpl_upper_b', SAT),
      s('recovery', 'tpl_recovery_run', SUN),
    ];
    expect(moveOf(fit(doubleMon, undefined), 'tempo')?.toDate).toBe(FRI);
    expect(moveOf(fit(doubleMon, 5), 'tempo')?.toDate).toBe(THU);
  });

  it('terugtrekken zet een gewone training niet op de rustdag', () => {
    // Upper B hoort op vrijdag (defaultDayOfWeek 5) en staat op zondag. Vrijdag is de rustdag, zaterdag is vol.
    const late = [s('upperB', 'tpl_upper_b', SUN), s('easyS', 'tpl_easy_run', SAT)];
    // Zonder de regel (en dus de rustdag onbekend) trekt hij naar vrijdag; met de regel naar de zaterdag die de loop vrijmaakt.
    expect(moveOf(fit(late, undefined, 'never'), 'upperB')?.toDate).toBe(FRI);
    const withRule = fit(late, 5, 'never').proposal.changes;
    expect(withRule.every((c) => c.toDate !== FRI)).toBe(true);
    expect(withRule.find((c) => c.plannedSessionId === 'upperB')?.toDate).toBe(SAT);
  });

  it('restDatesOfWeek: dag van de instelling plus elke dag met een rustrij', () => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    expect([...restDatesOfWeek(MON, 5, [], byId)]).toEqual([FRI]);
    expect([...restDatesOfWeek(MON, undefined, [s('r', 'tpl_herstel', THU)], byId)]).toEqual([THU]);
    expect([...restDatesOfWeek(MON, undefined, [], byId)]).toEqual([]);
  });
});
