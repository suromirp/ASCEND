import { describe, expect, it } from 'vitest';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { lastLightEnd, lightPlanOn, lightRows, lightWeekDue, lightWeekOn } from './lightWeek';
import {
  RESTART_KEEP_LINE, RESTART_LONG_LINE, RESTART_WEEKS, lastStrengthDate, restartAccepted, restartDeclined, restartDue, restartExample,
  restartPlan, restartStopped, restartThreshold, restartView,
} from './restartAfterBreak';
import { addDays } from '../utils/dates';
import { analyseSessions, type SessionInput } from './strengthModel';
import type { WorkoutRow } from './forgeWorkout';
import type { StrengthSettings } from './strengthSettings';

// Nagemaakte gegevens: een blok, een krachttraining en een loop.
const TODAY = '2026-12-09'; // een woensdag
const AT = '2026-12-09T09:00:00.000Z';
const strategy: StrengthProgramStrategy = {
  id: 'blok1', source: 'ascend', startDate: '2026-11-02', plannedBlockWeeks: 8, plannedEndDate: '2026-12-28', sessionsPerWeek: 2, splitType: 'full_body',
  sessionTemplateIds: ['kracht_a'], status: 'active', createdAt: AT, updatedAt: AT,
} as unknown as StrengthProgramStrategy;
const templates = [
  { id: 'kracht_a', name: 'Kracht A', type: 'strength', exercises: [{ id: 's1', exerciseName: 'Squat', sets: 4, reps: '5-8', priority: 'core' }, { id: 's2', exerciseName: 'Plank', sets: 1, reps: '45s', priority: 'accessory' }] },
  { id: 'loop', name: 'Duurloop', type: 'run', exercises: [] },
] as unknown as SessionTemplate[];
const log = (date: string, type: 'strength' | 'run' = 'strength', id = `l-${date}-${type}`): SessionLog =>
  ({ id, templateId: type === 'strength' ? 'kracht_a' : 'loop', type, completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 60 }) as SessionLog;
const planned = (date: string, templateId = 'kracht_a', id = `p-${date}`): PlannedSession =>
  ({ id, templateId, scheduledDate: date, status: 'planned' }) as PlannedSession;

const due = (over: Partial<Parameters<typeof restartDue>[0]> = {}) => restartDue({
  model: {}, logs: [log(addDays(TODAY, -42))], planned: [planned(addDays(TODAY, 1))], templates, strategies: [strategy], today: TODAY, ...over,
});

describe('de regel (8.2)', () => {
  it('E6.1: 27 dagen geen voorstel, 28 wel; zonder leeftijd 28, boven 65 jaar 14', () => {
    expect(restartPlan(27, restartThreshold())).toBeUndefined();
    expect(restartPlan(28, restartThreshold())).toBeDefined();
    expect(restartThreshold()).toBe(28);
    expect(restartThreshold(undefined, 66)).toBe(14);
    expect(restartThreshold(undefined, 65)).toBe(28);
    expect(restartPlan(13, restartThreshold(undefined, 70))).toBeUndefined();
    expect(restartPlan(14, restartThreshold(undefined, 70))).toBeDefined();
    expect(due({ logs: [log(addDays(TODAY, -27))] })).toBeUndefined();
    expect(due({ logs: [log(addDays(TODAY, -28))] })).toBeDefined();
  });

  it('E6.2: week één de helft van de sets, week twee driekwart, daarna niets; geen gewicht (besluit fase 6)', () => {
    expect(restartPlan(42, 28)?.weeks).toEqual([0.5, 0.75]);
    expect(restartPlan(120, 28)?.weeks).toEqual([0.5, 0.75]);
    expect(RESTART_WEEKS).toEqual([0.5, 0.75]);
    expect(restartPlan(120, 28)?.long).toBe(true);
    expect(restartPlan(42, 28)?.long).toBe(false);
  });

  it('R50: na meer dan een jaar staat de extra regel erbij', () => {
    expect(restartPlan(400, 28)?.veryLong).toBe(true);
    expect(restartPlan(300, 28)?.veryLong).toBe(false);
    const v = restartView(due({ logs: [log(addDays(TODAY, -400))] })!, { today: TODAY, slots: [] });
    expect(v.lines).toContain(RESTART_LONG_LINE);
  });

  it('R44: gelopen maar geen kracht in 6 weken geeft het voorstel; kracht gedaan maar niet gelopen niet', () => {
    expect(due({ logs: [log(addDays(TODAY, -42)), log(addDays(TODAY, -2), 'run')] })).toBeDefined();
    expect(due({ logs: [log(addDays(TODAY, -60), 'run'), log(addDays(TODAY, -3))] })).toBeUndefined();
  });

  it('R46: een losse training telt opnieuw vanaf die training', () => {
    expect(lastStrengthDate([log('2026-09-01'), log('2026-10-06'), log('2026-12-10')], TODAY)).toBe('2026-10-06');
    expect(due({ logs: [log(addDays(TODAY, -80)), log(addDays(TODAY, -35))] })?.lastDate).toBe(addDays(TODAY, -35));
  });

  it('R48: zonder enige krachtlog geen voorstel', () => {
    expect(due({ logs: [] })).toBeUndefined();
    expect(due({ logs: [log(addDays(TODAY, -90), 'run')] })).toBeUndefined();
  });

  it('R49: alleen met een geplande krachttraining in de komende week, niet bij het openen', () => {
    expect(due({ planned: [] })).toBeUndefined();
    expect(due({ planned: [planned(addDays(TODAY, 1), 'loop')] })).toBeUndefined();
    expect(due({ planned: [planned(addDays(TODAY, 9))] })).toBeUndefined();
    expect(due({ planned: [{ ...planned(addDays(TODAY, 1)), status: 'skipped' }] })).toBeUndefined();
    expect(due({ planned: [planned(TODAY)] })?.weekStart).toBe('2026-12-07');
    // De eerste week is de week van die training.
    expect(due({ planned: [planned('2026-12-14')] })?.weekStart).toBe('2026-12-14');
  });

  it('E6.8: met de instelling uit nooit een voorstel; de drempel is instelbaar', () => {
    expect(due({ model: { restartAfterBreak: false } })).toBeUndefined();
    expect(due({ model: { restartDays: 42 }, logs: [log(addDays(TODAY, -41))] })).toBeUndefined();
    expect(due({ model: { restartDays: 14 }, logs: [log(addDays(TODAY, -14))] })).toBeDefined();
  });

  it('zonder blok geen voorstel', () => {
    expect(due({ strategies: [] })).toBeUndefined();
  });
});

describe('het voorstel (8.3)', () => {
  it('het droge feit, de weken, waarom en dat je niveau blijft', () => {
    const v = restartView(due()!, { today: TODAY, slots: templates[0].exercises! });
    expect(v.title).toBe('Rustig terug beginnen');
    expect(v.eyebrow).toBe('Kracht');
    expect(v.fact).toBe('Je laatste krachttraining was 6 weken geleden.');
    expect(v.planLine).toBe('Deze week: de helft van je sets. Volgende week: driekwart. Daarna je gewone blok.');
    expect(v.lines).toContain(RESTART_KEEP_LINE);
    expect(v.lines).toContain('Na een pauze zakt je kracht een beetje. Het komt snel terug.');
    for (const l of [v.fact, v.planLine, ...v.lines]) expect(l).not.toMatch(/[–—;]/);
  });

  it('begint de training volgende week, dan noemt het die week', () => {
    const v = restartView(due({ planned: [planned('2026-12-15')] })!, { today: TODAY, slots: [] });
    expect(v.planLine).toBe('De week van 14 december: de helft van je sets. De week erna: driekwart. Daarna je gewone blok.');
  });

  it('E6.7: het voorbeeld komt uit de eerstvolgende echte training', () => {
    expect(restartExample(templates[0].exercises!, 0.5)).toBe('Squat: 2 sets in plaats van 4.');
    // Een oefening met 1 set verandert niet en is geen voorbeeld.
    expect(restartExample([{ exerciseName: 'Plank', sets: 1 }], 0.5)).toBeUndefined();
    const v = restartView(due()!, { today: TODAY, slots: templates[0].exercises! });
    expect(v.example).toBe('Squat: 2 sets in plaats van 4.');
  });

  it('het gewicht: na meer dan vier weken zegt het dat Forge 5% lichter begint, met die instelling uit niet', () => {
    expect(restartView(due()!, { today: TODAY, slots: [] }).weightLine).toBe('Je gewicht begint 5% lichter, zoals altijd na een pauze van meer dan vier weken.');
    expect(restartView(due({ model: { lighterAfterBreak: false } })!, { today: TODAY, slots: [] }).weightLine).toBe('Je gewicht blijft zoals Forge het uitrekent.');
  });
});

describe('Akkoord, Liever niet en stoppen', () => {
  const view = due()!;

  it('E6.3: Akkoord schrijft alleen rijen met from pauze, zonder gewicht; niveau en de rest blijven gelijk', () => {
    const model: StrengthSettings = { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }], levelAsked: { m1: '2026-11-01' } };
    const after = restartAccepted(model, view, AT);
    expect(after.levelHistory).toEqual(model.levelHistory);
    expect(after.levelAsked).toEqual(model.levelAsked);
    expect(after.forgeMode).toBe('slim');
    const rows = after.forgePlan?.blok1?.lightWeeks ?? [];
    expect(rows.map((r) => [r.weekStart, r.setsFactor, r.from])).toEqual([['2026-12-07', 0.5, 'pauze'], ['2026-12-14', 0.75, 'pauze']]);
    expect(rows.every((r) => r.weightFactor === undefined)).toBe(true);
    // Het voorstel komt niet terug na Akkoord.
    expect(due({ model: after })).toBeUndefined();
  });

  it('Forge leest de rij: minder sets, geen reserve erbij, hetzelfde gewicht', () => {
    const after = restartAccepted({}, view, AT);
    expect(lightPlanOn(after, '2026-12-10')).toEqual({ setsFactor: 0.5, rirExtra: 0, restart: true });
    expect(lightPlanOn(after, '2026-12-16')).toEqual({ setsFactor: 0.75, rirExtra: 0, restart: true });
    expect(lightPlanOn(after, '2026-12-21')).toBeUndefined();
    const rows = lightRows([
      { id: 'x:s0', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 7, done: false },
      { id: 'x:s1', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 7, done: false },
      { id: 'x:s2', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 0, failure: true }, weightKg: 100, reps: 7, done: false },
    ], lightPlanOn(after, '2026-12-10')!);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ id: 'x:s0', kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 7, done: false });
  });

  it('E6.4: Liever niet schrijft alleen de dag van de pauze; voor dezelfde pauze geen voorstel meer, na een nieuwe training wel', () => {
    const after = restartDeclined({}, view);
    expect(after.forgePlan?.blok1).toEqual({ restartAsked: view.lastDate });
    expect(due({ model: after })).toBeUndefined();
    // Een week later, nog steeds dezelfde pauze.
    expect(due({ model: after, today: addDays(TODAY, 7), planned: [planned(addDays(TODAY, 8))] })).toBeUndefined();
    // Een losse training en daarna weer een pauze: een nieuwe pauze.
    const later = addDays(TODAY, 50);
    expect(due({ model: after, today: later, logs: [log(view.lastDate), log(addDays(TODAY, 1))], planned: [planned(addDays(later, 1))] })).toBeDefined();
  });

  it('R47: Stoppen met rustig terug zet undoneAt op de resterende weken; de week van vandaag is weer gewoon', () => {
    const on = restartAccepted({}, view, AT);
    const stopped = restartStopped(on, '2026-12-10', '2026-12-10T08:00:00.000Z');
    const rows = stopped.forgePlan?.blok1?.lightWeeks ?? [];
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.undoneAt === '2026-12-10T08:00:00.000Z')).toBe(true);
    expect(lightWeekOn(stopped, '2026-12-10')).toBeUndefined();
    // In week twee blijft week één staan als historie.
    // Warden punt 6: een oude training in week één stopt alleen vanaf vandaag.
    const fromOld = restartStopped(on, '2026-12-15', '2026-12-15T08:00:00.000Z', '2026-12-10').forgePlan?.blok1?.lightWeeks ?? [];
    expect(fromOld.map((r) => !!r.undoneAt)).toEqual([false, true]);
    const inWeekTwo = restartStopped(on, '2026-12-15', '2026-12-15T08:00:00.000Z').forgePlan?.blok1?.lightWeeks ?? [];
    expect(inWeekTwo[0].undoneAt).toBeUndefined();
    expect(inWeekTwo[1].undoneAt).toBeDefined();
    // Een lichte week van het blokeinde blijft staan.
    const mixed: StrengthSettings = { forgePlan: { blok1: { lightWeeks: [{ weekStart: '2026-12-21', setsFactor: 0.5, from: 'blokeinde', at: AT }] } } };
    expect(restartStopped(restartAccepted(mixed, view, AT), '2026-12-10', AT).forgePlan?.blok1?.lightWeeks?.[0].undoneAt).toBeUndefined();
  });

  it('E6.9: een herstart zet de teller voor het maximum van de lichte week op nul', () => {
    const levels = { mode: 'een' as const, boven: 'gevorderd' as const, benen: 'gevorderd' as const };
    const longAgo: StrengthProgramStrategy = { ...strategy, startDate: '2026-06-01', plannedEndDate: '2027-06-01' };
    const after = restartAccepted({}, view, AT);
    expect(lastLightEnd(after)).toBe('2026-12-21');
    const day = '2027-01-11';
    expect(lightWeekDue({ model: {}, strategies: [longAgo], running: longAgo, over: false, levels, today: day })).toBe(true);
    expect(lightWeekDue({ model: after, strategies: [longAgo], running: longAgo, over: false, levels, today: day })).toBe(false);
  });
});

describe('de geschatte kracht (E6.6)', () => {
  // Vier werksets van 100 kg keer 6 met 2 over, zoals Forge ze geeft.
  const rows: WorkoutRow[] = [0, 1, 2, 3].map((i) => ({ id: `sq:s${i}`, kind: 'work', target: { weightKg: 100, repsLow: 5, repsHigh: 8, rir: 2 }, weightKg: 100, reps: 6, rir: 2, done: true }));
  const setsOf = (r: readonly WorkoutRow[]) => r.filter((x) => x.kind === 'work').map((x) => ({ reps: x.reps ?? 0, weightKg: x.weightKg ?? 0, rir: x.rir }));
  const before: SessionInput[] = ['2026-09-01', '2026-09-04', '2026-09-08', '2026-09-11', '2026-09-15', '2026-09-18'].map((date) => ({ date, sets: setsOf(rows) }));
  const smoothedAfter = (sessions: SessionInput[]) => analyseSessions(sessions, { bodyKg: 80 }).at(-1)?.smoothed ?? 0;

  it('staat na twee herstartweken niet lager door die weken alleen', () => {
    const on = restartAccepted({}, { blockId: 'b', weekStart: '2026-10-26', weeks: [...RESTART_WEEKS] }, AT);
    const week = (date: string) => ({ date, sets: setsOf(lightRows(rows, lightPlanOn(on, date)!)) });
    const restart = [week('2026-10-27'), week('2026-10-30'), week('2026-11-03'), week('2026-11-06')];
    expect(restart.map((s) => s.sets.length)).toEqual([2, 2, 3, 3]);
    const full = restart.map((s) => ({ date: s.date, sets: setsOf(rows) }));
    const start = smoothedAfter(before);
    expect(start).toBeGreaterThan(0);
    expect(smoothedAfter([...before, ...restart])).toBeGreaterThanOrEqual(smoothedAfter([...before, ...full]) - 1e-9);
    expect(smoothedAfter([...before, ...restart])).toBeGreaterThanOrEqual(start - 1e-9);
  });
});

describe('Warden fase 6, punt 8', () => {
  it('twee keer Akkoord schrijft per week één rij; na Stoppen mag het opnieuw', () => {
    const view = { blockId: 'blok1', weekStart: '2026-12-07', weeks: [0.5, 0.75] };
    const once = restartAccepted({}, view, AT);
    const twice = restartAccepted(once, view, AT);
    expect(twice.forgePlan?.blok1?.lightWeeks).toHaveLength(2);
    const stopped = restartStopped(once, '2026-12-07', AT);
    expect(restartAccepted(stopped, view, AT).forgePlan?.blok1?.lightWeeks).toHaveLength(4);
  });
});
