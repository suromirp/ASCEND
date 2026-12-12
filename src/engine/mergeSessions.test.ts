import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { bestMerge, combinedTemplate, forgeAddFor, isCompoundSlot, MERGE_CAP_FALLBACK, MERGE_WARMUP_MINUTES, mergeLimit, planMerge, type MergeContext, type MergePlan } from './mergeSessions';
import { validForgeAdd } from './sessionMerge';
import { heavyAxes } from './scheduler';
import { setsOf } from './prescribedSets';

// I-382 stap 2: de rekenkern van samenvoegen (ontwerp hoofdstuk 5). Week van maandag 9 november, vandaag woensdag 11.
// Di Upper A gemist, do Lower A de gastheer.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...over,
} as SessionLog);

const guest = ps('ua', 'tpl_upper_a', d(1));
const host = ps('la', 'tpl_lower_a', d(3));
const ctx = (over: Partial<MergeContext> = {}): MergeContext => ({
  sessions: [guest, host], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: d(2), ...over,
});
const plan = (c: MergeContext = ctx(), g = guest, h = host) => planMerge(g, h, c) as MergePlan;

describe('samengestelde oefeningen', () => {
  it('alleen squat, hinge, lunge, duwen en trekken: geen curl, pushdown, raise of plank', () => {
    const p = plan();
    expect(typeof p).toBe('object');
    expect(p.slots.every(isCompoundSlot)).toBe(true);
    const names = p.slots.map((s) => s.exerciseName);
    expect(names).not.toContain('Dumbbell Preacher Curl');
    expect(names).not.toContain('Seated Hamstring Curl');
    expect(names).toContain('Barbell Bench Press');
    expect(names).toContain('Barbell Back Squat');
  });

  it('de gastheer eerst, dan de gast: een beenlift niet achteraan', () => {
    const p = plan();
    const firstGuest = p.slots.findIndex((s) => s.from === 'tpl_upper_a');
    expect(p.slots.slice(0, firstGuest).every((s) => s.from === 'tpl_lower_a')).toBe(true);
    expect(p.slots.slice(firstGuest).every((s) => s.from === 'tpl_upper_a')).toBe(true);
  });

  it('een gast zonder samengestelde oefening geeft niets', () => {
    const bare = { ...byId.get('tpl_upper_a')!, id: 'tpl_kaal', exercises: byId.get('tpl_upper_a')!.exercises!.filter((e) => !isCompoundSlot(e)) };
    const g = ps('k', 'tpl_kaal', d(1));
    expect(planMerge(g, host, ctx({ templates: [...templates, bare], sessions: [g, host] }))).toBe('geen_lifts');
  });
});

describe('tijd', () => {
  it('geen grens: samenvoegen houdt 90 minuten aan en kort in op vulgraad', () => {
    const p = plan();
    expect(p.limit).toBe(MERGE_CAP_FALLBACK);
    expect(p.minutes.after).toBeLessThanOrEqual(MERGE_CAP_FALLBACK);
    // Alles samen is 27 sets; dat past niet in 90 minuten met de duur per set van het sjabloon.
    expect(setsOf(p.slots)).toBeLessThan(27);
  });

  it('je tijdsgrens telt, met de beengrens als er een beenlift in zit', () => {
    expect(mergeLimit(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!, { timeCap: { strength: 45, legs: 60 } }, d(3), 'grens')).toBe(60);
    expect(mergeLimit(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!, { timeCap: { strength: 45, legs: 60 } }, d(3), 75)).toBe(75);
    const p = plan(ctx({ timeCap: { strength: 45, legs: 60 } }));
    expect(p.limit).toBe(60);
    expect(p.minutes.after).toBeLessThanOrEqual(60);
    // De kern houdt twee sets.
    expect(p.slots.filter((s) => s.priority === 'core').every((s) => s.sets >= 2)).toBe(true);
  });

  it('tijdwinst: beide volledig apart min één opwarming en de sets samen', () => {
    const p = plan();
    expect(p.minutes.before).toBe(75 + 75);
    const perSet = (75 - MERGE_WARMUP_MINUTES) / 22;
    expect(p.minutes.after).toBe(Math.round(MERGE_WARMUP_MINUTES + setsOf(p.slots) * perSet));
    expect(p.minutes.before - p.minutes.after).toBeGreaterThan(0);
  });

  it('de geleerde duur per set uit je logs van de gastheer gaat voor', () => {
    const past = [0, 7, 14, 21].map((n) => ps(`old${n}`, 'tpl_lower_a', addDays(d(-7), -n)));
    const strengthData = [{ exerciseId: 'ex8', exerciseName: 'Barbell Back Squat', sets: Array.from({ length: 20 }, () => ({ reps: 5, weightKg: 60, rir: 2 })) }];
    const logs = past.map((s) => log(s, { durationMinutes: 40, strengthData } as Partial<SessionLog>));
    const p = plan(ctx({ logs }));
    // 2 minuten per set: alles past ruim in 90.
    expect(p.minutes.after).toBe(Math.round(MERGE_WARMUP_MINUTES + setsOf(p.slots) * 2));
    expect(setsOf(p.slots)).toBe(27);
  });
});

describe('48 uur', () => {
  it('de samengevoegde rij draagt de zware assen van beide', () => {
    expect(heavyAxes(combinedTemplate(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!)).sort()).toEqual(['lowerBodyLoad', 'upperBodyLoad']);
  });

  it('een zware bovenlichaamtraining de dag erna: geen samenvoeging', () => {
    const next = ps('ub', 'tpl_upper_b', d(4));
    expect(planMerge(guest, host, ctx({ sessions: [guest, host, next] }))).toBe('rust_48');
    // Zonder die training kan het wel.
    expect(typeof planMerge(guest, host, ctx())).toBe('object');
  });

  it('bestMerge slaat een gastheer die botst over en neemt de volgende op datum', () => {
    const ub = ps('ub', 'tpl_upper_b', d(4));
    const c = ctx({ sessions: [guest, host, ub] });
    expect(planMerge(guest, host, c)).toBe('rust_48');
    expect(bestMerge(guest, c)?.host.id).toBe('ub');
    // Zonder gastheer die past: niets.
    expect(bestMerge(guest, ctx({ sessions: [guest, host, ub], logs: [log(ub)] }))).toBeUndefined();
  });
});

describe('welke gastheer', () => {
  it('niet in een andere week, niet voorbij, niet gelogd, niet al samengevoegd, niet een rustdag', () => {
    const next = ps('nx', 'tpl_lower_a', addDays(MON, 8));
    expect(planMerge(guest, next, ctx({ sessions: [guest, next] }))).toBe('andere_week');
    const past = ps('pa', 'tpl_lower_a', d(1));
    expect(planMerge(guest, past, ctx({ sessions: [guest, past] }))).toBe('gastheer_niet_open');
    expect(planMerge(guest, host, ctx({ logs: [log(host)] }))).toBe('gastheer_niet_open');
    const taken = { ...host, forgeAdd: forgeAddFor(plan(), 'p0', 'x') };
    expect(planMerge(guest, taken, ctx({ sessions: [guest, taken] }))).toBe('gastheer_niet_open');
    expect(planMerge(guest, { ...host, status: 'skipped' }, ctx())).toBe('gastheer_niet_open');
    expect(planMerge(guest, host, ctx({ openDraft: host.id, today: d(3) }))).toBe('gastheer_niet_open');
  });
});

describe('de toevoeging', () => {
  it('forgeAddFor geeft een geldige merge met de sets per slot en de minuten', () => {
    const p = plan();
    const add = forgeAddFor(p, 'p1', '2026-11-11T09:00:00.000Z');
    expect(validForgeAdd(add)).toBe(true);
    expect(add.from).toEqual(['ua']);
    expect(add.add).toHaveLength(p.slots.length);
    expect(add.minutes).toEqual(p.minutes);
  });

  it('de spieren die onder hun minimum eindigen staan erbij, de grootste eerst', () => {
    const p = plan();
    expect(p.short.map((s) => s.muscle)).toContain('biceps');
    expect(p.short.every((s, i, all) => i === 0 || all[i - 1].sets >= s.sets)).toBe(true);
  });

  it('schrijft niets: de rijen en logs blijven zoals ze waren', () => {
    const c = ctx();
    const before = JSON.stringify(c);
    plan(c);
    expect(JSON.stringify(c)).toBe(before);
  });
});
