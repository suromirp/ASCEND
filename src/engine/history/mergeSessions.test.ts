import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { bestMerge, combinedTemplate, forgeAddFor, isCompoundSlot, MERGE_CAP_FALLBACK, MERGE_WARMUP_MINUTES, mergeLimit, planMerge, type MergeContext, type MergePlan } from './mergeSessions';
import { validForgeAdd } from './sessionMerge';
import { heavyAxes } from '../planning/scheduler';
import { setsOf } from '../forge/program/prescribedSets';
import { sessionValue, TARGET_MUSCLES } from '../forge/muscles/muscleBudget';

// Upper A was missed on Tuesday; Lower A on Thursday is the host. Today is Wednesday.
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

describe('compound exercises', () => {
  it('only squat, hinge, lunge, push and pull: no curl, pushdown, raise or plank', () => {
    const p = plan();
    expect(typeof p).toBe('object');
    expect(p.slots.every(isCompoundSlot)).toBe(true);
    const names = p.slots.map((s) => s.exerciseName);
    expect(names).not.toContain('Dumbbell Preacher Curl');
    expect(names).not.toContain('Seated Hamstring Curl');
    expect(names).toContain('Barbell Bench Press');
    expect(names).toContain('Barbell Back Squat');
  });

  it('the host first, then the guest: a leg lift not at the end', () => {
    const p = plan();
    const firstGuest = p.slots.findIndex((s) => s.from === 'tpl_upper_a');
    expect(p.slots.slice(0, firstGuest).every((s) => s.from === 'tpl_lower_a')).toBe(true);
    expect(p.slots.slice(firstGuest).every((s) => s.from === 'tpl_upper_a')).toBe(true);
  });

  it('a guest without a compound exercise gives nothing', () => {
    const bare = { ...byId.get('tpl_upper_a')!, id: 'tpl_kaal', exercises: byId.get('tpl_upper_a')!.exercises!.filter((e) => !isCompoundSlot(e)) };
    const g = ps('k', 'tpl_kaal', d(1));
    expect(planMerge(g, host, ctx({ templates: [...templates, bare], sessions: [g, host] }))).toBe('geen_lifts');
  });
});

describe('tijd', () => {
  it('no limit: merging holds to 90 minutes and cuts by fill level', () => {
    const p = plan();
    expect(p.limit).toBe(MERGE_CAP_FALLBACK);
    expect(p.minutes.after).toBeLessThanOrEqual(MERGE_CAP_FALLBACK);
    // Everything together is 27 sets, which does not fit in 90 minutes at the template's time per set.
    expect(setsOf(p.slots)).toBeLessThan(27);
  });

  it('your time limit counts, with the leg limit if it contains a leg lift', () => {
    expect(mergeLimit(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!, { timeCap: { strength: 45, legs: 60 } }, d(3), 'grens')).toBe(60);
    expect(mergeLimit(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!, { timeCap: { strength: 45, legs: 60 } }, d(3), 75)).toBe(75);
    const p = plan(ctx({ timeCap: { strength: 45, legs: 60 } }));
    expect(p.limit).toBe(60);
    expect(p.minutes.after).toBeLessThanOrEqual(60);
    // The core exercises keep two sets.
    expect(p.slots.filter((s) => s.priority === 'core').every((s) => s.sets >= 2)).toBe(true);
  });

  it('time gain: both fully apart minus one warm-up and the sets together', () => {
    const p = plan();
    expect(p.minutes.before).toBe(75 + 75);
    const perSet = (75 - MERGE_WARMUP_MINUTES) / 22;
    expect(p.minutes.after).toBe(Math.round(MERGE_WARMUP_MINUTES + setsOf(p.slots) * perSet));
    expect(p.minutes.before - p.minutes.after).toBeGreaterThan(0);
  });

  it('the learned duration per set from your logs of the host goes first', () => {
    const past = [0, 7, 14, 21].map((n) => ps(`old${n}`, 'tpl_lower_a', addDays(d(-7), -n)));
    const strengthData = [{ exerciseId: 'ex8', exerciseName: 'Barbell Back Squat', sets: Array.from({ length: 20 }, () => ({ reps: 5, weightKg: 60, rir: 2 })) }];
    const logs = past.map((s) => log(s, { durationMinutes: 40, strengthData } as Partial<SessionLog>));
    const p = plan(ctx({ logs }));
    // At 2 minutes per set everything fits easily in 90.
    expect(p.minutes.after).toBe(Math.round(MERGE_WARMUP_MINUTES + setsOf(p.slots) * 2));
    expect(setsOf(p.slots)).toBe(27);
  });
});

describe('the most for one muscle in a training', () => {
  const mostOf = (p: MergePlan) => Math.max(...Object.values(sessionValue(p.slots)));

  const pair = (g: string, h: string): [PlannedSession, PlannedSession] => [ps('g', g, d(1)), ps('h', h, d(3))];
  const planOf = (g: string, h: string, templatesIn = templates) => {
    const [first, second] = pair(g, h);
    return planMerge(first, second, ctx({ templates: templatesIn, sessions: [first, second], timeCap: { strength: 90, legs: 90 } }));
  };
  const setsPer = (slots: readonly { id: string; sets: number }[]) => new Map(slots.map((s) => [s.id, s.sets]));

  it('two trainings for the same muscles stay at 10, whatever the time allows', () => {
    const p = planOf('tpl_upper_a', 'tpl_upper_b') as MergePlan;
    expect(typeof p).toBe('object');
    expect(mostOf(p)).toBeLessThanOrEqual(10);
    // Not cut to pieces either: the muscle that was too full ends right under the ceiling.
    expect(mostOf(p)).toBeGreaterThan(9);
    expect(p.slots.some((s) => s.from === 'tpl_upper_a')).toBe(true);
  });

  it('for the ceiling the training that stays loses no set of its own', () => {
    for (const [g, h] of [['tpl_upper_a', 'tpl_upper_b'], ['tpl_upper_b', 'tpl_upper_a']]) {
      const p = planOf(g, h) as MergePlan;
      const own = setsPer(byId.get(h)!.exercises!);
      for (const s of p.slots.filter((x) => x.from === h)) expect(s.sets, `${h} ${s.exerciseName}`).toBe(own.get(s.id));
    }
  });

  it('a missed leg day still fits an upper body training, also in an hour', () => {
    const [first, second] = pair('tpl_lower_a', 'tpl_upper_a');
    for (const cap of [45, 60, 75, 0] as const) {
      const p = planMerge(first, second, ctx({ sessions: [first, second], timeCap: { strength: cap, legs: cap } })) as MergePlan;
      expect(typeof p, `${cap}`).toBe('object');
      expect(sessionValue(p.slots).quadriceps, `${cap}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('two leg days never merge into less than the one that stays', () => {
    for (const [g, h] of [['tpl_lower_a', 'tpl_lower_b'], ['tpl_lower_b', 'tpl_lower_a']]) {
      const p = planOf(g, h);
      if (typeof p === 'string') {
        expect(p).toBe('geen_lifts');
        continue;
      }
      const alone = sessionValue(byId.get(h)!.exercises!);
      const merged = sessionValue(p.slots);
      expect(TARGET_MUSCLES.reduce((sum, m) => sum + merged[m] - alone[m], 0), `${g} into ${h}`).toBeGreaterThan(0);
    }
  });
});

describe('48 hours', () => {
  it('the merged row carries the heavy axes of both', () => {
    expect(heavyAxes(combinedTemplate(byId.get('tpl_lower_a')!, byId.get('tpl_upper_a')!)).sort()).toEqual(['lowerBodyLoad', 'upperBodyLoad']);
  });

  it('a heavy upper body training the day after: no merge', () => {
    const next = ps('ub', 'tpl_upper_b', d(4));
    expect(planMerge(guest, host, ctx({ sessions: [guest, host, next] }))).toBe('rust_48');
    // Without that training it is possible.
    expect(typeof planMerge(guest, host, ctx())).toBe('object');
  });

  it('bestMerge skips a host that conflicts and takes the next by date', () => {
    const ub = ps('ub', 'tpl_upper_b', d(4));
    const c = ctx({ sessions: [guest, host, ub] });
    expect(planMerge(guest, host, c)).toBe('rust_48');
    expect(bestMerge(guest, c)?.host.id).toBe('ub');
    expect(bestMerge(guest, ctx({ sessions: [guest, host, ub], logs: [log(ub)] }))).toBeUndefined();
  });
});

describe('which host', () => {
  it('not in another week, not past, not logged, not already merged, not a rest day', () => {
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

describe('the addition', () => {
  it('forgeAddFor gives a valid merge with the sets per slot and the minutes', () => {
    const p = plan();
    const add = forgeAddFor(p, 'p1', '2026-11-11T09:00:00.000Z');
    expect(validForgeAdd(add)).toBe(true);
    expect(add.from).toEqual(['ua']);
    expect(add.add).toHaveLength(p.slots.length);
    expect(add.minutes).toEqual(p.minutes);
  });

  it('the muscles that end below their minimum are included, the biggest first', () => {
    const p = plan();
    expect(p.short.map((s) => s.muscle)).toContain('biceps');
    expect(p.short.every((s, i, all) => i === 0 || all[i - 1].sets >= s.sets)).toBe(true);
  });

  it('writes nothing: the rows and logs stay as they were', () => {
    const c = ctx();
    const before = JSON.stringify(c);
    plan(c);
    expect(JSON.stringify(c)).toBe(before);
  });
});
