// One rule for all exceptions: the table, the priority and a comparison with the checks from before that rule. Where
// the answer differs on purpose, the gap is named.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { CAUSE_ORDER, DAY_CAUSE_TEXT, dayRules, mayOn, planKnows, recoveryState, YOURS_LINE, type DayQuestion, type DayState, type DayStep } from './dayRules';
import { activeIllness, isHeavySession, isIllnessDay, recoveryRamp } from '../body/illness';
import { isAwayFor, isLeaveBlockedDay, isPauseDay, leaveDays, lightDays } from './leave';
import type { MoveContext } from './moveSuggestions';
import { needsGymOn } from '../forge/exercises/noGymGuard';
import { isTaperDay } from '../goals/raceWindow';
import { illnessHeld as replanHeld } from './replanWeek';
import { isGymStrengthTemplate } from '../planning/templateRoles';
import { strengthAllows } from '../forge/program/strengthTraining';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const T = (id: string) => byId.get(id)!;
// A Monday.
const TODAY = '2026-11-16';
// Needs the gym.
const UPPER = T('tpl_upper_a');
// Light.
const EASY = T('tpl_easy_run');
// Heavy.
const HILLS = T('tpl_hill_intervals');
const BODY = T('tpl_bodyweight');

const period = (kind: LeavePeriod['kind'], startDate: string, endDate: string, id: string = kind): LeavePeriod => ({ id, kind, startDate, endDate });
const ill = (kind: IllnessEpisode['kind'], startDate: string, endDate?: string): IllnessEpisode => ({ id: `ill-${startDate}`, kind, startDate, ...(endDate ? { endDate } : {}) });
const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});

describe('the facts', () => {
  it('are in order of priority, sick above vacation', () => {
    const r = dayRules({ today: TODAY, illness: [ill('below_neck', TODAY)], leave: [period('no_training', TODAY, addDays(TODAY, 3))], restDay: 1 });
    expect(r.facts(TODAY).map((f) => f.cause)).toEqual(['ill', 'off', 'rest']);
    const v = r.may({ date: TODAY, step: 'move', template: EASY });
    expect(v).toMatchObject({ ok: false, cause: 'ill', outcome: 'refuse', also: ['off', 'rest'] });
  });

  it('a vacation goes before no gym, like leaveDays', () => {
    const r = dayRules({ today: TODAY, leave: [period('no_gym', TODAY, addDays(TODAY, 5)), period('no_training', addDays(TODAY, 2), addDays(TODAY, 2))] });
    expect(r.facts(addDays(TODAY, 2)).map((f) => f.cause)).toEqual(['off']);
    expect(r.facts(addDays(TODAY, 3)).map((f) => f.cause)).toEqual(['nogym']);
  });

  it('every cause has a text', () => {
    for (const c of CAUSE_ORDER) expect(DAY_CAUSE_TEXT[c].chip.length).toBeLessThanOrEqual(28);
  });

  it('texts without thought dashes', () => {
    for (const c of CAUSE_ORDER) {
      const t = DAY_CAUSE_TEXT[c];
      expect(`${t.chip} ${t.kept} ${t.line('Maandag 16 november')}`).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('the table: every cause times every step', () => {
  const STEPS: DayStep[] = ['place', 'add', 'move', 'catch_up', 'add_set', 'propose', 'count', 'do'];
  const D = addDays(TODAY, 1);
  // Per cause a state in which only that cause holds on day D. The step 'count' looks at yesterday.
  const only: Record<string, { state: DayState; date?: string }> = {
    ill: { state: { today: TODAY, illness: [ill('stomach', TODAY)] } },
    ill_light: { state: { today: TODAY, illness: [ill('above_neck', TODAY)] } },
    off: { state: { today: TODAY, leave: [period('no_training', addDays(TODAY, -3), D)] } },
    trek: { state: { today: TODAY, leave: [period('trek', addDays(TODAY, -3), D)] } },
    nogym: { state: { today: TODAY, leave: [period('no_gym', addDays(TODAY, -3), D)] } },
    goal: { state: { today: TODAY, goalDay: D } },
    rest: { state: { today: TODAY, restDay: 2 } },
    eased: { state: { today: TODAY, eased: [{ from: TODAY, until: D }] } },
    strength_off: { state: { today: TODAY, strengthOff: true } },
  };
  const table = (cause: string, template: SessionTemplate) => Object.fromEntries(STEPS.map((step) => {
    const date = step === 'count' ? (cause === 'goal' || cause === 'rest' ? D : addDays(TODAY, -1)) : D;
    const state = cause === 'rest' && step === 'count' ? only.rest.state : only[cause].state;
    const v = mayOn({ date, step, template }, step === 'count' && cause === 'ill' ? { ...state, illness: [ill('stomach', addDays(TODAY, -2))] } : step === 'count' && cause === 'ill_light' ? { ...state, illness: [ill('above_neck', addDays(TODAY, -2))] } : state);
    return [step, v.ok ? 'ok' : v.outcome];
  }));

  it('sick with fever or stomach flu: everything', () => {
    expect(table('ill', EASY)).toEqual({ place: 'drop', add: 'refuse', move: 'refuse', catch_up: 'refuse', add_set: 'refuse', propose: 'refuse', count: 'drop', do: 'refuse' });
  });
  it('nose or throat: only what is heavy, proposals and a calibration set wait', () => {
    expect(table('ill_light', EASY)).toEqual({ place: 'ok', add: 'refuse', move: 'ok', catch_up: 'ok', add_set: 'refuse', propose: 'refuse', count: 'drop', do: 'ok' });
    expect(table('ill_light', HILLS)).toEqual({ place: 'drop', add: 'refuse', move: 'refuse', catch_up: 'refuse', add_set: 'refuse', propose: 'refuse', count: 'drop', do: 'refuse' });
  });
  it('vacation and trek', () => {
    const want = { place: 'move', add: 'refuse', move: 'refuse', catch_up: 'refuse', add_set: 'refuse', propose: 'ok', count: 'drop', do: 'ok' };
    expect(table('off', EASY)).toEqual(want);
    expect(table('trek', EASY)).toEqual(want);
  });
  it('without a gym: what needs the gym, and nothing is added', () => {
    expect(table('nogym', UPPER)).toEqual({ place: 'replace', add: 'refuse', move: 'refuse', catch_up: 'refuse', add_set: 'refuse', propose: 'ok', count: 'drop', do: 'ok' });
    expect(table('nogym', EASY)).toEqual({ place: 'ok', add: 'refuse', move: 'ok', catch_up: 'ok', add_set: 'refuse', propose: 'ok', count: 'ok', do: 'ok' });
    expect(table('nogym', BODY)).toMatchObject({ move: 'ok', count: 'ok' });
  });
  it('the day of your goal', () => {
    expect(table('goal', EASY)).toEqual({ place: 'drop', add: 'refuse', move: 'refuse', catch_up: 'refuse', add_set: 'ok', propose: 'ok', count: 'ok', do: 'ok' });
  });
  it('your rest day', () => {
    expect(table('rest', EASY)).toEqual({ place: 'move', add: 'ok', move: 'refuse', catch_up: 'ok', add_set: 'ok', propose: 'ok', count: 'ok', do: 'ok' });
  });
  it('a quiet week: nothing added and no calibration set', () => {
    expect(table('eased', UPPER)).toEqual({ place: 'ok', add: 'refuse', move: 'ok', catch_up: 'ok', add_set: 'refuse', propose: 'ok', count: 'ok', do: 'ok' });
  });
  it('strength off: only strength', () => {
    expect(table('strength_off', UPPER)).toEqual({ place: 'drop', add: 'refuse', move: 'ok', catch_up: 'refuse', add_set: 'refuse', propose: 'ok', count: 'ok', do: 'ok' });
    expect(table('strength_off', EASY)).toMatchObject({ place: 'ok', add: 'ok', catch_up: 'ok' });
  });
  it('free days never restrict', () => {
    const r = dayRules({ today: TODAY, leave: [period('free_days', TODAY, D)] });
    for (const step of STEPS) expect(r.ok({ date: D, step, template: HILLS })).toBe(true);
    expect(r.facts(D).map((f) => f.cause)).toEqual(['free']);
  });
  it('a fixed appointment: no catching up and not moved by ASCEND', () => {
    const fixed = ps('f', 'tpl_easy_run', D, { fixed: { sport: 'padel', day: 2, intensity: 'moderate' } });
    const r = dayRules({ today: TODAY });
    expect(r.may({ date: D, step: 'catch_up', template: EASY, session: fixed })).toMatchObject({ ok: false, cause: 'fixed' });
    expect(r.may({ date: D, step: 'move', template: EASY, session: fixed })).toMatchObject({ ok: false, cause: 'fixed' });
    expect(r.ok({ date: D, step: 'move', actor: 'you', template: EASY, session: fixed })).toBe(true);
  });
});

describe('the edge cases', () => {
  it('the day itself: today does not count as past yet', () => {
    const r = dayRules({ today: TODAY });
    expect(r.ok({ date: TODAY, step: 'move', template: EASY })).toBe(true);
    expect(r.may({ date: addDays(TODAY, -1), step: 'move', template: EASY })).toMatchObject({ ok: false, cause: 'history' });
    expect(r.facts(TODAY).map((f) => f.cause)).toEqual([]);
    // A logged training of today is history.
    expect(r.may({ date: TODAY, step: 'move', template: EASY, logged: true })).toMatchObject({ ok: false, cause: 'history' });
  });

  it('a row of a vacation: what the vacation set may not happen again', () => {
    const r = dayRules({ today: TODAY, leave: [period('no_training', TODAY, addDays(TODAY, 6))] });
    for (let i = 0; i < 7; i++) {
      const d = addDays(TODAY, i);
      expect(r.may({ date: d, step: 'move', actor: 'you', template: EASY })).toMatchObject({ ok: false, cause: 'off', outcome: 'warn' });
      expect(r.may({ date: d, step: 'move', template: EASY })).toMatchObject({ ok: false, cause: 'off', outcome: 'refuse' });
      expect(r.may({ date: d, step: 'place', template: EASY })).toMatchObject({ ok: false, cause: 'off', outcome: 'move' });
    }
    expect(r.ok({ date: addDays(TODAY, 7), step: 'move', template: EASY })).toBe(true);
  });

  it('a row of a trek: the days before and after are light for what is heavy', () => {
    const r = dayRules({ today: TODAY, leave: [period('trek', addDays(TODAY, 3), addDays(TODAY, 5))] });
    expect(r.may({ date: addDays(TODAY, 2), step: 'move', template: HILLS })).toMatchObject({ ok: false, cause: 'light' });
    expect(r.ok({ date: addDays(TODAY, 2), step: 'move', template: EASY })).toBe(true);
    expect(r.may({ date: addDays(TODAY, 4), step: 'move', template: EASY })).toMatchObject({ ok: false, cause: 'trek' });
    expect(r.may({ date: addDays(TODAY, 6), step: 'move', template: HILLS })).toMatchObject({ ok: false, cause: 'light' });
  });

  it('sick and without a gym at once: sick goes first, without a gym is listed too', () => {
    const r = dayRules({ today: TODAY, illness: [ill('above_neck', TODAY)], leave: [period('no_gym', addDays(TODAY, -2), addDays(TODAY, 2))] });
    // Every gym training is heavy: nose or throat goes first, and the missing gym stands next to it.
    expect(r.may({ date: addDays(TODAY, 1), step: 'move', actor: 'you', template: UPPER })).toMatchObject({ ok: false, cause: 'ill_light', outcome: 'warn', also: ['nogym'] });
    // An easy run is allowed, also in the period.
    expect(r.ok({ date: addDays(TODAY, 1), step: 'move', actor: 'you', template: EASY })).toBe(true);
    // With a fever everything is closed, with the missing gym next to it.
    const fever = dayRules({ today: TODAY, illness: [ill('below_neck', TODAY)], leave: [period('no_gym', addDays(TODAY, -2), addDays(TODAY, 2))] });
    expect(fever.may({ date: addDays(TODAY, 1), step: 'move', actor: 'you', template: EASY })).toMatchObject({ ok: false, cause: 'ill', outcome: 'refuse', also: ['nogym'] });
    expect(fever.may({ date: addDays(TODAY, 2), step: 'move', actor: 'you', template: UPPER })).toMatchObject({ ok: false, cause: 'nogym', outcome: 'warn' });
    // Counts as away, for whatever reason.
    expect(r.may({ date: addDays(TODAY, -1), step: 'count', template: EASY })).toMatchObject({ ok: true });
    expect(r.may({ date: addDays(TODAY, -1), step: 'count', template: UPPER })).toMatchObject({ ok: false, cause: 'nogym', outcome: 'drop' });
    expect(r.may({ date: TODAY, step: 'count', template: EASY })).toMatchObject({ ok: false, cause: 'ill_light', outcome: 'drop' });
  });

  it('what you pinned yourself: never lapses or replaces, but does warn', () => {
    const r = dayRules({ today: TODAY, leave: [period('no_gym', TODAY, addDays(TODAY, 3))], illness: [ill('stomach', TODAY)] });
    const mine = ps('m', UPPER.id, addDays(TODAY, 2), { lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    expect(r.may({ date: mine.scheduledDate, step: 'place', template: UPPER, session: mine })).toMatchObject({ ok: false, outcome: 'warn', cause: 'nogym', reason: `Sportschool nodig, en je zit zonder sportschool. ${YOURS_LINE}`, yours: true });
    const sick = ps('s', EASY.id, addDays(TODAY, 1), { status: 'moved' });
    expect(r.may({ date: sick.scheduledDate, step: 'place', template: EASY, session: sick })).toMatchObject({ ok: false, outcome: 'warn', cause: 'ill', yours: true });
    // One of the system's is simply replaced.
    expect(r.may({ date: mine.scheduledDate, step: 'place', template: UPPER, session: { ...mine, lock: undefined } })).toMatchObject({ outcome: 'replace' });
  });

  it('the taper only counts once the race was there', () => {
    const race = addDays(TODAY, 3);
    const before = dayRules({ today: TODAY, races: [race] });
    expect(before.ok({ date: addDays(TODAY, -1), step: 'count', template: EASY })).toBe(true);
    expect(before.may({ date: TODAY, step: 'add_set', template: UPPER })).toMatchObject({ ok: false, cause: 'taper' });
    const after = dayRules({ today: addDays(race, 1), races: [race] });
    expect(after.may({ date: addDays(race, -2), step: 'count', template: EASY })).toMatchObject({ ok: false, cause: 'taper', outcome: 'drop' });
    expect(after.ok({ date: race, step: 'count', template: EASY })).toBe(true);
  });

  it('build up after illness: heavy only from heavyFrom, and nothing added in the whole build up', () => {
    const r = dayRules({ today: TODAY, illness: [ill('below_neck', addDays(TODAY, -4), TODAY)] });
    const ramp = r.facts(TODAY).find((f) => f.cause === 'ramp')!;
    expect(ramp.heavyFrom! > TODAY).toBe(true);
    expect(r.may({ date: addDays(ramp.heavyFrom!, -1), step: 'move', actor: 'you', template: HILLS })).toMatchObject({ ok: false, cause: 'ramp', outcome: 'warn' });
    expect(r.ok({ date: ramp.heavyFrom!, step: 'move', template: HILLS })).toBe(true);
    expect(r.may({ date: ramp.until!, step: 'add', template: EASY })).toMatchObject({ ok: false, cause: 'ramp' });
    expect(r.may({ date: TODAY, step: 'propose' })).toMatchObject({ ok: false });
  });
});

// `isPausedFor` as it was before the one rule, frozen as a measure.
function oldIsPausedFor(date: string, template: SessionTemplate, leave: LeavePeriod[], illness: IllnessEpisode[], races: readonly string[], today: string): boolean {
  return (!!leave.length && isAwayFor(date, template, leave)) || isIllnessDay(date, illness, today) || isTaperDay(date, races, today);
}

// `illnessHeld` as it was before the one rule, frozen as a measure.
function illnessHeld(episodes: IllnessEpisode[] | undefined, today: string, list: SessionTemplate[]): (date: string, templateId: string) => boolean {
  const ids = new Map(list.map((t) => [t.id, t]));
  const heavy = (id: string) => { const t = ids.get(id); return !!t && isHeavySession(t); };
  const sick = activeIllness(episodes);
  const ramp = recoveryRamp(episodes, today);
  return (date, templateId) => {
    if (sick && date >= sick.startDate && date <= addDays(today, 1)) return sick.kind === 'above_neck' ? heavy(templateId) : true;
    if (ramp && date >= today && date < ramp.heavyFrom) return heavy(templateId);
    return false;
  };
}

// `keptDayReason` as it was before the one rule, frozen as a measure.
function oldKeptDayReason(context: MoveContext, template: SessionTemplate, date: string, asOf: string): string | undefined {
  const offDays = leaveDays(context.leave);
  const leave = offDays.get(date)?.kind;
  if (leave === 'off') return 'off';
  if (leave === 'trek') return 'trek';
  if (isHeavySession(template) && lightDays(context.leave, offDays).has(date)) return 'light';
  if (context.restDay && isoWeekday(date) === context.restDay) return 'rest';
  if (context.goalDay && date >= context.goalDay) return 'goal';
  if (activeIllness(context.illness) && date <= addDays(asOf, 1)) return 'ill';
  if (needsGymOn(date, template, context.leave, offDays)) return 'nogym';
  return undefined;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

function randomState(r: () => number): DayState {
  const pick = <X,>(xs: X[]) => xs[Math.floor(r() * xs.length)];
  const leave: LeavePeriod[] = [];
  for (let i = 0; i < Math.floor(r() * 3); i++) {
    const start = addDays(TODAY, Math.floor(r() * 16) - 8);
    leave.push(period(pick(['no_training', 'trek', 'no_gym', 'free_days'] as const), start, addDays(start, Math.floor(r() * 5)), `p${i}`));
  }
  const illness: IllnessEpisode[] = [];
  const mode = Math.floor(r() * 3);
  if (mode === 1) illness.push(ill(pick(['above_neck', 'below_neck', 'stomach'] as const), addDays(TODAY, -Math.floor(r() * 4))));
  if (mode === 2) { const s = addDays(TODAY, -Math.floor(r() * 8) - 2); const e = addDays(s, Math.floor(r() * 3) + 1); illness.push(ill(pick(['above_neck', 'below_neck', 'stomach'] as const), s, e > TODAY ? TODAY : e)); }
  const races = r() < 0.3 ? [addDays(TODAY, Math.floor(r() * 12) - 6)] : [];
  return { today: TODAY, leave, illness, races, ...(r() < 0.3 ? { restDay: 1 + Math.floor(r() * 7) } : {}), ...(r() < 0.2 ? { goalDay: addDays(TODAY, 4 + Math.floor(r() * 6)) } : {}) };
}

const SAMPLE = [UPPER, EASY, HILLS, BODY, T('tpl_long_run'), T('tpl_lower_a')];

describe('comparison with the old checks over random states', () => {
  it('counting: equal to isPausedFor', () => {
    const r = rng(7);
    for (let n = 0; n < 300; n++) {
      const state = randomState(r);
      const rules = dayRules(state);
      // Also today and later: Week still counts a training of tomorrow, also when you are ill.
      for (let i = -8; i < 4; i++) {
        const date = addDays(TODAY, i);
        for (const t of SAMPLE) {
          const old = oldIsPausedFor(date, t, [...state.leave!], [...state.illness!], state.races ?? [], TODAY);
          const refused = !rules.ok({ date, step: 'count', template: t });
          expect(refused, `${date} ${t.id} ${JSON.stringify(state)}`).toBe(old);
        }
      }
    }
  });

  it('vacation and trek: equal to isPauseDay, isLeaveBlockedDay and isAwayFor', () => {
    const r = rng(11);
    for (let n = 0; n < 200; n++) {
      const state = { ...randomState(r), illness: [], races: [], restDay: undefined, goalDay: undefined };
      const rules = dayRules(state);
      for (let i = 0; i < 10; i++) {
        const date = addDays(TODAY, i);
        expect(rules.may({ date, step: 'catch_up', template: EASY }).ok, date).toBe(!isPauseDay(date, [...state.leave!]));
        const blocked = isLeaveBlockedDay([...state.leave!], date);
        const v = rules.may({ date, step: 'place', template: EASY });
        expect(!v.ok && (v.cause === 'off' || v.cause === 'trek')).toBe(blocked);
        for (const t of SAMPLE) {
          const away = isAwayFor(date, t, [...state.leave!]);
          const c = rules.may({ date: addDays(TODAY, -1 - i), step: 'count', template: t });
          expect(!c.ok).toBe(isAwayFor(addDays(TODAY, -1 - i), t, [...state.leave!]));
          void away;
        }
      }
    }
  });

  it('moving: equal to keptDayReason, except gap 5 and gap 6 (sick in four versions, build up after illness)', () => {
    const r = rng(23);
    let gap5 = 0;
    let gap6 = 0;
    for (let n = 0; n < 300; n++) {
      const state = randomState(r);
      const rules = dayRules(state);
      for (let i = 0; i < 9; i++) {
        const date = addDays(TODAY, i);
        for (const t of SAMPLE) {
          const old = oldKeptDayReason({ leave: [...state.leave!], restDay: state.restDay, goalDay: state.goalDay, illness: [...state.illness!] }, t, date, TODAY);
          const v = rules.may({ date, step: 'move', actor: 'ascend', template: t });
          // The taper before a race says nothing about moving, so the races in the state do not matter here.
          if (old === 'ill' && (v.ok || (v.cause !== 'ill' && v.cause !== 'ill_light'))) { gap5++; continue; }
          if (!old && !v.ok && v.cause === 'ramp') { gap6++; continue; }
          if (!old && !v.ok && v.cause === 'ill_light') { gap5++; continue; }
          expect(!v.ok, `${date} ${t.id} ${old} ${JSON.stringify(v)} ${JSON.stringify(state)}`).toBe(!!old);
        }
      }
    }
    // The gaps really occur in the random states.
    expect(gap5).toBeGreaterThan(0);
    expect(gap6).toBeGreaterThan(0);
  });

  it('sick on replanning: equal to illnessHeld, and the new illnessHeld too', () => {
    const r = rng(31);
    for (let n = 0; n < 300; n++) {
      const state = randomState(r);
      // Only illness and building back up. The rest of the state says nothing about this.
      const rules = dayRules({ today: TODAY, illness: state.illness });
      const held = illnessHeld([...state.illness!], TODAY, templates);
      const newHeld = replanHeld([...state.illness!], TODAY, templates);
      for (let i = 0; i < 9; i++) {
        const date = addDays(TODAY, i);
        for (const t of SAMPLE) {
          const refused = !rules.ok({ date, step: 'move', actor: 'ascend', template: t });
          expect(newHeld(date, t.id)).toBe(refused);
          expect(refused, `${date} ${t.id} ${JSON.stringify(state)}`).toBe(held(date, t.id));
        }
      }
    }
  });

  it('without a gym: only what needs the gym', () => {
    for (const t of SAMPLE) {
      const v = mayOn({ date: addDays(TODAY, 1), step: 'move', actor: 'you', template: t }, { today: TODAY, leave: [period('no_gym', TODAY, addDays(TODAY, 3))] });
      expect(v.ok).toBe(!isGymStrengthTemplate(t));
      if (!v.ok) expect(v.outcome).toBe('warn');
    }
  });

  it('heavy is the same check as reporting sick', () => {
    const q = (t: SessionTemplate): DayQuestion => ({ date: TODAY, step: 'do', template: t });
    const rules = dayRules({ today: TODAY, illness: [ill('above_neck', TODAY)] });
    for (const t of templates) expect(rules.ok(q(t))).toBe(!isHeavySession(t));
  });
});

// The questions for the planning run and the choice of a day within a proposal give exactly what the checks before the
// one rule gave.
describe('holds, ill, taperDone, noGymPeriod and planKnows: equal to the old checks', () => {
  it('over random states, also with two races', () => {
    const r = rng(41);
    for (let n = 0; n < 300; n++) {
      const base = randomState(r);
      const state = n % 3 === 0 ? { ...base, races: [addDays(TODAY, Math.floor(r() * 8) - 6), addDays(TODAY, Math.floor(r() * 8) - 2)] } : base;
      const rules = dayRules(state);
      const leave = [...state.leave!];
      const days = leaveDays(leave);
      const light = lightDays(leave, days);
      for (let i = -9; i < 10; i++) {
        const date = addDays(TODAY, i);
        const why = `${date} ${JSON.stringify(state)}`;
        expect(rules.ill(date), why).toBe(isIllnessDay(date, [...state.illness!], TODAY));
        expect(rules.taperDone(date), why).toBe(isTaperDay(date, state.races, TODAY));
        expect(rules.holds(date, 'off'), why).toBe(days.get(date)?.kind === 'off');
        expect(rules.holds(date, 'off', 'trek'), why).toBe(days.get(date)?.kind === 'off' || days.get(date)?.kind === 'trek');
        expect(rules.holds(date, 'light'), why).toBe(light.has(date));
        expect(rules.holds(date, 'ill', 'ill_light'), why).toBe(isIllnessDay(date, [...state.illness!], TODAY));
        const gym = days.get(date)?.kind === 'nogym' ? days.get(date)!.period : undefined;
        expect(rules.noGymPeriod(date), why).toBe(gym);
        for (const t of SAMPLE) expect(!!rules.noGymPeriod(date) && isGymStrengthTemplate(t)).toBe(needsGymOn(date, t, leave));
      }
    }
  });

  it('planKnows: with strength off no strength, no bodyweight either; with strength on everything', () => {
    for (const t of templates) {
      expect(planKnows(t, false)).toBe(true);
      expect(planKnows(t, true)).toBe(strengthAllows(t, { strengthTraining: false }));
    }
    expect(planKnows(BODY, true)).toBe(false);
    expect(planKnows(EASY, true)).toBe(true);
  });
});

// The recovery after a closed goal as the cause 'recovery', after the taper. Rest on day 1 and 2 (only a recovery
// training or a walk), calm up to and including `noHardUntil`, and then the way back, which is also passed as an eased
// period (`recoveryState`), so nothing is added.
describe('the recovery after a closed goal', () => {
  const FROM = addDays(TODAY, 1);
  const recovery = [{ from: FROM, noHardUntil: addDays(FROM, 3), until: addDays(FROM, 6) }];
  const state: DayState = { today: TODAY, ...recoveryState(recovery) };
  const r = dayRules(state);
  const RECOVERY = T('tpl_herstel');
  const LOWER = T('tpl_lower_a');
  const WALK = templates.find((t) => t.type === 'hiking' && !isHeavySession(t) && !(t.roles ?? []).includes('ruck'));

  it('comes after the taper in the priority, with the words Herstel and valt in je herstel', () => {
    expect(CAUSE_ORDER.indexOf('recovery')).toBe(CAUSE_ORDER.indexOf('taper') + 1);
    expect(DAY_CAUSE_TEXT.recovery.chip).toBe('Herstel');
    expect(DAY_CAUSE_TEXT.recovery.kept).toBe('valt in je herstel');
    expect(DAY_CAUSE_TEXT.recovery.line('Dinsdag')).toBe('Dinsdag valt in je herstel.');
  });

  it('day 1 and 2: only a recovery training or walking, the rest drops; you may after a question', () => {
    for (const d of [FROM, addDays(FROM, 1)]) {
      expect(r.facts(d).find((f) => f.cause === 'recovery')).toMatchObject({ part: 'rest', until: recovery[0].until });
      expect(r.may({ date: d, step: 'place', template: EASY })).toMatchObject({ ok: false, cause: 'recovery', outcome: 'drop' });
      expect(r.may({ date: d, step: 'place', template: UPPER })).toMatchObject({ ok: false, outcome: 'drop' });
      expect(r.ok({ date: d, step: 'place', template: RECOVERY })).toBe(true);
      if (WALK) expect(r.ok({ date: d, step: 'place', template: WALK })).toBe(true);
      expect(r.may({ date: d, step: 'move', template: EASY })).toMatchObject({ ok: false, outcome: 'refuse' });
      expect(r.may({ date: d, step: 'move', actor: 'you', template: EASY })).toMatchObject({ ok: false, outcome: 'warn' });
    }
  });

  it('easy and return: nothing heavy (a hard run or heavy leg strength becomes something else), an easy run is allowed', () => {
    for (const d of [addDays(FROM, 2), addDays(FROM, 3), addDays(FROM, 6)]) {
      expect(r.ok({ date: d, step: 'place', template: EASY })).toBe(true);
      expect(r.may({ date: d, step: 'place', template: HILLS })).toMatchObject({ ok: false, cause: 'recovery', outcome: 'replace' });
      expect(r.may({ date: d, step: 'place', template: LOWER })).toMatchObject({ ok: false, outcome: 'replace' });
    }
    expect(r.facts(addDays(FROM, 3)).find((f) => f.cause === 'recovery')?.part).toBe('calm');
    expect(r.facts(addDays(FROM, 4)).find((f) => f.cause === 'recovery')?.part).toBe('back');
  });

  it('the whole recovery: nothing added, no catching up and no calibration set; counting, proposing and doing stay', () => {
    for (const d of [FROM, addDays(FROM, 3), addDays(FROM, 6)]) {
      for (const step of ['add', 'catch_up', 'add_set'] as const) expect(r.ok({ date: d, step, template: EASY })).toBe(false);
      for (const step of ['count', 'propose', 'do'] as const) expect(r.ok({ date: d, step, template: EASY })).toBe(true);
    }
    // The way back is an eased period too.
    expect(r.facts(addDays(FROM, 5)).map((f) => f.cause)).toEqual(['recovery', 'eased']);
  });

  it('outside it nothing', () => {
    expect(r.facts(TODAY).some((f) => f.cause === 'recovery')).toBe(false);
    expect(r.facts(addDays(FROM, 7))).toEqual([]);
    expect(r.ok({ date: addDays(FROM, 7), step: 'add', template: HILLS })).toBe(true);
  });
});
